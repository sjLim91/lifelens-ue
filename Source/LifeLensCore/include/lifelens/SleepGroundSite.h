#pragma once

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <limits>
#include "ContinuousTerrain.h"
#include "Facility.h"
#include "World.h"

namespace lifelens {
// A saved facility keeps any valid i32 cell. Adding a footprint offset in int
// overflows at the grid extremes (UB, and a wrapped sample on the opposite side
// of the world); saturate the sampled cell instead.
inline GridPos sleepGroundSamplePosition(GridPos position,int dx,int dy)
{
    const std::int64_t x=static_cast<std::int64_t>(position.x)+dx;
    const std::int64_t y=static_cast<std::int64_t>(position.y)+dy;
    return {
        static_cast<int>(std::clamp<std::int64_t>(
            x,std::numeric_limits<int>::min(),std::numeric_limits<int>::max())),
        static_cast<int>(std::clamp<std::int64_t>(
            y,std::numeric_limits<int>::min(),std::numeric_limits<int>::max()))
    };
}

/** A bed or shelter needs actual continuous terrain support across its
 * footprint, not just a flat-looking center sample. The site planner already
 * rewards flatness but could previously build on steep ground if proximity to
 * water/residents compensated the soft score. This is a hard physical gate.
 *
 * Sample the true generation-versioned 3D heightfield, rather than sculpting
 * presentation-only terraces or changing the whole terrain for one building.
 * Core elevations are normalized [0,1]; the Web maps 1.0 to 48 world units.
 */
inline bool settlementSleepFoundationGroundIsLevel(
    const World& world, GridPos pos, FacilityKind kind)
{
    if(kind!=FacilityKind::SleepingPlace && kind!=FacilityKind::Shelter)
        return true;
    // This is the real occupied foundation radius, not a point on the
    // visual mesh. A bedding sheet spans several Core grid cells (32 cells
    // per 8 scene units), so a 1-cell sample would miss the hill underneath.
    const int radius=facilityFootprintRadiusGrid(kind);
    const double maximumRange=kind==FacilityKind::SleepingPlace ? 0.012 : 0.018;
    const WorldGenesisIdentity identity=world.genesisIdentity();
    // Legacy generation v1/v2 has exactly one physical elevation per chunk.
    // Avoid repeatedly generating nine identical macro noise samples every
    // minute for every existing bed. The extrema of the affected chunks are
    // mathematically identical to the original 3x3 sample for these versions.
    if(identity.generationVersion<ContinuousTerrainGenerationVersion){
        const ChunkCoord minChunk=chunkCoordForGrid(
            sleepGroundSamplePosition(pos,-radius,-radius));
        const ChunkCoord maxChunk=chunkCoordForGrid(
            sleepGroundSamplePosition(pos,radius,radius));
        if(minChunk==maxChunk) return true;
        double minimum=1.0,maximum=0.0;
        for(int y=minChunk.y;y<=maxChunk.y;++y){
            for(int x=minChunk.x;x<=maxChunk.x;++x){
                const double height=deriveMacroRegionFacts(identity,{x,y}).elevation;
                minimum=std::min(minimum,height);
                maximum=std::max(maximum,height);
                if(maximum-minimum>maximumRange) return false;
            }
        }
        return true;
    }
    // A footprint reads only the immutable generated heightfield. The
    // facility kind fixes the offsets and the allowed range; occupancy,
    // condition, weather and ecology remain the callers' live decisions.
    struct GroundMemo {
        WorldGenesisIdentity identity{};
        GridPos position{};
        FacilityKind kind{};
        bool level=false;
        bool valid=false;
    };
    constexpr unsigned Slots=128;
    static_assert(sizeof(GroundMemo)*Slots<=6144,
        "sleep foundation memo must remain within 6 KiB per thread");
    static thread_local GroundMemo memo[Slots]{};
    const std::uint32_t slotHash=
        static_cast<std::uint32_t>(pos.x)*0x9e3779b1u
        ^ static_cast<std::uint32_t>(pos.y)*0x85ebca77u
        ^ static_cast<std::uint32_t>(identity.worldSeed)
        ^ (static_cast<std::uint32_t>(identity.populationSeed)*0xc2b2ae3du)
        ^ static_cast<std::uint32_t>(kind);
    auto& slot=memo[slotHash%Slots];
    if(slot.valid &&slot.identity.worldSeed==identity.worldSeed
       &&slot.identity.populationSeed==identity.populationSeed
       &&slot.identity.generationVersion==identity.generationVersion
       &&slot.position.x==pos.x &&slot.position.y==pos.y &&slot.kind==kind)
        return slot.level;

    const bool level=[&]{
        const double center=deriveContinuousSurfaceElevation01(identity,pos);
        double minimum=center,maximum=center;
        for(const int dy:{-radius,0,radius}){
            for(const int dx:{-radius,0,radius}){
                if(dx==0 && dy==0) continue; // Center already seeded both extrema.
                const double h=deriveContinuousSurfaceElevation01(
                    identity,sleepGroundSamplePosition(pos,dx,dy));
                minimum=std::min(minimum,h);
                maximum=std::max(maximum,h);
                if(maximum-minimum>maximumRange) return false;
            }
        }
        return true;
    }();
    slot={identity,pos,kind,level,true};
    return level;
}


/** Structures from older saves keep their original coordinates and identity.
 * A steep pre-existing bed remains physical, but is no longer usable as an
 * autonomous sleep destination, protection, or settlement sleep capacity.
 * Residents must construct new bedding at a genuinely safe location. */
inline bool settlementSleepFacilityGroundUsable(
    const World& world,const ConstructedFacility& facility)
{
    return settlementSleepFoundationGroundIsLevel(world,facility.pos,facility.kind);
}

} // namespace lifelens
