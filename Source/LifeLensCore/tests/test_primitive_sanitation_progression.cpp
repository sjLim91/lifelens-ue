#include <cassert>
#include <limits>
#include <string>
#include <vector>

#include "lifelens/CivilizationDecision.h"
#include "lifelens/ContextAction.h"
#include "lifelens/CoreNavigation.h"
#include "lifelens/PrimitiveSanitation.h"
#include "lifelens/SanitationProblemRecognition.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

namespace {

MemoryRecord sanitationMemory(CharacterId sourceCharacter,int minute)
{
    MemoryRecord memory;
    memory.who=0;
    memory.sourceCharacter=sourceCharacter;
    memory.what="experienced unsanitary surroundings";
    memory.where="grid:2,-1";
    memory.minute=minute;
    memory.emotionValence=-0.55;
    memory.emotionIntensity=0.55;
    memory.importance=0.55;
    memory.confidence=1.0;
    memory.witnessed=true;
    memory.source=MemorySource::DirectWitness;
    memory.decayPerDay=0.012;
    memory.tags={"environment","contamination","human_waste","avoidance","sanitation"};
    memory.normalize();
    return memory;
}

void establishSanitationProblem(Character& character)
{
    character.memory.add(sanitationMemory(character.id,100));
    character.memory.add(sanitationMemory(character.id,220));
    const SanitationProblemRecognitionResult recognized=
        recognizeSanitationProblem(character,240);
    assert(recognized.recognized);
    assert(hasRecognizedSanitationProblem(character));
}

const Character* findCharacter(const Simulation& simulation,CharacterId id)
{
    for(const auto& character:simulation.world().characters){
        if(character.id==id) return &character;
    }
    return nullptr;
}

} // namespace

static void routesDugPitWorkToItsLocalSite()
{
    World world(8082); world.minute=600;
    Character first,worker;
    first.id=21;first.civilization.character=21;
    worker.id=22;worker.civilization.character=22;
    for(Character* p:{&first,&worker})
      p->civilization.knowledge.learn(TechniqueId::DesignatedSanitationArea,KnowledgeLevel::Reproducible,500);
    worker.civilization.knowledge.learn(TechniqueId::DugSanitationPit,KnowledgeLevel::Reproducible,500);
    const GridPos start{SettlementServiceRadiusGrid*4,SettlementServiceRadiusGrid*2};
    const auto make=[&](Character& p,GridPos xy){
      return establishDesignatedSanitationArea(world.seed,p,world.environmentalResidues,
         world.primitiveSanitationSites,world.minute,xy,SettlementServiceRadiusGrid);
    };
    const auto far=make(first,{0,0}); const auto local=make(worker,start);
    assert(far.established && local.established && far.siteId<local.siteId);
    assert(manhattan(far.pos,start)>SettlementServiceRadiusGrid);
    const auto craft=bestCraftDecisionAtPosition(world,worker,start);
    assert(craft.intent==CivilizationIntent::Craft && craft.technique==TechniqueId::DugSanitationPit);
    GridPos target;SanitationSiteId id=0;
    assert(resolveCivilizationContextTarget(world,worker,craft,start,target,id));
    assert(id==local.siteId);
    assert(target.x==local.pos.x && target.y==local.pos.y);
    std::vector<GridPos> route;
    assert(buildCoreGroundRoute(world,start,target,1,route)&&!route.empty());
    const auto result=executeCivilizationDecisionAtPosition(world,worker,craft,route.back());
    assert(result.success && result.sanitationSiteId==local.siteId);
    assert(findPrimitiveSanitationSite(world.primitiveSanitationSites,far.siteId)->improvementWork==0.0);
    assert(findPrimitiveSanitationSite(world.primitiveSanitationSites,local.siteId)->improvementWork>0.0);
    assert(!resolveCivilizationContextTarget(world,worker,craft,
     {SettlementServiceRadiusGrid*12, SettlementServiceRadiusGrid*12},target,id));
    // Complete the already-started work using the existing paid work path.
    for(int i=0;i<8 && findPrimitiveSanitationSite(world.primitiveSanitationSites,
        local.siteId)->kind==PrimitiveSanitationSiteKind::DesignatedArea;++i){
        ++world.minute;
        const auto work=executeCivilizationDecisionAtPosition(world,worker,craft,route.back());
        assert(work.success && work.sanitationSiteId==local.siteId);
    }
    const auto* completed=findPrimitiveSanitationSite(world.primitiveSanitationSites,local.siteId);
    const auto* untouched=findPrimitiveSanitationSite(world.primitiveSanitationSites,far.siteId);
    assert(completed->kind==PrimitiveSanitationSiteKind::DugPit && completed->useCount==0);
    assert(untouched->kind==PrimitiveSanitationSiteKind::DesignatedArea
        && untouched->improvementWork==0.0 && untouched->useCount==0);
    assert(!resolveCivilizationContextTarget(world,worker,craft,route.back(),target,id));
}

