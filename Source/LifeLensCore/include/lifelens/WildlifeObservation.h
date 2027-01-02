#pragma once
#include "World.h"
#include <optional>
#include <sstream>
#include <string>
namespace lifelens {
inline const char* wildlifeSpeciesName(WildlifeSpecies species){
    switch(species){
        case WildlifeSpecies::Hare: return "Hare";
        case WildlifeSpecies::Deer: return "Deer";
        case WildlifeSpecies::Wolf: return "Wolf";
        case WildlifeSpecies::FreshwaterFish: return "FreshwaterFish";
        case WildlifeSpecies::Tiger: return "Tiger";
    }
    return "Unknown";
}
inline const char* wildlifeBehaviorName(WildlifeBehavior behavior){
    switch(behavior){
        case WildlifeBehavior::Rest: return "Rest";
        case WildlifeBehavior::Roam: return "Roam";
        case WildlifeBehavior::Forage: return "Forage";
        case WildlifeBehavior::Drink: return "Drink";
        case WildlifeBehavior::Flee: return "Flee";
        case WildlifeBehavior::Hunt: return "Hunt";
        case WildlifeBehavior::Swim: return "Swim";
    }
    return "Rest";
}
// Read-only observation of materialized Core populations. Camera movement does
// not create populations, advance ecology or consume the resident RNG.
inline void appendWildlifeObservation(
    std::ostringstream& out,const World& world,ChunkCoord center,int radius,
    const std::vector<GridPos>& residentPositions={}){
    out << "{\"available\":" << (world.wildlifeEnabled ? "true" : "false")
        << ",\"geographicallyConditioned\":false,\"regionalWeatherApplied\":false,\"animals\":[";
    bool first=true;
    for(const auto& p:world.wildlifePopulations){
        if(std::abs(static_cast<std::int64_t>(p.habitat.coord.x)-center.x)>radius
           || std::abs(static_cast<std::int64_t>(p.habitat.coord.y)-center.y)>radius) continue;
        std::optional<GroundWaterAdmission> freshwater;
        for(const auto& animal:p.animals){
            if(!animal.alive) continue;
            if(!first) out << ',';
            first=false;
            // Prefix the ID with its chunk: standalone IDs are population-local.
            out << "{\"id\":\"" << p.habitat.coord.x << ':' << p.habitat.coord.y << ':' << animal.id
                << "\",\"species\":\"" << wildlifeSpeciesName(animal.species)
                << "\",\"sex\":\"" << (animal.sex==WildlifeSex::Male ? "Male" : "Female")
                << "\",\"gridX\":" << animal.position.x << ",\"gridY\":" << animal.position.y
                << ",\"ageDays\":" << animal.ageDays;
            // The optional behavior is a Core mode, not a movement receipt.
            // A legacy centered fish can remain loadable without freshwater.
            // Preserve its actual identity/position, but do not claim Swim.
            bool hasBehavior=true;
            if(animal.species==WildlifeSpecies::FreshwaterFish){
                if(!freshwater) freshwater=wildlifeLandAdmission(p);
                hasBehavior=surfaceWaterGroundContainsGrid(freshwater->hydrology,animal.position);
                // The optional fish-only value exposes the very same current
                // contact check, not a new state or a movement receipt.
                out << ",\"freshwaterContact\":" << (hasBehavior ? "true" : "false");
            }
            if(hasBehavior)
                out << ",\"behavior\":\"" << wildlifeBehaviorName(wildlifeBehavior(p,animal,residentPositions))
                    << '\"';
            out << '}';
        }
    }
    out << "]}";
}
}
