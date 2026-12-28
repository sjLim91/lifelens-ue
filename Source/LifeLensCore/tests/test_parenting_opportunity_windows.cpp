#include <cassert>
#include "lifelens/Simulation.h"
#include "lifelens/CoreNavigation.h"
#include "lifelens/SimulationSnapshotCodec.h"
using namespace lifelens;

int main()
{
    Character caregiver,child;
    caregiver.id=1;
    caregiver.lifeStage=LifeStage::Adult;
    child.id=5;
    child.lifeStage=LifeStage::Toddler;
    child.parentIds={1};
    child.needs={0.70,0.10,0.10,0.10,0.10};
    Relationship bond;
    ParentingContext context;
    context.waterAvailable=false;
    // This fixture reproduces the real competing routine-development score.
    const auto all=chooseParentingAction(caregiver,child,bond,context);
    assert(all.valid);
    const auto physical=chooseParentingAction(
        caregiver,child,bond,context,false,false);
    assert(physical.valid &&physical.action==ParentingAction::Feed);
    const auto ordinary=chooseParentingAction(caregiver,child,bond,context,true,true);
    assert(ordinary.action==all.action &&ordinary.utility==all.utility);

    Simulation sim(909090);
    sim.setupNewGame();
    auto snapshot=sim.captureSnapshot();
    const auto parent=snapshot.world.characters.front().id;
    const auto otherParent=snapshot.world.characters[1].id;
    auto& liveParent=snapshot.world.characters.front();
    liveParent.needs={0.02,0.02,0.02,0.02,0.02};
    liveParent.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::PlantFood,5,0.8,1.0});
    child.id=998877;
    child.parentIds={parent,otherParent};
    child.civilization.character=child.id;
    child.alive=true;
    child.hasBirthMinute=true;
    child.birthMinute=0;
    const GridPos home=snapshot.runtime.at(parent).pos;
    snapshot.world.characters.push_back(child);
    assert(snapshot.genealogy.registerBirth(child.id,parent,otherParent));
    SimulationRuntimeSnapshot baby;
    baby.pos=home;
    snapshot.runtime.emplace(child.id,baby);
    auto& runtime=snapshot.runtime.at(parent);
    runtime.goal=Goal::Idle;
    runtime.plan.clear();
    runtime.pendingContext.clear();
    snapshot.world.minute=30; // physical care window, not daily education
    snapshot.world.externalPhysicalExecution=true;
    assert(sim.restoreSnapshot(snapshot));
    assert(sim.acceptedCognitiveDecisions().empty());
    // Evaluating prospective carers is not a performed encounter. Sparse
    // relationship tables in supported saves must stay sparse until contact.
    assert(!sim.relationships().find(parent,child.id));
    assert(!sim.relationships().find(otherParent,child.id));
    sim.step();
    const auto pending=sim.observePendingContextAction(parent);
    assert(pending.active &&pending.kind==ContextActionKind::Parenting);
    assert(pending.targetResident==child.id);
    assert(pending.parentingAction==ParentingAction::Feed);

    assert(!sim.relationships().find(parent,child.id));
    assert(!sim.relationships().find(otherParent,child.id));
    assert(!sim.relationships().find(child.id,parent));
    assert(!sim.completeExternalContextAction(parent,pending.token+1,home));
    assert(!sim.relationships().find(parent,child.id));

    std::vector<std::uint8_t> bytes;
    assert(encodeSimulationSnapshot(sim.captureSnapshot(),bytes));
    SimulationStateSnapshot decoded;
    assert(decodeSimulationSnapshot(bytes,decoded));
    Simulation replay(909090);
    assert(replay.restoreSnapshot(decoded));
    // Physical execution is a client adapter choice, not persisted world truth.
    replay.setExternalPhysicalExecution(true);
    const int before=sim.world().characters.front().civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood);
    assert(sim.completeExternalContextAction(parent,pending.token,home));
    assert(replay.completeExternalContextAction(parent,pending.token,home));
    assert(sim.world().characters.front().civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood)==before-1);
    assert(sim.relationships().find(parent,child.id)->affection>0.0);
    assert(sim.relationships().find(child.id,parent)->comfort>0.0);
    assert(!sim.relationships().find(otherParent,child.id));
    const auto* fed=findObservedCharacter(sim.world(),child.id);
    assert(fed &&fed->needs.hunger<0.70);
    assert(!sim.completeExternalContextAction(parent,pending.token,home));
    std::vector<std::uint8_t> actual,expected;
    assert(encodeSimulationSnapshot(sim.captureSnapshot(),actual));
    assert(encodeSimulationSnapshot(replay.captureSnapshot(),expected));
    assert(actual==expected);

    // Real scheduler-issued Feed in native execution, at the original timeout
    // edge. Establish a legal route so a stationary result cannot be mistaken
    // for ordinary terrain pacing or failure to find a path.
    auto outbound=decoded;
    auto& feeder=outbound.runtime.at(parent);
    const GridPos start=feeder.pos;
    const GridPos goal={start.x+6,start.y};
    outbound.runtime.at(child.id).pos=goal;
    feeder.pendingContext.targetPos=goal;
    feeder.pendingContext.hasSpatialTarget=true;
    const int interval=coreGroundStepIntervalMinutes(outbound.world,start);
    assert(interval>0);
    outbound.world.minute=12*interval;
    while(outbound.world.minute<60)outbound.world.minute+=interval;
    GridPos firstStep{};
    assert(chooseTargetwardCoreGroundStep(outbound.world,start,goal,1,firstStep));
    assert(firstStep.x!=start.x || firstStep.y!=start.y);
    const auto budget=contextActionTimeoutMinutes(ContextActionKind::Parenting);
    assert(budget==45);
    const auto validate=[&](const SimulationStateSnapshot& candidate){
        std::vector<std::uint8_t> b;
        SimulationStateSnapshot reopened;
        assert(encodeSimulationSnapshot(candidate,b));
        assert(decodeSimulationSnapshot(b,reopened));
        return reopened;
    };
    for(int lane:{0,1,2}){
        auto fixture=outbound;
        auto& request=fixture.runtime.at(parent).pendingContext;
        // Lane 0: last legally usable tick, just one actual route step.
        // Lane 1: exact expiry boundary before that legal step.
        // Lane 2: valid but already in contact, must still settle once.
        request.issuedMinute=fixture.world.minute-budget+(lane==1 ? 0 : 1);
        assert(contextActionExpired(request,fixture.world.minute)==(lane==1));
        if(lane==2){
            request.targetPos=start;
            fixture.runtime.at(child.id).pos=start;
        }
        Simulation live(909090),reopened(909090);
        const auto canonical=validate(fixture);
        assert(live.restoreSnapshot(canonical)&&reopened.restoreSnapshot(canonical));
        int receipts=0;
        live.onCoreContextOutcome([&](const CoreContextOutcomeEvent& event){
            if(event.token==pending.token&&event.code==CoreContextOutcomeCode::ParentingPerformed)
                ++receipts;
        });
        live.step();
        reopened.step();
        const auto after=live.captureSnapshot(),other=reopened.captureSnapshot();
        std::vector<std::uint8_t> encoded,replayed;
        assert(encodeSimulationSnapshot(after,encoded)&&encodeSimulationSnapshot(other,replayed));
        assert(encoded==replayed);
        const auto& action=after.runtime.at(parent);
        const auto food=findObservedCharacter(live.world(),parent)->civilization.inventory.count(
            ItemKind::RawMaterial,MaterialKind::PlantFood);
        if(lane==0){
            assert(action.pos.x==firstStep.x&&action.pos.y==firstStep.y);
            assert(action.pendingContext.token==pending.token&&food==before&&receipts==0);
        }else if(lane==1){
            assert(action.pos.x==start.x&&action.pos.y==start.y);
            assert(!action.pendingContext.active()&&!action.navigationHasTarget&&food==before&&receipts==0);
        }else{
            assert(!action.pendingContext.active()&&food==before-1&&receipts==1);
            assert(findObservedCharacter(live.world(),child.id)->needs.hunger<0.70);
        }
    }

}
