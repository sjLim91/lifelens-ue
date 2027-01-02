#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <limits>
#include <vector>
#include "EnvironmentalExposure.h"

namespace lifelens {

// Selecting one of several actually available sources is a strategy choice;
// a resident's need for water must not be weakened by previous bad experiences.
// The existing EnvironmentalExposure system produces firsthand, persisted
// grid-specific memories. This module reads those memories only.
struct ExperiencedWaterAccess {
    ResourceNodeId resource=0;
    GridPos position{};
};

inline double directlyRememberedWaterHazard(
    const Character& resident,GridPos destination,int minute)
{
    const std::string location=environmentalGridLabel(destination);
    double hazard=0.0;
    for(const MemoryRecord& memory:resident.memory.entries){
        // A persisted record is this resident's OWN, validly dated direct
        // witness or it is not firsthand danger knowledge. Snapshot decoding
        // accepts any i32 minute and a DirectWitness provenance owned by
        // another resident; a negative minute would also wrap the age
        // subtraction below into a negative (fresh) age.
        if(memory.where!=location
           || memory.minute<0
           || memory.minute>minute
           || memory.sourceCharacter!=resident.id
           || memory.source!=MemorySource::DirectWitness
           || !memory.witnessed
           || !hasMemoryTag(memory,"contamination")) continue;
        // Do not assume witnessing waste proves a specific infection.
        // Confidence fades with time; unseen alternatives are neutral.
        const double evidence=memory.effectiveConfidence(minute)
            *MemoryRecord::clamp01(memory.importance);
        hazard=std::max(hazard,evidence);
    }
    return hazard;
}

// Manhattan travel in grid tiles evaluated in 64-bit so valid extreme grid
// coordinates cannot wrap the distance (or negate INT_MIN) into a negative or
// tiny cost that makes a distant water source look closer than a nearby one.
inline double waterAccessTravelTiles(GridPos from,GridPos to)
{
    const std::int64_t dx=static_cast<std::int64_t>(from.x)
        -static_cast<std::int64_t>(to.x);
    const std::int64_t dy=static_cast<std::int64_t>(from.y)
        -static_cast<std::int64_t>(to.y);
    const std::int64_t ax=dx<0 ? -dx : dx;
    const std::int64_t ay=dy<0 ? -dy : dy;
    return static_cast<double>(ax+ay);
}

inline bool chooseExperiencedWaterAccess(
    const Character& resident,GridPos origin,int minute,
    const std::vector<ExperiencedWaterAccess>& candidates,
    GridPos& chosen)
{
    bool found=false;
    ResourceNodeId bestId=0;
    double bestCost=std::numeric_limits<double>::infinity();
    // A remembered problem justifies a *short* detour, not an indefinitely
    // long trek that would endanger an already thirsty resident.
    constexpr double RememberedWaterHazardDetourLimitTiles=3.0;
    for(const ExperiencedWaterAccess& source:candidates){
        if(source.resource==0) continue;
        const double travel=waterAccessTravelTiles(source.position,origin);
        const double cost=travel
            +RememberedWaterHazardDetourLimitTiles
               *directlyRememberedWaterHazard(
                   resident,source.position,minute);
        if(!found || cost<bestCost
           || (cost==bestCost && source.resource<bestId)){
            found=true;
            bestId=source.resource;
            bestCost=cost;
            chosen=source.position;
        }
    }
    return found;
}

} // namespace lifelens
