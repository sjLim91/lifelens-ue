#include <algorithm>
#include <array>
#include <cmath>
#include <iostream>
#include <limits>
#include <string>
#include <vector>

#include "lifelens/CivilizationDecision.h"
#include "lifelens/ContextAction.h"
#include "lifelens/PrimitiveFireProgression.h"
#include "lifelens/SettlementProgression.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

#define CHECK(expr) do { \
    if(!(expr)) { \
        std::cerr << "CHECK failed: " #expr << " at line " << __LINE__ << '\n'; \
        return 1; \
    } \
} while(false)

static ConstructedFacility* buildFoundation(
    World& world,
    Character& actor,
    FacilityKind kind,
    GridPos pos)
{
    ConstructedFacility* project=
        establishSettlementFacilityProject(world,actor.id,kind,pos);
    if(project==nullptr) return nullptr;

    const std::vector<FacilityMaterialRequirement> requirements=project->requirements;
    for(const auto& requirement:requirements){
        const int missing=facilityMissingMaterial(*project,requirement.material);
        if(missing<=0) continue;
        actor.civilization.inventory.add({
            ItemKind::RawMaterial,requirement.material,missing,0.5,1.0});
        if(deliverFacilityMaterial(
            *project,actor.civilization.inventory,requirement.material,missing)!=missing){
            return nullptr;
        }
    }

    for(int i=0;i<64 && project->state!=FacilityState::Operational;++i){
        const SettlementFacilityWorkResult work=
            workOnSettlementFacility(world,actor,project->id,8.0);
        if(!work.worked) return nullptr;
        project=settlementFacilityProject(world,kind);
        if(project==nullptr) return nullptr;
    }

    return facilityOperationalAndActive(*project) ? project : nullptr;
}

static GridPos findHarshUnblockedPosition(const World& world)
{
    const ChunkCoord start=world.initialStartRegionCoord;
    GridPos best=world.initialStartRegionCenterGrid();
    double bestStress=-1.0;

    for(int radius=4;radius<=96;++radius){
        const std::array<ChunkCoord,8> candidates={{
            {start.x+radius,start.y},
            {start.x-radius,start.y},
            {start.x,start.y+radius},
            {start.x,start.y-radius},
            {start.x+radius,start.y+radius},
            {start.x-radius,start.y+radius},
            {start.x+radius,start.y-radius},
            {start.x-radius,start.y-radius}
        }};
        for(const ChunkCoord coord:candidates){
            // The scenario needs harsh weather AND a physically buildable
            // shelter foundation. Chunk origin alone can be a steep ridge.
            const GridPos origin=chunkOriginGrid(coord);
            GridPos pos{};
            bool foundLevelFoundation=false;
            for(int dy=0;dy<32 && !foundLevelFoundation;dy+=8){
                for(int dx=0;dx<32;dx+=8){
                    const GridPos candidate{origin.x+dx,origin.y+dy};
                    if(settlementFacilitySiteBlocked(
                            world,candidate,FacilityKind::Shelter)
                       || !settlementSleepFoundationGroundIsLevel(
                            world,candidate,FacilityKind::Shelter)) continue;
                    pos=candidate;
                    foundLevelFoundation=true;
                    break;
                }
            }
            if(!foundLevelFoundation) continue;
            const EnvironmentalConsequenceProfile consequence=
                deriveEnvironmentalConsequences(
                    deriveDynamicEnvironment(
                        world.genesisIdentity(),coord,world.minute));
            const double stress=
                consequence.heatStress01+
                consequence.coldStress01+
                consequence.wetStress01+
                consequence.outdoorWorkFriction01;
            if(stress>bestStress){
                bestStress=stress;
                best=pos;
            }
            if(stress>=0.55) return pos;
        }
    }
    return best;
}