#include <cstdio>
static void restoredDigSettlesOnlyAtItsIssuedSite(bool alreadyDug)
{
    Simulation original(5050);
    original.setupNewGame();
    Character& resident=original.world().characters.front();
    const auto id=resident.id;
    resident.civilization.knowledge.learn(TechniqueId::DugSanitationPit,KnowledgeLevel::Reproducible,0);
    auto state=original.captureSnapshot();
    auto& actor=state.runtime.at(id);
    const GridPos reached=actor.pos;
    const GridPos left{reached.x-1,reached.y};
    const GridPos right{reached.x+1,reached.y};
    PrimitiveSanitationSite a,b;
    a.id=1; a.kind=PrimitiveSanitationSiteKind::DesignatedArea; a.pos=left; a.establishedBy=id;
    b=a; b.id=2; b.pos=right;
    if(alreadyDug){
        b.kind=PrimitiveSanitationSiteKind::DugPit;
        b.improvementWork=DugSanitationPitWorkRequired;
        b.improvedBy=id;
        b.improvedMinute=state.world.minute;
    }
    state.world.primitiveSanitationSites={a,b};
    actor.pendingContext.clear();
    auto& pending=actor.pendingContext;
    pending.kind=ContextActionKind::Civilization;
    pending.token=state.nextContextActionToken++;
    const auto token=pending.token;
    pending.issuedMinute=state.world.minute;
    pending.hasSpatialTarget=true;
    pending.targetPos=right;
    pending.sanitationSiteId=2;
    pending.civilization.intent=CivilizationIntent::Craft;
    pending.civilization.technique=TechniqueId::DugSanitationPit;
    std::string error;
    std::vector<std::uint8_t> bytes;
    assert(encodeSimulationSnapshot(state,bytes,&error));
    SimulationStateSnapshot decoded;
    assert(decodeSimulationSnapshot(bytes,decoded,&error));
    Simulation restored(5050);
    assert(restored.restoreSnapshot(decoded,&error));
    assert(restored.observePendingContextAction(id).token==token);
    Simulation replay(5050);
    assert(replay.restoreSnapshot(state,&error));
    restored.step();
    replay.step();
    std::vector<std::uint8_t> restoredBytes,replayBytes;
    assert(encodeSimulationSnapshot(restored.captureSnapshot(),restoredBytes,&error));
    assert(encodeSimulationSnapshot(replay.captureSnapshot(),replayBytes,&error));
    assert(restoredBytes==replayBytes);
    const auto& sites=restored.world().primitiveSanitationSites;
    const auto work1=findPrimitiveSanitationSite(sites,1)->improvementWork;
    const auto work2=findPrimitiveSanitationSite(sites,2)->improvementWork;
    std::fprintf(stderr,"input=%zu midpoint=(%d,%d) issued=2 settled_work_1=%.3f settled_work_2=%.3f\n",
        bytes.size(),reached.x,reached.y,work1,work2);
    assert(work1==0.0);
    if(alreadyDug) assert(work2==DugSanitationPitWorkRequired);
    else assert(work2>0.0);
}


