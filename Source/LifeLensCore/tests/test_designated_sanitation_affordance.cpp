#include <cassert>
#include <string>
#include <vector>

#include "lifelens/CivilizationDecision.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

namespace {

Simulation makeUrgentToiletSimulation(std::uint64_t seed)
{
    Simulation simulation(seed);
    simulation.setupNewGame();
    simulation.setExternalPhysicalExecution(true);
    simulation.world().minute=481;
    for(auto& resident:simulation.world().characters){
        resident.needs={0.01,0.01,0.01,0.01,0.01};
    }
    simulation.world().characters.front().needs.bladder=0.99;
    simulation.runMinutes(5);
    return simulation;
}

const PrimitiveSanitationSite* siteById(
    const World& world,
    SanitationSiteId siteId)
{
    return findPrimitiveSanitationSite(world.primitiveSanitationSites,siteId);
}


bool sameTestTile(GridPos a,GridPos b)
{
    return a.x==b.x && a.y==b.y;
}

std::vector<std::uint8_t> sanitationSnapshotBytes(const Simulation& simulation)
{
    std::vector<std::uint8_t> bytes;
    std::string error;
    assert(encodeSimulationSnapshot(simulation.captureSnapshot(),bytes,&error));
    return bytes;
}

void verifyRemoteSiteDoesNotBlockNativeDesignation()
{
    Simulation simulation(8080);
    simulation.setupNewGame();
    auto& world=simulation.world();
    world.minute=600;
    auto& builder=world.characters.front();
    const auto actor=builder.id;
    for(auto& resident:world.characters){
        resident.needs={0.01,0.01,0.01,0.01,0.01};
        if(resident.id!=actor) resident.alive=false;
    }
    builder.civilization.craftingSkill=1.0;
    builder.personality.conscientiousness=1.0;
    builder.personality.orderliness=1.0;
    builder.civilization.knowledge.learn(
        TechniqueId::DesignatedSanitationArea,KnowledgeLevel::Reproducible,0.86);
    GridPos origin{};
    assert(simulation.runtimePosition(actor,origin));
    const GridPos distant{origin.x+3*SettlementServiceRadiusGrid,origin.y};
    world.primitiveSanitationSites.push_back({
        81,PrimitiveSanitationSiteKind::DesignatedArea,distant,actor,599,true,0});

    simulation.runMinutes(1);
    const auto issued=simulation.observePendingContextAction(actor);
    assert(issued.active && issued.hasSpatialTarget);
    assert(issued.kind==ContextActionKind::Civilization);
    assert(issued.civilizationIntent==CivilizationIntent::Craft);
    assert(issued.technique==TechniqueId::DesignatedSanitationArea);
    assert(issued.quantity==0); // Designation has no material debit.
    assert(!sameTestTile(issued.targetPos,origin));
    assert(manhattan(issued.targetPos,distant)>SettlementServiceRadiusGrid);
    assert(world.primitiveSanitationSites.size()==1); // Admission did not materialize it.

    const auto checkpoint=sanitationSnapshotBytes(simulation);
    SimulationStateSnapshot decoded;
    std::string error;
    assert(decodeSimulationSnapshot(checkpoint,decoded,&error));
    Simulation replay(1);
    assert(replay.restoreSnapshot(decoded,&error));
    assert(sanitationSnapshotBytes(replay)==checkpoint);

    // Another builder completes an active site while this actor's token is
    // already en route. It belongs to the target service area and must block
    // the pending duplicate without retargeting it or recording new use.
    auto occupied=decoded;
    const GridPos competingSite{issued.targetPos.x+2,issued.targetPos.y};
    occupied.world.primitiveSanitationSites.push_back({
        82,PrimitiveSanitationSiteKind::DesignatedArea,competingSite,
        world.characters.back().id,600,true,0});
    Simulation duplicate(1);
    assert(duplicate.restoreSnapshot(occupied,&error));
    assert(duplicate.observePendingContextAction(actor).token==issued.token);

    bool physicallyMoved=false;
    bool settled=false;
    for(int i=0;i<40;++i){
        simulation.runMinutes(1);
        replay.runMinutes(1);
        assert(sanitationSnapshotBytes(replay)==sanitationSnapshotBytes(simulation));
        GridPos current{};
        assert(simulation.runtimePosition(actor,current));
        physicallyMoved=physicallyMoved||!sameTestTile(current,origin);
        const auto next=simulation.observePendingContextAction(actor);
        if(next.token==issued.token) assert(sameTestTile(next.targetPos,issued.targetPos));
        if(world.primitiveSanitationSites.size()==2){
            const auto& local=world.primitiveSanitationSites.back();
            assert(physicallyMoved);
            assert(gridWithinRadius(current,issued.targetPos,1)); // Existing native access radius.
            assert(sameTestTile(local.pos,issued.targetPos));
            assert(local.id!=81 && local.establishedBy==actor && local.useCount==0);
            assert(local.establishedMinute>=issued.issuedMinute);
            assert(next.token!=issued.token);
            settled=true;
            break;
        }
        if(next.token!=issued.token) break;
    }
    assert(settled);
    const auto* remote=siteById(world,81);
    assert(remote && remote->active && remote->useCount==0 && sameTestTile(remote->pos,distant));
    for(int i=0;i<40&&duplicate.observePendingContextAction(actor).token==issued.token;++i)
        duplicate.runMinutes(1);
    assert(duplicate.observePendingContextAction(actor).token!=issued.token);
    assert(duplicate.world().primitiveSanitationSites.size()==2);
    const auto* existing=siteById(duplicate.world(),82);
    assert(existing && existing->active && existing->useCount==0
        && sameTestTile(existing->pos,competingSite));
}

} // namespace

