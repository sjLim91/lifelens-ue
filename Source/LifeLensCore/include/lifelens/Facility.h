#pragma once

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <limits>
#include <vector>

#include "Civilization.h"

namespace lifelens {

using FacilityId = std::uint64_t;

enum class FacilityKind : std::uint8_t {
    PrimitiveStorage = 0,
    FirePit,
    WorkSurface,
    SleepingPlace,
    Shelter,
    Furnace,
    // Prepared growing ground. Appended to preserve persisted facility ordinals.
    CultivatedPlot
};

enum class FacilityState : std::uint8_t {
    Planned = 0,
    UnderConstruction,
    Operational,
    Ruined
};

struct FacilityMaterialRequirement {
    MaterialKind material = MaterialKind::Unknown;
    int required = 0;
    int delivered = 0;
};

struct FacilityConstructionSpec {
    FacilityKind kind = FacilityKind::PrimitiveStorage;
    double requiredWork = 0.0;
    std::vector<FacilityMaterialRequirement> requirements;
};

struct ConstructedFacility {
    FacilityId id = 0;
    FacilityKind kind = FacilityKind::PrimitiveStorage;
    FacilityState state = FacilityState::Planned;
    GridPos pos{};
    CharacterId initiatedBy = 0;
    CharacterId lastWorkedBy = 0;
    int startedMinute = -1;
    int completedMinute = -1;
    double constructionWork = 0.0;
    double requiredWork = 0.0;
    double durability = 1.0;
    bool active = false;
    StorageId linkedStorage = 0;
    std::vector<FacilityMaterialRequirement> requirements;

    // Heat-production authority. Presentation only reads these values.
    int fuelUnits = 0;
    int charcoalUnits = 0;
    double heatLevel = 0.0;
    bool lit = false;
    int burnMinutesRemaining = 0;
    int lastFireMinute = -1;

    // Furnace-only runtime. v1 metalworking deliberately supports copper only;
    // tin/iron remain ores until later alloy/high-temperature progression.
    int oreUnits = 0;
    int metalUnits = 0;

    // CultivatedPlot authority. No crop is created by Presentation or by merely
    // building the plot: planting consumes PlantFood seed, watering consumes
    // carried Water, tending is resident labor, and daily growth reads the
    // authoritative local ecology/climate.
    bool cropPlanted = false;
    int cropPlantedMinute = -1;
    double cropGrowth01 = 0.0;
    double cropMoisture01 = 0.0;
    double cropCare01 = 0.0;
    int cropHarvestUnits = 0;
    int lastCultivationMinute = -1;

    // Persistent lived-use evidence. Appended to preserve aggregate/source
    // compatibility with older facility fixtures and persisted enum layouts.
    int usageCount = 0;
    int lastUsedMinute = -1;

    // v8 furnace process identity. Legacy oreUnits/metalUnits remain the
    // persisted quantity counters, while these fields state what they mean.
    MaterialKind furnaceChargeMaterial = MaterialKind::Unknown;
    MaterialKind furnaceOutputMaterial = MaterialKind::Unknown;
    int furnaceOutputPerCharge = 1;

