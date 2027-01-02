#include <cassert>
#include <climits>
#include <cmath>
#include <string>
#include <vector>

#include "lifelens/EnvironmentalResidue.h"
#include "lifelens/PrimitiveSanitation.h"
#include "lifelens/Planner.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationCalendar.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

static void verifySameMinutePitContainment()
{
    EnvironmentalResidueField field;
    const GridPos sitePos{4,-2};
    const auto open=PrimitiveSanitationSiteKind::DesignatedArea;
    for(CharacterId id:{1,2,3})
        field.deposit(EnvironmentalResidueKind::HumanWaste,sitePos,id,0,1.0,
            primitiveSanitationResidueIntensity(open),primitiveSanitationResidueRadiusTiles(open));
    const int minute=3480; // Actual dispersed exposure has fallen below 0.02.
    field.advanceToMinute(minute);
    assert(field.all().size()==1);
    const auto before=field.all().front();
    Character builder;
    builder.id=7;
    builder.civilization.knowledge.learn(TechniqueId::DugSanitationPit,
        KnowledgeLevel::Reproducible,0.9);
    PrimitiveSanitationSite site;
    site.id=1; site.pos=sitePos; site.establishedBy=7; site.improvementWork=4.4;
    std::vector<PrimitiveSanitationSite> sites{site};
    assert(workOnDugSanitationPit(builder,field,sites,minute,sitePos,0,site.id).completed);
    assert(field.all().size()==1);
    const auto after=field.all().front();
    assert(after.amount==before.amount && after.intensity==0.01);
    assert(after.radiusTiles==DugSanitationPitContainmentRadiusTiles && after.radiusTiles<before.radiusTiles);

    // The original expiration rule still runs after a real forward step.
    auto expired=field;
    expired.advanceToMinute(minute+1);
    assert(expired.all().empty());

    field.advanceToMinute(minute-1);
    field.advanceToMinute(minute);
    assert(field.all().size()==1 && field.all().front().amount==after.amount);
    const auto& merged=field.deposit(EnvironmentalResidueKind::HumanWaste,sitePos,3,minute,
        1.0,primitiveSanitationResidueIntensity(sites.front().kind),
        primitiveSanitationResidueRadiusTiles(sites.front().kind));
    assert(field.all().size()==1 && merged.id==after.id && merged.createdMinute==after.createdMinute);
    assert(merged.amount==after.amount+1.0 && merged.sourceCharacter==3);
}

static void verifyInvalidAndEarlierMinuteTimestamps()
{
    // advanceToMinute already treats negative/earlier time as a no-op. The
    // mutators must not persist a record that fails validEnvironmentalResidueRecord
    // (createdMinute<0 or lastUpdatedMinute<createdMinute) or that later
    // subtracts across the signed int limit on a forward step.
    EnvironmentalResidueField negative;
    const auto& created=negative.deposit(
        EnvironmentalResidueKind::HumanWaste,{5,-3},1,-5,1.0,0.4,3);
    assert(created.createdMinute==0 && created.lastUpdatedMinute==0);
    assert(validEnvironmentalResidueRecord(created));
    EnvironmentalResidueField restoredNegative;
    assert(restoredNegative.restoreState(negative.all()));
    negative.advanceToMinute(INT_MAX);
    assert(negative.all().empty());

    EnvironmentalResidueField backwards;
    backwards.deposit(EnvironmentalResidueKind::HumanWaste,{5,-3},1,480,1.0,0.4,3);
    const auto& merged=backwards.deposit(
        EnvironmentalResidueKind::HumanWaste,{5,-3},2,400,1.0,0.4,3);
    assert(merged.createdMinute==480 && merged.lastUpdatedMinute==480);
    assert(validEnvironmentalResidueRecord(merged));
    assert(merged.amount>1.0 && merged.sourceCharacter==2);
    assert(backwards.containHumanWasteAt({5,-3},400,0.5,1));
    assert(backwards.containHumanWasteAt({5,-3},-7,0.5,1));
    assert(backwards.all().front().createdMinute==480);
    assert(backwards.all().front().lastUpdatedMinute==480);
    assert(validEnvironmentalResidueRecord(backwards.all().front()));
    EnvironmentalResidueField restoredBackwards;
    assert(restoredBackwards.restoreState(backwards.all()));
    backwards.advanceToMinute(481);
    assert(backwards.all().front().lastUpdatedMinute==481);
    assert(validEnvironmentalResidueRecord(backwards.all().front()));
}

