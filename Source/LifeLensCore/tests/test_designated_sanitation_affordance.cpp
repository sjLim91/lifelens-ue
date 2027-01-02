#include <cassert>
#include <string>
#include <vector>

#include "lifelens/CivilizationDecision.h"
#include "lifelens/Simulation.h"
#include "lifelens/ResidentCivilizationOutcomeLearning.h"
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


std::vector<std::uint8_t> encodeSanitationCheckpoint(const Simulation& simulation)
{
    std::vector<std::uint8_t> bytes;
    std::string error;
    assert(encodeSimulationSnapshot(simulation.captureSnapshot(),bytes,&error));
    return bytes;
}

void verifyNativeDesignationUsesLocalServiceRadius()
{
    Simulation live(8080);
    live.setupNewGame();
    auto& world=live.world();
    world.minute=600;
    auto& builder=world.characters.front();
    const CharacterId actor=builder.id;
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
    assert(live.runtimePosition(actor,origin));
    const GridPos far{origin.x+3*SettlementServiceRadiusGrid,origin.y};
    world.primitiveSanitationSites.push_back({
        81,PrimitiveSanitationSiteKind::DesignatedArea,far,actor,599,true,0});
    live.runMinutes(1);
    const auto plan=live.observePendingContextAction(actor);
    assert(plan.active && plan.hasSpatialTarget && plan.token!=0);
    assert(plan.kind==ContextActionKind::Civilization);
    assert(plan.civilizationIntent==CivilizationIntent::Craft);
    assert(plan.technique==TechniqueId::DesignatedSanitationArea);
    assert(plan.quantity==0 && world.primitiveSanitationSites.size()==1);
    assert(manhattan(plan.targetPos,origin)>0);
    assert(manhattan(plan.targetPos,far)>SettlementServiceRadiusGrid);

    const auto checkpoint=encodeSanitationCheckpoint(live);
    SimulationStateSnapshot decoded;
    std::string error;
    assert(decodeSimulationSnapshot(checkpoint,decoded,&error));
    Simulation replay(1);
    assert(replay.restoreSnapshot(decoded,&error));
    assert(encodeSanitationCheckpoint(replay)==checkpoint);

    // A remote facility may coexist only with learned construction. A lost
    // technique or an experiment must not acquire fabricated attempt history.
    for(const bool experiment:{false,true}){
        auto other=decoded;
        auto& learner=other.world.characters.front();
        auto& issued=other.runtime.at(actor).pendingContext;
        if(experiment){
            issued.civilization.intent=CivilizationIntent::Experiment;
            issued.civilization.experiment=ExperimentKind::DesignateSanitationArea;
        }else{
            learner.civilization.knowledge=KnowledgeState{};
            learner.civilization.knowledge.learn(
                TechniqueId::DesignatedSanitationArea,KnowledgeLevel::Observed,0.2);
        }
        Simulation negative(1);
        assert(negative.restoreSnapshot(other,&error));
        const auto outcome=actionExperienceProposition(
            civilizationActionExperienceKey(issued.civilization).c_str());
        const auto count=[&](){
            const auto* belief=negative.world().characters.front().beliefs.find(0,outcome);
            return belief?belief->supportCount+belief->contradictionCount:0;
        };
        const auto before=count();
        for(int i=0;i<40 && negative.observePendingContextAction(actor).token==plan.token;++i)
            negative.step();
        assert(negative.observePendingContextAction(actor).token!=plan.token);
        assert(negative.world().primitiveSanitationSites.size()==1 && count()==before);
    }

    // Existing nearby service appears after issuance, not before planning.
    const GridPos near{plan.targetPos.x+2,plan.targetPos.y};
    assert(manhattan(near,plan.targetPos)<SettlementServiceRadiusGrid);
    decoded.world.primitiveSanitationSites.push_back({
        82,PrimitiveSanitationSiteKind::DesignatedArea,near,
        world.characters.back().id,600,true,0});
    Simulation blocked(1);
    assert(blocked.restoreSnapshot(decoded,&error));
    assert(blocked.observePendingContextAction(actor).token==plan.token);

    bool moved=false;
    bool installed=false;
    for(int i=0;i<40;++i){
        live.runMinutes(1);
        replay.runMinutes(1);
        assert(encodeSanitationCheckpoint(replay)==encodeSanitationCheckpoint(live));
        GridPos current{};
        assert(live.runtimePosition(actor,current));
        moved=moved||manhattan(current,origin)>0;
        const auto next=live.observePendingContextAction(actor);
        if(next.token==plan.token) assert(manhattan(next.targetPos,plan.targetPos)==0);
        if(world.primitiveSanitationSites.size()>1){
            assert(world.primitiveSanitationSites.size()==2);
            const auto& local=world.primitiveSanitationSites.back();
            assert(moved && gridWithinRadius(current,plan.targetPos,1));
            assert(manhattan(local.pos,plan.targetPos)==0);
            assert(local.id!=81 && local.establishedBy==actor && local.useCount==0);
            assert(local.active && local.kind==PrimitiveSanitationSiteKind::DesignatedArea);
            assert(local.establishedMinute>=plan.issuedMinute && next.token!=plan.token);
            installed=true;
            break;
        }
        if(next.token!=plan.token) break;
    }
    assert(installed);
    const auto* farSite=siteById(world,81);
    assert(farSite && farSite->active && farSite->useCount==0 && manhattan(farSite->pos,far)==0);

    for(int i=0;i<40 && blocked.observePendingContextAction(actor).token==plan.token;++i)
        blocked.runMinutes(1);
    assert(blocked.observePendingContextAction(actor).token!=plan.token);
    assert(blocked.world().primitiveSanitationSites.size()==2);
    const auto* nearSite=siteById(blocked.world(),82);
    assert(nearSite && nearSite->active && nearSite->useCount==0 && manhattan(nearSite->pos,near)==0);
}

} // namespace

int main()
{
    verifyNativeDesignationUsesLocalServiceRadius();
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
