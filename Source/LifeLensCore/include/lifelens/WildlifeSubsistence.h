#pragma once

#include "World.h"
#include "LifeStage.h"
#include "ToolEffectiveness.h"

namespace lifelens {

// Food is consumed at the kill site in this first subsistence loop. There is
// no invented PlantFood/meat stack, remote slaughter or carcass save state.
struct SubsistenceAnimalLookup {
    const WildlifeAnimal* animal=nullptr;
    bool ambiguous=false;
};

inline SubsistenceAnimalLookup lookupSubsistenceAnimal(
    const World& world,std::uint64_t id)
{
    if(!world.wildlifeEnabled ||id==0) return {};
    const WildlifeAnimal* selected=nullptr;
    for(const auto& population:world.wildlifePopulations){
        for(const auto& animal:population.animals){
            if(animal.id!=id ||!animal.alive) continue;
            // The serialized hunt reference carries only a numeric ID.
            // An ID collision across owning chunks cannot identify prey.
            if(selected) return {nullptr,true};
            selected=&animal;
        }
    }
    return {selected,false};
}

inline const WildlifeAnimal* findSubsistenceAnimal(
    const World& world,std::uint64_t id)
{
    return lookupSubsistenceAnimal(world,id).animal;
}

inline bool residentCanHuntSpecies(const Character& actor,WildlifeSpecies species)
{
    if(!actor.alive ||!lifeStageProfile(actor.lifeStage).canWork) return false;
    if(species==WildlifeSpecies::Hare) return true;
    if(species!=WildlifeSpecies::Deer) return false;
    return inspectGatherTool(actor.civilization.inventory,MaterialKind::Hide).available
        ||inspectGatherTool(actor.civilization.inventory,MaterialKind::Wood).available;
}

inline bool subsistenceHuntSafe(const World& world,GridPos target)
{
    constexpr int radius=8; // existing resident danger distance, not wildlife pursuit.
    const auto unsafe=[&](const WildlifePopulation& population){
        for(const auto& animal:population.animals){
            if(!animal.alive ||(animal.species!=WildlifeSpecies::Wolf
                &&animal.species!=WildlifeSpecies::Tiger)) continue;
            if(std::abs(animal.position.x-target.x)
               +std::abs(animal.position.y-target.y)<=radius) return true;
        }
        return false;
    };
    // New worlds usually have two populations; calculating a bounding box for
    // that small scan costs more than directly checking their live animals.
    if(world.wildlifePopulations.size()<=2){
        for(const auto& population:world.wildlifePopulations)
            if(unsafe(population)) return false;
        return true;
    }
    const auto here=chunkCoordForGrid(target);
    const auto origin=chunkOriginGrid(here);
    const int x=target.x-origin.x,y=target.y-origin.y;
    const ChunkCoord low{here.x-(x<radius),here.y-(y<radius)};
    const ChunkCoord high{here.x+(x+radius>=WorldChunkSpanGridCells),
                          here.y+(y+radius>=WorldChunkSpanGridCells)};
    // A valid live animal occupies its owning chunk, including after restore.
    // A neighbouring chunk at a map seam may still own an in-range predator.
    for(const auto& population:world.wildlifePopulations){
        const auto c=population.habitat.coord;
        if(c.x<low.x || c.x>high.x || c.y<low.y || c.y>high.y) continue;
        if(unsafe(population)) return false;
    }
    return true;
}

// A terrestrial contact cannot cut across a submerged corner. Apply the same
// dry-cell rule as land wildlife movement, including across chunk ownership.
inline bool subsistenceHuntContact(const World& world,GridPos from,GridPos to)
{
    const int dx=std::abs(from.x-to.x),dy=std::abs(from.y-to.y);
    if(dx>1 ||dy>1) return false;
    const auto identity=world.genesisIdentity();
    const GroundWaterAdmission source(identity,chunkCoordForGrid(from));
    if(!source.allows(from)) return false;
    const auto dry=[&](GridPos p){
        const auto chunk=chunkCoordForGrid(p);
        return chunk==source.coord ? source.allows(p)
            : GroundWaterAdmission(identity,chunk).allows(p);
    };
    return dry(to) &&(dx==0 ||dy==0
        ||(dry({from.x,to.y}) &&dry({to.x,from.y})));
}

struct SubsistenceHuntResult {
    bool attempted=false;
    bool caught=false;
    double hungerRelief=0.0;
};

inline SubsistenceHuntResult completeSubsistenceHunt(
    World& world,Character& actor,std::uint64_t id,GridPos position)
{
    SubsistenceHuntResult result;
    const WildlifeAnimal* target=findSubsistenceAnimal(world,id);
    if(!target ||!residentCanHuntSpecies(actor,target->species)
       ||actor.needs.hunger<0.20 ||!subsistenceHuntSafe(world,target->position)
       ||!subsistenceHuntContact(world,position,target->position)) return result;
    const auto species=target->species;
    const auto toolMaterial=inspectGatherTool(
        actor.civilization.inventory,MaterialKind::Hide).available
            ?MaterialKind::Hide:MaterialKind::Wood;
    const bool tool=inspectGatherTool(actor.civilization.inventory,toolMaterial).available;
    const double chance=std::clamp(
        (species==WildlifeSpecies::Hare?0.40:0.30)
        +0.35*actor.civilization.gatheringSkill+(tool?0.15:0.0),0.0,0.90);
    const double roll=macroUnitFromWord(wildlifeHash(
        world.seed,chunkCoordForGrid(target->position),id^actor.id,
        static_cast<std::uint64_t>(world.minute/20),0x48554e54454154ULL));
    result.attempted=true;
    if(tool) consumeGatherToolUse(actor.civilization.inventory,toolMaterial);
    if(roll>=chance) return result;
    for(auto& population:world.wildlifePopulations){
        const auto found=std::find_if(population.animals.begin(),population.animals.end(),
            [id](const WildlifeAnimal& animal){return animal.id==id &&animal.alive;});
        if(found==population.animals.end()) continue;
        // Remove the actual individual immediately; dead cached animals are
        // forbidden by the existing wildlife binary codec.
        population.animals.erase(found);
        result.caught=true;
        const double before=actor.needs.hunger;
        actor.needs.hunger=std::max(0.0,before
            -(species==WildlifeSpecies::Hare?0.55:0.70));
        result.hungerRelief=before-actor.needs.hunger;
        actor.civilization.gatheringSkill=std::min(
            1.0,actor.civilization.gatheringSkill+0.003);
        break;
    }
    return result;
}

} // namespace lifelens