static std::vector<std::uint8_t> residueSnapshotBytes(const Simulation& simulation)
{
    std::vector<std::uint8_t> bytes;
    std::string error;
    assert(encodeSimulationSnapshot(simulation.captureSnapshot(),bytes,&error));
    assert(error.empty());
    return bytes;
}

static void restoreResidueSnapshot(Simulation& simulation,
    const std::vector<std::uint8_t>& bytes)
{
    SimulationStateSnapshot decoded;
    std::string error;
    assert(decodeSimulationSnapshot(bytes,decoded,&error));
    assert(simulation.restoreSnapshot(decoded,&error));
    assert(error.empty());
    assert(residueSnapshotBytes(simulation)==bytes);
}

static void verifySimulationSameMinutePitContainment()
{
    Simulation simulation(9201);
    simulation.setupNewGame();
    auto snapshot=simulation.captureSnapshot();
    assert(snapshot.world.characters.size()==4);
    auto& builder=snapshot.world.characters[0];
    auto& user=snapshot.world.characters[1];
    const auto builderId=builder.id;
    const auto userId=user.id;
    const GridPos sitePos=snapshot.runtime.at(userId).pos;
    GridPos builderPos{};
    bool foundAdjacent=false;
    for(GridPos offset:std::vector<GridPos>{{1,0},{-1,0},{0,1},{0,-1}}){
        const GridPos candidate{sitePos.x+offset.x,sitePos.y+offset.y};
        if(coreGroundTraversable(snapshot.world,candidate)){
            builderPos=candidate;
            foundAdjacent=true;
            break;
        }
    }
    assert(foundAdjacent && coreGroundTraversable(snapshot.world,sitePos));
    const int minute=3480;
    snapshot.world.minute=minute;
    snapshot.world.externalPhysicalExecution=false;

    // Controlled continuation: maintain real resident order and isolate two
    // already issued actions from unrelated needs or external execution.
    for(auto& resident:snapshot.world.characters){
        resident.needs={0.1,0.1,0.1,0.1,0.1};
        auto& runtime=snapshot.runtime.at(resident.id);
        const auto position=runtime.pos;
        runtime=SimulationRuntimeSnapshot{};
        runtime.pos=position;
    }
    builder.civilization.knowledge.learn(TechniqueId::DugSanitationPit,
        KnowledgeLevel::Reproducible,0.9);
    user.needs.bladder=0.8;
    auto& field=snapshot.world.environmentalResidues;
    field.clear();
    const auto open=PrimitiveSanitationSiteKind::DesignatedArea;
    for(CharacterId id:{builderId,userId,snapshot.world.characters[2].id})
        field.deposit(EnvironmentalResidueKind::HumanWaste,sitePos,id,0,1.0,
            primitiveSanitationResidueIntensity(open),primitiveSanitationResidueRadiusTiles(open));
    field.advanceToMinute(minute);
    assert(field.all().size()==1);
    const auto previous=field.all().front();

    PrimitiveSanitationSite site;
    site.id=1;
    site.pos=sitePos;
    site.establishedBy=builderId;
    site.establishedMinute=0;
    site.improvementWork=4.4;
    assert(validPrimitiveSanitationSite(site));
    snapshot.world.primitiveSanitationSites={site};

    auto& buildRuntime=snapshot.runtime.at(builderId);
    buildRuntime.pos=builderPos;
    auto& build=buildRuntime.pendingContext;
    build.kind=ContextActionKind::Civilization;
    build.token=snapshot.nextContextActionToken++;
    build.issuedMinute=minute;
    build.hasSpatialTarget=true;
    build.targetPos=sitePos;
    build.sanitationSiteId=site.id;
    build.civilization.intent=CivilizationIntent::Craft;
    build.civilization.technique=TechniqueId::DugSanitationPit;

    auto& userRuntime=snapshot.runtime.at(userId);
    userRuntime.pos=sitePos;
    userRuntime.goal=Goal::UseToilet;
    userRuntime.plan={{ActionType::EmergencyUse,0,1}};
    userRuntime.navigationTarget=sitePos;
    userRuntime.navigationHasTarget=true;
    userRuntime.navigationArrived=true;
    userRuntime.navigationArrivalRadius=0;

    std::string error;
    assert(simulation.restoreSnapshot(snapshot,&error));
    Simulation restored(1);
    restoreResidueSnapshot(restored,residueSnapshotBytes(simulation));
    simulation.step();
    restored.step();
    const auto& world=simulation.world();
    assert(world.minute==minute+1 && world.primitiveSanitationSites.size()==1);
    const auto& completed=world.primitiveSanitationSites.front();
    assert(completed.kind==PrimitiveSanitationSiteKind::DugPit);
    assert(completed.improvedMinute==minute && completed.improvedBy==builderId);
    assert(completed.improvementWork==DugSanitationPitWorkRequired && completed.useCount==1);
    const auto& residues=world.environmentalResidues.all();
    assert(residues.size()==1 && residues.front().sourceCharacter==userId);
    // Both actual actions settled at minute, followed by exactly one minute
    // of the existing decay. Containment must not silently consume the old amount.
    assert(std::abs(residues.front().amount-(previous.amount+1.0-0.00035))<1e-9);
    assert(residues.front().id==previous.id && residues.front().createdMinute==previous.createdMinute);
    assert(residues.front().lastUpdatedMinute==minute+1);
    const auto settled=residueSnapshotBytes(simulation);
    assert(residueSnapshotBytes(restored)==settled);

    // A save both before and after the collision must converge identically.
    Simulation restoredAfter(2);
    restoreResidueSnapshot(restoredAfter,settled);
    simulation.step();
    restored.step();
    restoredAfter.step();
    const auto next=residueSnapshotBytes(simulation);
    assert(residueSnapshotBytes(restored)==next);
    assert(residueSnapshotBytes(restoredAfter)==next);
    assert(simulation.world().minute==minute+2);
    assert(simulation.world().primitiveSanitationSites.front().useCount==1);
    const auto& nextResidues=simulation.world().environmentalResidues.all();
    assert(nextResidues.size()==1 && nextResidues.front().sourceCharacter==userId);
    assert(std::abs(nextResidues.front().amount-(previous.amount+1.0-0.00070))<1e-9);
}

