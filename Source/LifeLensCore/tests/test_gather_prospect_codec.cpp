#include "al1_natural_witness.h"
#include "lifelens/ResidentGatherGoalSnapshotCodec.h"

using namespace lifelens;
using namespace al1_test;

int main(){
    Simulation original(42);
    original.setupNewGame();
    while(original.world().minute<592)original.step();
    const auto snapshot=original.captureSnapshot();
    const auto old=bytes(snapshot);
    std::string error;
    SimulationStateSnapshot decoded;
    assert(decodeSimulationSnapshot(old,decoded,&error)&&error.empty());
    assert(bytes(decoded)==old);
    assert(std::none_of(decoded.runtime.begin(),decoded.runtime.end(),
        [](const auto& p){return p.second.gatherProspect.active();}));

    // Codec-only fixture built from an actual issued goal. No claim that
    // the natural resident made this illustrative mid-route state yet.
    auto fixture=snapshot;
    auto& r=fixture.runtime.at(1);
    const auto pending=r.pendingContext;
    assert(pending.gatherGoal.active()&&pending.civilization.resourceNode>0);
    const auto origin=r.pos;
    r.pendingContext.clear();
    r.suspendedGather={};
    r.plan.clear();
    r.actionIndex=0;
    r.socialActive=false;
    r.tradeJourney={};
    r.dependentEscort={};
    r.gatherProspect={pending.gatherGoal,pending.civilization.resourceNode,
        pending.civilization.quantity,fixture.world.minute,origin,{origin.x+2,origin.y}};
    r.navigationTarget=r.gatherProspect.waypoint;
    r.navigationHasTarget=true;
    r.navigationArrivalRadius=0;
    r.navigationArrived=false;
    r.navigationRouteFailed=false;
    r.navigationRoute={{origin.x+1,origin.y},r.navigationTarget};
    r.navigationRouteIndex=1;
    r.pos=r.navigationRoute.front();
    assert(validResidentGatherProspectBinding(1,r,fixture.world.minute,false));
    const auto withProspect=bytes(fixture);
    assert(withProspect!=old);
    assert(decodeSimulationSnapshot(withProspect,decoded,&error)&&error.empty());
    const auto& restored=decoded.runtime.at(1);
    assert(restored.gatherProspect.active()&&restored.gatherProspect.goal.goalId==pending.gatherGoal.goalId);
    assert(restored.gatherProspect.goal.expiresMinute==pending.gatherGoal.expiresMinute);
    assert(restored.navigationRouteIndex==1);
    assert(bytes(decoded)==withProspect);
    Simulation installed(1);
    assert(installed.restoreSnapshot(decoded,&error)&&error.empty());
    assert(bytes(installed.captureSnapshot())==withProspect);

    std::vector<std::uint8_t> invalid;
    auto wrong=fixture;
    wrong.runtime.at(1).navigationRouteIndex=0;
    assert(!encodeSimulationSnapshot(wrong,invalid,&error));
    wrong=fixture;
    wrong.runtime.at(1).navigationArrivalRadius=1;
    assert(!encodeSimulationSnapshot(wrong,invalid,&error));
    wrong=fixture;
    wrong.runtime.at(1).pendingContext=pending;
    assert(!encodeSimulationSnapshot(wrong,invalid,&error));
    wrong=fixture;
    wrong.world.externalPhysicalExecution=true;
    assert(!encodeSimulationSnapshot(wrong,invalid,&error));
    wrong=fixture;
    wrong.runtime.at(1).gatherProspect.waypoint={origin.x+100,origin.y};
    assert(!encodeSimulationSnapshot(wrong,invalid,&error));
    std::cout<<"PROSPECT_CODEC optional_v3=1 legacy_bytes_same=1 midroute_bytes_same=1 rejected_conflicts=5\n";
}
