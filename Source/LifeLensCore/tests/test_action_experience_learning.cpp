#include <cassert>
#include <cmath>
#include <string>
#include "lifelens/ActionExperienceLearning.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/UtilityAI.h"

using namespace lifelens;

// A supported saved record with a matching action tag is not, on its
// own, evidence that the actor witnessed the contents. The real Core
// physical action must add its own evidence without relabeling testimony.
static void checkActualActionPreservesTestimony()
{
    Simulation sim(15151);
    sim.setupNewGame();
    const auto id=sim.world().characters.front().id;
    const auto speaker=sim.world().characters[1].id;
    auto& actor=sim.world().characters.front();
    actor.needs={0.01,0.01,0.01,0.96,0.01};

    MemoryRecord testimony;
    testimony.who=id;
    testimony.sourceCharacter=speaker;
    testimony.what="separate testimony from another resident";
    testimony.where="controlled saved memory";
    testimony.minute=sim.world().minute;
    testimony.confidence=0.63;
    testimony.source=MemorySource::ToldByOther;
    testimony.witnessed=false;
    testimony.tags={"action_experience","UseToilet","success"};
    actor.memory.add(testimony);

    std::string error;
    std::vector<std::uint8_t> original,runBytes,replayBytes;
    SimulationStateSnapshot checkpoint;
    assert(encodeSimulationSnapshot(sim.captureSnapshot(),original,&error));
    assert(decodeSimulationSnapshot(original,checkpoint,&error));
    Simulation replay(1);
    assert(replay.restoreSnapshot(checkpoint,&error));
    bool completed=false;
    for(int i=0;i<150 && !completed;++i){
        sim.step();
        replay.step();
        const auto& current=sim.world().characters.front();
        const auto* belief=current.beliefs.find(0,
            actionExperienceProposition("UseToilet"));
        completed=belief!=nullptr && belief->supportCount==1;
        if(!completed) continue;
        assert(current.needs.bladder<0.96);
        int preserved=0,firsthand=0;
        for(const auto& record:current.memory.entries){
            if(record.tags!=testimony.tags) continue;
            if(record.what==testimony.what){
                assert(record.source==MemorySource::ToldByOther
                    && record.sourceCharacter==speaker && !record.witnessed
                    && record.minute==testimony.minute
                    && record.confidence==testimony.confidence
                    && record.where==testimony.where);
                ++preserved;
            }else if(record.source==MemorySource::DirectWitness
                    && record.sourceCharacter==id && record.who==id
                    && record.witnessed
                    && record.minute==belief->lastUpdatedMinute){
                ++firsthand;
            }
        }
        assert(preserved==1 && firsthand==1);
    }
    assert(completed);
    assert(encodeSimulationSnapshot(sim.captureSnapshot(),runBytes,&error));
    assert(encodeSimulationSnapshot(replay.captureSnapshot(),replayBytes,&error));
    assert(runBytes==replayBytes);
}

static void checkCompactionLeavesOtherEvidenceIntact()
{
    Character actor;
    actor.id=77;
    MemoryRecord future;
    future.who=actor.id;
    future.sourceCharacter=actor.id;
    future.minute=200;
    future.what="future evidence";
    future.tags={"action_experience","Sleep","failure"};
    actor.memory.add(future);
    auto peer=future;
    peer.minute=90;
    peer.who=78;
    peer.sourceCharacter=78;
    peer.what="another resident's firsthand evidence";
    actor.memory.add(peer);

    rememberActionOutcome(actor,"Sleep",100,false);
    rememberActionOutcome(actor,"Sleep",101,false);
    rememberActionOutcome(actor,"Sleep",101,false);
    assert(actor.memory.entries.size()==3);
    assert(actor.memory.entries[0].minute==200
        && actor.memory.entries[0].what==future.what);
    assert(actor.memory.entries[1].sourceCharacter==78
        && actor.memory.entries[1].who==78
        && actor.memory.entries[1].what==peer.what);
    assert(actor.memory.entries[2].minute==101
        && actor.memory.entries[2].sourceCharacter==actor.id
        && actor.memory.entries[2].source==MemorySource::DirectWitness);
    const auto* belief=actor.beliefs.find(0,actionExperienceProposition("Sleep"));
    assert(belief && belief->contradictionCount==2);
}

