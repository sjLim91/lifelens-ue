#pragma once

#include <algorithm>
#include <array>
#include <cstdint>
#include <limits>
#include <utility>
#include <vector>

#include "CivilizationSpatial.h"
#include "CoreNavigation.h"
#include "Facility.h"
#include "PrimitiveSanitation.h"
#include "SettlementDemand.h"
#include "World.h"

namespace lifelens {

// Primitive storage is intentionally kept as a facility progression contract
// instead of a free starting object. A resident must first experience carrying
// pressure, discover the idea, plan a Core-authored site, deliver real material,
// and then perform construction work.
constexpr int PrimitiveStorageRecognitionInventoryUnits = 6;
constexpr int PrimitiveStorageSharedRecognitionMinResidents = 2;
constexpr double PrimitiveStorageSharedRecognitionAverageUnits = 2.0;
constexpr double PrimitiveStorageSharedPressureBaselineUnits = 1.5;
constexpr double PrimitiveStorageSharedPressureScaleUnits = 3.0;
constexpr double PrimitiveStorageSharedSurplusPressurePerUnit = 0.08;
constexpr double PrimitiveStorageRecognitionBaseChance = 0.34;

struct PrimitiveStorageNeedObservation {
    bool recognized=false;
    int carriedUnits=0;
    int localResidents=1;
    int localCarriedUnits=0;
    int threshold=PrimitiveStorageRecognitionInventoryUnits;
    double pressure=0.0;
};

struct PrimitiveStorageSiteOpportunity {
    bool available=false;
    GridPos pos{};
};

inline bool hasOperationalPrimitiveStorage(const World& world)
{
    if(!world.storageSites.empty()) return true;
    for(const auto& facility:world.facilities){
        if(facility.kind==FacilityKind::PrimitiveStorage
           && facility.state==FacilityState::Operational
           && facility.active) return true;
    }
    return false;
}

inline const ConstructedFacility* primitiveStorageProject(const World& world)
{
    for(const auto& facility:world.facilities){
        if(facility.kind==FacilityKind::PrimitiveStorage
           && facility.state!=FacilityState::Ruined) return &facility;
    }
    return nullptr;
}

inline ConstructedFacility* primitiveStorageProject(World& world)
{
    for(auto& facility:world.facilities){
        if(facility.kind==FacilityKind::PrimitiveStorage
           && facility.state!=FacilityState::Ruined) return &facility;
    }
    return nullptr;
}

inline bool hasOperationalPrimitiveStorageNear(
    const World& world,
    GridPos anchor,
    int maxDistance=SettlementServiceRadiusGrid)
{
    const int radius=std::max(0,maxDistance);
    for(const auto& storage:world.storageSites){
        if(storage.id!=0 && manhattan(storage.pos,anchor)<=radius) return true;
    }
    for(const auto& facility:world.facilities){
        if(facility.kind==FacilityKind::PrimitiveStorage
           && facilityOperationalAndActive(facility)
           && manhattan(facility.pos,anchor)<=radius) return true;
    }
    return false;
}

inline const ConstructedFacility* primitiveStorageProjectNear(
    const World& world,
    GridPos anchor,
    int maxDistance=SettlementServiceRadiusGrid)
{
    const ConstructedFacility* best=nullptr;
    int bestDistance=std::max(0,maxDistance)+1;
    for(const auto& facility:world.facilities){
        if(facility.kind!=FacilityKind::PrimitiveStorage
           || facility.state==FacilityState::Ruined) continue;
        const int distance=manhattan(facility.pos,anchor);
        if(distance>std::max(0,maxDistance)) continue;
        if(best==nullptr || distance<bestDistance
           || (distance==bestDistance && facility.id<best->id)){
            best=&facility;
            bestDistance=distance;
        }
    }
    return best;
}

inline ConstructedFacility* primitiveStorageProjectNear(
    World& world,
    GridPos anchor,
    int maxDistance=SettlementServiceRadiusGrid)
{
    return const_cast<ConstructedFacility*>(
        primitiveStorageProjectNear(
            static_cast<const World&>(world),anchor,maxDistance));
}

// Valid int stack quantities (and several residents' loads) can add up past
// INT_MAX; saturate the unit total instead of overflowing signed int.
inline int primitiveStorageAddUnits(int total,int added)
{
    if(added<=0) return total;
    if(total>std::numeric_limits<int>::max()-added)
        return std::numeric_limits<int>::max();
    return total+added;
}

inline int primitiveStorageCarriedUnits(const Character& resident)
{
    int total=0;
    for(const auto& stack:resident.civilization.inventory.stacks()){
        total=primitiveStorageAddUnits(total,std::max(0,stack.quantity));
    }
    return total;
}

inline PrimitiveStorageNeedObservation observePrimitiveStorageNeed(
    const World& world,
    const Character& resident,
    GridPos activityAnchor,
    const SettlementPopulation* population)
{
    PrimitiveStorageNeedObservation result;
    result.carriedUnits=primitiveStorageCarriedUnits(resident);
    result.localCarriedUnits=result.carriedUnits;
    result.localResidents=1;

    if(population!=nullptr){
        result.localCarriedUnits=0;
        result.localResidents=0;
        for(const auto& entry:*population){
            if(manhattan(entry.second,activityAnchor)>SettlementServiceRadiusGrid)
                continue;
            for(const auto& candidate:world.characters){
                if(candidate.id!=entry.first || !candidate.alive) continue;
                ++result.localResidents;
                result.localCarriedUnits=primitiveStorageAddUnits(
                    result.localCarriedUnits,
                    primitiveStorageCarriedUnits(candidate));
                break;
            }
        }
        if(result.localResidents<=0){
            result.localResidents=1;
            result.localCarriedUnits=result.carriedUnits;
        }
    }

    const double personalPressure=std::max(0.0,std::min(1.0,
        static_cast<double>(
            result.carriedUnits-PrimitiveStorageRecognitionInventoryUnits+1)
            /6.0));
    const double averageLocalLoad=
        static_cast<double>(result.localCarriedUnits)
        /static_cast<double>(std::max(1,result.localResidents));
    const bool sharedLoadRecognized=
        result.localResidents>=PrimitiveStorageSharedRecognitionMinResidents
        && result.localCarriedUnits>=PrimitiveStorageRecognitionInventoryUnits
        && averageLocalLoad>=PrimitiveStorageSharedRecognitionAverageUnits;
    const double sharedPressure=sharedLoadRecognized
        ? std::max(0.0,std::min(
            1.0,
            (averageLocalLoad-PrimitiveStorageSharedPressureBaselineUnits)
                /PrimitiveStorageSharedPressureScaleUnits
            +PrimitiveStorageSharedSurplusPressurePerUnit
                *static_cast<double>(
                std::max(0,result.localCarriedUnits
                    -PrimitiveStorageRecognitionInventoryUnits))))
        : 0.0;

    // Shared evidence helps residents recognize storage before any one
    // backpack hits the personal threshold. Once the resident is already
    // personally overloaded, do not multiply that pressure by everyone else's
    // load as well; doing so can crowd out more urgent settlement foundations.
    result.pressure=
        result.carriedUnits>=PrimitiveStorageRecognitionInventoryUnits
            ? personalPressure
            : std::max(personalPressure,sharedPressure);
    result.recognized=!hasOperationalPrimitiveStorageNear(
            world,activityAnchor)
        && primitiveStorageProjectNear(world,activityAnchor)==nullptr
        && (
            result.carriedUnits>=PrimitiveStorageRecognitionInventoryUnits
            || sharedLoadRecognized
        );
    return result;
}

inline PrimitiveStorageNeedObservation observePrimitiveStorageNeed(
    const World& world,
    const Character& resident)
{
    return observePrimitiveStorageNeed(
        world,
        resident,
        world.hasInitialStartRegionSelection
            ? world.initialStartRegionCenterGrid()
            : GridPos{},
        nullptr);
}

inline bool primitiveStorageSiteBlocked(const World& world,GridPos pos,
    GeneratedResourceCompatibilityPositions& compatibilityPositions)
{
    for(const auto& facility:world.facilities){
        if(facility.state!=FacilityState::Ruined
           && facilityFootprintsConflict(
               FacilityKind::PrimitiveStorage,pos,facility.kind,facility.pos)) return true;
    }
    const int footprintRadius=facilityFootprintRadiusGrid(FacilityKind::PrimitiveStorage);
    for(const auto& sanitation:world.primitiveSanitationSites){
        if(sanitation.active
           && manhattan(sanitation.pos,pos)<=3+footprintRadius) return true;
    }
    // Do not place a construction footprint directly on an authoritative
    // resource node. A one-cell interaction buffer keeps future presentation
    // meshes from visually swallowing the resource target.
    for(const auto& node:world.resourceNodes){
        if(node.quantity<=0) continue;
        GridPos position=node.pos;
        if(needsGeneratedResourceCompatibilityPosition(node)){
            // Supported v1 resource records omitted position. Build the
            // identity lookup at most once for the entire site search.
            if(compatibilityPositions.empty())
                findGeneratedResourceCompatibilityPositions(world,compatibilityPositions,
                    [](const ResourceNode& resource){return resource.quantity>0;});
            position=generatedResourceCompatibilityPosition(node,compatibilityPositions);
        }
        if(manhattan(position,pos)<=1+footprintRadius) return true;
    }
    return false;
}

inline bool primitiveStorageSiteBlocked(const World& world,GridPos pos)
{
    GeneratedResourceCompatibilityPositions compatibilityPositions;
    return primitiveStorageSiteBlocked(world,pos,compatibilityPositions);
}

inline PrimitiveStorageSiteOpportunity choosePrimitiveStorageSite(
    const World& world,
    CharacterId planner,
    GridPos activityAnchor)
{
    PrimitiveStorageSiteOpportunity result;
    if(planner==0 || hasOperationalPrimitiveStorageNear(
            world,activityAnchor)
       || primitiveStorageProjectNear(world,activityAnchor)!=nullptr) return result;

    const GridPos center=activityAnchor;
    constexpr std::array<GridPos,24> offsets={
        GridPos{4,0},GridPos{0,4},GridPos{-4,0},GridPos{0,-4},
        GridPos{4,3},GridPos{-4,3},GridPos{-4,-3},GridPos{4,-3},
        GridPos{6,0},GridPos{0,6},GridPos{-6,0},GridPos{0,-6},
        GridPos{8,6},GridPos{-8,6},GridPos{-8,-6},GridPos{8,-6},
        GridPos{11,0},GridPos{0,11},GridPos{-11,0},GridPos{0,-11},
        GridPos{13,5},GridPos{-13,5},GridPos{-13,-5},GridPos{13,-5}
    };

    // Stable rotation prevents every possible planner from preferring the same
    // compass direction while keeping the same world+resident deterministic.
    const std::uint64_t mixed=civilizationMix((world.seed ? world.seed : 1)^planner);
    const std::size_t start=static_cast<std::size_t>(mixed%offsets.size());
    GeneratedResourceCompatibilityPositions compatibilityPositions;
    std::vector<GridPos> route;
    for(std::size_t i=0;i<offsets.size();++i){
        const GridPos offset=offsets[(start+i)%offsets.size()];
        const GridPos candidate{center.x+offset.x,center.y+offset.y};
        if(primitiveStorageSiteBlocked(world,candidate,compatibilityPositions)) continue;
        // The old placement order still applies, but new storage must have
        // dry ground and an approach under the native context arrival rule.
        constexpr int contextArrivalRadius=1;
        if(!coreGroundTraversable(world,candidate)
           || !buildCoreGroundRoute(world,activityAnchor,candidate,contextArrivalRadius,route)) continue;
        result.available=true;
        result.pos=candidate;
        return result;
    }
    return result;
}

inline int primitiveStorageMissingMaterial(const World& world,MaterialKind material)
{
    const ConstructedFacility* project=primitiveStorageProject(world);
    if(project==nullptr || project->state==FacilityState::Operational) return 0;
    return facilityMissingMaterial(*project,material);
}

inline StorageId nextStorageSiteId(const World& world)
{
    StorageId next=1;
    for(const auto& storage:world.storageSites){
        if(storage.id>=next) next=storage.id+1;
    }
    return next==0 ? 1 : next;
}

inline ConstructedFacility* establishPrimitiveStorageProject(
    World& world,
    CharacterId planner,
    GridPos pos)
{
    if(planner==0 || hasOperationalPrimitiveStorageNear(world,pos)
       || primitiveStorageProjectNear(world,pos)!=nullptr
       || primitiveStorageSiteBlocked(world,pos)) return nullptr;

    ConstructedFacility facility=makeFacilityConstructionSite(
        nextFacilityId(world.facilities),FacilityKind::PrimitiveStorage,
        pos,planner,world.minute);
    if(facility.id==0) return nullptr;
    world.facilities.push_back(std::move(facility));
    return &world.facilities.back();
}

struct PrimitiveStorageWorkResult {
    bool worked=false;
    bool completed=false;
    FacilityId facilityId=0;
    StorageId storageId=0;
    GridPos pos{};
    double workBefore=0.0;
    double workAfter=0.0;
};

inline PrimitiveStorageWorkResult workOnPrimitiveStorage(
    World& world,
    Character& worker,
    FacilityId facilityId,
    double workAmount)
{
    PrimitiveStorageWorkResult result;
    ConstructedFacility* project=nullptr;
    for(auto& facility:world.facilities){
        if(facility.id==facilityId
           && facility.kind==FacilityKind::PrimitiveStorage){
            project=&facility;
            break;
        }
    }
    if(project==nullptr || project->state==FacilityState::Operational
       || project->state==FacilityState::Ruined
       || !facilityMaterialsComplete(*project) || workAmount<=0.0) return result;

    result.facilityId=project->id;
    result.pos=project->pos;
    result.workBefore=project->constructionWork;
    const bool reachedCompletion=applyFacilityConstructionWork(
        *project,worker.id,workAmount);
    result.workAfter=project->constructionWork;
    result.worked=result.workAfter>result.workBefore;
    if(!result.worked) return result;

    if(reachedCompletion){
        const StorageId storageId=nextStorageSiteId(world);
        StorageSite storage;
        storage.id=storageId;
        storage.pos=project->pos;
        world.storageSites.push_back(std::move(storage));
        if(!activateConstructedFacility(*project,storageId,world.minute)){
            world.storageSites.pop_back();
            return result;
        }
        result.completed=true;
        result.storageId=storageId;
    }
    return result;
}

inline PrimitiveStorageWorkResult workOnPrimitiveStorage(
    World& world,
    Character& worker,
    double workAmount)
{
    ConstructedFacility* project=primitiveStorageProject(world);
    return project==nullptr
        ? PrimitiveStorageWorkResult{}
        : workOnPrimitiveStorage(
            world,worker,project->id,workAmount);
}

} // namespace lifelens
