#include <algorithm>
#include <cassert>
#include <cstdint>
#include <iostream>
#include <vector>
#include "lifelens/ArtifactInvention.h"
#include "lifelens/ArtifactSnapshotCodec.h"
#include "lifelens/Simulation.h"
#include "lifelens/CivilizationKnowledgeTransmission.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/ToolEffectiveness.h"
using namespace lifelens;

static std::uint64_t craft(World& world, Character& actor, std::uint64_t expected=0)
{
    for(int n=0;n<10;++n){
        const auto proposal=proposeArtifact(actor);
        assert(proposal);
        const auto design=artifactDesignId(proposal->design);
        assert(!expected ||design==expected);
        const int before=actor.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Flint);
        const auto trial=executeArtifactTrial(world,actor,design);
        assert(trial.attempted);
        assert(actor.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Flint)
            ==before-artifactRawCost(proposal->design));
        world.minute+=60;
        if(trial.success){
            const auto& a=actor.civilization.inventory.artifacts.back();
            assert(a.creator==actor.id &&a.id &&artifactDesignId(a.design)==design);
            std::cout<<"craft actor="<<actor.id<<" design="<<design<<" artifact="<<a.id
                <<" paid_trials="<<n+1<<" recipe_units="<<artifactRawCost(a.design)<<"\n";
            return a.id;
        }
    }
    assert(false&&"No physical artifact in bounded sequence");
    return 0;
}

static void use(World& world,Character& actor,std::uint64_t artifact)
{
    auto& inv=actor.civilization.inventory;
    assert(inv.artifacts.size()==1 &&inv.artifacts.front().id==artifact);
    for(auto& node:world.resourceNodes){
        if(node.quantity<5 ||(node.material!=MaterialKind::Fiber &&node.material!=MaterialKind::Wood
           &&node.material!=MaterialKind::Clay)) continue;
        const auto tool=inspectGatherTool(inv,node.material);
        if(!tool.available ||tool.artifactId!=artifact) continue;
        GridPos position{};
        if(!resolveCivilizationResourceAccessGridPosition(world,node.id,position)) continue;
        CivilizationUtilityDecision decision;
        decision.intent=CivilizationIntent::Gather;
        decision.material=node.material;
        decision.resourceNode=node.id;
        const int beforeStock=node.quantity;
        const int beforeInventory=inv.count(ItemKind::RawMaterial,decision.material);
        const double beforeDurability=inv.artifacts.front().durability;
        decision.quantity=gatheringQuantityWithTool(inv,node.material,5);
        const auto result=executeCivilizationDecisionAtPosition(world,actor,decision,position);
        if(!result.executed ||!result.success ||result.event.quantity<=0) continue;
        assert(result.event.type==CivilizationEventType::Gathered);
        assert(inv.count(ItemKind::RawMaterial,decision.material)-beforeInventory==result.event.quantity);
        assert(beforeStock-node.quantity==result.event.quantity);
        GatherToolUseProfile consumed;
        assert(consumeGatherToolUse(inv,decision.material,&consumed));
        assert(consumed.artifactId==artifact &&inv.artifacts.front().durability<beforeDurability);
        rememberArtifactUse(actor,artifact,world.minute,result.event.quantity,consumed.broken);
        const auto& e=actor.civilization.invention.ledger.back();
        assert(e.kind==ArtifactEventKind::Used &&e.artifact==artifact &&e.effect==result.event.quantity);
        std::cout<<"use actor="<<actor.id<<" artifact="<<artifact<<" source="<<node.id
            <<" material="<<materialName(decision.material)<<" moved="<<result.event.quantity
            <<" stock="<<beforeStock<<"->"<<node.quantity<<" durability="<<beforeDurability<<"->"
            <<inv.artifacts.front().durability<<"\n";
        world.minute+=60;
        return;
    }
    assert(false&&"No physical source matching artifact capability");
}