int main()
{
    checkActualActionPreservesTestimony();
    checkCompactionLeavesOtherEvidenceIntact();
    World world(99);
    Character actor;
    actor.id=77;
    actor.needs.sleep=0.55;
    actor.needs.bladder=0.55;

    const double before=scoreGoal(world,actor,Goal::UseToilet);
    const double initialSleep=scoreGoal(world,actor,Goal::Sleep);
    assert(std::abs(learnedActionDisposition(actor,"UseToilet")-1.0)<1e-12);

    for(int attempt=1;attempt<=9;++attempt){
        rememberActionOutcome(actor,"UseToilet",attempt,false);
    }
    const double discouraged=scoreGoal(world,actor,Goal::UseToilet);
    // Learning from a poor night's sleep must never reduce the drive to rest.
    rememberActionOutcome(actor,"Sleep",9,false);
    assert(std::abs(scoreGoal(world,actor,Goal::Sleep)-initialSleep)<1e-12);
    assert(std::abs(discouraged-before)<1e-12);
    assert(learnedActionDisposition(actor,"UseToilet")<1.0);

    const BeliefRecord* experience=actor.beliefs.find(
        0,actionExperienceProposition("UseToilet"));
    assert(experience && experience->contradictionCount==9);
    assert(actor.memory.entries.size()==2);
    // Duplicate feedback during the same tick cannot forge repeated learning.
    rememberActionOutcome(actor,"UseToilet",9,false);
    assert(experience->contradictionCount==9);

    for(int attempt=10;attempt<=38;++attempt){
        rememberActionOutcome(actor,"UseToilet",attempt,true);
    }
    const double recovered=scoreGoal(world,actor,Goal::UseToilet);
    assert(std::abs(recovered-before)<1e-12);
    assert(learnedActionDisposition(actor,"UseToilet")>1.0);
    assert(actor.memory.entries.size()==3);
    assert(experience->supportWeight+experience->contradictionWeight<15.0);

    // Critical physical needs must dominate both success and failure bias.
    actor.needs.bladder=DefaultSimulationRuleset.utilityAI.urgentThreshold+0.01;
    const double criticalWithHistory=scoreGoal(world,actor,Goal::UseToilet);
    Character newcomer=actor;
    newcomer.beliefs=BeliefState{};
    newcomer.memory=MemoryState{};
    const double criticalNeutral=scoreGoal(world,newcomer,Goal::UseToilet);
    assert(std::abs(criticalWithHistory-criticalNeutral)<1e-12);

    // One resident's learning does not magically transfer to another.
    assert(std::abs(learnedActionDisposition(newcomer,"UseToilet")-1.0)<1e-12);
    assert(learnedActionDisposition(actor,"UseToilet")>1.0);

    // Belief and the memory of an actual attempt survive authoritative
    // save/load, with no new binary schema or external model dependency.
    Simulation simulation(15151);
    simulation.setupNewGame();
    const CharacterId founder=simulation.world().characters.front().id;
    for(Character& individual:simulation.world().characters){
        if(individual.id==founder){
            individual.beliefs=actor.beliefs;
            individual.memory=actor.memory;
        }
    }
    std::vector<std::uint8_t> bytes;
    std::string error;
    assert(encodeSimulationSnapshot(simulation.captureSnapshot(),bytes,&error));
    SimulationStateSnapshot restored;
    assert(decodeSimulationSnapshot(bytes,restored,&error));
    const Character* remembered=nullptr;
    for(const Character& individual:restored.world.characters){
        if(individual.id==founder){remembered=&individual;break;}
    }
    assert(remembered!=nullptr);
    assert(remembered->memory.entries.size()==3);
    assert(std::abs(learnedActionDisposition(*remembered,"UseToilet")
                    -learnedActionDisposition(actor,"UseToilet"))<1e-12);
    return 0;
}
