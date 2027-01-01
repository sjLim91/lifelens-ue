#include <cassert>
#include <cmath>
#include <string>

#include "lifelens/SimulationSnapshotCodec.h"

#include "lifelens/Simulation.h"
#include "lifelens/SimulationCalendar.h"

using namespace lifelens;

static Simulation makeUrgentToiletSimulation(std::uint64_t seed)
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


// A normal generated source and the existing v8/v9 custody contract. The
// fixture is controlled at the first issued drink boundary, not a claim that
// an external client naturally produced a new family or a drink.
struct ExternalEscortBankFixture {
    SimulationStateSnapshot state;
    CharacterId actor=0;
    CharacterId child=7002;
    ResourceNodeId source=0;
    ResourceNodeId otherSource=0;
    GridPos bank{};
    GridPos otherBank{};
};

static Character& externalFixtureResident(World& world,CharacterId id)
{
    const auto it=std::find_if(world.characters.begin(),world.characters.end(),
        [id](const Character& resident){return resident.id==id;});
    assert(it!=world.characters.end());
    return *it;
}

static ResourceNode& externalFixtureWater(World& world,ResourceNodeId id)
{
    const auto it=std::find_if(world.resourceNodes.begin(),world.resourceNodes.end(),
        [id](const ResourceNode& node){return node.id==id;});
    assert(it!=world.resourceNodes.end());
    return *it;
}

static std::vector<std::uint8_t> externalFixtureBytes(const Simulation& simulation)
{
    std::string error;
    std::vector<std::uint8_t> bytes;
    assert(encodeSimulationSnapshot(simulation.captureSnapshot(),bytes,&error));
    assert(error.empty());
    return bytes;
}