static int verifyShelterLegacyFootprint()
{
    Simulation simulation{77,0,4};
    simulation.setupNewGame();
    auto& world=simulation.world();
    world.materializeNaturalChunk({27,32});
    const auto patch=std::find_if(world.resourceNodes.begin(),world.resourceNodes.end(),
        [](const ResourceNode& node){return node.id==7626794399163356010ULL;});
    CHECK(patch!=world.resourceNodes.end() && patch->quantity==94);
    const ResourceNode modern=*patch;
    const GridPos target{866,1030};
    CHECK(modern.pos.x==target.x && modern.pos.y==target.y);
    world.resourceNodes={modern};
    auto& node=world.resourceNodes.front();
    auto& actor=world.characters.front();
    CHECK(observeSettlementFacilityDemand(world,actor.id,FacilityKind::Shelter,target).canPlan());
    CHECK(settlementSleepFoundationGroundIsLevel(world,target,FacilityKind::Shelter));
    CHECK(establishSettlementFacilityProject(world,actor.id,FacilityKind::Shelter,target)==nullptr);
    node.pos={}; // Supported v1's omitted resource coordinate.
    CHECK(establishSettlementFacilityProject(world,actor.id,FacilityKind::Shelter,target)==nullptr);
    CHECK(world.facilities.empty() && node.quantity==94 && node.pos.x==0 && node.pos.y==0);
    CHECK(!settlementFacilitySiteBlocked(world,target,FacilityKind::SleepingPlace));
    CHECK(settlementFacilitySiteBlocked(world,target,FacilityKind::WorkSurface));
    CHECK(settlementFacilitySiteBlocked(world,{},FacilityKind::SleepingPlace));
    CHECK(!settlementFacilitySiteBlocked(world,{},FacilityKind::WorkSurface));
    node.pos={target.x+32,target.y};
    CHECK(!settlementFacilitySiteBlocked(world,target,FacilityKind::Shelter));
    CHECK(settlementFacilitySiteBlocked(world,node.pos,FacilityKind::Shelter));
    node.id=9000001;
    node.pos={}; // An unmatched, explicitly positioned origin is still protected.
    CHECK(settlementFacilitySiteBlocked(world,{},FacilityKind::Shelter));
    node=modern;
    node.pos={};
    node.quantity=0;
    CHECK(buildFoundation(world,actor,FacilityKind::Shelter,target)!=nullptr);
    CHECK(node.quantity==0 && world.facilities.size()==1);
    return 0;
}

static int verifyWorkSurfaceLegacyFootprint()
{
    Simulation simulation{77,0,4};
    simulation.setupNewGame();
    auto& world=simulation.world();
    const auto patch=std::find_if(world.resourceNodes.begin(),world.resourceNodes.end(),
        [](const ResourceNode& node){return node.id==5416917995949132810ULL;});
    CHECK(patch!=world.resourceNodes.end() && patch->quantity==105);
    const ResourceNode modern=*patch;
    const GridPos target{821,1036};
    CHECK(modern.pos.x==target.x && modern.pos.y==target.y);
    world.resourceNodes={modern};
    auto& node=world.resourceNodes.front();
    auto& actor=world.characters.front();
    CHECK(observeSettlementFacilityDemand(world,actor.id,FacilityKind::WorkSurface,target).canPlan());
    CHECK(establishSettlementFacilityProject(world,actor.id,FacilityKind::WorkSurface,target)==nullptr);
    node.pos={};
    CHECK(establishSettlementFacilityProject(world,actor.id,FacilityKind::WorkSurface,target)==nullptr);
    CHECK(world.facilities.empty() && node.quantity==105 && node.pos.x==0 && node.pos.y==0);
    node.pos={target.x+32,target.y};
    CHECK(!settlementFacilitySiteBlocked(world,target,FacilityKind::WorkSurface));
    CHECK(settlementFacilitySiteBlocked(world,node.pos,FacilityKind::WorkSurface));
    node.id=9000002;
    node.pos={}; // A real unmatched origin remains an explicit coordinate.
    CHECK(settlementFacilitySiteBlocked(world,{},FacilityKind::WorkSurface));
    node=modern;
    node.pos={};
    node.quantity=0;
    CHECK(buildFoundation(world,actor,FacilityKind::WorkSurface,target)!=nullptr);
    CHECK(node.quantity==0 && world.facilities.size()==1);
    return 0;
}