int main()
{
    verifySimulationSameMinutePitContainment();
    verifySameMinutePitContainment();
    verifyInvalidAndEarlierMinuteTimestamps();
    // Domain accumulation / decay / observation contract.
    EnvironmentalResidueField field;
    const GridPos site{6,-2};

    auto& first=field.deposit(EnvironmentalResidueKind::HumanWaste,site,1,480,1.0,0.40,3);
    assert(first.id!=0);
    assert(field.all().size()==1);
    assert(field.exposureAt(site)>0.0);

    const double initialAmount=first.amount;
    field.deposit(EnvironmentalResidueKind::HumanWaste,site,2,490,1.0,0.40,3);
    assert(field.all().size()==1);
    assert(field.all().front().amount>initialAmount);
    assert(field.all().front().sourceCharacter==2);

    const double accumulated=field.all().front().amount;
    field.advanceToMinute(490+24*60);
    assert(field.all().front().amount<accumulated);
    assert(field.exposureAt({100,100})==0.0);

    const auto observation=buildEnvironmentObservation(490+24*60,field);
    assert(observation.totalResidues==1);
    assert(observation.humanWasteResidues==1);
    assert(observation.aggregateAmount>0.0);
    assert(!observation.residues.empty());

    EnvironmentalResidueField restoredField;
    assert(restoredField.restoreState(field.all()));
    assert(restoredField.all().size()==field.all().size());
    assert(restoredField.all().front().id==field.all().front().id);

    // A resident receives one deterministic outdoor sanitation site relative
    // to the v1 settlement origin. Current position must not make it drift.
    const GridPos stableA=deterministicOutdoorReliefPosition(9191,7,{0,0});
    const GridPos stableB=deterministicOutdoorReliefPosition(9191,7,{99,-71});
    assert(stableA.x==stableB.x && stableA.y==stableB.y);

    // Production NEW GAME must not fabricate modern facilities.
    Simulation production(9191);
    production.setupNewGame();
    assert(production.world().objects.empty());
    assert(production.world().environmentalResidues.all().empty());

    // Emergency Eat/Drink only exist when the resident really owns a
    // consumable provision. Planning must not consume it; execution owns that.
    World provisionWorld(42);
    provisionWorld.objects.clear();
    provisionWorld.resourceNodes.clear();
    Character provisionResident;
    provisionResident.id=1;
    provisionResident.civilization.character=1;

    assert(buildPlan(provisionWorld,provisionResident,Goal::Eat,{}).empty());
    provisionResident.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::PlantFood,1,0.5,1.0});
    auto eatPlan=buildPlan(provisionWorld,provisionResident,Goal::Eat,{});
    assert(eatPlan.size()==1 && eatPlan.front().type==ActionType::EmergencyUse);
    assert(provisionResident.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood)==1);

    assert(buildPlan(provisionWorld,provisionResident,Goal::Drink,{}).empty());
    provisionResident.civilization.inventory.add(
        {ItemKind::SimpleContainer,MaterialKind::Clay,1,0.5,1.0});
    provisionResident.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Water,1,0.5,1.0});
    auto drinkPlan=buildPlan(provisionWorld,provisionResident,Goal::Drink,{});
    assert(drinkPlan.size()==1 && drinkPlan.front().type==ActionType::EmergencyUse);
    assert(provisionResident.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Water)==1);

    // With no toilet object, urgent bladder pressure must eventually execute
    // the emergency path and leave authoritative Core environmental state.
    for(auto& resident:production.world().characters){
        resident.needs={0.02,0.02,0.02,0.02,0.02};
    }
    const CharacterId sanitationActor=production.world().characters.front().id;
    production.world().characters.front().needs.bladder=0.98;
    for(int minute=0;
        minute<SimulationMinutesPerDay
        && production.observeEnvironment().humanWasteResidues==0;
        ++minute){
        production.step();
    }
    const auto runtimeEnvironment=production.observeEnvironment();
    assert(runtimeEnvironment.humanWasteResidues>=1);
    bool foundActorResidue=false;
    for(const auto& residue:runtimeEnvironment.residues){
        if(residue.sourceCharacter==sanitationActor){
            foundActorResidue=true;
            break;
        }
    }
    assert(foundActorResidue);

    // Environmental consequences are authoritative Save/Load state and must
    // continue deterministically after binary snapshot restore.
    Simulation source(44017);
    source.setupNewGame();
    const CharacterId sourceId=source.world().characters.front().id;
    const GridPos persistedSite=deterministicOutdoorReliefPosition(
        source.world().seed,sourceId,{});
    source.world().environmentalResidues.deposit(
        EnvironmentalResidueKind::HumanWaste,persistedSite,sourceId,
        source.world().minute,2.5,0.61,4);

    std::string error;
    std::vector<std::uint8_t> bytes;
    assert(encodeSimulationSnapshot(source.captureSnapshot(),bytes,&error));
    assert(error.empty());

    SimulationStateSnapshot decoded;
    assert(decodeSimulationSnapshot(bytes,decoded,&error));
    assert(decoded.world.environmentalResidues.all().size()==1);
    const auto& decodedResidue=decoded.world.environmentalResidues.all().front();
    assert(decodedResidue.sourceCharacter==sourceId);
    assert(decodedResidue.pos.x==persistedSite.x && decodedResidue.pos.y==persistedSite.y);
    assert(decodedResidue.amount==2.5);
    assert(decodedResidue.intensity==0.61);

    Simulation restored(1);
    assert(restored.restoreSnapshot(decoded,&error));
    source.runMinutes(120);
    restored.runMinutes(120);

    std::vector<std::uint8_t> futureSource;
    std::vector<std::uint8_t> futureRestored;
    assert(encodeSimulationSnapshot(source.captureSnapshot(),futureSource,&error));
    assert(encodeSimulationSnapshot(restored.captureSnapshot(),futureRestored,&error));
    assert(futureSource==futureRestored);

    // Starting a new world clears prior residue by definition.
    restored.setupNewGame();
    assert(restored.world().environmentalResidues.all().empty());

    return 0;
}
