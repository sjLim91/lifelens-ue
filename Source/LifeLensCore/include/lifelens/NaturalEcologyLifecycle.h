#pragma once
#include "CivilizationSpatial.h"
#include "World.h"
#include "SimulationClimate.h"

namespace lifelens {
inline void advanceSnowpack(SnowpackState& pack,const EcologyWeatherSample& weather)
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
inline void advanceSnowpack(SnowpackState& pack,const DynamicEnvironmentObservation& weather)
{
    advanceSnowpack(pack,EcologyWeatherSample{weather.simulationMinute,weather.airTemperatureC,
        weather.precipitationIntensity01,weather.precipitationType});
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
// These are the existing seasonal response envelopes. If both are zero,
// no valid stock, coordinate or temperature can produce a visible signal.
struct NaturalPlantSeasonSignals { double flower; double fruit; };
inline NaturalPlantSeasonSignals naturalPlantSeasonSignals(double annualPhase)
{
    return {climateClamp01(1.0-std::abs(annualPhase-0.30)*9.0),
            climateClamp01(1.0-std::abs(annualPhase-0.60)*7.0)};
}
// Keeps the observer aligned with committed stock and current local weather.
inline void refreshNaturalPlantPhenologyFromSignals(
    ResourceNode& node,double airTemperatureC,const NaturalPlantSeasonSignals& season)
{
    const double stock=node.maxQuantity>0 ? static_cast<double>(node.quantity)/node.maxQuantity : 0.0;
    const double comfort=climateClamp01((airTemperatureC-3.0)/12.0);
    node.flower01=stock*comfort*season.flower;
    node.fruit01=node.material==MaterialKind::PlantFood ? stock*comfort*season.fruit : 0.0;
}
inline void refreshNaturalPlantPhenologyFromTemperature(
    ResourceNode& node,double airTemperatureC,double annualPhase)
{
    refreshNaturalPlantPhenologyFromSignals(node,airTemperatureC,naturalPlantSeasonSignals(annualPhase));
}
inline void refreshNaturalPlantPhenologyAt(const World& world,ResourceNode& node,
    GridPos position,double annualPhase)
{
    const auto coord=chunkCoordForGrid(position);
    const auto weather=deriveDynamicEnvironment(world.genesisIdentity(),coord,world.minute);
    refreshNaturalPlantPhenologyFromTemperature(node,weather.airTemperatureC,annualPhase);
}

inline void refreshNaturalPlantPhenology(const World& world,ResourceNode& node,
    double annualPhase,NaturalPlantCompatibilityPositions&,
    const std::vector<double>* generatedChunkTemperatures=nullptr)
{
    if(!naturalPlantPhenologyTracked(node)) return;
    const auto* patch=findGeneratedNaturalResourcePatch(world,node);
    const GridPos position=patch ? patch->pos : node.pos;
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
        const auto weather=deriveEcologyWeatherSample(world.genesisIdentity(),chunk.coord,world.minute);
        advanceSnowpack(*it,weather);
        generatedChunkTemperatures.push_back(weather.airTemperatureC);
    }
    const auto calendar=deriveSimulationCalendar(world.minute);
    const auto signals=naturalPlantSeasonSignals(calendar.annualPhase);
    const bool active=signals.flower!=0.0 || signals.fruit!=0.0;
    // Resolve canonical owners and the already sampled temperature together.
    // Normal generated sources need one owner lookup; only genuine
    // discrepancies require the ordered world-wide fallback. This index is
    // scratch for this tick; quantities and positions remain authoritative.
    NaturalPlantCompatibilityPositions missing;
    std::vector<ResourceNode*> deferred;
    const auto first=world.generatedNaturalChunks.begin();
    const auto last=world.generatedNaturalChunks.end();
    const auto ownerOf=[&](GridPos position){
        const auto coord=chunkCoordForGrid(position);
        const auto it=std::lower_bound(first,last,coord,
            [](const GeneratedNaturalChunk& chunk,ChunkCoord key){return chunk.coord<key;});
        return it!=last && it->coord==coord ? it : last;
    };
    const auto useTemperature=[&](ResourceNode& node,GridPos pos,auto owner){
        const double temperature=owner==last
            ? deriveDynamicEnvironment(world.genesisIdentity(),chunkCoordForGrid(pos),world.minute).airTemperatureC
            : generatedChunkTemperatures[static_cast<std::size_t>(owner-first)];
        refreshNaturalPlantPhenologyFromSignals(node,temperature,signals);
    };
    for(auto& node:world.resourceNodes){
        node.ecologyMinute=world.minute;
        node.ensureTrees();
        if(!naturalPlantPhenologyTracked(node))continue;
        if(!active){node.flower01=node.fruit01=0.0;continue;}
        const auto owner=ownerOf(node.pos);
        if(node.id==0 || (owner!=last && std::any_of(owner->resourcePatches.begin(),owner->resourcePatches.end(),
            [&](const auto& patch){return patch.nodeId==node.id && patch.pos.x==node.pos.x && patch.pos.y==node.pos.y;}))){
            useTemperature(node,node.pos,owner);continue;
        }
        deferred.push_back(&node);
        missing.try_emplace(node.id,nullptr);
    }
    if(!deferred.empty()){
        // Scan in exactly the original fallback order, including duplicate
        // patch IDs. No mutation of the resource vector takes place here.
        for(const auto& chunk:world.generatedNaturalChunks)
            for(const auto& patch:chunk.resourcePatches){
                const auto it=missing.find(patch.nodeId);
                if(it!=missing.end() && it->second==nullptr)it->second=&patch;
            }
        for(auto* node:deferred){
            const auto pos=generatedResourceCompatibilityPosition(*node,missing);
            useTemperature(*node,pos,ownerOf(pos));
        }
    }
}
inline double snowDepthAt(const World& world,ChunkCoord coord)
{
    const auto it=std::lower_bound(world.snowpacks.begin(),world.snowpacks.end(),coord,
        [](const SnowpackState& a,ChunkCoord b){return a.coord<b;});
    return it!=world.snowpacks.end() && it->coord==coord ? it->depthMeters : 0.0;
}
}
