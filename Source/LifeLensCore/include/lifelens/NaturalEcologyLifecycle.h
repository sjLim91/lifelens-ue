#pragma once
#include "CivilizationSpatial.h"
#include "World.h"
#include "SimulationClimate.h"

namespace lifelens {
inline void advanceSnowpack(SnowpackState& pack, const DynamicEnvironmentObservation& weather)
{
    if(weather.simulationMinute<=pack.minute) return;
    const double minutes=static_cast<double>(weather.simulationMinute-pack.minute);
    const double snow=weather.precipitationType==PrecipitationType::Snow
        ? weather.precipitationIntensity01*0.00008 : 0.0;
    const double rain=weather.precipitationType==PrecipitationType::Rain
        ? weather.precipitationIntensity01*0.00002 : 0.0;
    const double melt=std::max(0.0,weather.airTemperatureC)*0.000012+rain;
    pack.depthMeters=std::clamp(pack.depthMeters+(snow-melt)*minutes,0.0,2.0);
    pack.minute=static_cast<int>(weather.simulationMinute);
}
inline bool naturalPlantPhenologyTracked(const ResourceNode& node)
{
    return node.material==MaterialKind::PlantFood || node.material==MaterialKind::Fiber;
}
inline bool naturalPlantPhenologyNeedsPositionLookup(const ResourceNode& node)
{
    return needsGeneratedResourceCompatibilityPosition(node);
}
using NaturalPlantCompatibilityPositions=GeneratedResourceCompatibilityPositions;
inline void findNaturalPlantCompatibilityPositions(
    const World& world,NaturalPlantCompatibilityPositions& positions)
{
    findGeneratedResourceCompatibilityPositions(world,positions,naturalPlantPhenologyTracked);
}
// Keeps the observer aligned with committed stock and current local weather.
inline void refreshNaturalPlantPhenologyFromTemperature(
    ResourceNode& node,double airTemperatureC,double annualPhase)
{
    const double stock=node.maxQuantity>0 ? static_cast<double>(node.quantity)/node.maxQuantity : 0.0;
    const double comfort=climateClamp01((airTemperatureC-3.0)/12.0);
    node.flower01=stock*comfort*climateClamp01(1.0-std::abs(annualPhase-0.30)*9.0);
    node.fruit01=node.material==MaterialKind::PlantFood
        ? stock*comfort*climateClamp01(1.0-std::abs(annualPhase-0.60)*7.0) : 0.0;
}
inline void refreshNaturalPlantPhenologyAt(const World& world,ResourceNode& node,
    GridPos position,double annualPhase)
{
    const auto coord=chunkCoordForGrid(position);
    const auto weather=deriveDynamicEnvironment(world.genesisIdentity(),coord,world.minute);
    refreshNaturalPlantPhenologyFromTemperature(node,weather.airTemperatureC,annualPhase);
}

inline void refreshNaturalPlantPhenology(const World& world,ResourceNode& node,
    double annualPhase,NaturalPlantCompatibilityPositions& compatibilityPositions,
    const std::vector<double>* generatedChunkTemperatures=nullptr)
{
    if(!naturalPlantPhenologyTracked(node)) return;
    GridPos position=node.pos;
    if(naturalPlantPhenologyNeedsPositionLookup(node)){
        if(compatibilityPositions.empty())
            findNaturalPlantCompatibilityPositions(world,compatibilityPositions);
        position=generatedResourceCompatibilityPosition(node,compatibilityPositions);
    }else if(const auto* patch=findGeneratedNaturalResourcePatch(world,node)){
        // Generated patch coordinates remain authoritative even if an
        // accepted save retains a different non-origin runtime coordinate.
        // Non-generated plants continue to use their own position.
        position=patch->pos;
    }
    if(generatedChunkTemperatures!=nullptr){
        const auto coord=chunkCoordForGrid(position);
        const auto begin=world.generatedNaturalChunks.begin();
        const auto end=world.generatedNaturalChunks.end();
        const auto generated=std::lower_bound(begin,end,coord,
            [](const GeneratedNaturalChunk& a,ChunkCoord b){return a.coord<b;});
        if(generated!=end && generated->coord==coord){
            refreshNaturalPlantPhenologyFromTemperature(node,
                (*generatedChunkTemperatures)[static_cast<std::size_t>(generated-begin)],annualPhase);
            return;
        }
    }
    refreshNaturalPlantPhenologyAt(world,node,position,annualPhase);
}
inline void advanceNaturalEcology(World& world)
{
    for(auto& node:world.resourceNodes){node.ecologyMinute=world.minute; node.ensureTrees();}
    // Five simulation minutes is the authoritative ecology integration quantum;
    // it bounds climate work during fast-forward and survives any save boundary.
    if(world.minute%5!=0) return;
    // The already required snowpack sample provides the temperature for plant
    // nodes in the same generated chunk for this ecology tick only.
    std::vector<double> generatedChunkTemperatures;
    generatedChunkTemperatures.reserve(world.generatedNaturalChunks.size());
    for(const auto& chunk:world.generatedNaturalChunks){
        auto it=std::lower_bound(world.snowpacks.begin(),world.snowpacks.end(),chunk.coord,
            [](const SnowpackState& a,ChunkCoord b){return a.coord<b;});
        if(it==world.snowpacks.end() || !(it->coord==chunk.coord))
            it=world.snowpacks.insert(it,{chunk.coord,0.0,std::min(world.minute,std::max(chunk.materializedMinute,std::max(0,world.minute-5)))});
        const auto weather=deriveDynamicEnvironment(world.genesisIdentity(),chunk.coord,world.minute);
        advanceSnowpack(*it,weather);
        generatedChunkTemperatures.push_back(weather.airTemperatureC);
    }
    const auto calendar=deriveSimulationCalendar(world.minute);
    // Built at most once per sample, only for the legacy/default-position
    // plants. Do not rescan all chunks for each one or persist mutable state.
    NaturalPlantCompatibilityPositions compatibilityPositions;
    for(auto& node:world.resourceNodes){
        node.ecologyMinute=world.minute;
        node.ensureTrees();
        refreshNaturalPlantPhenology(world,node,calendar.annualPhase,compatibilityPositions,
            &generatedChunkTemperatures);
    }
}
inline double snowDepthAt(const World& world,ChunkCoord coord)
{
    const auto it=std::lower_bound(world.snowpacks.begin(),world.snowpacks.end(),coord,
        [](const SnowpackState& a,ChunkCoord b){return a.coord<b;});
    return it!=world.snowpacks.end() && it->coord==coord ? it->depthMeters : 0.0;
}
}