static ExternalEscortBankFixture makeExternalEscortBankFixture()
{
    Simulation initializing(50505);
    initializing.setupNewGame();
    ExternalEscortBankFixture f;
    f.state=initializing.captureSnapshot();
    auto& world=f.state.world;
    auto& runtime=f.state.runtime;
    f.actor=world.characters.front().id;
    const auto otherParent=world.characters[1].id;
    const auto home=runtime.at(f.actor).pos;
    const auto pickBanks=[&](){
        for(const auto& node:world.resourceNodes){
            if(node.material!=MaterialKind::Water ||node.maxQuantity<3) continue;
            GridPos access{};
            if(!resolveCivilizationResourceAccessGridPosition(world,node.id,access))
                continue;
            if(!f.source){f.source=node.id;f.bank=access;}
            else if(node.id!=f.source
               && (access.x!=f.bank.x ||access.y!=f.bank.y)){
                f.otherSource=node.id;f.otherBank=access;break;
            }
        }
    };
    pickBanks();
    // If there is no second distinct bank in the initial materialized area,
    // materialize ordinary neighbouring natural chunks, not invented nodes.
    const auto homeChunk=chunkCoordForGrid(home);
    for(int radius=1;radius<=2 && !f.otherSource;++radius){
        for(int y=-radius;y<=radius && !f.otherSource;++y)
            for(int x=-radius;x<=radius && !f.otherSource;++x){
                if(std::abs(x)!=radius &&std::abs(y)!=radius)continue;
                world.materializeNaturalChunk({homeChunk.x+x,homeChunk.y+y});
                pickBanks();
            }
    }
    assert(f.source && f.otherSource);
    for(auto& node:world.resourceNodes){
        if(node.material==MaterialKind::Water)node.quantity=0;
    }
    externalFixtureWater(world,f.source).quantity=3;
    externalFixtureWater(world,f.otherSource).quantity=3;
    const auto* primary=naturalWaterNodeAtAccess(world,f.bank);
    const auto* secondary=naturalWaterNodeAtAccess(world,f.otherBank);
    assert(primary && primary->id==f.source);
    assert(secondary && secondary->id==f.otherSource);

    for(auto& resident:world.characters){
        resident.needs={.04,.04,.04,.04,.04};
        if(resident.id!=f.actor)resident.alive=false;
    }
    auto& parent=externalFixtureResident(world,f.actor);
    parent.civilization.inventory=Inventory{};
    parent.needs.thirst=.99;
    Character child;
    child.id=f.child;child.name="EscortedBaby";child.sex=Sex::Female;
    child.alive=true;child.hasBirthMinute=true;child.birthMinute=world.minute;
    child.lifeStage=LifeStage::Baby;
    child.parentIds={f.actor,otherParent};
    child.civilization.character=child.id;
    child.needs={.04,.96,.04,.04,.04};
    child.development.attachment=.90;
    child.development.health=1;
    applyLifeStageProfile(child,LifeStage::Baby);
    world.characters.push_back(child);
    assert(f.state.genealogy.registerBirth(child.id,f.actor,otherParent));
    f.state.relationships.getOrCreate(f.actor,child.id).affection=.95;
    f.state.relationships.getOrCreate(child.id,f.actor).affection=.95;
    PrimitiveSanitationSite pit;
    pit.id=7001;pit.kind=PrimitiveSanitationSiteKind::DugPit;
    pit.pos=home;pit.establishedBy=f.actor;pit.establishedMinute=world.minute;
    pit.active=true;pit.improvementWork=DugSanitationPitWorkRequired;
    pit.improvedBy=f.actor;pit.improvedMinute=world.minute;
    world.primitiveSanitationSites.push_back(pit);
    SimulationRuntimeSnapshot childRuntime;
    childRuntime.pos=f.bank;
    runtime.emplace(child.id,childRuntime);
    auto& carrier=runtime.at(f.actor);
    carrier.pos=f.bank;
    carrier.goal=Goal::Idle;
    carrier.plan.clear();
    carrier.actionIndex=0;
    carrier.pendingContext.clear();
    carrier.dependentEscort={child.id,home,pit.id,world.minute,true};
    carrier.navigationRoute.clear();
    carrier.navigationRouteIndex=0;
    carrier.navigationHasTarget=false;
    carrier.navigationArrived=false;
    carrier.navigationRouteFailed=false;
    carrier.penaltyUntilMinute=world.minute;
    world.externalPhysicalExecution=true;
    // Let the actual Core planner issue the external wait while the thirsty
    // caregiver is at a generated bank with their dependent. Do not invent
    // a physical plan or use an internal EmergencyUse in the external arm.
    Simulation issuing(50505);
    assert(issuing.restoreSnapshot(f.state));
    bool issued=false;
    for(int i=0;i<12 && !issued;++i){
        issuing.step();
        const auto seen=issuing.observeResident(f.actor);
        issued=seen.activityKind==ObservedActivityKind::Physical
            && seen.physicalGoal==Goal::Drink;
    }
    assert(issued);
    f.state=issuing.captureSnapshot();
    const auto& request=f.state.runtime.at(f.actor);
    assert(request.goal==Goal::Drink && !request.pendingContext.active()
        &&request.plan.size()==1 && request.actionIndex==0
        &&request.plan.front().type==ActionType::Idle
        &&request.plan.front().objectId==0
        &&request.plan.front().remainingTicks==std::numeric_limits<int>::max()-1
        &&request.navigationHasTarget && request.navigationArrived
        &&request.navigationTarget.x==f.bank.x && request.navigationTarget.y==f.bank.y);
    assert(externalFixtureWater(f.state.world,f.source).quantity==3);
    assert(externalFixtureWater(f.state.world,f.otherSource).quantity==3);
    const auto& actualChild=externalFixtureResident(f.state.world,f.child);
    assert(actualChild.alive && actualChild.lifeStage==LifeStage::Baby
        &&actualChild.needs.thirst>=f.state.ruleset.utilityAI.urgentThreshold);
    // Controlled exposure after issuance: it must affect each actual
    // drinker separately without moving the agreed source or destination.
    f.state.world.environmentalResidues.deposit(EnvironmentalResidueKind::HumanWaste,
        f.bank,f.actor,f.state.world.minute,1.0,.42,3);
    return f;
}