static int verifyBuildingImprovement()
{
    Simulation simulation(820042);
    simulation.setupNewGame();
    auto& world=simulation.world();
    auto& actor=world.characters.front();
    const auto site=chooseSettlementFacilitySite(world,actor.id,
        FacilityKind::Shelter,world.initialStartRegionCenterGrid());
    CHECK(site.available);
    auto* f=buildFoundation(world,actor,FacilityKind::Shelter,site.pos);
    CHECK(f);
    const auto pos=f->pos;
    const auto id=f->id;
    const double before=settlementShelterProtection01(world,pos);
    CHECK(settlementCapacity(*f)==4);
    f->durability=0.6;
    CHECK(!canImproveBuilding(actor,*f));
    actor.civilization.knowledge.learn(TechniqueId::FiberCordage,KnowledgeLevel::Reproducible,0.9);
    f->durability=1.0;
    CHECK(!buildingNeedsImprovement(world,*f,actor,nullptr));
    {
        auto crowded=world;
        Character extra=crowded.characters.back();
        extra.id=999;
        crowded.characters.push_back(extra);
        SettlementPopulation homes;
        for(const auto& resident:crowded.characters) homes[resident.id]=pos;
        CHECK(buildingNeedsImprovement(crowded,crowded.facilities.front(),
            crowded.characters.front(),&homes));
    }
    f->durability=0.6;
    const auto survey=bestSettlementFoundationDecision(world,actor,pos);
    CHECK(survey.facilityAction==FacilityBuildAction::Improve && survey.facility==id);
    GridPos target{};
    SanitationSiteId sanitation=0;
    CHECK(resolveCivilizationContextTarget(world,actor,survey,pos,target,sanitation));
    CHECK(!executeCivilizationDecisionAtPosition(world,actor,survey,{pos.x+100,pos.y}).executed);
    CHECK(executeCivilizationDecisionAtPosition(world,actor,survey,pos).success);
    CHECK(f->improvementStep==1 && f->buildingGrade==0 && f->durability==0.6);
    CHECK(!executeCivilizationDecisionAtPosition(world,actor,survey,pos).success);
    CHECK(buildingImprovementDecision(world,actor,*f,pos,nullptr).intent==CivilizationIntent::None);
    CHECK(settlementConstructionMissingMaterial(world,MaterialKind::Wood)==2);
    for(int stage=1;stage<=3;++stage){
        const auto cost=improvementCost(*f);
        actor.civilization.inventory.add({ItemKind::RawMaterial,cost.material,cost.required,0.5,1.0});
        const auto action=bestSettlementFoundationDecision(world,actor,pos);
        CHECK(action.facilityAction==FacilityBuildAction::Improve && action.facility==id);
        auto forged=action;
        forged.quantity=0;
        CHECK(!executeCivilizationDecisionAtPosition(world,actor,forged,pos).success);
        CHECK(settlementCapacity(*f)==4);
        CHECK(actor.civilization.inventory.count(ItemKind::RawMaterial,cost.material)==cost.required);
        const auto result=executeCivilizationDecisionAtPosition(world,actor,action,pos);
        CHECK(result.success && result.facilityCompleted==(stage==3));
        CHECK(actor.civilization.inventory.count(ItemKind::RawMaterial,cost.material)==0);
        CHECK(!executeCivilizationDecisionAtPosition(world,actor,action,pos).success);
        std::vector<std::uint8_t> bytes;
        SimulationStateSnapshot decoded;
        std::string error;
        CHECK(encodeSimulationSnapshot(simulation.captureSnapshot(),bytes,&error));
        CHECK(decodeSimulationSnapshot(bytes,decoded,&error));
        const auto* saved=findCivilizationFacility(decoded.world,id);
        CHECK(saved && saved->buildingGrade==f->buildingGrade && saved->improvementStep==f->improvementStep);
    }
    CHECK(f->id==id && f->buildingGrade==1 && !f->improvementStep && f->durability==1.0);
    CHECK(settlementCapacity(*f)==5 && settlementShelterProtection01(world,pos)>before);
    CHECK(!canImproveBuilding(actor,*f));
    CHECK(applyFacilityWear(*f,0.1) && f->durability>0.9);
    auto broken=*f;
    broken.improvementStep=BuildingImprovementSteps;
    CHECK(!validConstructedFacility(broken));
    CHECK(ruinConstructedFacility(*f) && !f->improvementStep && !canImproveBuilding(actor,*f));
    return 0;
}