    // Paid structural improvements. Preserve the original work ledger and
    // linked storage while occupants continue using the finished portion.
    int buildingGrade = 0;
    int improvementStep = 0;
};

constexpr int MaximumBuildingGrade=4;
constexpr int BuildingImprovementSteps=4;

inline bool improvableBuilding(FacilityKind kind)
{
    return kind==FacilityKind::Shelter || kind==FacilityKind::SleepingPlace
        || kind==FacilityKind::WorkSurface || kind==FacilityKind::PrimitiveStorage;
}

inline bool validBuildingProgress(const ConstructedFacility& f)
{
    if(f.buildingGrade==0 && f.improvementStep==0) return true;
    return improvableBuilding(f.kind) && f.buildingGrade>=0
        && f.buildingGrade<=MaximumBuildingGrade
        && f.improvementStep>=0 && f.improvementStep<BuildingImprovementSteps
        && (f.state==FacilityState::Operational || f.state==FacilityState::Ruined)
        && (!f.improvementStep || (f.buildingGrade<MaximumBuildingGrade
            && f.state==FacilityState::Operational));
}

// Survey, reinforce, bind, finish. One physical job, one atomic debit.
// Completed components stay installed even if a different worker continues.
inline FacilityMaterialRequirement improvementCost(const ConstructedFacility& f)
{
    switch(f.improvementStep){
        case 1: return {f.kind==FacilityKind::SleepingPlace ? MaterialKind::Fiber : MaterialKind::Wood,2,0};
        case 2: return {MaterialKind::Fiber,1+f.buildingGrade/2,0};
        case 3: return {f.kind==FacilityKind::SleepingPlace || f.buildingGrade==0
            ? MaterialKind::Wood : MaterialKind::Stone,1+f.buildingGrade/2,0};
        default: return {};
    }
}

inline bool validFacilityKind(FacilityKind kind)
{
    return static_cast<int>(kind) >= static_cast<int>(FacilityKind::PrimitiveStorage)
        && static_cast<int>(kind) <= static_cast<int>(FacilityKind::CultivatedPlot);
}

inline bool validFacilityState(FacilityState state)
{
    return static_cast<int>(state) >= static_cast<int>(FacilityState::Planned)
        && static_cast<int>(state) <= static_cast<int>(FacilityState::Ruined);
}

inline int facilityFootprintRadiusGrid(FacilityKind kind)
{
    switch(kind){
        case FacilityKind::PrimitiveStorage: return 5;
        case FacilityKind::FirePit: return 4;
        case FacilityKind::WorkSurface: return 4;
        case FacilityKind::SleepingPlace: return 5;
        case FacilityKind::Shelter: return 7;
        case FacilityKind::Furnace: return 4;
        case FacilityKind::CultivatedPlot: return 7;
        default: return 4;
    }
}

inline int facilityPairSafetyClearanceGrid(FacilityKind planned,FacilityKind existing)
{
    const bool plannedHeat=
        planned==FacilityKind::FirePit || planned==FacilityKind::Furnace;
    const bool existingHeat=
        existing==FacilityKind::FirePit || existing==FacilityKind::Furnace;
    const bool plannedSleep=
        planned==FacilityKind::SleepingPlace || planned==FacilityKind::Shelter;
    const bool existingSleep=
        existing==FacilityKind::SleepingPlace || existing==FacilityKind::Shelter;

    // Fire/heat infrastructure must remain outside the immediate sleeping and
    // shelter footprint. Other pairs retain a one-cell circulation margin.
    if((plannedHeat && existingSleep) || (existingHeat && plannedSleep)) return 4;
    if(plannedHeat && existingHeat) return 2;
    return 1;
}

inline int facilityMinimumCenterDistanceGrid(FacilityKind planned,FacilityKind existing)
{
    return facilityFootprintRadiusGrid(planned)
        +facilityFootprintRadiusGrid(existing)
        +facilityPairSafetyClearanceGrid(planned,existing);
}

inline bool facilityFootprintsConflict(
    FacilityKind planned,
    GridPos plannedPos,
    FacilityKind existing,
    GridPos existingPos)
{
    const long long dx=static_cast<long long>(plannedPos.x)-existingPos.x;
    const long long dy=static_cast<long long>(plannedPos.y)-existingPos.y;
    const long long minimum=facilityMinimumCenterDistanceGrid(planned,existing);
    return dx*dx+dy*dy<minimum*minimum;
}

inline bool facilityProvidesStorage(FacilityKind kind)
{
    return kind == FacilityKind::PrimitiveStorage;
}

inline bool facilityProducesHeat(FacilityKind kind)
{
    return kind == FacilityKind::FirePit || kind == FacilityKind::Furnace;
}

inline bool facilitySupportsCrafting(FacilityKind kind)
{
    return kind == FacilityKind::WorkSurface;
}

inline bool facilityProvidesSleep(FacilityKind kind)
{
    return kind == FacilityKind::SleepingPlace || kind == FacilityKind::Shelter;
}

inline bool facilityProvidesWeatherProtection(FacilityKind kind)
{
    return kind == FacilityKind::Shelter;
}

inline bool facilitySupportsCultivation(FacilityKind kind)
{
    return kind == FacilityKind::CultivatedPlot;
}

inline bool facilityOperationalAndActive(const ConstructedFacility& facility)
{
    return facility.state==FacilityState::Operational
        && facility.active
        && facility.durability>1e-9;
}

inline double facilityEffectiveness01(const ConstructedFacility& facility)
{
    if(!facilityOperationalAndActive(facility)) return 0.0;
    return std::clamp(facility.durability,0.0,1.0);
}

// Durable facility counters are persisted and validated as non-negative ints
// only, so every admitted value (up to INT_MAX) must stay representable after
// one more unit of real gameplay. A wrapping increment would turn a loadable
// facility negative and the next load would reject the whole snapshot.
inline void addBoundedFacilityUnits(int& units,int added)
{
    if(added<=0) return;
    units=units>std::numeric_limits<int>::max()-added
        ? std::numeric_limits<int>::max()
        : units+added;
}

// Real material transferred into a persisted facility counter is limited to
// what that counter can still represent. Saturation alone would consume
// inventory without crediting the facility, destroying real resources.
inline int remainingFacilityUnitCapacity(int units)
{
    if(units<0) return 0;
    const int maximum=std::numeric_limits<int>::max();
    return units>=maximum ? 0 : maximum-units;
}

inline bool recordFacilityUse(
    ConstructedFacility& facility,
    CharacterId user,
    int minute)
{
    if(user==0 || !facilityOperationalAndActive(facility)) return false;
    addBoundedFacilityUnits(facility.usageCount,1);
    facility.lastUsedMinute=std::max(
        facility.completedMinute,
        std::max(0,minute));
    return true;
}

inline MaterialKind facilityRepairMaterial(FacilityKind kind)
{
    switch(kind){
        case FacilityKind::WorkSurface: return MaterialKind::Wood;
        case FacilityKind::SleepingPlace: return MaterialKind::Fiber;
        case FacilityKind::Shelter: return MaterialKind::Wood;
        default: return MaterialKind::Unknown;
    }
}

inline bool facilitySupportsMaintenance(FacilityKind kind)
{
    return facilityRepairMaterial(kind)!=MaterialKind::Unknown;
}

inline double facilityWearPerUse(FacilityKind kind)
{
    switch(kind){
        case FacilityKind::WorkSurface: return 0.018;
        case FacilityKind::SleepingPlace: return 0.012;
        case FacilityKind::Shelter: return 0.006;
        default: return 0.0;
    }
}

inline bool ruinConstructedFacility(ConstructedFacility& facility)
{
    if(facility.id==0 || facility.state!=FacilityState::Operational) return false;
    facility.durability=0.0;
    facility.state=FacilityState::Ruined;
    facility.improvementStep=0;
    facility.active=false;
    facility.lit=false;
    facility.heatLevel=0.0;
    facility.burnMinutesRemaining=0;
    return true;
}

inline bool applyFacilityWear(ConstructedFacility& facility,double amount)
{
    if(!facilityOperationalAndActive(facility) || amount<=0.0) return false;
    facility.durability=std::max(0.0,facility.durability-amount/(1.0+0.20*facility.buildingGrade));
    if(facility.durability<=1e-9) ruinConstructedFacility(facility);
    return true;
}

struct FacilityRepairResult {
    bool repaired=false;
    FacilityId facilityId=0;
    FacilityKind kind=FacilityKind::WorkSurface;
    MaterialKind material=MaterialKind::Unknown;
    double durabilityBefore=0.0;
    double durabilityAfter=0.0;
};

inline FacilityRepairResult repairConstructedFacility(
    ConstructedFacility& facility,
    CharacterId worker,
    Inventory& inventory,
    double craftingSkill)
{
    FacilityRepairResult result;
    result.facilityId=facility.id;
    result.kind=facility.kind;
    result.material=facilityRepairMaterial(facility.kind);
    result.durabilityBefore=facility.durability;
    result.durabilityAfter=facility.durability;

    if(worker==0 || !facilityOperationalAndActive(facility)
       || !facilitySupportsMaintenance(facility.kind)
       || facility.durability>=0.98
       || result.material==MaterialKind::Unknown) return result;

    if(!inventory.remove(ItemKind::RawMaterial,result.material,1)) return result;

    const double restored=0.18+0.22*std::clamp(craftingSkill,0.0,1.0);
    facility.durability=std::min(1.0,facility.durability+restored);
    facility.lastWorkedBy=worker;
    result.durabilityAfter=facility.durability;
    result.repaired=result.durabilityAfter>result.durabilityBefore;
    return result;
}

inline FacilityConstructionSpec facilityConstructionSpec(FacilityKind kind)
{
    switch(kind){
        case FacilityKind::PrimitiveStorage:
            return {kind,8.0,{
                {MaterialKind::Wood,4,0},
                {MaterialKind::Fiber,2,0}
            }};
        case FacilityKind::FirePit:
            return {kind,6.0,{
                {MaterialKind::Stone,5,0},
                {MaterialKind::Wood,2,0}
            }};
        case FacilityKind::WorkSurface:
            // A stable low work platform: no free starting furniture, only a
            // physically buildable surface from gathered wood and stone.
            return {kind,7.0,{
                {MaterialKind::Wood,3,0},
                {MaterialKind::Stone,2,0}
            }};
        case FacilityKind::SleepingPlace:
            // Primitive bedding is deliberately cheap enough to precede a full
            // shelter, but still consumes real gathered material and work.
            return {kind,5.0,{
                {MaterialKind::Fiber,4,0},
                {MaterialKind::Wood,2,0}
            }};
        case FacilityKind::Shelter:
            return {kind,14.0,{
                {MaterialKind::Wood,8,0},
                {MaterialKind::Fiber,5,0}
            }};
        case FacilityKind::Furnace:
            // A small clay-lined stone furnace. Knowledge gating belongs to the
            // progression layer; this contract owns only physical requirements.
            return {kind,12.0,{
                {MaterialKind::Stone,8,0},
                {MaterialKind::Clay,6,0}
            }};
        case FacilityKind::CultivatedPlot:
            // Stakes/cord mark and protect a prepared plot. The productive
            // inputs (seed, water, tending and time) are separate runtime costs.
            return {kind,6.0,{
                {MaterialKind::Wood,2,0},
                {MaterialKind::Fiber,1,0}
            }};
        default:
            return {kind,0.0,{}};
    }
}

inline std::vector<FacilityMaterialRequirement> facilityRestorationRequirements(
    FacilityKind kind)
{
    std::vector<FacilityMaterialRequirement> result;
    const FacilityConstructionSpec construction=facilityConstructionSpec(kind);
    result.reserve(construction.requirements.size());
    for(const auto& requirement:construction.requirements){
        if(requirement.required<=0 || requirement.material==MaterialKind::Unknown) continue;
        result.push_back({
            requirement.material,
            std::max(1,(requirement.required+1)/2),
            0
        });
    }
    return result;
}

inline int facilityRestorationMaterialRequirement(
    FacilityKind kind,
    MaterialKind material)
{
    if(material==MaterialKind::Unknown) return 0;
    for(const auto& requirement:facilityRestorationRequirements(kind)){
        if(requirement.material==material) return requirement.required;
    }
    return 0;
}

inline FacilityRepairResult restoreRuinedConstructedFacility(
    ConstructedFacility& facility,
    CharacterId worker,
    Inventory& inventory,
    double craftingSkill,
    int minute)
{
    FacilityRepairResult result;
    result.facilityId=facility.id;
    result.kind=facility.kind;
    result.durabilityBefore=facility.durability;
    result.durabilityAfter=facility.durability;

    if(worker==0
       || facility.state!=FacilityState::Ruined
       || !facilitySupportsMaintenance(facility.kind)) return result;

    const auto requirements=facilityRestorationRequirements(facility.kind);
    if(requirements.empty()) return result;

    // Reuse the surviving frame. A restoration consumes roughly half of the
    // original construction materials, making recovery preferable to needless
    // replacement while still requiring real gathered resources.
    for(const auto& requirement:requirements){
        if(inventory.count(
            ItemKind::RawMaterial,requirement.material)<requirement.required){
            return result;
        }
    }
    for(const auto& requirement:requirements){
        if(!inventory.remove(
            ItemKind::RawMaterial,requirement.material,requirement.required)){
            return result;
        }
    }

    facility.state=FacilityState::Operational;
    facility.active=true;
    facility.durability=std::clamp(
        0.52+0.18*std::clamp(craftingSkill,0.0,1.0),
        0.52,
        0.70);
    facility.lastWorkedBy=worker;
    facility.completedMinute=std::max(
        facility.completedMinute,
        std::max(0,minute));
    result.durabilityAfter=facility.durability;
    result.repaired=true;
    return result;
}

inline bool facilityKindConstructible(FacilityKind kind)
{
    const FacilityConstructionSpec spec = facilityConstructionSpec(kind);
    return spec.requiredWork > 0.0 && !spec.requirements.empty();
}

inline FacilityId nextFacilityId(const std::vector<ConstructedFacility>& facilities)
{
    FacilityId next = 1;
    for(const auto& facility : facilities){
        if(facility.id >= next) next = facility.id + 1;
    }
    return next == 0 ? 1 : next;
}

inline ConstructedFacility makeFacilityConstructionSite(
    FacilityId id,
    FacilityKind kind,
    GridPos pos,
    CharacterId initiatedBy,
    int minute)
{
    ConstructedFacility facility;
    const FacilityConstructionSpec spec = facilityConstructionSpec(kind);
    if(id == 0 || initiatedBy == 0 || spec.requiredWork <= 0.0 || spec.requirements.empty())
        return facility;

    facility.id = id;
    facility.kind = kind;
    facility.state = FacilityState::Planned;
    facility.pos = pos;
    facility.initiatedBy = initiatedBy;
    facility.lastWorkedBy = initiatedBy;
    facility.startedMinute = std::max(0,minute);
    facility.requiredWork = spec.requiredWork;
    facility.requirements = spec.requirements;
    return facility;
}

inline const FacilityMaterialRequirement* findFacilityRequirement(
    const ConstructedFacility& facility,
    MaterialKind material)
{
    for(const auto& requirement : facility.requirements)
        if(requirement.material == material) return &requirement;
    return nullptr;
}

inline FacilityMaterialRequirement* findFacilityRequirement(
    ConstructedFacility& facility,
    MaterialKind material)
{
    for(auto& requirement : facility.requirements)
        if(requirement.material == material) return &requirement;
    return nullptr;
}

inline int facilityMissingMaterial(const ConstructedFacility& facility,MaterialKind material)
{
    const FacilityMaterialRequirement* requirement = findFacilityRequirement(facility,material);
    return requirement ? std::max(0,requirement->required - requirement->delivered) : 0;
}

inline bool facilityMaterialsComplete(const ConstructedFacility& facility)
{
    if(facility.requirements.empty()) return false;
    for(const auto& requirement : facility.requirements){
        if(requirement.required <= 0 || requirement.delivered < requirement.required) return false;
    }
    return true;
}

inline bool facilityWorkComplete(const ConstructedFacility& facility)
{
    return facility.requiredWork > 0.0
        && facility.constructionWork + 1e-9 >= facility.requiredWork;
}

inline int deliverFacilityMaterial(
    ConstructedFacility& facility,
    Inventory& source,
    MaterialKind material,
    int requested)
{
    if(facility.id == 0 || facility.state == FacilityState::Operational
       || facility.state == FacilityState::Ruined || requested <= 0) return 0;
    FacilityMaterialRequirement* requirement = findFacilityRequirement(facility,material);
    if(requirement == nullptr) return 0;
    const int missing = std::max(0,requirement->required - requirement->delivered);
    const int available = source.count(ItemKind::RawMaterial,material);
    const int delivered = std::min({requested,missing,available});
    if(delivered <= 0) return 0;
    if(!source.remove(ItemKind::RawMaterial,material,delivered)) return 0;
    requirement->delivered += delivered;
    if(facility.state == FacilityState::Planned) facility.state = FacilityState::UnderConstruction;
    return delivered;
}

inline bool applyFacilityConstructionWork(
    ConstructedFacility& facility,
    CharacterId worker,
    double work)
{
    if(facility.id == 0 || worker == 0 || work <= 0.0
       || facility.state == FacilityState::Operational
       || facility.state == FacilityState::Ruined
       || !facilityMaterialsComplete(facility)
       || facility.requiredWork <= 0.0) return false;

    facility.state = FacilityState::UnderConstruction;
    facility.lastWorkedBy = worker;
    facility.constructionWork = std::min(
        facility.requiredWork,
        facility.constructionWork + work);
    return facilityWorkComplete(facility);
}

inline bool activateConstructedFacility(
    ConstructedFacility& facility,
    StorageId linkedStorage,
    int minute)
{
    if(facility.id == 0 || facility.state == FacilityState::Operational
       || facility.state == FacilityState::Ruined
       || !facilityMaterialsComplete(facility)
       || !facilityWorkComplete(facility)) return false;
    if(facilityProvidesStorage(facility.kind) && linkedStorage == 0) return false;

    facility.state = FacilityState::Operational;
    facility.active = true;
    facility.linkedStorage = linkedStorage;
    facility.completedMinute = std::max(facility.startedMinute,std::max(0,minute));
    return true;
}

constexpr int PrimitiveFireBurnMinutesPerWoodUnit = 30;
constexpr int PrimitiveFurnaceSmeltMinutesPerCopperUnit = 45;

inline int addFirePitWoodFuel(
    ConstructedFacility& facility,
    Inventory& source,
    int requested)
{
    if(facility.id == 0 || facility.kind != FacilityKind::FirePit
       || facility.state != FacilityState::Operational || !facility.active
       || requested <= 0) return 0;
    const int available = source.count(ItemKind::RawMaterial,MaterialKind::Wood);
    const int added = std::min(requested,available);
    if(added <= 0) return 0;
    if(!source.remove(ItemKind::RawMaterial,MaterialKind::Wood,added)) return 0;
    addBoundedFacilityUnits(facility.fuelUnits,added);
    return added;
}

inline bool igniteFirePit(ConstructedFacility& facility,int minute)
{
    if(facility.id == 0 || facility.kind != FacilityKind::FirePit
       || facility.state != FacilityState::Operational || !facility.active
       || facility.fuelUnits <= 0 || facility.lit) return false;
    facility.lit = true;
    facility.heatLevel = 1.0;
    facility.burnMinutesRemaining = PrimitiveFireBurnMinutesPerWoodUnit;
    facility.lastFireMinute = std::max(0,minute);
    return true;
}

inline void advanceFirePitOneMinute(ConstructedFacility& facility,int minute)
{
    if(facility.kind != FacilityKind::FirePit
       || facility.state != FacilityState::Operational || !facility.active){
        facility.lit = false;
        facility.heatLevel = 0.0;
        facility.burnMinutesRemaining = 0;
        return;
    }

    if(!facility.lit){
        facility.heatLevel = std::max(0.0,facility.heatLevel - 0.04);
        if(facility.heatLevel <= 1e-9) facility.heatLevel = 0.0;
        return;
    }

    facility.lastFireMinute = std::max(facility.lastFireMinute,std::max(0,minute));
    facility.heatLevel = std::max(0.45,facility.heatLevel - 0.01);
    if(facility.burnMinutesRemaining > 0) --facility.burnMinutesRemaining;
    if(facility.burnMinutesRemaining > 0) return;

    if(facility.fuelUnits > 0){
        --facility.fuelUnits;
        addBoundedFacilityUnits(facility.charcoalUnits,1);
    }
    if(facility.fuelUnits > 0){
        facility.burnMinutesRemaining = PrimitiveFireBurnMinutesPerWoodUnit;
        facility.heatLevel = 1.0;
    }else{
        facility.lit = false;
        facility.burnMinutesRemaining = 0;
        facility.heatLevel = 0.20;
    }
}

inline int collectFirePitCharcoal(
    ConstructedFacility& facility,
    Inventory& destination,
    int requested)
{
    if(facility.id == 0 || facility.kind != FacilityKind::FirePit
       || facility.state != FacilityState::Operational || !facility.active
       || requested <= 0 || facility.charcoalUnits <= 0) return 0;
    // Collected charcoal must fit the destination's representable int stock
    // selection. Only collect what fits; the rest stays in the fire pit.
    const int stockHeadroom=remainingCivilizationStockSelectionCapacity(
        destination,ItemKind::RawMaterial,MaterialKind::Charcoal,false);
    const int collected = std::min({requested,facility.charcoalUnits,stockHeadroom});
    if(collected <= 0) return 0;
    facility.charcoalUnits -= collected;
    destination.add({ItemKind::RawMaterial,MaterialKind::Charcoal,collected,0.55,1.0});
    return collected;
}

inline bool validFurnaceProcess(
    MaterialKind charge,
    MaterialKind output,
    int outputPerCharge)
{
    return (charge==MaterialKind::CopperOre
            && output==MaterialKind::CopperMetal
            && outputPerCharge==1)
        || (charge==MaterialKind::TinOre
            && output==MaterialKind::TinMetal
            && outputPerCharge==1)
        || (charge==MaterialKind::Bronze
            && output==MaterialKind::Bronze
            && outputPerCharge==3);
}

inline bool furnaceCanAcceptProcess(
    const ConstructedFacility& facility,
    MaterialKind charge,
    MaterialKind output,
    int outputPerCharge)
{
    if(!validFurnaceProcess(charge,output,outputPerCharge)
       || facility.id==0
       || facility.kind!=FacilityKind::Furnace
       || facility.state!=FacilityState::Operational
       || !facility.active
       || facility.lit) return false;
    const bool empty=
        facility.oreUnits==0
        && facility.metalUnits==0
        && facility.fuelUnits==0;
    return empty
        || (facility.furnaceChargeMaterial==charge
            && facility.furnaceOutputMaterial==output
            && facility.furnaceOutputPerCharge==outputPerCharge);
}

inline void assignFurnaceProcess(
    ConstructedFacility& facility,
    MaterialKind charge,
    MaterialKind output,
    int outputPerCharge)
{
    facility.furnaceChargeMaterial=charge;
    facility.furnaceOutputMaterial=output;
    facility.furnaceOutputPerCharge=outputPerCharge;
}

inline int loadFurnaceSmeltCharge(
    ConstructedFacility& facility,
    Inventory& source,
    MaterialKind ore,
    MaterialKind metal,
    int requested)
{
    if(!furnaceCanAcceptProcess(facility,ore,metal,1)
       || requested<=0) return 0;
    const int availableOre=source.count(ItemKind::RawMaterial,ore);
    const int availableCharcoal=source.count(
        ItemKind::RawMaterial,MaterialKind::Charcoal);
    const int capacity=std::max(0,2-facility.oreUnits);
    const int fuelHeadroom=remainingFacilityUnitCapacity(facility.fuelUnits);
    const int loaded=std::min({
        requested,availableOre,availableCharcoal,capacity,fuelHeadroom});
    if(loaded<=0) return 0;
    if(!source.remove(ItemKind::RawMaterial,ore,loaded)) return 0;
    if(!source.remove(ItemKind::RawMaterial,MaterialKind::Charcoal,loaded)){
        source.add({ItemKind::RawMaterial,ore,loaded,0.5,1.0});
        return 0;
    }
    assignFurnaceProcess(facility,ore,metal,1);
    facility.oreUnits+=loaded;
    // loaded is bounded by the remaining representable fuel capacity, so the
    // charcoal removed from inventory is credited exactly to fuelUnits.
    facility.fuelUnits+=loaded;
    return loaded;
}

inline int loadFurnaceCopperCharge(
    ConstructedFacility& facility,
    Inventory& source,
    int requested)
{
    return loadFurnaceSmeltCharge(
        facility,source,
        MaterialKind::CopperOre,MaterialKind::CopperMetal,requested);
}

inline int loadFurnaceTinCharge(
    ConstructedFacility& facility,
    Inventory& source,
    int requested)
{
    return loadFurnaceSmeltCharge(
        facility,source,
        MaterialKind::TinOre,MaterialKind::TinMetal,requested);
}

inline int loadFurnaceBronzeAlloyCharge(
    ConstructedFacility& facility,
    Inventory& source,
    int requested)
{
    if(!furnaceCanAcceptProcess(
        facility,MaterialKind::Bronze,MaterialKind::Bronze,3)
       || requested<=0) return 0;
    const int availableCopper=source.count(
        ItemKind::RawMaterial,MaterialKind::CopperMetal);
    const int availableTin=source.count(
        ItemKind::RawMaterial,MaterialKind::TinMetal);
    const int availableCharcoal=source.count(
        ItemKind::RawMaterial,MaterialKind::Charcoal);
    const int capacity=std::max(0,2-facility.oreUnits);
    const int fuelHeadroom=remainingFacilityUnitCapacity(facility.fuelUnits);
    const int loaded=std::min({
        requested,
        availableCopper/2,
        availableTin,
        availableCharcoal,
        capacity,
        fuelHeadroom
    });
    if(loaded<=0) return 0;
    if(!source.remove(
        ItemKind::RawMaterial,MaterialKind::CopperMetal,loaded*2)) return 0;
    if(!source.remove(
        ItemKind::RawMaterial,MaterialKind::TinMetal,loaded)){
        source.add({
            ItemKind::RawMaterial,MaterialKind::CopperMetal,loaded*2,0.60,1.0});
        return 0;
    }
    if(!source.remove(
        ItemKind::RawMaterial,MaterialKind::Charcoal,loaded)){
        source.add({
            ItemKind::RawMaterial,MaterialKind::CopperMetal,loaded*2,0.60,1.0});
        source.add({
            ItemKind::RawMaterial,MaterialKind::TinMetal,loaded,0.60,1.0});
        return 0;
    }
    assignFurnaceProcess(
        facility,MaterialKind::Bronze,MaterialKind::Bronze,3);
    facility.oreUnits+=loaded;
    // Same conservation boundary as loadFurnaceSmeltCharge: only the charge
    // that fits in fuelUnits is deducted from copper, tin and charcoal.
    facility.fuelUnits+=loaded;
    return loaded;
}

inline bool igniteFurnace(ConstructedFacility& facility,int minute)
{
    if(facility.id == 0 || facility.kind != FacilityKind::Furnace
       || facility.state != FacilityState::Operational || !facility.active
       || facility.oreUnits <= 0 || facility.fuelUnits <= 0 || facility.lit
       || !validFurnaceProcess(
            facility.furnaceChargeMaterial,
            facility.furnaceOutputMaterial,
            facility.furnaceOutputPerCharge)) return false;
    facility.lit = true;
    facility.heatLevel = 1.0;
    facility.burnMinutesRemaining = PrimitiveFurnaceSmeltMinutesPerCopperUnit;
    facility.lastFireMinute = std::max(0,minute);
    return true;
}

inline void advanceFurnaceOneMinute(ConstructedFacility& facility,int minute)
{
    if(facility.kind != FacilityKind::Furnace
       || facility.state != FacilityState::Operational || !facility.active){
        facility.lit = false;
        facility.heatLevel = 0.0;
        facility.burnMinutesRemaining = 0;
        return;
    }
    if(!facility.lit){
        facility.heatLevel = std::max(0.0,facility.heatLevel - 0.025);
        if(facility.heatLevel <= 1e-9) facility.heatLevel = 0.0;
        return;
    }

    facility.lastFireMinute = std::max(facility.lastFireMinute,std::max(0,minute));
    facility.heatLevel = std::max(0.72,facility.heatLevel - 0.004);
    if(facility.burnMinutesRemaining > 0) --facility.burnMinutesRemaining;
    if(facility.burnMinutesRemaining > 0) return;

    if(facility.oreUnits > 0 && facility.fuelUnits > 0){
        --facility.oreUnits;
        --facility.fuelUnits;
        addBoundedFacilityUnits(
            facility.metalUnits,std::max(1,facility.furnaceOutputPerCharge));
    }
    if(facility.oreUnits > 0 && facility.fuelUnits > 0){
        facility.burnMinutesRemaining = PrimitiveFurnaceSmeltMinutesPerCopperUnit;
        facility.heatLevel = 1.0;
    }else{
        facility.lit = false;
        facility.burnMinutesRemaining = 0;
        facility.heatLevel = 0.35;
    }
}

inline int collectFurnaceMetal(
    ConstructedFacility& facility,
    Inventory& destination,
    int requested)
{
    if(facility.id == 0 || facility.kind != FacilityKind::Furnace
       || facility.state != FacilityState::Operational || !facility.active
       || facility.lit || requested <= 0 || facility.metalUnits <= 0
       || facility.furnaceOutputMaterial==MaterialKind::Unknown) return 0;
    // Collected metal must fit the destination's representable int stock
    // selection. Only collect what fits; the rest stays in the furnace.
    const int stockHeadroom=remainingCivilizationStockSelectionCapacity(
        destination,
        ItemKind::RawMaterial,
        facility.furnaceOutputMaterial,
        false);
    const int collected=std::min({requested,facility.metalUnits,stockHeadroom});
    if(collected<=0) return 0;
    facility.metalUnits-=collected;
    destination.add({
        ItemKind::RawMaterial,
        facility.furnaceOutputMaterial,
        collected,
        facility.furnaceOutputMaterial==MaterialKind::Bronze ? 0.66 : 0.60,
        1.0});
    if(facility.metalUnits==0
       && facility.oreUnits==0
       && facility.fuelUnits==0){
        facility.furnaceChargeMaterial=MaterialKind::Unknown;
        facility.furnaceOutputMaterial=MaterialKind::Unknown;
        facility.furnaceOutputPerCharge=1;
    }
    return collected;
}

inline int collectFurnaceCopper(
    ConstructedFacility& facility,
    Inventory& destination,
    int requested)
{
    if(facility.furnaceOutputMaterial!=MaterialKind::CopperMetal) return 0;
    return collectFurnaceMetal(facility,destination,requested);
}

inline int collectFurnaceTin(
    ConstructedFacility& facility,
    Inventory& destination,
    int requested)
{
    if(facility.furnaceOutputMaterial!=MaterialKind::TinMetal) return 0;
    return collectFurnaceMetal(facility,destination,requested);
}

inline int collectFurnaceBronze(
    ConstructedFacility& facility,
    Inventory& destination,
    int requested)
{
    if(facility.furnaceOutputMaterial!=MaterialKind::Bronze) return 0;
    return collectFurnaceMetal(facility,destination,requested);
}

inline bool validConstructedFacility(const ConstructedFacility& facility)
{
    // Every range check below is an ordered comparison; a NaN would make all
    // of them silently false and let a corrupted snapshot keep a facility
    // whose durability/work/cultivation comparisons can never fail again.
    if(!std::isfinite(facility.constructionWork)
       || !std::isfinite(facility.requiredWork)
       || !std::isfinite(facility.durability)
       || !std::isfinite(facility.heatLevel)
       || !std::isfinite(facility.cropGrowth01)
       || !std::isfinite(facility.cropMoisture01)
       || !std::isfinite(facility.cropCare01)) return false;
    if(!validBuildingProgress(facility)) return false;
    if(facility.id == 0 || !validFacilityKind(facility.kind) || !validFacilityState(facility.state)
       || facility.initiatedBy == 0 || facility.startedMinute < 0
       || facility.requiredWork <= 0.0 || facility.constructionWork < 0.0
       || facility.constructionWork > facility.requiredWork + 1e-9
       || facility.durability < 0.0 || facility.durability > 1.0
       || facility.requirements.empty()
       || facility.fuelUnits < 0 || facility.charcoalUnits < 0
       || facility.oreUnits < 0 || facility.metalUnits < 0
       || facility.furnaceOutputPerCharge<=0
       || facility.heatLevel < 0.0 || facility.heatLevel > 1.0
       || facility.burnMinutesRemaining < 0
       || facility.cropGrowth01 < 0.0 || facility.cropGrowth01 > 1.0
       || facility.cropMoisture01 < 0.0 || facility.cropMoisture01 > 1.0
       || facility.cropCare01 < 0.0 || facility.cropCare01 > 1.0
       || facility.cropHarvestUnits < 0
       || facility.cropPlantedMinute < -1
       || facility.lastCultivationMinute < -1
       || facility.usageCount < 0
       || facility.lastUsedMinute < -1) return false;

    if((facility.usageCount==0 && facility.lastUsedMinute!=-1)
       || (facility.usageCount>0
           && (facility.completedMinute<0
               || facility.lastUsedMinute<facility.completedMinute))){
        return false;
    }

    bool hasIncomplete = false;
    std::vector<int> seenMaterials;
    for(const auto& requirement : facility.requirements){
        if(requirement.material == MaterialKind::Unknown
           || requirement.required <= 0 || requirement.delivered < 0
           || requirement.delivered > requirement.required) return false;
        const int material = static_cast<int>(requirement.material);
        if(std::find(seenMaterials.begin(),seenMaterials.end(),material) != seenMaterials.end()) return false;
        seenMaterials.push_back(material);
        if(requirement.delivered < requirement.required) hasIncomplete = true;
    }

    if(facility.state == FacilityState::Operational){
        if(!facility.active || facility.durability<=0.0
           || hasIncomplete || !facilityWorkComplete(facility)
           || facility.completedMinute < facility.startedMinute) return false;
        if(facilityProvidesStorage(facility.kind) && facility.linkedStorage == 0) return false;
    }else if(facility.state == FacilityState::Ruined){
        if(facility.active || facility.durability>1e-9
           || hasIncomplete || !facilityWorkComplete(facility)
           || facility.completedMinute < facility.startedMinute) return false;
        if(facility.lit || facility.heatLevel!=0.0
           || facility.burnMinutesRemaining!=0) return false;
    }else{
        if(facility.active || facility.completedMinute >= 0) return false;
        if(facility.usageCount!=0 || facility.lastUsedMinute!=-1) return false;
        if(facility.linkedStorage != 0) return false;
        if(facility.fuelUnits != 0 || facility.charcoalUnits != 0
           || facility.oreUnits != 0 || facility.metalUnits != 0
           || facility.heatLevel != 0.0 || facility.lit
           || facility.burnMinutesRemaining != 0 || facility.lastFireMinute >= 0
           || facility.cropPlanted || facility.cropPlantedMinute >= 0
           || facility.cropGrowth01 != 0.0 || facility.cropMoisture01 != 0.0
           || facility.cropCare01 != 0.0 || facility.cropHarvestUnits != 0
           || facility.lastCultivationMinute >= 0) return false;
    }

    if(!facilityProducesHeat(facility.kind)){
        if(facility.fuelUnits != 0 || facility.charcoalUnits != 0
           || facility.oreUnits != 0 || facility.metalUnits != 0
           || facility.heatLevel != 0.0 || facility.lit
           || facility.burnMinutesRemaining != 0 || facility.lastFireMinute >= 0) return false;
    }
    if(facility.kind==FacilityKind::FirePit && (facility.oreUnits!=0 || facility.metalUnits!=0)) return false;
    if(facility.kind==FacilityKind::Furnace){
        if(facility.charcoalUnits!=0) return false;
        const bool hasProcessState=
            facility.oreUnits>0 || facility.metalUnits>0
            || facility.fuelUnits>0 || facility.lit;
        if(hasProcessState){
            if(!validFurnaceProcess(
                facility.furnaceChargeMaterial,
                facility.furnaceOutputMaterial,
                facility.furnaceOutputPerCharge)) return false;
        }else if(facility.furnaceChargeMaterial!=MaterialKind::Unknown
                 || facility.furnaceOutputMaterial!=MaterialKind::Unknown
                 || facility.furnaceOutputPerCharge!=1){
            return false;
        }
    }else if(facility.furnaceChargeMaterial!=MaterialKind::Unknown
             || facility.furnaceOutputMaterial!=MaterialKind::Unknown
             || facility.furnaceOutputPerCharge!=1){
        return false;
    }

    if(!facilitySupportsCultivation(facility.kind)){
        if(facility.cropPlanted || facility.cropPlantedMinute>=0
           || facility.cropGrowth01!=0.0 || facility.cropMoisture01!=0.0
           || facility.cropCare01!=0.0 || facility.cropHarvestUnits!=0
           || facility.lastCultivationMinute>=0) return false;
    }else if(facility.state==FacilityState::Operational){
        if(facility.cropPlanted){
            if(facility.cropPlantedMinute<facility.completedMinute
               || facility.lastCultivationMinute<facility.cropPlantedMinute) return false;
            if(facility.cropHarvestUnits>0 && facility.cropGrowth01<1.0) return false;
        }else{
            if(facility.cropPlantedMinute!=-1 || facility.cropGrowth01!=0.0
               || facility.cropMoisture01!=0.0 || facility.cropCare01!=0.0
               || facility.cropHarvestUnits!=0) return false;
        }
    }

    if(facility.lit){
        if(!facilityProducesHeat(facility.kind) || facility.fuelUnits <= 0
           || facility.heatLevel <= 0.0 || facility.burnMinutesRemaining <= 0
           || facility.lastFireMinute < 0) return false;
        if(facility.kind==FacilityKind::Furnace && facility.oreUnits<=0) return false;
    }
    return true;
}

} // namespace lifelens
