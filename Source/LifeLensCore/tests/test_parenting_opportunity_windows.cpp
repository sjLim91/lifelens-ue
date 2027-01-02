#include <cassert>
#include "lifelens/Simulation.h"
#include "lifelens/CoreNavigation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/DependentEscortSnapshotCodec.h"
using namespace lifelens;

static void checkPlayDuringDependentRest()
{
    Simulation setup(909090);
    setup.setupNewGame();
    auto source=setup.captureSnapshot();
    auto& parent=source.world.characters.front();
    const auto id=parent.id,other=source.world.characters[1].id;
    Character child;
    child.id=998878; child.parentIds={id,other}; child.civilization.character=child.id;
    child.hasBirthMinute=true; child.birthMinute=0; child.alive=true; child.lifeStage=LifeStage::Baby;
    child.needs={.03,.03,.85,.03,.03}; child.development.health=1;
    applyLifeStageProfile(child,LifeStage::Baby);
    parent.needs={.02,.02,.02,.02,.02};
    const GridPos home=source.runtime.at(id).pos,far={home.x+4,home.y};
    source.world.characters.push_back(child);
    assert(source.genealogy.registerBirth(child.id,id,other));
    source.runtime[child.id].pos=home;
    auto issue=[&](SimulationStateSnapshot& s, ParentingAction action){
        auto& r=s.runtime.at(id);
        r.pendingContext.clear(); auto& p=r.pendingContext;
        p.token=s.nextContextActionToken++; p.kind=ContextActionKind::Parenting;
        p.parentingAction=action; p.parentingTarget=child.id; p.issuedMinute=s.world.minute;
        p.hasSpatialTarget=true; p.targetPos=home; return p.token;
    };
    const auto initialToken=issue(source,ParentingAction::PutToSleep);
    assert(setup.restoreSnapshot(source));
    setup.setExternalPhysicalExecution(true);
    assert(setup.completeExternalContextAction(id,initialToken,home));
    const auto asleep=setup.captureSnapshot();
    assert(asleep.runtime.at(child.id).dependentRest.active());
    // Unsettled, asleep, actually woken, external miss, external real arrival,
    // another valid care action, and another parent who did not put the child to bed.
    auto woken=asleep;
    woken.world.characters.back().needs.thirst=1.0;
    assert(setup.restoreSnapshot(woken));
    setup.step(); woken=setup.captureSnapshot();
    assert(!woken.runtime.at(child.id).dependentRest.active());
    for(int lane=0;lane<7;++lane){
        auto s=lane==0?source:(lane==2?woken:asleep);
        auto token=issue(s,lane==5?ParentingAction::Comfort:ParentingAction::Play);
        const auto actor=lane==6?other:id;
        if(lane==6){
            s.runtime.at(other).pendingContext=s.runtime.at(id).pendingContext;
            s.runtime.at(id).pendingContext.clear();
            s.runtime.at(other).pos=home;
        }
        if(lane==3 ||lane==4) s.runtime.at(actor).pos=far;
        std::vector<std::uint8_t> bytes; assert(encodeSimulationSnapshot(s,bytes));
        SimulationStateSnapshot decoded; assert(decodeSimulationSnapshot(bytes,decoded));
        Simulation run(909090); assert(run.restoreSnapshot(decoded));
        run.setExternalPhysicalExecution(true);
        int performed=0,rejected=0;
        run.onCoreContextOutcome([&](const CoreContextOutcomeEvent& e){
            if(e.token==token &&e.actor==actor &&e.target==child.id){
                performed+=e.code==CoreContextOutcomeCode::ParentingPerformed;
                rejected+=e.code==CoreContextOutcomeCode::ParentingRejected;
            }
        });
        const auto before=s.world.characters.back().development;
        const auto a=s.relationships.find(actor,child.id),b=s.relationships.find(child.id,actor);
        assert(run.completeExternalContextAction(actor,token,lane==3?far:home)==(lane!=3));
        const auto end=run.captureSnapshot();
        const bool awakePlay=lane==0 ||lane==2,asleepPlay=lane==1 ||lane==4 ||lane==6;
        assert(performed==(awakePlay ||lane==5) && rejected==asleepPlay);
        const auto& now=end.world.characters.back().development;
        if(awakePlay)assert(now.socialSkill>before.socialSkill);
        if(asleepPlay ||lane==3){
            assert(now.socialSkill==before.socialSkill &&now.attachment==before.attachment
                &&now.confidence==before.confidence &&now.stress==before.stress);
            const auto aa=end.relationships.find(actor,child.id),bb=end.relationships.find(child.id,actor);
            assert(bool(a)==bool(aa) &&bool(b)==bool(bb));
            assert((!a ||a->affection==aa->affection) &&(!b ||b->comfort==bb->comfort));
            assert(end.runtime.at(child.id).dependentRest.remainingMinutes==
                s.runtime.at(child.id).dependentRest.remainingMinutes);
        }
        const auto& er=end.runtime.at(actor);
        if(lane==3){assert(er.pendingContext.token==token &&sameGridPos(er.pos,far));}
        if(asleepPlay){
            assert(!er.pendingContext.active() &&sameGridPos(er.pos,home));
            assert(er.plan.size()==1 &&er.plan.front().type==ActionType::Idle
                &&er.plan.front().remainingTicks==5);
            assert(!run.completeExternalContextAction(actor,token,home) &&rejected==1);
        }
    }
}