static void teach(SimulationStateSnapshot& stage,CharacterId teacher,CharacterId learner,
                  std::uint64_t held,bool trust)
{
    const int interval=KnowledgeTeachingDecisionIntervalMinutes;
    stage.world.minute=(stage.world.minute/interval+1)*interval-1;
    for(auto& [id,runtime]:stage.runtime){
        runtime.goal=Goal::Idle;
        runtime.plan.clear();
        runtime.pendingContext.clear();
        runtime.penaltyUntilMinute=0;
        runtime.navigationRoute.clear();
        runtime.navigationRouteIndex=0;
        runtime.navigationHasTarget=false;
        runtime.navigationArrived=false;
        runtime.navigationRouteFailed=false;
        if(id!=teacher &&id!=learner)
            runtime.plan.push_back({ActionType::Idle,0,120});
    }
    stage.runtime[teacher].pos={0,0};
    stage.runtime[learner].pos={1,0};
    Simulation sim(1);
    std::string error;
    const bool loaded=sim.restoreSnapshot(stage,&error);
    if(!loaded) std::cerr<<error<<"\n";
    assert(loaded);
    auto& relationship=sim.relationships().getOrCreate(learner,teacher);
    relationship.trust=relationship.respect=relationship.familiarity=relationship.comfort=trust?1.0:0.0;
    sim.step();
    const auto pending=sim.observePendingContextAction(teacher);
    assert(pending.active &&pending.kind==ContextActionKind::KnowledgeTeaching
        &&pending.targetResident==learner);
    std::vector<CoreContextOutcomeEvent> evidence;
    sim.onCoreContextOutcome([&](const CoreContextOutcomeEvent& event){evidence.push_back(event);});
    sim.setExternalPhysicalExecution(true);
    const int issued=sim.world().minute;
    assert(!sim.completeExternalContextAction(teacher,pending.token,{0,0}));
    assert(evidence.empty());
    for(int elapsed=0;elapsed<6;++elapsed) sim.step();
    assert(sim.world().minute==issued+6);
    assert(!sim.completeExternalContextAction(teacher,pending.token,{10,0}));
    assert(evidence.empty());
    assert(sim.completeExternalContextAction(teacher,pending.token,{0,0})==trust);
    assert(evidence.size()==1 &&evidence.front().actor==teacher
        &&evidence.front().target==learner &&evidence.front().token==pending.token);
    assert(evidence.front().code==(trust?CoreContextOutcomeCode::TeachingAdvanced:
        CoreContextOutcomeCode::TeachingRejected));
    stage=sim.captureSnapshot();
    const auto& ledger=std::find_if(stage.world.characters.begin(),stage.world.characters.end(),
        [&](const Character& c){return c.id==learner;})->civilization.invention.ledger;
    assert(!ledger.empty() &&ledger.back().artifact==held
        &&ledger.back().kind==(trust?ArtifactEventKind::Taught:ArtifactEventKind::Rejected));
}
int main(int argc,char** argv)
{
    const auto gen=static_cast<WorldGenerationVersion>(argc==2?std::stoi(argv[1]):4);
    assert(gen==2 ||gen==4);
    std::cout<<"seed=874213954 generation="<<gen<<" controlled_transmission=1\n";
    Simulation start(874213954,0,gen);
    start.setupNewGame();
    auto state=start.captureSnapshot();
    auto& w=state.world;
    assert(w.characters.size()==4);
    for(auto& c:w.characters){
        c.needs={0.05,0.05,0.05,0.05,0.05};
        c.personality.openness=0.95;
        c.personality.curiosity=0;
        c.civilization.craftingSkill=0.99;
        c.civilization.inventory=Inventory{};
        c.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Flint,25,0.6,1});
    }
    auto& founder=w.characters.front();
    founder.personality.curiosity=0.95;
    auto held=craft(w,founder);
    const auto design=artifactDesignId(founder.civilization.inventory.artifacts.front().design);
    use(w,founder,held);
    for(std::size_t i=1;i<w.characters.size();++i){
        const auto teacher=w.characters[i-1].id;
        const auto learner=w.characters[i].id;
        assert(!proposeArtifact(w.characters[i]));
        auto blocked=state;
        teach(blocked,teacher,learner,held,false);
        assert(!proposeArtifact(blocked.world.characters[i]));
        for(int encounter=0;encounter<2;++encounter){
            teach(state,teacher,learner,held,true);
            auto& learnedResident=w.characters[i];
            const auto& receipt=learnedResident.civilization.invention.ledger.back();
            assert(receipt.kind==ArtifactEventKind::Taught &&receipt.design==design
                &&receipt.artifact==held &&receipt.other==teacher);
            const auto* learned=learnedResident.civilization.invention.find(design);
            assert(learned &&learned->provenance==ArtifactKnowledgeSource::Demonstration
                &&learned->source==teacher &&learned->reproducible()==(encounter==1));
            std::cout<<"teach from="<<teacher<<" to="<<learner<<" artifact="<<held
                <<" minute="<<w.minute<<" observed_sessions="<<encounter+1<<"\n";
        }
        w.minute+=60; // Never execute a trial inside the artifact cooldown.
        held=craft(w,w.characters[i],design);
        use(w,w.characters[i],held);
    }
    assert(validArtifactWorld(w));
    std::vector<std::uint8_t> bytes;std::string error;
    assert(encodeSimulationSnapshot(state,bytes,&error));
    Simulation reloaded(1);
    SimulationStateSnapshot decoded;
    const bool restored=decodeSimulationSnapshot(bytes,decoded,&error)
        &&reloaded.restoreSnapshot(decoded,&error);
    if(!restored) std::cerr<<error<<"\n";
    assert(restored);
    std::vector<std::uint8_t> reencoded;
    assert(encodeSimulationSnapshot(reloaded.captureSnapshot(),reencoded,&error));
    assert(bytes==reencoded);
    std::cout<<"save bytes="<<bytes.size()<<" roundtrip_equal=1 final_minute="<<w.minute<<"\n";
}