static void verifyExternalEscortedNaturalDrink()
{
    const auto bank=makeExternalEscortBankFixture();
    // Normal 0/1/2/3 source stock; a second source is present but physically
    // elsewhere. No more than one separate child unit may leave the first.
    for(int units:{0,1,2,3}){
        auto input=bank.state;
        externalFixtureWater(input.world,bank.source).quantity=units;
        Simulation external(1),replayed(2);
        assert(external.restoreSnapshot(input));
        const auto beforeBytes=externalFixtureBytes(external);
        SimulationStateSnapshot decoded;
        assert(decodeSimulationSnapshot(beforeBytes,decoded));
        assert(replayed.restoreSnapshot(decoded));
        // External execution is an intentionally non-persisted runtime mode.
        assert(!replayed.externalPhysicalExecutionEnabled());
        replayed.setExternalPhysicalExecution(true);
        assert(externalFixtureBytes(replayed)==beforeBytes);
        const auto observed=external.observeResident(bank.actor);
        assert(observed.activityKind==ObservedActivityKind::Physical
            && observed.physicalGoal==Goal::Drink);
        auto& child=externalFixtureResident(external.world(),bank.child);
        auto& parent=externalFixtureResident(external.world(),bank.actor);
        const auto childNeeds=child.needs;
        const double childDose=child.health.pendingWaterContaminationDose;
        const double parentDose=parent.health.pendingWaterContaminationDose;
        const auto oldParentThirst=parent.needs.thirst;
        const double siteExposure=external.world().environmentalResidues.exposureAt(bank.bank);
        const bool paid=external.completeExternalPhysicalAction(bank.actor,true,bank.bank);
        assert(paid==(units>0));
        assert(replayed.completeExternalPhysicalAction(bank.actor,true,bank.bank)==paid);
        assert(externalFixtureWater(external.world(),bank.source).quantity==std::max(0,units-2));
        assert(externalFixtureWater(external.world(),bank.otherSource).quantity==3);
        const double expectedChildThirst=childNeeds.thirst-(units>1?ParentingWaterRelief:0.0);
        assert(std::abs(child.needs.thirst-expectedChildThirst)<1e-12);
        assert(child.needs.hunger==childNeeds.hunger && child.needs.sleep==childNeeds.sleep
            && child.needs.hygiene==childNeeds.hygiene && child.needs.bladder==childNeeds.bladder);
        assert(std::abs(child.health.pendingWaterContaminationDose-
            (childDose+(units>1?.42*siteExposure:0.0)))<1e-12);
        if(units>1)assert(child.health.lastExposureMinute==external.world().minute);
        if(paid){
            assert(parent.needs.thirst<oldParentThirst);
            assert(std::abs(parent.health.pendingWaterContaminationDose-
                (parentDose+.42*siteExposure))<1e-12);
            assert(external.captureSnapshot().runtime.at(bank.actor).dependentEscort.child==bank.child);
            const auto settled=externalFixtureBytes(external);
            assert(externalFixtureBytes(replayed)==settled);
            assert(!external.completeExternalPhysicalAction(bank.actor,true,bank.bank));
            assert(externalFixtureBytes(external)==settled);
            // Reopening a paid checkpoint must not reissue its completed ACK.
            assert(decodeSimulationSnapshot(settled,decoded));
            Simulation reopened(3);
            assert(reopened.restoreSnapshot(decoded));
            reopened.setExternalPhysicalExecution(true);
            assert(!reopened.completeExternalPhysicalAction(bank.actor,true,bank.bank));
            assert(externalFixtureBytes(reopened)==settled);
            external.step();reopened.step();
            assert(externalFixtureBytes(reopened)==externalFixtureBytes(external));
        }else assert(externalFixtureBytes(external)==beforeBytes);
    }

    enum class SeparateChildUnitBlocked {
        NoCustody,NotUrgent,SchoolAge,DeadChild,Portable,
        NotEmergency,PriorTick,OrdinaryShortIdle,NoArrival,UnconfirmedBankContact,
        ForeignCaregiver,WrongActor,WrongBank,Wash
    };
    for(auto lane:{SeparateChildUnitBlocked::NoCustody,SeparateChildUnitBlocked::NotUrgent,
                  SeparateChildUnitBlocked::SchoolAge,SeparateChildUnitBlocked::DeadChild,
                  SeparateChildUnitBlocked::Portable,SeparateChildUnitBlocked::NotEmergency,
                  SeparateChildUnitBlocked::PriorTick,SeparateChildUnitBlocked::OrdinaryShortIdle,
                  SeparateChildUnitBlocked::NoArrival,SeparateChildUnitBlocked::UnconfirmedBankContact,
                  SeparateChildUnitBlocked::ForeignCaregiver,SeparateChildUnitBlocked::WrongActor,
                  SeparateChildUnitBlocked::WrongBank,SeparateChildUnitBlocked::Wash}){
        auto input=bank.state;
        auto& carrier=input.runtime.at(bank.actor);
        auto& child=externalFixtureResident(input.world,bank.child);
        if(lane==SeparateChildUnitBlocked::NoCustody)carrier.dependentEscort.clear();
        if(lane==SeparateChildUnitBlocked::NotUrgent)child.needs.thirst=.1;
        if(lane==SeparateChildUnitBlocked::SchoolAge){
            child.birthMinute=input.world.minute-6*LifeMinutesPerYear;
            child.lifeStage=LifeStage::Child;
            applyLifeStageProfile(child,LifeStage::Child);
        }
        if(lane==SeparateChildUnitBlocked::DeadChild){
            child.alive=false;child.deathMinute=input.world.minute;
        }
        if(lane==SeparateChildUnitBlocked::Portable){
            auto& inv=externalFixtureResident(input.world,bank.actor).civilization.inventory;
            inv.add({ItemKind::SimpleContainer,MaterialKind::Clay,1,.5,1});
            inv.add({ItemKind::RawMaterial,MaterialKind::Water,1,.5,1});
        }
        if(lane==SeparateChildUnitBlocked::PriorTick){
            // Preserve a completed compatibility plan at its old vector
            // boundary; it cannot establish a new live external wait.
            carrier.plan.front().remainingTicks=0;
            carrier.actionIndex=carrier.plan.size();
        }
        if(lane==SeparateChildUnitBlocked::OrdinaryShortIdle)
            carrier.plan.front().remainingTicks=5;
        if(lane==SeparateChildUnitBlocked::NoArrival)
            carrier.navigationArrived=false;
        if(lane==SeparateChildUnitBlocked::Wash){
            auto& parent=externalFixtureResident(input.world,bank.actor);
            parent.needs.hygiene=.99;
            carrier.goal=Goal::Wash;
            carrier.plan=buildPlan(input.world,parent,Goal::Wash,bank.bank);
        }
        const CharacterId outsiderId=input.world.characters[2].id;
        if(lane==SeparateChildUnitBlocked::ForeignCaregiver){
            auto& outsider=externalFixtureResident(input.world,outsiderId);
            outsider.alive=true;outsider.deathMinute=-1;
            outsider.needs.thirst=.99;outsider.civilization.inventory=Inventory{};
            auto& outsidePlan=input.runtime.at(outsiderId);
            outsidePlan.pos=bank.bank;outsidePlan.goal=Goal::Drink;
            outsidePlan.plan=buildPlan(input.world,outsider,Goal::Drink,bank.bank);
            outsidePlan.actionIndex=0;
            outsidePlan.navigationHasTarget=true;
            outsidePlan.navigationTarget=bank.bank;
            outsidePlan.navigationArrived=true;
        }
        if(lane==SeparateChildUnitBlocked::UnconfirmedBankContact){
            carrier.pos=bank.otherBank;
            input.runtime.at(bank.child).pos=bank.otherBank;
            carrier.navigationArrived=false;
        }
        Simulation external(1);
        assert(external.restoreSnapshot(input));
        const auto beforeBytes=externalFixtureBytes(external);
        const auto before=externalFixtureResident(external.world(),bank.child);
        const auto notice=external.observeResident(bank.actor);
        assert(notice.activityKind==ObservedActivityKind::Physical
            && notice.physicalGoal==(lane==SeparateChildUnitBlocked::Wash?Goal::Wash:Goal::Drink));
        const auto receivingActor=lane==SeparateChildUnitBlocked::WrongActor
            ?CharacterId{0}:lane==SeparateChildUnitBlocked::ForeignCaregiver
                ?outsiderId:bank.actor;
        // Another live real source at its own bank: never synthesize child
        // contact merely because the external resolver acknowledges a location.
        const GridPos acknowledged=lane==SeparateChildUnitBlocked::WrongBank
            ?bank.otherBank:bank.bank;
        const bool paid=external.completeExternalPhysicalAction(receivingActor,
            lane!=SeparateChildUnitBlocked::NotEmergency,acknowledged);
        assert(paid==(lane!=SeparateChildUnitBlocked::WrongActor));
        const auto& after=externalFixtureResident(external.world(),bank.child);
        assert(after.needs.thirst==before.needs.thirst && after.needs.hunger==before.needs.hunger);
        assert(after.health.pendingWaterContaminationDose==before.health.pendingWaterContaminationDose);
        assert(after.health.lastExposureMinute==before.health.lastExposureMinute);
        const bool debitMain=paid && lane!=SeparateChildUnitBlocked::Portable
            &&lane!=SeparateChildUnitBlocked::WrongBank;
        assert(externalFixtureWater(external.world(),bank.source).quantity==(debitMain?2:3));
        assert(externalFixtureWater(external.world(),bank.otherSource).quantity==
            (lane==SeparateChildUnitBlocked::WrongBank?2:3));
        if(!paid)assert(externalFixtureBytes(external)==beforeBytes);
    }
}

