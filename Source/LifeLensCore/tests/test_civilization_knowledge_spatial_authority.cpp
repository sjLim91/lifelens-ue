#include <cstdint>
#include <iostream>
#include <string>

#include "lifelens/CivilizationKnowledgeTransmission.h"
#include "lifelens/Simulation.h"
#include "lifelens/CoreNavigation.h"
#include "lifelens/ResidentMind.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

#define CHECK(expr) do { \
    if(!(expr)) { \
        std::cerr << "CHECK failed: " #expr << " at line " << __LINE__ << '\n'; \
        return 1; \
    } \
} while(false)

static int testAmbientCraftWitness()
{
    constexpr int minute=480;
    constexpr TechniqueId technique=TechniqueId::SharpFlake;
    constexpr auto crafted=CivilizationEventType::Crafted;
    // Pick a seed with a positive existing witness roll. No receipt is inserted.
    WorldSeed seed=1;
    while(seed<64 && deterministicKnowledgeUnit(seed+7919ULL,
          civilizationTechniqueFactId(seed,1,technique,minute,crafted),1,2,minute/15)>=.48)
        ++seed;
    CHECK(seed<64);
    auto rules=DefaultSimulationRuleset;
    rules.needs.hungerPerMinute=rules.needs.thirstPerMinute=rules.needs.sleepPerMinute=0;
    rules.needs.bladderPerMinute=rules.needs.hygienePerMinute=0;
    Simulation setup(seed,0,CurrentWorldGenerationVersion,rules);
    setup.setupNewGame();
    auto checkpoint=setup.captureSnapshot();
    auto& maker=checkpoint.world.characters[0];
    auto& learner=checkpoint.world.characters[1];
    CHECK(maker.id==1 && learner.id==2 && checkpoint.world.minute==minute);
    maker.civilization.knowledge.learn(technique,KnowledgeLevel::Reproducible,.8);
    maker.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Flint,2,.55,1});
    maker.needs=learner.needs={.02,.02,.02,.02,.02};
    learner.personality.curiosity=learner.personality.sociability=.95;
    learner.civilization.inventory=Inventory{};

    auto& makerRuntime=checkpoint.runtime.at(maker.id);
    const GridPos craftPosition=makerRuntime.pos;
    auto& pending=makerRuntime.pendingContext;
    pending.clear();
    pending.token=checkpoint.nextContextActionToken++;
    pending.kind=ContextActionKind::Civilization;
    pending.issuedMinute=minute;
    pending.civilization.intent=CivilizationIntent::Craft;
    pending.civilization.technique=technique;
    pending.civilization.material=MaterialKind::Flint;

    GridPos midpoint{},edge{};
    bool found=false;
    for(const auto direction:{GridPos{1,0},GridPos{-1,0},GridPos{0,1},GridPos{0,-1}}){
        midpoint={craftPosition.x+direction.x,craftPosition.y+direction.y};
        edge={midpoint.x+direction.x,midpoint.y+direction.y};
        if(coreGroundTraversable(checkpoint.world,midpoint)
           && coreGroundTraversable(checkpoint.world,edge)
           && residentHasLineOfSight(checkpoint.world,edge,craftPosition)){
            found=true;
            break;
        }
    }
    CHECK(found);
    enum class View { SameCell, OpenAtEdge, BlockedAtEdge };
    for(const auto view:{View::SameCell,View::OpenAtEdge,View::BlockedAtEdge}){
        auto input=checkpoint;
        const auto observerPosition=view==View::SameCell ? craftPosition : edge;
        const bool sees=view!=View::BlockedAtEdge;
        input.runtime.at(learner.id).pos=observerPosition;
        if(!sees){
            ConstructedFacility shelter;
            shelter.id=771903; shelter.kind=FacilityKind::Shelter; shelter.pos=midpoint;
            shelter.active=true; shelter.state=FacilityState::Operational; shelter.durability=1;
            shelter.initiatedBy=shelter.lastWorkedBy=maker.id;
            shelter.startedMinute=shelter.completedMinute=0;
            const auto spec=facilityConstructionSpec(shelter.kind);
            shelter.requiredWork=shelter.constructionWork=spec.requiredWork;
            shelter.requirements=spec.requirements;
            for(auto& requirement:shelter.requirements) requirement.delivered=requirement.required;
            input.world.facilities.push_back(shelter);
        }
        CHECK(residentHasLineOfSight(input.world,observerPosition,craftPosition)==sees);
        const auto factId=civilizationTechniqueFactId(seed,maker.id,technique,minute,crafted);
        CHECK(!input.socialKnowledge.findReceipt(learner.id,factId));
        CHECK(!learner.civilization.knowledge.knowsAtLeast(technique,KnowledgeLevel::Observed));

        std::string error;
        std::vector<std::uint8_t> initial,beforeRestore,afterRestore;
        SimulationStateSnapshot decoded;
        CHECK(encodeSimulationSnapshot(input,initial,&error));
        CHECK(decodeSimulationSnapshot(initial,decoded,&error));
        Simulation sim(1,0,CurrentWorldGenerationVersion,rules);
        Simulation restored(1,0,CurrentWorldGenerationVersion,rules);
        CHECK(sim.restoreSnapshot(decoded,&error));
        CHECK(restored.restoreSnapshot(decoded,&error));
        sim.step();
        restored.step();
        CHECK(encodeSimulationSnapshot(sim.captureSnapshot(),beforeRestore,&error));
        CHECK(encodeSimulationSnapshot(restored.captureSnapshot(),afterRestore,&error));
        CHECK(beforeRestore==afterRestore);
        const auto& actualMaker=sim.world().characters[0];
        CHECK(actualMaker.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Flint)==0);
        CHECK(actualMaker.civilization.inventory.count(ItemKind::SharpFlake,MaterialKind::Flint)==1);
        CHECK(sim.socialKnowledge().findReceipt(maker.id,factId)!=nullptr);
        const auto* receipt=sim.socialKnowledge().findReceipt(learner.id,factId);
        CHECK((receipt!=nullptr)==sees);
        CHECK(!receipt || receipt->source==MemorySource::DirectWitness);
        CHECK(sim.world().characters[1].civilization.knowledge.knowsAtLeast(
              technique,KnowledgeLevel::Observed)==sees);
    }
    return 0;
}