int main()
{
    restoredDigSettlesOnlyAtItsIssuedSite(false);
    restoredDigSettlesOnlyAtItsIssuedSite(true);
    routesDugPitWorkToItsLocalSite();
    // No lived/recognized sanitation problem means no sanitation experiment.
    World cleanWorld(77);
    cleanWorld.minute=300;
    Character unaware;
    unaware.id=10;
    unaware.civilization.character=unaware.id;
    unaware.personality.curiosity=0.9;
    unaware.personality.openness=0.9;
    unaware.personality.patience=0.9;
    unaware.civilization.learningSkill=0.9;

    const PrimitiveSanitationOpportunity unawareOpportunity=
        evaluatePrimitiveSanitationOpportunity(
            cleanWorld.seed,unaware,cleanWorld.environmentalResidues,cleanWorld.minute);
    assert(!unawareOpportunity.problemRecognized);
    assert(!unawareOpportunity.siteAvailable);
    const CivilizationUtilityDecision unawareDecision=
        bestExperimentDecision(cleanWorld,unaware);
    assert(unawareDecision.technique!=TechniqueId::DesignatedSanitationArea);

    // Repeated firsthand sanitation evidence creates the causal seed. With a
    // clean candidate site, the existing civilization Experiment intent can now
    // select a designated sanitation-area experiment.
    Character aware=unaware;
    aware.id=11;
    aware.civilization.character=aware.id;
    establishSanitationProblem(aware);

    const PrimitiveSanitationOpportunity opportunityA=
        evaluatePrimitiveSanitationOpportunity(
            cleanWorld.seed,aware,cleanWorld.environmentalResidues,cleanWorld.minute);
    const PrimitiveSanitationOpportunity opportunityB=
        evaluatePrimitiveSanitationOpportunity(
            cleanWorld.seed,aware,cleanWorld.environmentalResidues,cleanWorld.minute);
    assert(opportunityA.problemRecognized);
    assert(opportunityA.siteAvailable);
    assert(opportunityA.siteExposure<PrimitiveSanitationCleanSiteExposureLimit);
    assert(opportunityA.suggestedSite.x==opportunityB.suggestedSite.x);
    assert(opportunityA.suggestedSite.y==opportunityB.suggestedSite.y);

    const CivilizationUtilityDecision sanitationDecision=
        bestExperimentDecision(cleanWorld,aware);
    assert(sanitationDecision.intent==CivilizationIntent::Experiment);
    assert(sanitationDecision.experiment==ExperimentKind::DesignateSanitationArea);
    assert(sanitationDecision.technique==TechniqueId::DesignatedSanitationArea);

    // Recognition alone is insufficient if every candidate relief site around
    // the settlement is already perceptibly contaminated.
    World dirtyWorld(77);
    dirtyWorld.minute=300;
    static const GridPos directions[8]={
        {1,0},{1,1},{0,1},{-1,1},{-1,0},{-1,-1},{0,-1},{1,-1}
    };
    for(int distance=5;distance<=7;++distance){
        for(const GridPos direction:directions){
            dirtyWorld.environmentalResidues.deposit(
                EnvironmentalResidueKind::HumanWaste,
                {direction.x*distance,direction.y*distance},
                99,dirtyWorld.minute,1.0,1.0,1);
        }
    }
    const PrimitiveSanitationOpportunity blocked=
        evaluatePrimitiveSanitationOpportunity(
            dirtyWorld.seed,aware,dirtyWorld.environmentalResidues,dirtyWorld.minute);
    assert(blocked.problemRecognized);
    assert(!blocked.siteAvailable);
    const CivilizationUtilityDecision blockedDecision=
        bestExperimentDecision(dirtyWorld,aware);
    assert(blockedDecision.technique!=TechniqueId::DesignatedSanitationArea);

    // The low-level experiment contract independently enforces both causal
    // gates, so a caller cannot fabricate sanitation progress by constructing a
    // CivilizationUtilityDecision directly.
    Inventory inventory;
    KnowledgeState knowledge;
    ExperimentContext rejected;
    rejected.worldSeed=7;
    rejected.actor=2;
    rejected.attemptIndex=0;
    rejected.kind=ExperimentKind::DesignateSanitationArea;
    rejected.material=MaterialKind::Unknown;
    rejected.sanitationProblemRecognized=false;
    rejected.sanitationSiteAvailable=true;
    assert(!attemptExperiment(rejected,inventory,knowledge).attempted);
    rejected.sanitationProblemRecognized=true;
    rejected.sanitationSiteAvailable=false;
    assert(!attemptExperiment(rejected,inventory,knowledge).attempted);
    assert(knowledge.level(TechniqueId::DesignatedSanitationArea)==KnowledgeLevel::Unknown);

    // Failure is deterministic and retained as a hypothesis rather than being
    // discarded. Seed 1 / actor 1 produces a high deterministic roll.
    ExperimentContext failure;
    failure.worldSeed=1;
    failure.actor=1;
    failure.attemptIndex=0;
    failure.kind=ExperimentKind::DesignateSanitationArea;
    failure.material=MaterialKind::Unknown;
    failure.learningSkill=1.0;
    failure.curiosity=1.0;
    failure.patience=1.0;
    failure.sanitationProblemRecognized=true;
    failure.sanitationSiteAvailable=true;
    KnowledgeState failedKnowledge;
    const ExperimentResult failed=
        attemptExperiment(failure,inventory,failedKnowledge);
    assert(failed.attempted);
    assert(!failed.success);
    assert(failed.roll>=failed.successChance);
    assert(failed.event.type==CivilizationEventType::ExperimentFailed);
    assert(failedKnowledge.level(TechniqueId::DesignatedSanitationArea)==KnowledgeLevel::Hypothesized);

    KnowledgeState failedAgainKnowledge;
    const ExperimentResult failedAgain=
        attemptExperiment(failure,inventory,failedAgainKnowledge);
    assert(failedAgain.roll==failed.roll);
    assert(failedAgain.successChance==failed.successChance);
    assert(failedAgain.success==failed.success);

    // Success is also deterministic and creates personal reproducible knowledge
    // only. It does not mutate World objects or another resident's knowledge.
    ExperimentContext success;
    success.worldSeed=7;
    success.actor=2;
    success.attemptIndex=0;
    success.kind=ExperimentKind::DesignateSanitationArea;
    success.material=MaterialKind::Unknown;
    success.learningSkill=0.0;
    success.curiosity=0.0;
    success.patience=0.0;
    success.sanitationProblemRecognized=true;
    success.sanitationSiteAvailable=true;
    KnowledgeState discovererKnowledge;
    const ExperimentResult discovered=
        attemptExperiment(success,inventory,discovererKnowledge);
    assert(discovered.attempted);
    assert(discovered.success);
    assert(discovered.event.type==CivilizationEventType::Discovered);
    assert(discovered.discovered==TechniqueId::DesignatedSanitationArea);
    assert(discovererKnowledge.knowsAtLeast(
        TechniqueId::DesignatedSanitationArea,KnowledgeLevel::Reproducible));

    Character other;
    other.id=3;
    other.civilization.character=other.id;
    assert(other.civilization.knowledge.level(
        TechniqueId::DesignatedSanitationArea)==KnowledgeLevel::Unknown);
    assert(cleanWorld.objects.empty());

    // The new personal technique remains within the existing civilization
    // snapshot extension; no new global unlock flag or layout is needed.
    Simulation original(5050);
    original.setupNewGame();
    assert(!original.world().characters.empty());
    Character& originalResident=original.world().characters.front();
    const CharacterId residentId=originalResident.id;
    originalResident.civilization.knowledge.learn(
        TechniqueId::DesignatedSanitationArea,
        KnowledgeLevel::Reproducible,0.84);

    const SimulationStateSnapshot captured=original.captureSnapshot();
    std::vector<std::uint8_t> bytes;
    std::string error;
    assert(encodeSimulationSnapshot(captured,bytes,&error));
    SimulationStateSnapshot decoded;
    assert(decodeSimulationSnapshot(bytes,decoded,&error));

    Simulation restored(1);
    assert(restored.restoreSnapshot(decoded,&error));
    const Character* restoredResident=findCharacter(restored,residentId);
    assert(restoredResident!=nullptr);
    assert(restoredResident->civilization.knowledge.knowsAtLeast(
        TechniqueId::DesignatedSanitationArea,KnowledgeLevel::Reproducible));
    assert(restoredResident->civilization.knowledge.confidence(
        TechniqueId::DesignatedSanitationArea)>=0.84);

    // P08: valid extreme grid coordinates must not wrap the sanitation site
    // distance into a negative value that beats nearer sites or bypasses
    // maxDistance. Nearest reachable site ordering stays unchanged.
    {
        PrimitiveSanitationSite farMin;
        farMin.id=1;
        farMin.kind=PrimitiveSanitationSiteKind::DesignatedArea;
        farMin.pos={std::numeric_limits<int>::min(),0};
        farMin.establishedBy=residentId;
        farMin.establishedMinute=0;
        PrimitiveSanitationSite near=farMin;
        near.id=2;
        near.pos={3,0};
        const std::vector<PrimitiveSanitationSite> wide={farMin,near};
        const PrimitiveSanitationSite* chosen=
            nearestActivePrimitiveSanitationSite(wide,{0,0},5);
        assert(chosen!=nullptr && chosen->id==2);
        assert(nearestActivePrimitiveSanitationSite(wide,{0,0},2)==nullptr);

        PrimitiveSanitationSite farMax=farMin;
        farMax.id=3;
        farMax.pos={std::numeric_limits<int>::max(),0};
        PrimitiveSanitationSite nearRight=farMin;
        nearRight.id=4;
        nearRight.pos={-4,0};
        const std::vector<PrimitiveSanitationSite> right={farMax,nearRight};
        const PrimitiveSanitationSite* chosenRight=
            nearestActivePrimitiveSanitationSite(right,{-1,0},5);
        assert(chosenRight!=nullptr && chosenRight->id==4);

        PrimitiveSanitationSite bothMax=farMin;
        bothMax.id=5;
        bothMax.pos={std::numeric_limits<int>::max(),
                     std::numeric_limits<int>::max()};
        PrimitiveSanitationSite nearBoth=farMin;
        nearBoth.id=6;
        nearBoth.pos={2,0};
        const std::vector<PrimitiveSanitationSite> diagonal={bothMax,nearBoth};
        const PrimitiveSanitationSite* chosenDiagonal=
            nearestActivePrimitiveSanitationSite(diagonal,{0,0},5);
        assert(chosenDiagonal!=nullptr && chosenDiagonal->id==6);
    }

    return 0;
}