// A saved escort is physical custody authorized by its matching ToiletAssist
// phase token, or by the approved critical-survival preemption path that pauses
// the return leg and issues a real urgent provision action (Retrieve/Gather/
// Explore/Hunt of PlantFood or Water). Corrupted unrelated active waiting tokens
// and mismatched target/site/direction must never encode or restore as custody.
static void checkEscortRequiresMatchingPendingAuthority()
{
    Simulation setup(909090);
    setup.setupNewGame();
    auto source=setup.captureSnapshot();
    const CharacterId actorId=source.world.characters[0].id;
    const CharacterId otherId=source.world.characters[1].id;
    Character child;
    child.id=998879; child.parentIds={actorId,otherId}; child.civilization.character=child.id;
    child.hasBirthMinute=true; child.birthMinute=0; child.alive=true; child.lifeStage=LifeStage::Toddler;
    child.needs={.05,.05,.05,.05,.05}; child.development.health=1;
    applyLifeStageProfile(child,LifeStage::Toddler);
    source.world.characters.push_back(child);
    assert(source.genealogy.registerBirth(child.id,actorId,otherId));
    const GridPos home=source.runtime.at(actorId).pos;
    source.runtime[child.id].pos=home;
    PrimitiveSanitationSite site;
    site.id=7001; site.kind=PrimitiveSanitationSiteKind::DesignatedArea;
    site.pos=home; site.establishedBy=actorId; site.establishedMinute=source.world.minute;
    site.active=true;
    source.world.primitiveSanitationSites.push_back(site);
    StorageSite storage;
    storage.id=7002; storage.pos=home;
    storage.inventory.add({ItemKind::RawMaterial,MaterialKind::PlantFood,5,0.8,1.0});
    source.world.storageSites.push_back(storage);
    auto& runtime=source.runtime.at(actorId);
    runtime.pos=home; runtime.goal=Goal::Idle; runtime.plan.clear(); runtime.actionIndex=0;
    runtime.pendingContext.clear();
    auto issueToiletAssist=[&](SimulationStateSnapshot& s){
        auto& r=s.runtime.at(actorId);
        r.pendingContext.clear();
        auto& p=r.pendingContext;
        p.token=s.nextContextActionToken++;
        p.kind=ContextActionKind::Parenting;
        p.parentingAction=ParentingAction::ToiletAssist;
        p.parentingTarget=child.id;
        p.sanitationSiteId=site.id;
        p.civilization.hasFacilityTarget=true;
        p.civilization.facilityTargetPos=home;
        p.issuedMinute=s.world.minute;
    };
    // The matching outbound ToiletAssist token authorizes the recorded custody.
    auto valid=source;
    issueToiletAssist(valid);
    valid.runtime.at(actorId).dependentEscort={child.id,home,site.id,valid.world.minute,false};
    assert(validDependentEscorts(valid));
    std::vector<std::uint8_t> bytes;
    assert(encodeSimulationSnapshot(valid,bytes));
    SimulationStateSnapshot decoded;
    assert(decodeSimulationSnapshot(bytes,decoded));

    // An approved survival preemption pauses custody on its return leg and then
    // issues a real urgent provision command (stored food Retrieve) while the
    // dependent is still escorted. This legitimate state must save and restore.
    auto survival=valid;
    survival.runtime.at(actorId).dependentEscort.returning=true;
    auto& provision=survival.runtime.at(actorId).pendingContext;
    provision.clear();
    provision.token=survival.nextContextActionToken++;
    provision.kind=ContextActionKind::Civilization;
    provision.issuedMinute=survival.world.minute;
    provision.civilization.intent=CivilizationIntent::Retrieve;
    provision.civilization.material=MaterialKind::PlantFood;
    provision.civilization.item=ItemKind::RawMaterial;
    provision.civilization.storage=storage.id;
    provision.civilization.quantity=2;
    provision.civilization.utility=1.0;
    assert(validDependentEscorts(survival));
    std::vector<std::uint8_t> survivalBytes;
    assert(encodeSimulationSnapshot(survival,survivalBytes));
    assert(!survivalBytes.empty());
    SimulationStateSnapshot survivalDecoded;
    assert(decodeSimulationSnapshot(survivalBytes,survivalDecoded));
    std::vector<std::uint8_t> reencoded;
    assert(encodeSimulationSnapshot(survivalDecoded,reencoded));
    assert(reencoded==survivalBytes);
    Simulation survivalRun(909090);
    assert(survivalRun.restoreSnapshot(survivalDecoded));

    // A paused return with no active pending action is the approved state while
    // the resident fulfils another need before the pending return is resumed.
    auto paused=valid;
    paused.runtime.at(actorId).pendingContext.clear();
    paused.runtime.at(actorId).dependentEscort.returning=true;
    assert(validDependentEscorts(paused));
    std::vector<std::uint8_t> pausedBytes;
    assert(encodeSimulationSnapshot(paused,pausedBytes));

    // Replacing the pending authority with an unrelated active Social action
    // leaves the escort active with no authorizing token.
    auto mismatched=valid;
    {
        auto& pending=mismatched.runtime.at(actorId).pendingContext;
        pending.clear();
        pending.token=mismatched.nextContextActionToken++;
        pending.kind=ContextActionKind::Social;
        pending.issuedMinute=mismatched.world.minute;
        pending.social.target=otherId;
        pending.social.intent=SocialIntent::Approach;
    }
    assert(mismatched.runtime.at(actorId).dependentEscort.active());
    assert(!validDependentEscorts(mismatched));
    // A rejected save must not clobber the caller's last valid saved bytes.
    std::vector<std::uint8_t> rejected=bytes;
    assert(!encodeSimulationSnapshot(mismatched,rejected));
    assert(rejected==bytes);

    // ToiletAssist target, sanitation site and outbound/return direction must
    // match the escort record exactly.
    auto wrongTarget=valid;
    wrongTarget.runtime.at(actorId).pendingContext.parentingTarget=otherId;
    assert(!validDependentEscorts(wrongTarget));
    auto wrongSite=valid;
    wrongSite.runtime.at(actorId).pendingContext.sanitationSiteId=site.id+1;
    assert(!validDependentEscorts(wrongSite));
    auto wrongDirection=valid;
    wrongDirection.runtime.at(actorId).dependentEscort.returning=true;
    assert(!validDependentEscorts(wrongDirection));
    auto returningToken=valid;
    returningToken.runtime.at(actorId).dependentEscort.returning=true;
    returningToken.runtime.at(actorId).pendingContext.civilization.quantity=2;
    assert(validDependentEscorts(returningToken));

    // Only a real urgent provision shape is allowed during the paused return.
    auto plannedWork=survival;
    plannedWork.runtime.at(actorId).pendingContext.civilization.intent=CivilizationIntent::Craft;
    assert(!validDependentEscorts(plannedWork));
    auto unknownMaterial=survival;
    unknownMaterial.runtime.at(actorId).pendingContext.civilization.material=MaterialKind::Wood;
    assert(!validDependentEscorts(unknownMaterial));
    auto retrievalWithoutStorage=survival;
    retrievalWithoutStorage.runtime.at(actorId).pendingContext.civilization.storage=0;
    assert(!validDependentEscorts(retrievalWithoutStorage));
    auto retrievalWithoutQuantity=survival;
    retrievalWithoutQuantity.runtime.at(actorId).pendingContext.civilization.quantity=0;
    assert(!validDependentEscorts(retrievalWithoutQuantity));
    auto outboundProvision=survival;
    outboundProvision.runtime.at(actorId).dependentEscort.returning=false;
    assert(!validDependentEscorts(outboundProvision));

    // Every real provision shape Core can issue during the paused return stays
    // valid: Retrieve/Gather/Explore of PlantFood or Water, and Hunt of
    // PlantFood only. Hunt is issued solely as PlantFood qty 1 against a real
    // live prey (CivilizationDecision bestHuntDecisionAtPosition).
    struct ProvisionShape
    {
        CivilizationIntent intent; MaterialKind material;
        StorageId storage; int quantity; ResourceNodeId node;
    };
    const ProvisionShape provisionShapes[]={
        {CivilizationIntent::Retrieve,MaterialKind::PlantFood,storage.id,2,0},
        {CivilizationIntent::Retrieve,MaterialKind::Water,storage.id,1,0},
        {CivilizationIntent::Gather,MaterialKind::PlantFood,0,3,7003},
        {CivilizationIntent::Gather,MaterialKind::Water,0,3,7004},
        {CivilizationIntent::Explore,MaterialKind::PlantFood,0,0,0},
        {CivilizationIntent::Explore,MaterialKind::Water,0,0,0},
        {CivilizationIntent::Hunt,MaterialKind::PlantFood,0,1,12637703181262913546ULL}
    };
    for(const auto& shape:provisionShapes){
        auto shaped=survival;
        auto& provision=shaped.runtime.at(actorId).pendingContext.civilization;
        provision.intent=shape.intent; provision.material=shape.material;
        provision.storage=shape.storage; provision.quantity=shape.quantity;
        provision.resourceNode=shape.node;
        assert(validDependentEscorts(shaped));
        std::vector<std::uint8_t> shapedBytes;
        assert(encodeSimulationSnapshot(shaped,shapedBytes));
        assert(!shapedBytes.empty());
        SimulationStateSnapshot shapedDecoded;
        assert(decodeSimulationSnapshot(shapedBytes,shapedDecoded));
    }

    // Corrupt Hunt authority: mutating only the material of the real Hunt
    // PlantFood shape to Water must be rejected as custody authority, and a
    // rejected save must leave the previous valid saved bytes untouched.
    auto huntFood=survival;
    {
        auto& provision=huntFood.runtime.at(actorId).pendingContext.civilization;
        provision.intent=CivilizationIntent::Hunt;
        provision.material=MaterialKind::PlantFood;
        provision.storage=0; provision.quantity=1;
        provision.resourceNode=12637703181262913546ULL;
    }
    assert(validDependentEscorts(huntFood));
    std::vector<std::uint8_t> huntBytes;
    assert(encodeSimulationSnapshot(huntFood,huntBytes));
    assert(!huntBytes.empty());
    auto huntWater=huntFood;
    huntWater.runtime.at(actorId).pendingContext.civilization.material=MaterialKind::Water;
    assert(!validDependentEscorts(huntWater));
    std::vector<std::uint8_t> rejectedHunt=huntBytes;
    assert(!encodeSimulationSnapshot(huntWater,rejectedHunt));
    assert(rejectedHunt==huntBytes);
}

int main()
{
    checkPlayDuringDependentRest();
    checkEscortRequiresMatchingPendingAuthority();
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