static int verifySleepFoundationExtremeCoordinates()
{
    // A saved sleeping facility can keep any valid i32 cell. Footprint
    // sampling must stay inside the valid grid instead of overflowing and
    // wrapping to the opposite side of the world on both generation branches.
    const int maximum=std::numeric_limits<int>::max();
    const int minimum=std::numeric_limits<int>::min();
    World modern(7,0,4);
    CHECK(settlementSleepFoundationGroundIsLevel(
        modern,{maximum-1,0},FacilityKind::SleepingPlace));
    CHECK(settlementSleepFoundationGroundIsLevel(
        modern,{maximum-1,0},FacilityKind::Shelter));
    World legacy(7,0,2);
    CHECK(settlementSleepFoundationGroundIsLevel(
        legacy,{maximum-1,0},FacilityKind::Shelter));
    CHECK(settlementSleepFoundationGroundIsLevel(
        legacy,{minimum+1,0},FacilityKind::SleepingPlace));
    return 0;
}

static int verifySettlementFacilitySiteExtremeCoordinates()
{
    // A valid activity anchor can sit at the i32 limit. Candidate offsets must
    // saturate inside the valid grid instead of overflowing and wrapping to the
    // opposite side of the world.
    const int maximum=std::numeric_limits<int>::max();
    const int minimum=std::numeric_limits<int>::min();
    const GridPos anchors[]={
        {maximum-1,0},{0,maximum-1},{minimum+1,0},{0,minimum+1}
    };
    Simulation simulation(820042,0,2);
    simulation.setupNewGame();
    World& world=simulation.world();
    CHECK(!world.characters.empty());
    Character& actor=world.characters[0];
    actor.needs={0.01,0.01,0.9,0.01,0.01};
    actor.alive=true;
    for(const GridPos anchor: anchors){
        for(const FacilityKind kind: {
                FacilityKind::SleepingPlace,
                FacilityKind::Shelter,
                FacilityKind::WorkSurface}){
            const SettlementFacilitySiteOpportunity site=
                chooseSettlementFacilitySite(world,actor.id,kind,anchor);
            if(!site.available) continue;
            const long long dx=static_cast<long long>(site.pos.x)-anchor.x;
            const long long dy=static_cast<long long>(site.pos.y)-anchor.y;
            CHECK(dx>=-64 && dx<=64);
            CHECK(dy>=-64 && dy<=64);
        }
    }
    return 0;
}