int main()
{
    verifyRemoteSiteDoesNotBlockNativeDesignation();
    // Reproducible personal knowledge makes site establishment a real Craft
    // candidate. Knowledge itself still does not mutate World state.
    World world(8080);
    world.minute=600;
    Character builder;
    builder.id=11;
    builder.civilization.character=builder.id;
    builder.civilization.craftingSkill=0.8;
    builder.personality.conscientiousness=0.8;
    builder.personality.orderliness=0.8;
    builder.civilization.knowledge.learn(
        TechniqueId::DesignatedSanitationArea,
        KnowledgeLevel::Reproducible,
        0.86);

    assert(world.primitiveSanitationSites.empty());
    const CivilizationUtilityDecision craft=bestCraftDecision(world,builder);
    assert(craft.intent==CivilizationIntent::Craft);
    assert(craft.technique==TechniqueId::DesignatedSanitationArea);
    assert(world.primitiveSanitationSites.empty());

    const CivilizationExecutionResult established=
        executeCivilizationDecision(world,builder,craft);
    assert(established.executed);
    assert(established.success);
    assert(established.event.type==CivilizationEventType::Crafted);
    assert(established.event.technique==TechniqueId::DesignatedSanitationArea);
    assert(established.sanitationSiteId!=0);
    assert(world.primitiveSanitationSites.size()==1);
    assert(world.objects.empty());

    const PrimitiveSanitationSite* establishedSite=
        siteById(world,established.sanitationSiteId);
    assert(establishedSite!=nullptr);
    assert(establishedSite->active);
    assert(establishedSite->establishedBy==builder.id);
    assert(establishedSite->pos.x==established.sanitationSitePos.x);
    assert(establishedSite->pos.y==established.sanitationSitePos.y);
    assert(establishedSite->useCount==0);

    // An active site suppresses duplicate establishment. The civilization
    // layer must not multiply facilities merely because several residents know
    // the same technique.
    const CivilizationUtilityDecision duplicate=bestCraftDecision(world,builder);
    assert(duplicate.technique!=TechniqueId::DesignatedSanitationArea);
    const std::size_t siteCountBefore=world.primitiveSanitationSites.size();
    assert(!establishDesignatedSanitationArea(
        world.seed,builder,world.environmentalResidues,
        world.primitiveSanitationSites,world.minute).established);
    assert(world.primitiveSanitationSites.size()==siteCountBefore);

    // C6: sanitation construction is settlement-local. An existing site in one
    // lived area must suppress duplicates there, but it must not globally lock
    // every later settlement out of establishing its own local sanitation.
    World multiSettlementWorld(8082);
    multiSettlementWorld.minute=600;
    Character firstBuilder=builder;
    firstBuilder.id=21;
    firstBuilder.civilization.character=firstBuilder.id;
    Character remoteBuilder=builder;
    remoteBuilder.id=22;
    remoteBuilder.civilization.character=remoteBuilder.id;
    const GridPos firstReference{0,0};
    const GridPos remoteSettlementReference{
        SettlementServiceRadiusGrid*4,
        SettlementServiceRadiusGrid*2
    };
    const auto firstLocalSite=establishDesignatedSanitationArea(
        multiSettlementWorld.seed,firstBuilder,
        multiSettlementWorld.environmentalResidues,
        multiSettlementWorld.primitiveSanitationSites,
        multiSettlementWorld.minute,firstReference,
        SettlementServiceRadiusGrid);
    assert(firstLocalSite.established);
    assert(!canEstablishDesignatedSanitationArea(
        multiSettlementWorld.seed,firstBuilder,
        multiSettlementWorld.environmentalResidues,
        multiSettlementWorld.primitiveSanitationSites,
        multiSettlementWorld.minute,firstReference,
        SettlementServiceRadiusGrid));
    assert(canEstablishDesignatedSanitationArea(
        multiSettlementWorld.seed,remoteBuilder,
        multiSettlementWorld.environmentalResidues,
        multiSettlementWorld.primitiveSanitationSites,
        multiSettlementWorld.minute,remoteSettlementReference,
        SettlementServiceRadiusGrid));
    const auto remoteLocalSite=establishDesignatedSanitationArea(
        multiSettlementWorld.seed,remoteBuilder,
        multiSettlementWorld.environmentalResidues,
        multiSettlementWorld.primitiveSanitationSites,
        multiSettlementWorld.minute,remoteSettlementReference,
        SettlementServiceRadiusGrid);
    assert(remoteLocalSite.established);
    assert(remoteLocalSite.siteId!=firstLocalSite.siteId);
    assert(multiSettlementWorld.primitiveSanitationSites.size()==2);
    assert(manhattan(firstLocalSite.pos,remoteLocalSite.pos)>SettlementServiceRadiusGrid);
    // Compatibility callers that do not provide a local radius retain the
    // previous global-single-site contract.
    assert(!canEstablishDesignatedSanitationArea(
        multiSettlementWorld.seed,remoteBuilder,
        multiSettlementWorld.environmentalResidues,
        multiSettlementWorld.primitiveSanitationSites,
        multiSettlementWorld.minute,remoteSettlementReference));

    Character unskilled;
    unskilled.id=12;
    unskilled.civilization.character=unskilled.id;
    World unskilledWorld(8081);
    unskilledWorld.minute=600;
    assert(!canEstablishDesignatedSanitationArea(
        unskilledWorld.seed,unskilled,unskilledWorld.environmentalResidues,
        unskilledWorld.primitiveSanitationSites,unskilledWorld.minute));
    assert(!establishDesignatedSanitationArea(
        unskilledWorld.seed,unskilled,unskilledWorld.environmentalResidues,
        unskilledWorld.primitiveSanitationSites,unskilledWorld.minute).established);
    assert(unskilledWorld.primitiveSanitationSites.empty());

    // Runtime resolution prefers the Core-owned designated site. If that site
    // is invalidated, resolution returns to an unstructured emergency target.
    const SanitationUseTarget designatedTarget=resolveSanitationUseTarget(
        world.seed,builder,world.environmentalResidues,
        world.primitiveSanitationSites,world.minute);
    assert(designatedTarget.kind==SanitationUseTargetKind::DesignatedArea);
    assert(designatedTarget.siteId==established.sanitationSiteId);
    assert(designatedTarget.pos.x==establishedSite->pos.x);
    assert(designatedTarget.pos.y==establishedSite->pos.y);

    PrimitiveSanitationSite* mutableSite=findPrimitiveSanitationSite(
        world.primitiveSanitationSites,established.sanitationSiteId);
    assert(mutableSite!=nullptr);
    mutableSite->active=false;
    const SanitationUseTarget fallbackTarget=resolveSanitationUseTarget(
        world.seed,builder,world.environmentalResidues,
        world.primitiveSanitationSites,world.minute);
    assert(fallbackTarget.kind==SanitationUseTargetKind::EmergencyOutdoor);
    assert(fallbackTarget.siteId==0);

    // A designated sanitation site is a local service, not a world-global
    // teleport magnet. Local resolution prefers the nearest active site inside
    // the caller-provided service radius and falls back outdoors when every
    // site is too far away.
    mutableSite->active=true;
    const GridPos localReference=establishedSite->pos;
    const SanitationSiteId localSiteId=establishedSite->id;
    PrimitiveSanitationSite secondSite=*establishedSite;
    secondSite.id=localSiteId+100;
    secondSite.pos={
        localReference.x+SettlementServiceRadiusGrid+20,
        localReference.y};
    world.primitiveSanitationSites.push_back(secondSite);

    const SanitationUseTarget localDesignated=
        resolveSanitationUseTarget(
            world.seed,builder,world.environmentalResidues,
            world.primitiveSanitationSites,world.minute,
            localReference,SettlementServiceRadiusGrid);
    assert(localDesignated.kind==SanitationUseTargetKind::DesignatedArea);
    assert(localDesignated.siteId==localSiteId);

    const GridPos remoteReference{
        secondSite.pos.x+SettlementServiceRadiusGrid+20,
        secondSite.pos.y};
    const SanitationUseTarget remoteFallback=
        resolveSanitationUseTarget(
            world.seed,builder,world.environmentalResidues,
            world.primitiveSanitationSites,world.minute,
            remoteReference,SettlementServiceRadiusGrid);
    assert(remoteFallback.kind==SanitationUseTargetKind::EmergencyOutdoor);
    assert(remoteFallback.siteId==0);
    assert(
        manhattan(remoteFallback.pos,remoteReference)
        <manhattan(localReference,remoteReference));

    world.primitiveSanitationSites.resize(1);

    // External execution must carry the same site identity and GridPos all the
    // way to Core ACK. A stale ID or wrong position fails closed with no needs,
    // use-count or environmental mutation.
    Simulation simulation=makeUrgentToiletSimulation(8181);
    Character& actor=simulation.world().characters.front();
    const CharacterId actorId=actor.id;
    actor.civilization.knowledge.learn(
        TechniqueId::DesignatedSanitationArea,
        KnowledgeLevel::Reproducible,
        0.90);
    GridPos runtimeStart{};
    assert(simulation.runtimePosition(actorId,runtimeStart));
    const PrimitiveSanitationSiteCreationResult runtimeSite=
        establishDesignatedSanitationArea(
            simulation.world().seed,actor,
            simulation.world().environmentalResidues,
            simulation.world().primitiveSanitationSites,
            simulation.world().minute,runtimeStart);
    assert(runtimeSite.established);

    SanitationUseTarget runtimeTarget;
    assert(simulation.sanitationUseTarget(actorId,runtimeTarget));
    assert(runtimeTarget.kind==SanitationUseTargetKind::DesignatedArea);
    assert(runtimeTarget.siteId==runtimeSite.siteId);
    assert(runtimeTarget.pos.x==runtimeSite.pos.x);
    assert(runtimeTarget.pos.y==runtimeSite.pos.y);

    const ResidentObservation pending=simulation.observeResident(actorId);
    assert(pending.activityKind==ObservedActivityKind::Physical);
    assert(pending.physicalGoal==Goal::UseToilet);

    const double bladderBefore=actor.needs.bladder;
    const std::size_t residueBefore=simulation.observeEnvironment().totalResidues;
    assert(!simulation.completeExternalPhysicalAction(
        actorId,false,runtimeTarget.pos,runtimeTarget.siteId+1000));
    assert(actor.needs.bladder==bladderBefore);
    assert(simulation.observeEnvironment().totalResidues==residueBefore);
    assert(siteById(simulation.world(),runtimeTarget.siteId)->useCount==0);

    const GridPos wrongPosition{runtimeTarget.pos.x+1,runtimeTarget.pos.y};
    assert(!simulation.completeExternalPhysicalAction(
        actorId,false,wrongPosition,runtimeTarget.siteId));
    assert(actor.needs.bladder==bladderBefore);
    assert(simulation.observeEnvironment().totalResidues==residueBefore);
    assert(siteById(simulation.world(),runtimeTarget.siteId)->useCount==0);

    assert(simulation.completeExternalPhysicalAction(
        actorId,false,runtimeTarget.pos,runtimeTarget.siteId));
    assert(actor.needs.bladder<bladderBefore);
    const PrimitiveSanitationSite* usedSite=
        siteById(simulation.world(),runtimeTarget.siteId);
    assert(usedSite!=nullptr);
    assert(usedSite->useCount==1);

    GridPos runtimePosition{};
    assert(simulation.runtimePosition(actorId,runtimePosition));
    assert(runtimePosition.x==runtimeTarget.pos.x);
    assert(runtimePosition.y==runtimeTarget.pos.y);

    const EnvironmentObservation environment=simulation.observeEnvironment();
    assert(environment.totalResidues==residueBefore+1);
    bool residueAtSite=false;
    for(const auto& residue:environment.residues){
        if(residue.sourceCharacter==actorId
           && residue.pos.x==runtimeTarget.pos.x
           && residue.pos.y==runtimeTarget.pos.y){
            residueAtSite=true;
            break;
        }
    }
    assert(residueAtSite);

    // The site is full Core state: binary snapshot v5 preserves stable identity,
    // exact GridPos, active flag and accumulated use count.
    const SimulationStateSnapshot captured=simulation.captureSnapshot();
    std::vector<std::uint8_t> bytes;
    std::string error;
    assert(encodeSimulationSnapshot(captured,bytes,&error));
    assert(error.empty());

    SimulationStateSnapshot decoded;
    assert(decodeSimulationSnapshot(bytes,decoded,&error));
    assert(error.empty());
    assert(decoded.world.primitiveSanitationSites.size()==1);

    Simulation restored(1);
    assert(restored.restoreSnapshot(decoded,&error));
    assert(error.empty());
    const PrimitiveSanitationSite* restoredSite=
        siteById(restored.world(),runtimeTarget.siteId);
    assert(restoredSite!=nullptr);
    assert(restoredSite->active);
    assert(restoredSite->pos.x==runtimeTarget.pos.x);
    assert(restoredSite->pos.y==runtimeTarget.pos.y);
    assert(restoredSite->useCount==1);

    restored.world().primitiveSanitationSites.front().active=false;
    SanitationUseTarget restoredFallback;
    assert(restored.sanitationUseTarget(actorId,restoredFallback));
    assert(restoredFallback.kind==SanitationUseTargetKind::EmergencyOutdoor);
    assert(restoredFallback.siteId==0);

    return 0;
}
