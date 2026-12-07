#include <cstdlib>

#include "al1_natural_witness.h"

using namespace lifelens;
using namespace al1_test;

namespace {

ResourceNode& mutableSource(SimulationStateSnapshot& snapshot,ResourceNodeId id)
{
    for(auto& node:snapshot.world.resourceNodes){
        if(node.id==id) return node;
    }
    assert(false &&"The natural harvest source must exist in the saved world");
    std::abort();
}

int heldStone(const Simulation& sim,CharacterId actor)
{
    return resident(sim,actor).civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Stone);
}

bool ownsOutcome(const MemoryRecord& memory,CharacterId actor,
                 ResourceNodeId source,int minute,const char* outcome)
{
    return memory.who==actor &&memory.sourceCharacter==actor
        &&memory.source==MemorySource::DirectWitness &&memory.witnessed
        &&memory.minute==minute
        &&memory.where=="resource-node:"+std::to_string(source)
        &&memory.tags==std::vector<std::string>{
            "action_experience","Civilization:Gather:Stone",outcome};
}

}  // namespace

int main()
{
    // Untouched New Game witness: the saved resident selected the real
    // Stone node and is about to attempt the already-issued harvest.
    // No inventory, intention, route, memory, or model answer is injected.
    constexpr WorldSeed seed=42;
    constexpr CharacterId actor=1;
    constexpr int executionMinute=592;
    Simulation natural(seed);
    natural.setupNewGame();
    while(natural.world().minute<executionMinute) natural.step();

    const auto plan=natural.observePendingContextAction(actor);
    assert(plan.active &&plan.token!=0 &&plan.issuedMinute<executionMinute
        &&plan.kind==ContextActionKind::Civilization
        &&plan.civilizationIntent==CivilizationIntent::Gather
        &&plan.material==MaterialKind::Stone);
    const auto& target=resource(natural,plan.resourceNode);
    const int stockBefore=target.quantity;
    const int heldBefore=heldStone(natural,actor);
    assert(stockBefore>0 &&!target.renewable &&target.trees.empty());

    const auto boundary=natural.captureSnapshot();
    const auto encoded=bytes(boundary);
    SimulationStateSnapshot baselineStart;
    std::string error;
    assert(decodeSimulationSnapshot(encoded,baselineStart,&error) &&error.empty());

    // Controlled counterfactual: one scalar stock is depleted before the
    // attempt. This is NOT a second naturally observed New Game. Inverting
    // the one intervention must restore every original serialized byte.
    auto depletedStart=baselineStart;
    mutableSource(depletedStart,plan.resourceNode).quantity=0;
    const auto depletedBytes=bytes(depletedStart);
    assert(depletedBytes!=encoded);
    auto reversed=depletedStart;
    mutableSource(reversed,plan.resourceNode).quantity=stockBefore;
    assert(bytes(reversed)==encoded);

    Simulation baseline(1),depleted(1);
    assert(baseline.restoreSnapshot(baselineStart,&error) &&error.empty());
    assert(depleted.restoreSnapshot(depletedStart,&error) &&error.empty());
    assert(bytes(baseline.captureSnapshot())==encoded);
    assert(bytes(depleted.captureSnapshot())==depletedBytes);
    for(const auto* sim:{&baseline,&depleted}){
        const auto same=sim->observePendingContextAction(actor);
        assert(same.active &&same.token==plan.token &&same.resourceNode==plan.resourceNode);
        assert(heldStone(*sim,actor)==heldBefore);
    }

    // Observe completion by immutable Core token, not by timestamp or by a
    // plan becoming inactive. A different actor/source cannot pass the test.
    int took=0,baselineSuccess=0,baselineFailure=0,depletedSuccess=0,depletedFailure=0;
    const auto sameAttempt=[&](const std::string& event) {
        return number(event,"actor")==actor
            &&number(event,"pending_token")==plan.token
            &&number(event,"source")==plan.resourceNode;
    };
    baseline.onEvent([&](const std::string& event){
        if(event.find("AL1_CORE_GATHER_RESULT actor=")!=std::string::npos &&sameAttempt(event)){
            ++baselineSuccess;
            took=static_cast<int>(number(event,"actual_quantity"));
        }
        if(event.find("AL1_CORE_GATHER_FAILURE actor=")!=std::string::npos &&sameAttempt(event))
            ++baselineFailure;
    });
    depleted.onEvent([&](const std::string& event){
        if(event.find("AL1_CORE_GATHER_RESULT actor=")!=std::string::npos &&sameAttempt(event))
            ++depletedSuccess;
        if(event.find("AL1_CORE_GATHER_FAILURE actor=")!=std::string::npos &&sameAttempt(event)){
            ++depletedFailure;
            assert(field(event,"cause")=="source-exhausted");
            GridPos at{};
            assert(depleted.runtimePosition(actor,at));
            assert(contextActionNearTarget(at,plan.targetPos,1));
        }
    });
    baseline.step();
    depleted.step();
    assert(baseline.world().minute==executionMinute+1
        &&depleted.world().minute==baseline.world().minute);
    assert(baselineSuccess==1 &&baselineFailure==0 &&took>0);
    assert(depletedSuccess==0 &&depletedFailure==1);

    // The actual environment and resident inventory must agree with the
    // recorded transfer. In the depleted arm there is no phantom inventory.
    assert(resource(baseline,plan.resourceNode).quantity==stockBefore-took);
    assert(heldStone(baseline,actor)==heldBefore+took);
    assert(resource(depleted,plan.resourceNode).quantity==0);
    assert(heldStone(depleted,actor)==heldBefore);

    // Downstream: neither the failed action nor its legitimate outcome can
    // be borrowed from another actor or another resource. It must remain
    // available as an actual receipt of this executed action.
    const auto& success=resident(baseline,actor).memory.entries;
    const auto& failure=resident(depleted,actor).memory.entries;
    const auto owns=[&](const MemoryRecord& memory,const char* outcome){
        return ownsOutcome(memory,actor,plan.resourceNode,executionMinute,outcome);
    };
    assert(std::count_if(success.begin(),success.end(),[&](const MemoryRecord& m){
        return owns(m,"success") &&m.gatheredQuantity==took;
    })==1);
    assert(std::none_of(success.begin(),success.end(),[&](const MemoryRecord& m){
        return owns(m,"failure");
    }));
    assert(std::count_if(failure.begin(),failure.end(),[&](const MemoryRecord& m){
        return owns(m,"failure") &&m.gatheredQuantity==0
            &&m.what.find("source-exhausted")!=std::string::npos;
    })==1);
    assert(std::none_of(failure.begin(),failure.end(),[&](const MemoryRecord& m){
        return owns(m,"success");
    }));

    std::cout<<"GENESIS_CAUSAL_CHAIN seed="<<seed<<" minute="<<executionMinute
        <<" actor="<<actor<<" source="<<plan.resourceNode<<" token="<<plan.token
        <<" stock="<<stockBefore<<"->"<<stockBefore-took
        <<" inventory="<<heldBefore<<"->"<<heldBefore+took
        <<" depleted_stock=0->0 depleted_inventory="<<heldBefore<<"->"<<heldBefore
        <<" intervention=stock_only outcome=source_exhausted"
        <<" observed_direct_outcomes=success/failure\n";
}
