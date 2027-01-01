#pragma once

#include <algorithm>
#include <array>
#include <cstdint>
#include <utility>

#include "CivilizationSpatial.h"
#include "CoreNavigation.h"
#include "EnvironmentalConsequences.h"
#include "Facility.h"
#include "PrimitiveSanitation.h"
#include "PrimitiveSmeltingProgression.h"
#include "SettlementProgression.h"
#include "World.h"

namespace lifelens {

struct PrimitiveFirePitSiteOpportunity {
    bool available=false;
    GridPos pos{};
};

inline bool hasOperationalFirePit(const World& world)
{
    for(const auto& facility:world.facilities){
        if(facility.kind==FacilityKind::FirePit
           && facility.state==FacilityState::Operational
           && facility.active) return true;
    }
    return false;
}

inline const ConstructedFacility* primitiveFirePitProject(const World& world)
{
    for(const auto& facility:world.facilities){
        if(facility.kind==FacilityKind::FirePit
           && facility.state!=FacilityState::Ruined) return &facility;
    }
    return nullptr;
}

inline ConstructedFacility* primitiveFirePitProject(World& world)
{
    for(auto& facility:world.facilities){
        if(facility.kind==FacilityKind::FirePit
           && facility.state!=FacilityState::Ruined) return &facility;
    }
    return nullptr;
}

inline bool hasOperationalFirePitNear(
    const World& world,
    GridPos anchor,
    int maxDistance=SettlementServiceRadiusGrid)
{
    for(const auto& facility:world.facilities){
        if(facility.kind==FacilityKind::FirePit
           && facilityOperationalAndActive(facility)
           && manhattan(facility.pos,anchor)<=std::max(0,maxDistance)){
            return true;
        }
    }
    return false;
}

inline const ConstructedFacility* primitiveFirePitProjectNear(
    const World& world,
    GridPos anchor,
    int maxDistance=SettlementServiceRadiusGrid)
{
    const ConstructedFacility* best=nullptr;
    int bestDistance=std::max(0,maxDistance)+1;
    for(const auto& facility:world.facilities){
        if(facility.kind!=FacilityKind::FirePit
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

inline ConstructedFacility* primitiveFirePitProjectNear(
    World& world,
    GridPos anchor,
    int maxDistance=SettlementServiceRadiusGrid)
{
    return const_cast<ConstructedFacility*>(
        primitiveFirePitProjectNear(
            static_cast<const World&>(world),anchor,maxDistance));
}

inline bool primitiveFirePitSiteBlocked(
    const World& world,GridPos pos,
    GeneratedResourceCompatibilityPositions& compatibilityPositions)
{
    for(const auto& facility:world.facilities){
        if(facility.state!=FacilityState::Ruined
           && facilityFootprintsConflict(
               FacilityKind::FirePit,pos,facility.kind,facility.pos)) return true;
    }
    const int footprintRadius=facilityFootprintRadiusGrid(FacilityKind::FirePit);
    for(const auto& sanitation:world.primitiveSanitationSites){
        if(sanitation.active
           && manhattan(sanitation.pos,pos)<=4+footprintRadius) return true;
    }
    for(const auto& node:world.resourceNodes){
        if(node.quantity<=0) continue;
        GridPos position=node.pos;
        if(needsGeneratedResourceCompatibilityPosition(node)){
            // Supported v1 records omit the resource position.
            if(compatibilityPositions.empty())
                findGeneratedResourceCompatibilityPositions(world,compatibilityPositions,
                    [](const ResourceNode& resource){return resource.quantity>0;});
            position=generatedResourceCompatibilityPosition(node,compatibilityPositions);
        }
        if(manhattan(position,pos)<=1+footprintRadius) return true;
    }
    // An adjacent dry arrival does not make a submerged or ocean site
    // a land construction cell. Use the existing ground authority for
    // both site proposals and creation; preserve the pre-hydrology v1
    // placement contract and already installed facilities.
    return world.generationVersion>=2 && !coreGroundTraversable(world,pos);
}

inline bool primitiveFirePitSiteBlocked(const World& world,GridPos pos)
{
    GeneratedResourceCompatibilityPositions compatibilityPositions;
    return primitiveFirePitSiteBlocked(world,pos,compatibilityPositions);
}

inline bool primitiveFirePitPlanningDeferredBySanitation(
    const World& world,
    GridPos anchor,
    int maxDistance=SettlementServiceRadiusGrid)
{
    for(const auto& sanitation:world.primitiveSanitationSites){
        if(sanitation.active
           && sanitation.kind==PrimitiveSanitationSiteKind::DesignatedArea
           && sanitation.useCount>=2
           && manhattan(sanitation.pos,anchor)<=std::max(0,maxDistance)){
            return true;
        }
    }
    return false;
}

inline bool primitiveFirePitPlanningDeferredBySanitation(const World& world)
{
    return primitiveFirePitPlanningDeferredBySanitation(
        world,
        world.hasInitialStartRegionSelection
            ? world.initialStartRegionCenterGrid()
            : GridPos{});
}

inline PrimitiveFirePitSiteOpportunity choosePrimitiveFirePitSite(
    const World& world,
    CharacterId planner,
    GridPos activityAnchor)
{
    PrimitiveFirePitSiteOpportunity result;
    if(planner==0 || primitiveFirePitProjectNear(
            world,activityAnchor)!=nullptr
       || primitiveFirePitPlanningDeferredBySanitation(
            world,activityAnchor)) return result;

    const GridPos center=activityAnchor;
    constexpr std::array<GridPos,24> offsets={
        GridPos{3,3},GridPos{-3,3},GridPos{-3,-3},GridPos{3,-3},
        GridPos{5,2},GridPos{-5,2},GridPos{-5,-2},GridPos{5,-2},
        GridPos{2,5},GridPos{-2,5},GridPos{-2,-5},GridPos{2,-5},
        GridPos{8,6},GridPos{-8,6},GridPos{-8,-6},GridPos{8,-6},
        GridPos{12,5},GridPos{-12,5},GridPos{-12,-5},GridPos{12,-5},
        GridPos{16,0},GridPos{0,16},GridPos{-16,0},GridPos{0,-16}
    };
    const std::uint64_t mixed=civilizationMix(
        (world.seed ? world.seed : 1)^planner^0x46495245504954ULL);
    const std::size_t start=static_cast<std::size_t>(mixed%offsets.size());
    GeneratedResourceCompatibilityPositions compatibilityPositions;
    for(std::size_t i=0;i<offsets.size();++i){
        const GridPos offset=offsets[(start+i)%offsets.size()];
        const GridPos candidate{center.x+offset.x,center.y+offset.y};
        if(primitiveFirePitSiteBlocked(world,candidate,compatibilityPositions)) continue;
        result.available=true;
        result.pos=candidate;
        return result;
    }
    return result;
}

inline int primitiveFirePitMissingMaterial(const World& world,MaterialKind material)
{
    const ConstructedFacility* project=primitiveFirePitProject(world);
    if(project==nullptr || project->state==FacilityState::Operational) return 0;
    return facilityMissingMaterial(*project,material);
}

inline ConstructedFacility* establishPrimitiveFirePitProject(
    World& world,
    const Character& planner,
    GridPos pos)
{
    if(planner.id==0
       || !planner.civilization.knowledge.knowsAtLeast(
           TechniqueId::FireMaking,KnowledgeLevel::Reproducible)
       || primitiveFirePitProjectNear(world,pos)!=nullptr
       || primitiveFirePitSiteBlocked(world,pos)) return nullptr;

    ConstructedFacility facility=makeFacilityConstructionSite(
        nextFacilityId(world.facilities),FacilityKind::FirePit,
        pos,planner.id,world.minute);
    if(facility.id==0) return nullptr;
    world.facilities.push_back(std::move(facility));
    return &world.facilities.back();
}

struct PrimitiveFirePitWorkResult {
    bool worked=false;
    bool completed=false;
    FacilityId facilityId=0;
    GridPos pos{};
    double workBefore=0.0;
    double workAfter=0.0;
};

inline PrimitiveFirePitWorkResult workOnPrimitiveFirePit(
    World& world,
    Character& worker,
    FacilityId facilityId,
    double workAmount)
{
    PrimitiveFirePitWorkResult result;
    ConstructedFacility* project=nullptr;
    for(auto& facility:world.facilities){
        if(facility.id==facilityId && facility.kind==FacilityKind::FirePit){
            project=&facility;
            break;
        }
    }
    if(project==nullptr || project->state==FacilityState::Operational
       || project->state==FacilityState::Ruined
       || !worker.civilization.knowledge.knowsAtLeast(
           TechniqueId::FireMaking,KnowledgeLevel::Reproducible)
       || !facilityMaterialsComplete(*project) || workAmount<=0.0) return result;

    result.facilityId=project->id;
    result.pos=project->pos;
    result.workBefore=project->constructionWork;
    const DynamicEnvironmentObservation environment=deriveDynamicEnvironment(
        world.genesisIdentity(),chunkCoordForGrid(project->pos),world.minute);
    const EnvironmentalConsequenceProfile consequence=deriveEnvironmentalConsequences(environment);
    const double effectiveWork=std::max(
        0.05,workAmount*(1.0-0.55*consequence.outdoorWorkFriction01));
    const bool reachedCompletion=applyFacilityConstructionWork(
        *project,worker.id,effectiveWork);
    result.workAfter=project->constructionWork;
    result.worked=result.workAfter>result.workBefore;
    if(!result.worked) return result;

    if(reachedCompletion && activateConstructedFacility(*project,0,world.minute)){
        result.completed=true;
    }
    return result;
}

inline PrimitiveFirePitWorkResult workOnPrimitiveFirePit(
    World& world,
    Character& worker,
    double workAmount)
{
    ConstructedFacility* project=primitiveFirePitProject(world);
    return project==nullptr
        ? PrimitiveFirePitWorkResult{}
        : workOnPrimitiveFirePit(
            world,worker,project->id,workAmount);
}

inline int fuelPrimitiveFirePit(
    World& world,
    Character& worker,
    FacilityId facilityId,
    int requested)
{
    if(!worker.civilization.knowledge.knowsAtLeast(
        TechniqueId::FireMaking,KnowledgeLevel::Reproducible)) return 0;
    for(auto& facility:world.facilities){
        if(facility.id!=facilityId || facility.kind!=FacilityKind::FirePit) continue;
        return addFirePitWoodFuel(
            facility,worker.civilization.inventory,requested);
    }
    return 0;
}

inline EnvironmentalConsequenceProfile environmentalConsequencesAt(
    const World& world,
    GridPos pos)
{
    return deriveEnvironmentalConsequences(deriveDynamicEnvironment(
        world.genesisIdentity(),chunkCoordForGrid(pos),world.minute));
}

inline bool ignitePrimitiveFirePit(
    World& world,
    const Character& worker,
    FacilityId facilityId)
{
    if(!worker.civilization.knowledge.knowsAtLeast(
        TechniqueId::FireMaking,KnowledgeLevel::Reproducible)) return false;
    for(auto& facility:world.facilities){
        if(facility.id!=facilityId || facility.kind!=FacilityKind::FirePit) continue;
        const DynamicEnvironmentObservation environment=deriveDynamicEnvironment(
            world.genesisIdentity(),chunkCoordForGrid(facility.pos),world.minute);
        const EnvironmentalConsequenceProfile consequence=deriveEnvironmentalConsequences(environment);
        // Primitive exposed fire can fail outright in genuinely severe wet/windy
        // weather. Requiring active precipitation keeps legacy mild-weather fire
        // behavior stable while making storms physically consequential.
        if(environment.precipitationIntensity01>=0.65
           && consequence.fireReliability01<0.22) return false;
        return igniteFirePit(facility,world.minute);
    }
    return false;
}

inline int collectPrimitiveFirePitCharcoal(
    World& world,
    Character& worker,
    FacilityId facilityId,
    int requested)
{
    for(auto& facility:world.facilities){
        if(facility.id!=facilityId || facility.kind!=FacilityKind::FirePit) continue;
        return collectFirePitCharcoal(
            facility,worker.civilization.inventory,requested);
    }
    return 0;
}

inline int generatedBaselineRegenerationPerDay(
    const World& world,
    ResourceNodeId nodeId)
{
    for(const auto& chunk:world.generatedNaturalChunks){
        for(const auto& patch:chunk.resourcePatches){
            if(patch.nodeId==nodeId) return patch.regenerationPerDay;
        }
    }
    return -1;
}

inline void prepareEnvironmentalResourceRegeneration(World& world)
{
    if(world.minute%(24*60)!=0) return;
    for(auto& node:world.resourceNodes){
        if(!node.renewable) continue;
        const auto* patch=findGeneratedNaturalResourcePatch(world,node);
        // Preserve the legacy non-generated rate. For generated resources, use
        // the same canonical owner for weather and for the immutable baseline;
        // v1 civilization saves did not carry a runtime node position.
        if(patch==nullptr) continue;
        const auto consequence=environmentalConsequencesAt(world,patch->pos);
        node.regenerationPerDay=environmentalRegenerationUnits(
            node.material,patch->regenerationPerDay,consequence);
    }
}

// The exact per-minute environmental Need pressure Simulation::step applies
// to a resident standing on this authoritative position: local current
// weather consequence, reduced by this settlement's real shelter. Read-only
// so travel forecasts can budget the same physiological cost.
inline NeedsDelta residentEnvironmentalNeedsPressurePerMinute(
    const World& world,
    GridPos authoritativePosition)
{
    const EnvironmentalConsequenceProfile consequence=
        deriveEnvironmentalConsequences(
            deriveDynamicEnvironment(
                world.genesisIdentity(),
                chunkCoordForGrid(authoritativePosition),
                world.minute));

    NeedsDelta pressure=consequence.perMinuteNeedsDelta;
    const double shelterProtection=
        settlementShelterProtection01(world,authoritativePosition);
    if(shelterProtection>0.0){
        const double remaining=1.0-shelterProtection;
        pressure.hunger*=remaining;
        pressure.thirst*=remaining;
        pressure.sleep*=remaining;
        pressure.bladder*=remaining;
        pressure.hygiene*=remaining;
    }
    return pressure;
}

inline void applyResidentEnvironmentalNeedPressure(
    const World& world,
    Character& character,
    GridPos authoritativePosition)
{
    if(!character.alive) return;
    character.needs.apply(
        residentEnvironmentalNeedsPressurePerMinute(world,authoritativePosition));
}

inline void advancePrimitiveFireOneMinute(World& world)
{
    for(auto& facility:world.facilities){
        if(facility.kind==FacilityKind::FirePit){
            const DynamicEnvironmentObservation environment=deriveDynamicEnvironment(
                world.genesisIdentity(),chunkCoordForGrid(facility.pos),world.minute);
            const EnvironmentalConsequenceProfile consequence=deriveEnvironmentalConsequences(environment);
            if(facility.lit
               && environment.precipitationIntensity01>=0.75
               && consequence.fireReliability01<0.18){
                // Severe exposed weather can extinguish a primitive fire. Fuel
                // remains available for a later re-ignition attempt.
                facility.lit=false;
                facility.burnMinutesRemaining=0;
                facility.heatLevel=std::min(facility.heatLevel,0.12);
            }
            advanceFirePitOneMinute(facility,world.minute);
        }else if(facility.kind==FacilityKind::Furnace){
            // Furnace combustion is structurally sheltered in v1; weather still
            // affects the people operating it, but not the enclosed burn cycle.
            advanceFurnaceOneMinute(facility,world.minute);
        }
    }

    // Simulation.cpp applies resident-local environmental Need pressure because
    // authoritative resident positions live in Simulation runtime state, not in
    // World alone. This hook still owns weather-sensitive fire/furnace updates
    // and renewable-resource regeneration.
    prepareEnvironmentalResourceRegeneration(world);
}

} // namespace lifelens