int main()
{
    CHECK(verifyBuildingImprovement()==0);
    CHECK(verifyWorkSurfaceLegacyFootprint()==0);
    CHECK(verifyShelterLegacyFootprint()==0);
    CHECK(verifySleepFoundationExtremeCoordinates()==0);
    CHECK(verifySettlementFacilitySiteExtremeCoordinates()==0);
    Simulation simulation(820042);
    simulation.setupNewGame();
    World& world=simulation.world();
    CHECK(world.characters.size()==4);
    Character& actor=world.characters[0];
    actor.needs={0.08,0.08,0.08,0.08,0.08};
    actor.civilization.craftingSkill=0.20;
    GridPos actorPosition{};
    CHECK(simulation.runtimePosition(actor.id,actorPosition));

    // SleepingPlace is a real primitive sleep target and beats exposed ground.
    const SettlementFacilitySiteOpportunity sleepSite=
        chooseSettlementFacilitySite(
            world,actor.id,FacilityKind::SleepingPlace,actorPosition);
    CHECK(sleepSite.available);
    ConstructedFacility* sleeping=
        buildFoundation(
            world,actor,FacilityKind::SleepingPlace,sleepSite.pos);
    CHECK(sleeping!=nullptr);
    CHECK(settlementSleepRecoveryPerTick(*sleeping)
        > -emergencyUseEffectPerTick(Goal::Sleep).sleep);

    GridPos sleepTarget{};
    FacilityId sleepFacilityId=0;
    CHECK(simulation.settlementSleepTarget(
        actor.id,sleepTarget,sleepFacilityId));
    CHECK(sleepFacilityId==sleeping->id);
    CHECK(sleepTarget.x==sleeping->pos.x);
    CHECK(sleepTarget.y==sleeping->pos.y);

    const double sleepingDurabilityBefore=sleeping->durability;
    CHECK(applyFacilityWear(
        *sleeping,facilityWearPerUse(FacilityKind::SleepingPlace)));
    CHECK(sleeping->durability<sleepingDurabilityBefore);
    CHECK(validConstructedFacility(*sleeping));

    // WorkSurface makes a real spatial Craft action, boosts effective crafting
    // quality, and wears only after a successful use.
    const SettlementFacilitySiteOpportunity workSite=
        chooseSettlementFacilitySite(
            world,actor.id,FacilityKind::WorkSurface,actorPosition);
    CHECK(workSite.available);
    ConstructedFacility* workSurface=
        buildFoundation(
            world,actor,FacilityKind::WorkSurface,workSite.pos);
    CHECK(workSurface!=nullptr);

    const FacilityId workSurfaceId=workSurface->id;

    actor.civilization.knowledge.learn(
        TechniqueId::SharpFlake,KnowledgeLevel::Reproducible,0.95);
    actor.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::Flint,4,0.5,1.0});

    CivilizationUtilityDecision craft;
    craft.intent=CivilizationIntent::Craft;
    craft.technique=TechniqueId::SharpFlake;
    craft.item=ItemKind::SharpFlake;
    craft.material=MaterialKind::Flint;
    craft.quantity=1;
    craft.facilityKind=FacilityKind::WorkSurface;
    craft.facility=workSurface->id;
    craft.hasFacilityTarget=true;
    craft.facilityTargetPos=workSurface->pos;

    CHECK(civilizationContextRequiresSpatialTarget(craft));
    GridPos craftTarget{};
    SanitationSiteId sanitation=0;
    CHECK(resolveCivilizationContextTarget(
        world,actor,craft,actorPosition,craftTarget,sanitation));
    CHECK(craftTarget.x==workSurface->pos.x);
    CHECK(craftTarget.y==workSurface->pos.y);

    const double baseQuality=
        0.50+0.35*clampCivilization01(actor.civilization.craftingSkill);
    const double workDurabilityBefore=workSurface->durability;
    const CivilizationExecutionResult crafted=
        executeCivilizationDecision(world,actor,craft);
    CHECK(crafted.executed && crafted.success);
    CHECK(crafted.craft.output.quantity==1);
    CHECK(crafted.craft.output.quality>baseQuality);
    CHECK(workSurface->durability<workDurabilityBefore);
    CHECK(crafted.facilityDurabilityBefore>crafted.facilityDurabilityAfter);

    // A damaged facility creates maintenance demand. Repair consumes a real
    // material unit and restores durability through a spatial labor action.
    workSurface->durability=0.55;
    CHECK(settlementFacilityNeedsMaintenance(*workSurface));
    const MaterialKind repairMaterial=
        facilityRepairMaterial(FacilityKind::WorkSurface);
    CHECK(repairMaterial==MaterialKind::Wood);

    const int woodHeld=actor.civilization.inventory.count(
        ItemKind::RawMaterial,repairMaterial);
    if(woodHeld>0){
        CHECK(actor.civilization.inventory.remove(
            ItemKind::RawMaterial,repairMaterial,woodHeld));
    }

    // With no repair material carried, maintenance contributes to real Gather
    // demand instead of synthesizing repair resources.
    // Keep generated resource nodes in place so the WorldGeneration snapshot
    // contract remains valid. Depleting unrelated live nodes is sufficient to
    // make the maintenance material the only available Gather target.
    bool hasRepairNode=false;
    for(auto& node:world.resourceNodes){
        if(node.material==repairMaterial && node.quantity>0){
            hasRepairNode=true;
        }else{
            node.quantity=0;
        }
    }
    CHECK(hasRepairNode);
    const CivilizationUtilityDecision gatherRepair=
        bestGatherDecision(world,actor);
    CHECK(gatherRepair.intent==CivilizationIntent::Gather);
    CHECK(gatherRepair.material==repairMaterial);
    CHECK(settlementRepairMaterialDemand(world,repairMaterial)>0);

    actor.civilization.inventory.add({
        ItemKind::RawMaterial,repairMaterial,1,0.5,1.0});
    const int repairUnitsBefore=actor.civilization.inventory.count(
        ItemKind::RawMaterial,repairMaterial);

    const CivilizationUtilityDecision repair=
        bestSettlementFoundationDecision(world,actor,workSurface->pos);
    CHECK(repair.intent==CivilizationIntent::Craft);
    CHECK(repair.facilityKind==FacilityKind::WorkSurface);
    CHECK(repair.facilityAction==FacilityBuildAction::Repair);
    CHECK(repair.facility==workSurface->id);
    CHECK(civilizationContextRequiresSpatialTarget(repair));

    GridPos repairTarget{};
    CHECK(resolveCivilizationContextTarget(
        world,actor,repair,workSurface->pos,repairTarget,sanitation));
    CHECK(repairTarget.x==workSurface->pos.x);
    CHECK(repairTarget.y==workSurface->pos.y);

    const double damagedDurability=workSurface->durability;
    const CivilizationExecutionResult repaired=
        executeCivilizationDecision(world,actor,repair);
    CHECK(repaired.executed && repaired.success);
    CHECK(workSurface->durability>damagedDurability);
    CHECK(actor.civilization.inventory.count(
        ItemKind::RawMaterial,repairMaterial)==repairUnitsBefore-1);
    CHECK(repaired.facilityDurabilityAfter>repaired.facilityDurabilityBefore);

    // Shelter causally reduces environmental Need pressure while residents are
    // actually at the shelter position, and weather slowly wears the structure.
    const GridPos harshPos=findHarshUnblockedPosition(world);
    ConstructedFacility* shelter=
        buildFoundation(world,actor,FacilityKind::Shelter,harshPos);
    CHECK(shelter!=nullptr);
    CHECK(settlementShelterProtection01(world,harshPos)>0.0);

    // Both lookup overloads must preserve live eligibility and the existing
    // exact-tile and positive-distance cutoffs for a real operational shelter.
    const World& observed=world;
    const auto* observedShelter=operationalSettlementFacilityNear(
        observed,FacilityKind::Shelter,harshPos,0);
    const GridPos besideShelter{harshPos.x+1,harshPos.y};
    const GridPos outsideShelter{harshPos.x+2,harshPos.y};
    CHECK(observedShelter==shelter);
    CHECK(operationalSettlementFacilityNear(
        world,FacilityKind::Shelter,harshPos,0)==shelter);
    CHECK(operationalSettlementFacilityNear(
        observed,FacilityKind::Shelter,besideShelter,0)==nullptr);
    CHECK(operationalSettlementFacilityNear(
        world,FacilityKind::Shelter,besideShelter,0)==nullptr);
    CHECK(operationalSettlementFacilityNear(
        observed,FacilityKind::Shelter,besideShelter,1)==shelter);
    CHECK(operationalSettlementFacilityNear(
        world,FacilityKind::Shelter,outsideShelter,1)==nullptr);
    const GridPos shelterPos=shelter->pos;
    shelter->active=false;
    CHECK(operationalSettlementFacilityNear(
        observed,FacilityKind::Shelter,shelterPos,0)==nullptr);
    CHECK(operationalSettlementFacilityNear(
        world,FacilityKind::Shelter,shelterPos,0)==nullptr);
    shelter->active=true;


    Character protectedResident=actor;
    Character exposedResident=actor;
    protectedResident.needs={0.20,0.20,0.20,0.20,0.20};
    exposedResident.needs=protectedResident.needs;

    World exposedWorld=world;
    for(auto& facility:exposedWorld.facilities){
        if(facility.kind==FacilityKind::Shelter){
            facility.active=false;
        }
    }

    applyResidentEnvironmentalNeedPressure(
        world,protectedResident,harshPos);
    applyResidentEnvironmentalNeedPressure(
        exposedWorld,exposedResident,harshPos);

    const double protectedPressure=
        protectedResident.needs.hunger+
        protectedResident.needs.thirst+
        protectedResident.needs.sleep+
        protectedResident.needs.hygiene;
    const double exposedPressure=
        exposedResident.needs.hunger+
        exposedResident.needs.thirst+
        exposedResident.needs.sleep+
        exposedResident.needs.hygiene;
    CHECK(protectedPressure<exposedPressure);

    world.minute=60;
    const double shelterDurabilityBefore=shelter->durability;
    advanceSettlementFacilityWearOneMinute(world);
    CHECK(shelter->durability<shelterDurabilityBefore);

    // Building Shelter may reallocate world.facilities, so reacquire the
    // authoritative facility by stable id instead of retaining a vector pointer.
    workSurface=findCivilizationFacility(world,workSurfaceId);
    CHECK(workSurface!=nullptr);

    // Durability reaching zero removes every benefit and turns the facility
    // into a reusable ruin. The settlement must demand cheaper restoration
    // materials rather than immediately clearing land for a replacement.
    CHECK(applyFacilityWear(*workSurface,2.0));
    CHECK(workSurface->state==FacilityState::Ruined);
    CHECK(!workSurface->active);
    CHECK(workSurface->durability==0.0);
    CHECK(settlementWorkSurfaceSkillBonus(*workSurface)==0.0);
    CHECK(!hasOperationalSettlementFacility(
        world,FacilityKind::WorkSurface));
    CHECK(validConstructedFacility(*workSurface));
    CHECK(settlementFacilityCanRestore(*workSurface));
    CHECK(facilityRestorationMaterialRequirement(
        FacilityKind::WorkSurface,MaterialKind::Wood)==2);
    CHECK(facilityRestorationMaterialRequirement(
        FacilityKind::WorkSurface,MaterialKind::Stone)==1);
    CHECK(settlementRepairMaterialDemand(
        world,MaterialKind::Wood)>=2);
    CHECK(settlementRepairMaterialDemand(
        world,MaterialKind::Stone)>=1);

    for(int i=0;i<6;++i){
        actor.civilization.knowledge.recordSuccessfulUse(
            TechniqueId::SharpFlake);
    }
    const CivilizationUtilityDecision replacement=
        bestSettlementFoundationDecision(
            world,actor,world.initialStartRegionCenterGrid());
    CHECK(!(replacement.facilityKind==FacilityKind::WorkSurface
        && replacement.facilityAction==FacilityBuildAction::Plan));

    // Durability/state remains authoritative through the existing snapshot
    // codec; no presentation-only maintenance state is introduced.
    std::vector<std::uint8_t> bytes;
    std::string error;
    CHECK(encodeSimulationSnapshot(
        simulation.captureSnapshot(),bytes,&error));
    CHECK(error.empty());
    SimulationStateSnapshot decoded;
    CHECK(decodeSimulationSnapshot(bytes,decoded,&error));
    CHECK(error.empty());

    bool sawRuinedWorkSurface=false;
    bool sawWornShelter=false;
    for(const auto& facility:decoded.world.facilities){
        if(facility.kind==FacilityKind::WorkSurface
           && facility.state==FacilityState::Ruined){
            sawRuinedWorkSurface=true;
            CHECK(facility.durability==0.0);
            CHECK(!facility.active);
        }
        if(facility.kind==FacilityKind::Shelter){
            sawWornShelter=true;
            CHECK(facility.durability<1.0);
            CHECK(facility.state==FacilityState::Operational);
        }
    }
    CHECK(sawRuinedWorkSurface);
    CHECK(sawWornShelter);

    std::cout << "Stage C-S2 facility effects + maintenance passed\n";
    return 0;
}
