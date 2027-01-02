#include <cassert>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <set>
#include "lifelens/ArtifactInvention.h"
#include "lifelens/ArtifactObservation.h"
#include "lifelens/ArtifactSnapshotCodec.h"
#include "lifelens/Simulation.h"
#include "lifelens/ResidentAIExistingAffordance.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/ToolEffectiveness.h"
#include "fixtures/cognitive_causal_export.h"
using namespace lifelens;

static Character worker(CharacterId id=1) {
    Character c;c.id=id;c.alive=true;c.lifeStage=LifeStage::Adult;
    c.civilization.character=id;c.civilization.craftingSkill=0.9;
    c.personality.curiosity=0.95;c.personality.openness=0.9;
    c.needs={0.05,0.05,0.05,0.05,0.05};return c;
}
static void raw(Character& c,MaterialKind m,int count) {
    c.civilization.inventory.add({ItemKind::RawMaterial,m,count,0.6,1});
}
static std::vector<std::uint8_t> binary(const Simulation& s) {
    std::vector<std::uint8_t> b;std::string e;
    if(!encodeSimulationSnapshot(s.captureSnapshot(),b,&e))std::cerr<<e<<'\n';
    assert(!b.empty());return b;
}
static PhysicalArtifact artifact(const ArtifactDesign& d,CharacterId creator,std::uint64_t id=123) {
    PhysicalArtifact a;a.id=id;a.creator=creator;a.createdMinute=480;a.design=d;
    a.durability=measureArtifact(d).durability;return a;
}
static void requireUsableCarryDiscovery() {
    const ArtifactDesign tinyBowl{{{MaterialKind::Clay,ArtifactShape::Bowl,ArtifactJoint::Integral,1}}};
    assert(validArtifactDesign(tinyBowl));
    assert(measureArtifact(tinyBowl).carrying>0.0);

    auto inventor=worker();
    raw(inventor,MaterialKind::Clay,1);
    assert(!proposeArtifact(inventor)); // One Clay unit cannot discover a portable-water slot.
    assert(inventor.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Clay)==1);

    auto& supplies=inventor.civilization.inventory;
    supplies.artifacts.push_back(artifact(tinyBowl,inventor.id));
    raw(inventor,MaterialKind::Water,1);
    assert(simpleContainerCount(supplies)==0);
    assert(portableWaterCount(supplies)==0);
    assert(artifactOwnedFunction(supplies,ArtifactFunction::Carrying)==0.0);
    raw(inventor,MaterialKind::Clay,1);

    World world(1);
    world.minute=480;
    world.characters.push_back(inventor);
    auto& trialActor=world.characters.front();
    const auto proposal=proposeArtifact(trialActor);
    assert(proposal &&proposal->design.parts.front().shape==ArtifactShape::Bowl);
    const auto trial=executeArtifactTrial(world,trialActor,artifactDesignId(proposal->design));
    assert(trial.attempted &&trial.success);
    const auto& built=trialActor.civilization.inventory;
    assert(built.count(ItemKind::RawMaterial,MaterialKind::Clay)==0);
    assert(built.artifacts.size()==2); // The existing physical bowl is not deleted.
    assert(simpleContainerCount(built)==1);
    assert(portableWaterCount(built)==1);

    auto cutter=worker();
    raw(cutter,MaterialKind::Flint,1);
    const auto cutting=proposeArtifact(cutter);
    assert(cutting &&measureArtifact(cutting->design).cutting>0.0);
}
// Real local Gather settlement. Only the ordinary vessel or a bowl with
// an actual whole slot can hold the fetched water; a sub-slot artifact cannot
// generate a use receipt merely because another vessel paid the capacity.
static void requireWaterUseEvidenceHasLiquidCapacity()
{
    enum class Supply { Mixed, WholeBowl, SmallBowl };
    for(const auto supply:{Supply::Mixed,Supply::WholeBowl,Supply::SmallBowl}){
        Simulation running(874213954);
        running.setupNewGame();
        auto start=running.captureSnapshot();
        auto& resident=start.world.characters.front();
        const auto id=resident.id;
        resident.needs={0.03,0.03,0.03,0.03,0.03};
        for(auto& peer:start.world.characters)
            if(peer.id!=id) peer.alive=false;
        start.world.wildlifeEnabled=false;
        start.world.wildlifePopulations.clear();
        auto& stock=resident.civilization.inventory;
        stock=Inventory{};
        if(supply==Supply::Mixed)
            stock.add({ItemKind::SimpleContainer,MaterialKind::Clay,1,0.03,0.50});
        const bool whole=supply==Supply::WholeBowl;
        const ArtifactDesign bowl{{{MaterialKind::Clay,ArtifactShape::Bowl,
            ArtifactJoint::Integral,whole?2:1}}};
        stock.artifacts.push_back(artifact(bowl,id,500));
        assert(simpleContainerCount(stock)==(supply==Supply::SmallBowl?0:1));
        if(supply==Supply::SmallBowl){
            // The change concerns water volume only; existing solid food
            // handling must not inherit the liquid slot limit.
            assert(inspectGatherTool(stock,MaterialKind::PlantFood).artifactId==500);
        }

        GridPos access{};
        const auto findWater=[&](const ResourceNode& node){
            return node.material==MaterialKind::Water &&node.quantity>0
                &&resolveCivilizationResourceAccessGridPosition(start.world,node.id,access);
        };
        const auto river=std::find_if(start.world.resourceNodes.begin(),
            start.world.resourceNodes.end(),findWater);
        assert(river!=start.world.resourceNodes.end());
        const auto nodeId=river->id;
        const int initial=river->quantity;
        auto& route=start.runtime.at(id);
        route.pos=access;
        auto& pending=route.pendingContext;
        pending.kind=ContextActionKind::Civilization;
        pending.token=start.nextContextActionToken++;
        pending.issuedMinute=start.world.minute;
        pending.civilization.intent=CivilizationIntent::Gather;
        pending.civilization.material=MaterialKind::Water;
        pending.civilization.resourceNode=nodeId;
        pending.civilization.quantity=1;
        pending.hasSpatialTarget=true;
        pending.targetPos=access;

        std::string error;
        std::vector<std::uint8_t> save;
        SimulationStateSnapshot decoded;
        assert(encodeSimulationSnapshot(start,save,&error));
        assert(decodeSimulationSnapshot(save,decoded,&error));
        Simulation resumed(1);
        assert(running.restoreSnapshot(start,&error));
        assert(resumed.restoreSnapshot(decoded,&error));
        running.step();
        resumed.step();
        const auto& actual=running.world().characters.front().civilization;
        const auto* remaining=findCivilizationResource(running.world(),nodeId);
        const int transferred=supply==Supply::SmallBowl ? 0 : 1;
        assert(remaining && initial-remaining->quantity==transferred);
        assert(rawWaterUnitCount(actual.inventory)==transferred);
        assert(actual.inventory.artifacts.size()==1);
        assert(actual.inventory.artifacts.front().id==500);
        assert(actual.inventory.artifacts.front().durability==stock.artifacts.front().durability);
        assert(actual.inventory.artifacts.front().uses==(whole?1:0));
        assert(actual.invention.ledger.size()==(whole?1:0));
        if(whole){
            const auto& receipt=actual.invention.ledger.front();
            assert(receipt.artifact==500 && receipt.kind==ArtifactEventKind::Used
                && receipt.effect==1.0);
        }
        assert(binary(running)==binary(resumed));
    }
}
static void requirePaidRetryAcquisitionTime() {
    SimulationRuleset rules=DefaultSimulationRuleset;
    rules.needs.hungerPerMinute=rules.needs.thirstPerMinute=rules.needs.sleepPerMinute=0;
    rules.needs.bladderPerMinute=rules.needs.hygienePerMinute=0;
    Simulation original(18,0,CurrentWorldGenerationVersion,rules);
    original.setupNewGame();
    auto setup=original.captureSnapshot();
    const auto actorId=setup.world.characters.front().id;
    assert(actorId==1 &&setup.world.minute==480);
    auto& firstActor=setup.world.characters.front();
    firstActor.civilization.inventory=Inventory{};
    raw(firstActor,MaterialKind::Stone,2);
    firstActor.needs={.02,.02,.02,.02,.02};
    firstActor.personality.curiosity=.95;
    firstActor.civilization.craftingSkill=.9;
    const auto hypothesis=proposeArtifact(firstActor);
    assert(hypothesis &&artifactRawCost(hypothesis->design)==1);
    const auto design=artifactDesignId(hypothesis->design);
    auto& initial=setup.runtime.at(actorId);
    initial.plan.clear();initial.actionIndex=0;initial.goal=Goal::Idle;
    initial.pendingContext.clear();initial.gatherProspect={};

    Simulation replay(1,0,CurrentWorldGenerationVersion,rules);
    std::string error;
    const auto prototype=[&](SimulationStateSnapshot state){
        auto& runtime=state.runtime.at(actorId);
        runtime.plan.clear();runtime.actionIndex=0;runtime.goal=Goal::Idle;
        runtime.pendingContext.clear();runtime.gatherProspect={};
        auto& pending=runtime.pendingContext;
        pending.token=state.nextContextActionToken++;
        pending.kind=ContextActionKind::Civilization;pending.issuedMinute=state.world.minute;
        pending.civilization.intent=CivilizationIntent::Experiment;
        pending.civilization.experiment=ExperimentKind::ComposeMaterials;
        pending.civilization.resourceNode=design;
        pending.civilization.material=MaterialKind::Stone;
        pending.civilization.quantity=static_cast<int>(std::ceil(measureArtifact(hypothesis->design).work));
        const int duration=contextActionDurationTicks(pending);
        const auto& actor=state.world.characters.front();
        const int stones=actor.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Stone);
        const std::size_t oldEvents=actor.civilization.invention.ledger.size();
        const std::size_t oldArtifacts=actor.civilization.inventory.artifacts.size();
        assert(original.restoreSnapshot(state,&error));
        SimulationStateSnapshot decoded;
        assert(decodeSimulationSnapshot(binary(original),decoded,&error));
        assert(replay.restoreSnapshot(decoded,&error));
        for(int tick=0;tick<=duration;++tick){
            original.step();replay.step();assert(binary(original)==binary(replay));
            if(tick<duration){
                const auto& unpaid=original.world().characters.front().civilization;
                assert(unpaid.invention.ledger.size()==oldEvents);
                assert(unpaid.inventory.artifacts.size()==oldArtifacts);
                assert(unpaid.inventory.count(ItemKind::RawMaterial,MaterialKind::Stone)==stones);
            }
        }
        const auto& evidence=original.world().characters.front().civilization;
        assert(evidence.invention.ledger.size()==oldEvents+1);
        assert(evidence.invention.ledger.back().design==design);
        assert(evidence.invention.ledger.back().rawUnits==1);
        assert(evidence.invention.ledger.back().minute==state.world.minute+duration);
        assert(evidence.inventory.count(ItemKind::RawMaterial,MaterialKind::Stone)==stones-1);
    };

    // A paid attempt may leave a real hypothesis, not a reproducible recipe.
    prototype(setup);
    const auto failed=original.captureSnapshot();
    const auto& failure=failed.world.characters.front().civilization;
    const auto& failedTrial=failure.invention.ledger.front();
    assert(failedTrial.kind==ArtifactEventKind::Failed &&failedTrial.artifact==0);
    assert(failure.inventory.artifacts.empty() &&failure.invention.techniques.size()==1);
    assert(!failure.invention.techniques.front().reproducible());
    assert(failure.invention.techniques.front().trials==1);

    auto retry=failed;retry.world.minute=540; // Controlled interval; no offline work.
    prototype(retry);
    auto subsequent=original.captureSnapshot();
    auto& productive=subsequent.world.characters.front();
    auto& inventory=productive.civilization.inventory;
    const auto& after=productive.civilization.invention;
    assert(inventory.artifacts.size()==1 &&after.techniques.size()==1);
    assert(after.techniques.front().trials==2 &&after.techniques.front().successes==1);
    assert(after.techniques.front().reproducible());
    assert(after.ledger.front().minute==failedTrial.minute &&after.ledger.front().artifact==0);
    const auto initialSuccess=after.ledger.back().minute;
    assert(after.ledger.back().kind==ArtifactEventKind::Created);
    assert(inventory.artifacts.front().createdMinute==initialSuccess);
    std::cout<<"A-03 paid failure="<<failedTrial.minute<<" physical success="<<initialSuccess
             <<" reproducible learned="<<after.techniques.front().learnedMinute<<std::endl;
    assert(after.techniques.front().learnedMinute==initialSuccess);

    // Wear the actual Point using the same extraction and wear functions as
    // Core completion. A fresh identical tool is not a valid improvement.
    ResourceNode clay;clay.material=MaterialKind::Clay;clay.quantity=100;
    clay.maxQuantity=100;
    const auto firstArtifact=inventory.artifacts.front().id;
    int worn=0;
    while(inventory.artifacts.front().durability>.02){
        const int gathered=clay.harvest(1,inventory);
        assert(gathered==1);
        GatherToolUseProfile used;
        assert(consumeGatherToolUse(inventory,MaterialKind::Clay,&used));
        assert(used.artifactId==firstArtifact);
        ++subsequent.world.minute;
        rememberArtifactUse(productive,used.artifactId,subsequent.world.minute,gathered,used.broken);
        ++worn;
    }
    assert(worn>0 &&after.ledger.back().kind==ArtifactEventKind::Broken);
    // Compare known-design reuse, not a newly hypothesized shape using Clay
    // collected by the actual wear setup.
    ResourceNode stone;stone.material=MaterialKind::Stone;stone.quantity=1;stone.maxQuantity=1;
    assert(stone.harvest(1,inventory)==1 &&stone.quantity==0);
    productive.personality.curiosity=.5;
    subsequent.world.minute+=60;
    const auto reuse=proposeArtifact(productive);
    assert(reuse &&artifactDesignId(reuse->design)==design);
    prototype(subsequent);
    const auto& current=original.world().characters.front().civilization;
    const auto& technique=current.invention.techniques.front();
    assert(current.inventory.artifacts.size()==2 &&current.invention.techniques.size()==1);
    assert(current.invention.ledger.back().kind==ArtifactEventKind::Created);
    assert(technique.trials==3 &&technique.successes==2 &&technique.reproducible());
    assert(technique.learnedMinute==initialSuccess);
    std::cout<<"A-03 repeat paid reproduction="<<current.invention.ledger.back().minute
             <<" first learned preserved="<<technique.learnedMinute<<" replay=equal\n";
}
// S10: autonomous artifact proposal accounting must not wrap when separate
// real stacks of one material add up past int max.
static void requireLargeRawStockSummation() {
    Character inventor=worker();
    ArtifactTechnique known;
    known.design=ArtifactDesign{{{MaterialKind::Flint,ArtifactShape::Edge,
        ArtifactJoint::Integral,1}}};
    known.origin=inventor.id;known.source=inventor.id;
    known.provenance=ArtifactKnowledgeSource::Experiment;
    known.learnedMinute=0;known.trials=1;known.successes=1;
    assert(known.reproducible());
    inventor.civilization.invention.techniques.push_back(known);

    // Positive control: a small ordinary Flint stock proposes the reproducible
    // cutting design.
    raw(inventor,MaterialKind::Flint,1);
    const auto small=proposeArtifact(inventor);
    assert(small &&small->design.parts.front().material==MaterialKind::Flint
        &&measureArtifact(small->design).cutting>0.0);

    // Two real, non-mergeable stacks (different quality) whose exact total is
    // 2,400,000,000 units: above int max yet far above every design cost.
    Inventory large;
    large.add({ItemKind::RawMaterial,MaterialKind::Flint,1200000000,0.30,1.0});
    large.add({ItemKind::RawMaterial,MaterialKind::Flint,1200000000,0.90,1.0});
    assert(large.stacks().size()==2);
    std::int64_t wideTotal=0;
    for(const auto& stack:large.stacks())wideTotal+=stack.quantity;
    assert(wideTotal==2400000000LL);
    inventor.civilization.inventory=std::move(large);
    const auto abundant=proposeArtifact(inventor);
    assert(abundant &&abundant->design.parts.size()==small->design.parts.size());
    assert(abundant->design.parts.front().material==MaterialKind::Flint
        &&abundant->design.parts.front().shape==small->design.parts.front().shape
        &&abundant->design.parts.front().size==small->design.parts.front().size
        &&abundant->score==small->score);
    std::cout<<"PASS S10: overflowing raw material stack totals keep abundant artifact proposals\n";
}
int main() {
    requireUsableCarryDiscovery();
    requireWaterUseEvidenceHasLiquidCapacity();
    requirePaidRetryAcquisitionTime();
    requireLargeRawStockSummation();
    const ArtifactDesign flint{{{MaterialKind::Flint,ArtifactShape::Edge,ArtifactJoint::Integral,1},
        {MaterialKind::Wood,ArtifactShape::Rod,ArtifactJoint::Bound,2},
        {MaterialKind::Fiber,ArtifactShape::Cord,ArtifactJoint::Bound,1}}};
    auto bone=flint;bone.parts.front().material=MaterialKind::Bone;
    assert(validArtifactDesign(flint));assert(artifactDesignId(flint)!=artifactDesignId(bone));
    assert(measureArtifact(flint).cutting>measureArtifact(bone).cutting);
    auto loose=flint;loose.parts.pop_back();assert(measureArtifact(loose).cutting<measureArtifact(flint).cutting);
    const ArtifactDesign bowl{{{MaterialKind::Clay,ArtifactShape::Bowl,ArtifactJoint::Integral,2}}};
    auto porous=bowl;porous.parts.front().material=MaterialKind::Charcoal;
    assert(measureArtifact(bowl).carrying>=1);assert(measureArtifact(porous).carrying==0);
    const ArtifactDesign plate{{{MaterialKind::Stone,ArtifactShape::Plate,ArtifactJoint::Integral,1}}};
    assert(measureArtifact(plate).heating>0.8);
    auto invalid=flint;invalid.parts[0].size=0;assert(!validArtifactDesign(invalid));
    invalid=flint;invalid.parts[0].material=MaterialKind::Water;assert(!validArtifactDesign(invalid));
    std::cout<<"PASS M8-01: typed material/geometry/joint/reach/container/thermal constraints\n";

    Character inventor=worker();raw(inventor,MaterialKind::Flint,40);raw(inventor,MaterialKind::Wood,40);
    raw(inventor,MaterialKind::Fiber,40);raw(inventor,MaterialKind::Clay,40);
    assert(proposeArtifact(inventor));auto urgent=inventor;urgent.needs.thirst=0.9;
    assert(!proposeArtifact(urgent));
    World w(42);w.minute=480;w.characters={inventor,worker(2)};w.characters[1].personality.curiosity=0;
    const auto before=w.characters[0].civilization.inventory.stacks();
    assert(!executeArtifactTrial(w,w.characters[0],1).attempted);
    assert(w.characters[0].civilization.inventory.stacks().size()==before.size());
    int successes=0,failures=0,paid=0;std::set<std::uint64_t> designs;
    for(int attempt=0;attempt<20;++attempt){
        auto& c=w.characters[0];const auto proposal=proposeArtifact(c);if(!proposal)break;
        const auto id=artifactDesignId(proposal->design);designs.insert(id);
        int beforeRaw=0;for(const auto& s:c.civilization.inventory.stacks())beforeRaw+=s.quantity;
        for(const auto& owned:c.civilization.inventory.artifacts)
            assert(artifactDesignId(owned.design)!=id); // A fresh identical tool is not an improvement.
        const auto r=executeArtifactTrial(w,c,id);assert(r.attempted);
        int afterRaw=0;for(const auto& s:c.civilization.inventory.stacks())afterRaw+=s.quantity;
        assert(beforeRaw-afterRaw==artifactRawCost(proposal->design));paid+=beforeRaw-afterRaw;
        successes+=r.success;failures+=!r.success;
        assert(c.civilization.knowledge.all().empty());
        assert(w.characters[1].civilization.invention.techniques.empty());
        w.minute+=60;
    }
    assert(successes>0&&failures>0&&paid>0&&designs.size()>1);
    bool injured=false;
    for(std::uint64_t seed=1;seed<=128&&!injured;++seed){
        World risk(seed);risk.minute=480;auto experimenter=worker(9);
        raw(experimenter,MaterialKind::Flint,2);
        risk.characters={experimenter};const auto hypothesis=proposeArtifact(risk.characters.front());assert(hypothesis);
        const auto trial=executeArtifactTrial(risk,risk.characters.front(),artifactDesignId(hypothesis->design));
        if(risk.characters.front().health.injurySeverity>0){
            assert(trial.attempted&&!trial.success);injured=true;
        }
    }
    assert(injured);

    assert(validArtifactWorld(w));
    std::cout<<"PASS M8-03/04: distinct structural trials, measured success/failure, raw loss, private learning\n";

    Character user=worker(3);user.civilization.inventory.artifacts.push_back(artifact(flint,user.id));
    auto& inv=user.civilization.inventory;
    const auto use=inspectGatherTool(inv,MaterialKind::Fiber);assert(use.artifactId==123);
    assert(!residentAIToolOutputNeeded(user,TechniqueId::ChippedStoneTool));
    const int boosted=gatheringQuantityWithTool(inv,MaterialKind::Fiber,3);assert(boosted>3);
    raw(user,MaterialKind::Fiber,12);const double pristine=inv.artifacts.front().durability;
    while(inv.artifacts.front().durability>0.02){
        GatherToolUseProfile used;assert(consumeGatherToolUse(inv,MaterialKind::Fiber,&used));
        rememberArtifactUse(user,used.artifactId,480,boosted,used.broken);
    }
    assert(!inspectGatherTool(inv,MaterialKind::Fiber).available);
    const int fiber=inv.count(ItemKind::RawMaterial,MaterialKind::Fiber);
    assert(repairArtifact(user,123,481));assert(inv.count(ItemKind::RawMaterial,MaterialKind::Fiber)==fiber-1);
    assert(inv.artifacts.front().durability>0&&inv.artifacts.front().durability<pristine);
    assert(inspectGatherTool(inv,MaterialKind::Fiber).available);
    assert(!repairArtifact(user,999,482));
    Character carrier=worker(4);carrier.civilization.inventory.artifacts.push_back(artifact(bowl,4));
    raw(carrier,MaterialKind::Water,1);assert(portableWaterCount(carrier.civilization.inventory)==1);
    assert(!residentAIToolOutputNeeded(carrier,TechniqueId::SimpleContainer));
    assert(consumePortableWater(carrier.civilization.inventory));assert(rawWaterUnitCount(carrier.civilization.inventory)==0);
    assert(simpleContainerCount(carrier.civilization.inventory)==1);
    carrier.civilization.inventory.artifacts.push_back(artifact(plate,4,124));
    raw(carrier,MaterialKind::Water,1);assert(!heatWaterWithArtifact(carrier,124,480));
    carrier.civilization.knowledge.learn(TechniqueId::FireMaking,KnowledgeLevel::Reproducible,1);
    assert(!heatWaterWithArtifact(carrier,124,480));raw(carrier,MaterialKind::Wood,1);
    assert(heatWaterWithArtifact(carrier,124,480));
    assert(carrier.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Wood)==0);
    assert(rawWaterUnitCount(carrier.civilization.inventory)==1);
    assert(carrier.civilization.inventory.artifacts.back().uses==1);
    assert(carrier.civilization.invention.ledger.back().rawUnits==1);
    // The tool-use record must describe the gain that actually fit within
    // the quality cap. Inputs and wear remain those of a real use.
    for(const double initialQuality:{0.20,0.90}){
        auto sample=worker(41);
        auto& supplies=sample.civilization.inventory;
        supplies.artifacts.push_back(artifact(bowl,sample.id,500));
        supplies.artifacts.push_back(artifact(plate,sample.id,501));
        supplies.add({ItemKind::RawMaterial,MaterialKind::Water,1,initialQuality,1.0});
        raw(sample,MaterialKind::Wood,1);
        sample.civilization.knowledge.learn(
            TechniqueId::FireMaking,KnowledgeLevel::Reproducible,1);
        const double durabilityBefore=supplies.artifacts.back().durability;
        const double nominalGain=0.5*measureArtifact(plate).heating;
        assert(heatWaterWithArtifact(sample,501,500));
        assert(rawWaterUnitCount(supplies)==1 &&portableWaterCount(supplies)==1);
        assert(supplies.count(ItemKind::RawMaterial,MaterialKind::Wood)==0);
        assert(supplies.artifacts.back().uses==1);
        assert(std::abs(supplies.artifacts.back().durability-(durabilityBefore-0.025))<1e-12);
        const auto water=std::find_if(supplies.stacks().begin(),supplies.stacks().end(),
            [](const ItemStack& item){return item.material==MaterialKind::Water;});
        assert(water!=supplies.stacks().end());
        assert(std::abs(water->quality-std::min(1.0,initialQuality+nominalGain))<1e-12);
        const auto& applied=sample.civilization.invention.ledger.back();
        assert(applied.kind==ArtifactEventKind::Used &&applied.artifact==501);
        assert(applied.rawUnits==1 &&applied.work==7);
        assert(std::isfinite(applied.effect) &&applied.effect>0.0);
        assert(std::abs(applied.effect-(water->quality-initialQuality))<1e-12);
        if(initialQuality==0.90){
            assert(water->quality==1.0 &&applied.effect<nominalGain);
            raw(sample,MaterialKind::Wood,1);
            assert(!heatWaterWithArtifact(sample,501,501));
            assert(supplies.count(ItemKind::RawMaterial,MaterialKind::Wood)==1);
            assert(supplies.artifacts.back().uses==1);
            assert(sample.civilization.invention.ledger.size()==1);
        }
    }
    std::cout<<"PASS M8-05: physical gather boost/wear/break/repair and fuel-bounded heating, vessel reuse\n";

    auto teacher=worker(5),learner=worker(6),rejecter=worker(7);
    teacher.civilization.inventory.artifacts.push_back(artifact(flint,teacher.id));
    teacher.civilization.inventory.artifacts.front().uses=3;
    auto* t=rememberArtifactDesign(teacher,flint,480,5,5,ArtifactKnowledgeSource::Experiment);
    t->trials=1;t->successes=1;t->uses=3;t->confidence=0.7;
    // R3: an age-eligible learner still needs an explicit physical artifact
    // in the observation path; a teacher's private knowledge is insufficient.
    auto youngLearner=worker(8);
    youngLearner.lifeStage=lifeStageForAgeYears(4);
    const auto heldArtifact=teacher.civilization.inventory.artifacts.front().id;
    assert(!demonstrateArtifact(teacher,youngLearner,480,0.9,heldArtifact));
    assert(youngLearner.civilization.invention.ledger.empty());
    youngLearner.lifeStage=lifeStageForAgeYears(5);
    auto emptyHandedTeacher=teacher;
    emptyHandedTeacher.civilization.inventory.artifacts.clear();
    assert(!demonstrateArtifact(emptyHandedTeacher,youngLearner,480,0.9,heldArtifact));
    assert(youngLearner.civilization.invention.techniques.empty());
    assert(youngLearner.civilization.invention.ledger.empty());
    assert(demonstrateArtifact(teacher,youngLearner,480,0.9,heldArtifact));
    const auto& observed=youngLearner.civilization.invention.ledger.back();
    assert(observed.kind==ArtifactEventKind::Taught &&observed.artifact==heldArtifact
        &&observed.other==teacher.id &&observed.design==artifactDesignId(flint));
    assert(!youngLearner.civilization.invention.techniques.front().reproducible());

    assert(!demonstrateArtifact(teacher,rejecter,480,0.1));assert(rejecter.civilization.invention.techniques.empty());
    assert(demonstrateArtifact(teacher,learner,480,0.9));
    assert(!learner.civilization.invention.techniques.front().reproducible());
    assert(!demonstrateArtifact(teacher,learner,480,0.9));
    assert(demonstrateArtifact(teacher,learner,540,0.9));
    assert(learner.civilization.invention.techniques.front().reproducible());
    assert(!recordArtifactTechnique(teacher,artifactDesignId(flint),540));
    teacher.civilization.inventory.add({ItemKind::RecordTablet,MaterialKind::Clay,1,0.6,1});
    assert(recordArtifactTechnique(teacher,artifactDesignId(flint),540));
    assert(!transferArtifactRecord(teacher,rejecter,artifactDesignId(flint),{0,0},{10,0}));
    assert(transferArtifactRecord(teacher,rejecter,artifactDesignId(flint),{0,0},{1,0}));
    assert(teacher.civilization.inventory.artifactRecords.empty());
    assert(readArtifactRecord(rejecter,600));assert(!readArtifactRecord(rejecter,600));
    assert(readArtifactRecord(rejecter,660));assert(rejecter.civilization.invention.techniques.front().reproducible());
    std::cout<<"PASS M8-06: personal two-meeting learning, rejection, paid durable record and local handover\n";

    World history(7);history.minute=700;history.characters={teacher,learner,rejecter};
    auto cultures=observeArtifactCultures(history);assert(cultures.size()==1&&cultures[0].livingKnowers==3);
    for(auto& c:history.characters)c.alive=false;
    cultures=observeArtifactCultures(history);assert(cultures[0].livingKnowers==0&&cultures[0].historicalKnowers==3);
    assert(artifactDesignLost(history,artifactDesignId(flint)));
    history.characters[1].alive=true;
    assert(!artifactDesignLost(history,artifactDesignId(flint)));
    World unread(8);unread.minute=700;unread.characters={worker(5),worker(6)};
    unread.characters.back().civilization.inventory.artifactRecords.push_back({flint,5,600});
    const auto unreadCulture=observeArtifactCultures(unread);
    assert(unreadCulture.size()==1&&unreadCulture.front().design==artifactDesignId(flint)
        &&unreadCulture.front().records==1&&unreadCulture.front().livingKnowers==0);
    SocialKnowledgeBook recordOnly;
    assert(!registerSocietyApprenticeshipIfQualified(recordOnly,teacher,rejecter,700,8));
    std::cout<<"PASS M8-07: culture follows retained personal knowledge/actual use, death causes loss\n";
    std::set<std::uint64_t> paths;int failedTrials=0,rediscoveries=0;
    for(std::uint64_t seed=1;seed<=8;++seed){
        World branch(seed);branch.minute=800;
        auto fresh=worker(11);raw(fresh,MaterialKind::Flint,20);raw(fresh,MaterialKind::Wood,20);
        raw(fresh,MaterialKind::Fiber,20);
        // All branches start with identical raw inventory and no personal
        // method. Only deterministic experimental outcome varies with seed.
        const auto hypothesis=proposeArtifact(fresh);assert(hypothesis);
        auto former=worker(12);former.alive=false;
        auto* lost=rememberArtifactDesign(former,hypothesis->design,480,12,12,ArtifactKnowledgeSource::Experiment);
        lost->trials=1;lost->successes=1;
        branch.characters={fresh,former};
        for(int attempt=0;attempt<6;++attempt){
            const auto next=proposeArtifact(branch.characters.front());if(!next)break;
            const auto id=artifactDesignId(next->design);paths.insert(id);
            const bool previouslyLost=artifactDesignLost(branch,id);
            const auto r=executeArtifactTrial(branch,branch.characters.front(),id);
            assert(r.attempted);
            if(r.success){
                assert(branch.characters.front().civilization.invention.ledger.back().kind
                    ==(previouslyLost?ArtifactEventKind::Rediscovered:ArtifactEventKind::Created));
                rediscoveries+=previouslyLost;
            }else ++failedTrials;
            branch.minute+=60;
        }
    }
    assert(rediscoveries>0&&failedTrials>0&&paths.size()>1);
    std::cout<<"PASS M8-08: eight same-inventory seeds diverge on actual loss/retry/re-discovery, no era timer\n";


    Simulation sim(874213954);sim.setupNewGame();auto& c=sim.world().characters.front();
    c.civilization.inventory.artifacts.push_back(artifact(flint,c.id));
    c.civilization.inventory.artifactRecords.push_back({flint,c.id,480});
    auto* known=rememberArtifactDesign(c,flint,480,c.id,c.id,ArtifactKnowledgeSource::Experiment);
    known->trials=1;known->successes=1;
    const auto bytes=binary(sim);SimulationStateSnapshot decoded;std::string error;
    assert(decodeSimulationSnapshot(bytes,decoded,&error));Simulation replay(1);
    assert(replay.restoreSnapshot(decoded,&error));assert(binary(replay)==bytes);
    const auto beforeObservation=binary(replay);
    WebClientBridge bridge;assert(bridge.restoreSnapshotBase64(causalFixtureBase64(bytes)));
    const auto bridgeBefore=bridge.saveSnapshotBase64();
    assert(bridge.residentsJson().find("\"designId\":\""+std::to_string(artifactDesignId(flint))+"\"")!=std::string::npos);
    assert(bridge.civilizationWorldJson().find("inventionCultures")!=std::string::npos);
    assert(bridge.saveSnapshotBase64()==bridgeBefore);
    assert(binary(replay)==beforeObservation);
    auto forged=decoded;forged.world.characters.front().civilization.inventory.artifacts.front().durability=2;
    assert(!replay.restoreSnapshot(forged,&error));std::vector<std::uint8_t> out;
    assert(!encodeSimulationSnapshot(forged,out,&error));assert(binary(replay)==beforeObservation);
    auto duplicate=decoded;
    duplicate.world.characters.back().civilization.inventory.artifacts.push_back(duplicate.world.characters.front().civilization.inventory.artifacts.front());
    assert(!replay.restoreSnapshot(duplicate,&error));
    auto truncated=bytes;truncated.pop_back();assert(!decodeSimulationSnapshot(truncated,forged,&error));
    auto length=bytes;length[length.size()-12]=255;length[length.size()-11]=255;
    assert(!decodeSimulationSnapshot(length,forged,&error));
    Simulation legacy(7);legacy.setupNewGame();const auto old=binary(legacy);
    assert(decodeSimulationSnapshot(old,decoded,&error));assert(!hasArtifactState(decoded.world));
    assert(replay.restoreSnapshot(decoded,&error));assert(binary(replay)==old);
    for(auto technique:{TechniqueId::SharpFlake,TechniqueId::DiggingStick,TechniqueId::SimpleContainer}){
        Character classic=worker();classic.civilization.knowledge.learn(technique,KnowledgeLevel::Reproducible,1);
        const auto recipe=techniqueRecipe(technique);
        for(const auto& input:recipe.inputs)classic.civilization.inventory.add({input.kind,input.material,input.quantity,0.6,1});
        const auto adapter=inspectTechniqueCapability(technique,classic.civilization.inventory,classic.civilization.knowledge);
        assert(adapter.inputsAvailable&&adapter.knowledgeQualified);
        assert(reproduceTechnique(classic.id,technique,classic.civilization.inventory,classic.civilization.knowledge).success);
    }
    auto cognitive=worker(77);
    for(auto material:{MaterialKind::Flint,MaterialKind::Wood,MaterialKind::Fiber,MaterialKind::Clay})raw(cognitive,material,12);
    for(const auto& technology:TechnologyRegistry){
        if(technology.legacyTechnique==TechniqueId::None)continue;
        cognitive.civilization.knowledge.learn(technology.legacyTechnique,KnowledgeLevel::Reproducible,1);
        const auto recipe=techniqueRecipe(technology.legacyTechnique);
        if(recipe.producesItem)cognitive.civilization.inventory.add({recipe.outputKind,recipe.outputMaterial,12,0.5,1});
    }
    AcceptedCognitiveDecision thought;thought.actor=cognitive.id;thought.minute=w.minute;
    thought.intent=CognitiveIntentKind::CraftUsefulTools;thought.priority=0.9;thought.contextFingerprint=991;
    const auto selected=chooseResidentAIExistingCivilizationAffordance(w,cognitive,{0,0},thought);
    assert(selected&&selected->intent==CivilizationIntent::Experiment
        &&selected->experiment==ExperimentKind::ComposeMaterials);
    std::cout<<"PASS same resident cognition can select a novel measured tool trial without a parallel planner\n";
    std::cout<<"PASS M8-02/08: legacy craft adapter, exact unique artifact/knowledge save, old v8 byte equality, hostile tail rejection\n";
}