int main()
{
    CHECK(testAmbientCraftWitness()==0);
    constexpr std::uint64_t seed=626262;
    Simulation sim(seed);
    sim.setupNewGame();
    sim.setExternalPhysicalExecution(true);

    CHECK(sim.world().characters.size()>=2);
    Character& teacher=sim.world().characters[0];
    Character& learner=sim.world().characters[1];
    for(std::size_t i=2;i<sim.world().characters.size();++i){
        sim.world().characters[i].alive=false;
    }

    // This test isolates spatial authority for knowledge teaching.
    // Keep survival Needs calm; critical hunger/thirst now correctly pre-empt
    // non-essential teaching in production scheduling.
    teacher.needs={0.10,0.10,0.10,0.10,0.10};
    learner.needs={0.10,0.10,0.10,0.10,0.10};
    teacher.civilization.knowledge.learn(
        TechniqueId::SharpFlake,KnowledgeLevel::Mastered,0.99);
    learner.civilization.knowledge.learn(
        TechniqueId::SharpFlake,KnowledgeLevel::Understood,0.72);
    learner.civilization.learningSkill=1.0;
    learner.personality.curiosity=1.0;
    learner.personality.openness=1.0;
    learner.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Flint,4,0.5,1.0});

    Relationship& learnerToTeacher=sim.relationships().getOrCreate(
        learner.id,teacher.id);
    learnerToTeacher.trust=1.0;
    learnerToTeacher.respect=1.0;
    learnerToTeacher.familiarity=1.0;
    learnerToTeacher.comfort=1.0;

    sim.world().minute=KnowledgeTeachingDecisionIntervalMinutes-1;
    const KnowledgeReceipt* origin=registerTechniqueOrigin(
        sim.socialKnowledge(),teacher,TechniqueId::SharpFlake,
        sim.world().minute,CivilizationEventType::Crafted,seed);
    CHECK(origin!=nullptr);
    const SocialFactId factId=origin->factId;
    CHECK(sim.socialKnowledge().findReceipt(learner.id,factId)==nullptr);

    sim.runMinutes(1);
    CHECK(sim.world().minute==KnowledgeTeachingDecisionIntervalMinutes);

    const PendingContextActionObservation pending=
        sim.observePendingContextAction(teacher.id);
    CHECK(pending.active);
    CHECK(pending.kind==ContextActionKind::KnowledgeTeaching);
    CHECK(pending.targetResident==learner.id);
    CHECK(pending.technique==TechniqueId::SharpFlake);
    CHECK(pending.token!=0);

    GridPos learnerPos{};
    CHECK(sim.runtimePosition(learner.id,learnerPos));

    CHECK(!sim.completeExternalContextAction(
        teacher.id,pending.token+1,learnerPos));
    CHECK(sim.observePendingContextAction(teacher.id).active);
    CHECK(sim.socialKnowledge().findReceipt(learner.id,factId)==nullptr);

    const GridPos farPos{learnerPos.x+8,learnerPos.y+8};
    CHECK(!sim.completeExternalContextAction(
        teacher.id,pending.token,farPos));
    CHECK(sim.observePendingContextAction(teacher.id).active);
    CHECK(sim.socialKnowledge().findReceipt(learner.id,factId)==nullptr);

    const SimulationStateSnapshot snapshot=sim.captureSnapshot();
    std::string error;
    Simulation restored(1);
    CHECK(restored.restoreSnapshot(snapshot,&error));
    CHECK(error.empty());
    const auto restoredPending=
        restored.observePendingContextAction(teacher.id);
    CHECK(restoredPending.active);
    CHECK(restoredPending.token==pending.token);
    CHECK(restoredPending.kind==ContextActionKind::KnowledgeTeaching);
    CHECK(restored.socialKnowledge().findReceipt(learner.id,factId)==nullptr);

    CHECK(sim.completeExternalContextAction(
        teacher.id,pending.token,learnerPos));
    CHECK(!sim.observePendingContextAction(teacher.id).active);
    CHECK(sim.socialKnowledge().findReceipt(learner.id,factId)!=nullptr);
    CHECK(sim.world().characters[1].civilization.knowledge.knowsAtLeast(
        TechniqueId::SharpFlake,KnowledgeLevel::Understood));

    std::cout << "civilization knowledge spatial teaching authority passed\n";
    return 0;
}