int main()
{
    verifyExternalEscortedNaturalDrink();
    Simulation emergency=makeUrgentToiletSimulation(9191);
    assert(emergency.externalPhysicalExecutionEnabled());
    const CharacterId emergencyActorId=emergency.world().characters.front().id;

    ResidentObservation pending=emergency.observeResident(emergencyActorId);
    assert(pending.activityKind==ObservedActivityKind::Physical);
    assert(pending.physicalGoal==Goal::UseToilet);
    assert(emergency.observeEnvironment().humanWasteResidues==0);

    emergency.runMinutes(20);
    pending=emergency.observeResident(emergencyActorId);
    assert(pending.activityKind==ObservedActivityKind::Physical);
    assert(pending.physicalGoal==Goal::UseToilet);
    assert(emergency.observeEnvironment().humanWasteResidues==0);

    const GridPos emergencyResolvedPosition{7,-4};
    assert(emergency.completeExternalPhysicalAction(
        emergencyActorId,true,emergencyResolvedPosition));
    assert(emergency.observeResident(emergencyActorId).activityKind==ObservedActivityKind::Idle);

    GridPos authoritativePosition{};
    assert(emergency.runtimePosition(emergencyActorId,authoritativePosition));
    assert(authoritativePosition.x==emergencyResolvedPosition.x);
    assert(authoritativePosition.y==emergencyResolvedPosition.y);

    const EnvironmentObservation emergencyEnvironment=emergency.observeEnvironment();
    assert(emergencyEnvironment.humanWasteResidues>=1);
    bool foundActorResidue=false;
    for(const auto& residue:emergencyEnvironment.residues){
        if(residue.sourceCharacter==emergencyActorId){
            foundActorResidue=true;
            assert(residue.pos.x==emergencyResolvedPosition.x);
            assert(residue.pos.y==emergencyResolvedPosition.y);
            break;
        }
    }
    assert(foundActorResidue);

    // Runtime position is already part of the authoritative Core snapshot. A
    // restored runtime must expose exactly the same grid position for Unreal to
    // project back into world space without storing a second transform authority.
    const SimulationStateSnapshot saved=emergency.captureSnapshot();
    Simulation restored(1);
    std::string restoreError;
    assert(restored.restoreSnapshot(saved,&restoreError));
    assert(restoreError.empty());
    GridPos restoredPosition{};
    assert(restored.runtimePosition(emergencyActorId,restoredPosition));
    assert(restoredPosition.x==emergencyResolvedPosition.x);
    assert(restoredPosition.y==emergencyResolvedPosition.y);

    const std::size_t residueCountAfterCompletion=emergencyEnvironment.totalResidues;
    assert(!emergency.completeExternalPhysicalAction(
        emergencyActorId,true,emergencyResolvedPosition));
    assert(emergency.observeEnvironment().totalResidues==residueCountAfterCompletion);

    // An authored toilet/latrine/world affordance must satisfy the same Core
    // intent without fabricating an outdoor sanitation residue. Production
    // external completion must also drive the same authoritative emotion relief
    // as the standalone Core physical execution path.
    Simulation facility=makeUrgentToiletSimulation(9192);
    const CharacterId facilityActorId=facility.world().characters.front().id;
    const double bladderBeforeFacility=facility.world().characters.front().needs.bladder;
    const double reliefBeforeFacility=facility.world().characters.front().emotion.relief;
    const GridPos facilityResolvedPosition{2,3};
    assert(facility.completeExternalPhysicalAction(
        facilityActorId,false,facilityResolvedPosition));
    assert(facility.observeEnvironment().humanWasteResidues==0);
    assert(facility.world().characters.front().needs.bladder<bladderBeforeFacility);
    assert(facility.world().characters.front().emotion.relief>reliefBeforeFacility);
    GridPos facilityPosition{};
    assert(facility.runtimePosition(facilityActorId,facilityPosition));
    assert(facilityPosition.x==facilityResolvedPosition.x);
    assert(facilityPosition.y==facilityResolvedPosition.y);

    // External presentation ACK must record the same authoritative lived-use
    // history as headless Core. Otherwise settlement form would diverge by
    // runtime platform even though the physical outcome is identical.
    Simulation settlementSleep(9193);
    settlementSleep.setupNewGame();
    settlementSleep.setExternalPhysicalExecution(true);
    Character& sleeper=settlementSleep.world().characters.front();
    const CharacterId sleeperId=sleeper.id;
    GridPos sleeperStart{};
    assert(settlementSleep.runtimePosition(sleeperId,sleeperStart));
    ConstructedFacility bed=makeFacilityConstructionSite(
        99001,
        FacilityKind::SleepingPlace,
        sleeperStart,
        sleeperId,
        settlementSleep.world().minute);
    for(auto& requirement:bed.requirements){
        requirement.delivered=requirement.required;
    }
    bed.constructionWork=bed.requiredWork;
    assert(activateConstructedFacility(
        bed,0,settlementSleep.world().minute));
    settlementSleep.world().facilities.push_back(bed);
    for(auto& resident:settlementSleep.world().characters){
        resident.needs={0.01,0.01,0.01,0.01,0.01};
    }
    sleeper.needs.sleep=0.99;

    bool sleepPending=false;
    for(int minute=0;minute<30 && !sleepPending;++minute){
        settlementSleep.step();
        const ResidentObservation observed=
            settlementSleep.observeResident(sleeperId);
        sleepPending=
            observed.activityKind==ObservedActivityKind::Physical
            && observed.physicalGoal==Goal::Sleep;
    }
    assert(sleepPending);

    GridPos sleepTarget{};
    FacilityId sleepFacilityId=0;
    assert(settlementSleep.settlementSleepTarget(
        sleeperId,sleepTarget,sleepFacilityId));
    assert(sleepFacilityId==99001);
    assert(settlementSleep.completeExternalPhysicalAction(
        sleeperId,true,sleepTarget));
    assert(settlementSleep.world().facilities.front().usageCount==1);
    assert(settlementSleep.world().facilities.front().lastUsedMinute>=
        settlementSleep.world().facilities.front().completedMinute);

    // Washing may be planned while Water exists, but execution must re-check
    // the authoritative inventory. If Water disappears before presentation ACK,
    // Core must reject the wash and apply zero hygiene recovery.
    Simulation wash(9194);
    wash.setupNewGame();
    wash.setExternalPhysicalExecution(true);
    for(auto& resident:wash.world().characters){
        resident.needs={0.01,0.01,0.01,0.01,0.01};
    }
    Character& washer=wash.world().characters.front();
    const CharacterId washerId=washer.id;
    washer.needs.hygiene=0.99;
    washer.civilization.inventory.add({
        ItemKind::SimpleContainer,MaterialKind::Clay,1,0.5,1.0});
    washer.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::Water,1,0.5,1.0});

    bool washPending=false;
    for(int minute=0;minute<30 && !washPending;++minute){
        wash.step();
        const ResidentObservation observed=wash.observeResident(washerId);
        washPending=
            observed.activityKind==ObservedActivityKind::Physical
            && observed.physicalGoal==Goal::Wash;
    }
    assert(washPending);

    const double hygieneBeforeRejectedWash=washer.needs.hygiene;
    assert(washer.civilization.inventory.remove(
        ItemKind::RawMaterial,MaterialKind::Water,1));
    assert(portableWaterCount(
        washer.civilization.inventory)==0);
    assert(simpleContainerCount(
        washer.civilization.inventory)==1);

    GridPos washPosition{};
    assert(wash.runtimePosition(washerId,washPosition));
    assert(!wash.completeExternalPhysicalAction(
        washerId,true,washPosition));
    assert(washer.needs.hygiene==hygieneBeforeRejectedWash);
    assert(wash.observeResident(washerId).physicalGoal==Goal::Wash);

    washer.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::Water,1,0.5,1.0});
    assert(wash.completeExternalPhysicalAction(
        washerId,true,washPosition));
    assert(portableWaterCount(
        washer.civilization.inventory)==0);
    assert(simpleContainerCount(
        washer.civilization.inventory)==1);
    assert(washer.needs.hygiene<hygieneBeforeRejectedWash);

    // Standalone Core remains autonomous by default.
    Simulation autonomous(9191);
    autonomous.setupNewGame();
    assert(!autonomous.externalPhysicalExecutionEnabled());
    autonomous.world().minute=481;
    for(auto& resident:autonomous.world().characters){
        resident.needs={0.01,0.01,0.01,0.01,0.01};
    }
    autonomous.world().characters.front().needs.bladder=0.99;
    for(int minute=0;
        minute<SimulationMinutesPerDay
        && autonomous.observeEnvironment().humanWasteResidues==0;
        ++minute){
        autonomous.step();
    }
    assert(autonomous.observeEnvironment().humanWasteResidues>=1);

    return 0;
}
