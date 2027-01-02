#pragma once

#include <array>
#include <cmath>
#include <vector>

#include "World.h"

#include <unordered_map>
#include "Hydrology.h"
#include "NaturalPhysicalObstacle.h"

namespace lifelens {

inline const ResourceNode* findCivilizationResourceNodeSpatial(
    const World& world,
    ResourceNodeId id)
{
    if(id==0) return nullptr;
    for(const auto& node:world.resourceNodes){
        if(node.id==id) return &node;
    }
    return nullptr;
}

inline const NaturalResourcePatch* findGeneratedNaturalResourcePatch(
    const World& world,
    const ResourceNode& node)
{
    if(node.id==0) return nullptr;

    // Current generated worlds persist ResourceNode::pos from the owning
    // NaturalResourcePatch. Use that coordinate to jump directly to the one
    // possible owner chunk instead of rescanning every materialized chunk for
    // every resource candidate. If an old save has no serialized node position,
    // or a compatibility fixture deliberately diverges, retain the full scan
    // fallback so world-generation authority still wins.
    if(const GeneratedNaturalChunk* owner=
        world.findGeneratedNaturalChunk(chunkCoordForGrid(node.pos))){
        for(const auto& patch:owner->resourcePatches){
            if(patch.nodeId==node.id
               && patch.pos.x==node.pos.x
               && patch.pos.y==node.pos.y){
                return &patch;
            }
        }
    }

    for(const auto& chunk:world.generatedNaturalChunks){
        for(const auto& patch:chunk.resourcePatches){
            if(patch.nodeId==node.id) return &patch;
        }
    }
    return nullptr;
}

inline bool needsGeneratedResourceCompatibilityPosition(const ResourceNode& node)
{
    // V1 civilization saves omitted positions. An unmatched true origin
    // still retains the observed position rather than acquiring a new one.
    return node.id!=0 && node.pos.x==0 && node.pos.y==0;
}
using GeneratedResourceCompatibilityPositions=std::unordered_map<ResourceNodeId,const NaturalResourcePatch*>;
template <class IsEligible>
inline void findGeneratedResourceCompatibilityPositions(
    const World& world,GeneratedResourceCompatibilityPositions& positions,IsEligible isEligible)
{
    for(const auto& node:world.resourceNodes){
        if(needsGeneratedResourceCompatibilityPosition(node) && isEligible(node))
            positions.try_emplace(node.id,nullptr);
    }
    const auto rememberFirst=[&](const NaturalResourcePatch& patch){
        const auto it=positions.find(patch.nodeId);
        if(it!=positions.end() && it->second==nullptr) it->second=&patch;
    };
    // Match findGeneratedNaturalResourcePatch: a coordinate-matched identity
    // in the origin owner wins, else use the first ID in world/patch order.
    if(const auto* origin=world.findGeneratedNaturalChunk({0,0})){
        for(const auto& patch:origin->resourcePatches){
            if(patch.pos.x==0 && patch.pos.y==0) rememberFirst(patch);
        }
    }
    for(const auto& chunk:world.generatedNaturalChunks){
        for(const auto& patch:chunk.resourcePatches) rememberFirst(patch);
    }
}
inline GridPos generatedResourceCompatibilityPosition(
    const ResourceNode& node,const GeneratedResourceCompatibilityPositions& positions)
{
    const auto found=positions.find(node.id);
    return found!=positions.end() && found->second!=nullptr ? found->second->pos : node.pos;
}

inline const StorageSite* findCivilizationStorageSpatial(
    const World& world,
    StorageId id)
{
    if(id==0) return nullptr;
    for(const auto& storage:world.storageSites){
        if(storage.id==id) return &storage;
    }
    return nullptr;
}

inline bool resolveCivilizationResourceGridPosition(
    const World& world,
    ResourceNodeId id,
    GridPos& outPosition)
{
    const ResourceNode* node=findCivilizationResourceNodeSpatial(world,id);
    if(node==nullptr) return false;

    // Generated natural-patch position is the immutable world-generation
    // authority. Current worlds hit the owner-chunk fast path; legacy v1 saves
    // that did not serialize ResourceNode::pos still use the compatibility
    // fallback inside findGeneratedNaturalResourcePatch().
    if(const NaturalResourcePatch* patch=
        findGeneratedNaturalResourcePatch(world,*node)){
        outPosition=patch->pos;
        return true;
    }

    outPosition=node->pos;
    return true;
}

// Resolve physical access to an already known coordinate without discovering
// an identity or consulting the live stock of a remembered remote source.
inline bool resolveCivilizationResourceAccessAtKnownPosition(
    const World& world,
    ResourceNodeId id,
    MaterialKind material,
    GridPos exact,
    GridPos& outPosition)
{

    // Generation v1 predates authoritative hydrology/access separation.
    if(world.generationVersion < 2){
        outPosition=exact;
        return true;
    }

    const ChunkCoord coord=chunkCoordForGrid(exact);
    // A compatibility resource can still exist in an actual macro ocean.
    // The local hydrology alone cannot grant a terrestrial interaction bank.
    const GroundWaterAdmission land(world.genesisIdentity(),coord);
    if(land.ocean) return false;
    const HydrologyFacts& facts=land.hydrology;

    NaturalPhysicalObstacleOccupancy naturalObstacles;
    if(const GeneratedNaturalChunk* chunk=world.findGeneratedNaturalChunk(coord)){
        naturalObstacles=deriveNaturalPhysicalObstacleOccupancy(*chunk,coord);
    }

    const auto isEnvironmentBlocked=[&](GridPos candidate){
        if(chunkCoordForGrid(candidate)!=coord) return true;
        if(naturalObstacles.test(naturalPhysicalObstacleCellIndex(candidate))) return true;
        for(const ConstructedFacility& facility:world.facilities){
            if(facility.pos.x==candidate.x && facility.pos.y==candidate.y){
                return true;
            }
        }
        return false;
    };

    const auto validAccess=[&](GridPos candidate){
        return !surfaceWaterGroundContainsGrid(facts,candidate)
            && !isEnvironmentBlocked(candidate);
    };

    constexpr std::array<GridPos,8> directions={
        GridPos{1,0},GridPos{1,1},GridPos{0,1},GridPos{-1,1},
        GridPos{-1,0},GridPos{-1,-1},GridPos{0,-1},GridPos{1,-1}
    };

    // Non-water resources normally use their generated patch center. If an
    // older/current generated patch happens to overlap water or another
    // physical blocker, keep the immutable ResourceNode where it is but expose
    // a deterministic nearby dry interaction point. This preserves seed/save
    // identity while preventing residents from gathering from unreachable
    // ground.
    if(material != MaterialKind::Water){
        if(validAccess(exact)){
            outPosition=exact;
            return true;
        }

        const std::size_t startDirection=static_cast<std::size_t>(
            id % directions.size());
        for(int distance=1;distance<=10;++distance){
            for(std::size_t ordinal=0;ordinal<directions.size();++ordinal){
                const GridPos direction=
                    directions[(startDirection+ordinal)%directions.size()];
                const GridPos candidate{
                    exact.x+direction.x*distance,
                    exact.y+direction.y*distance
                };
                if(validAccess(candidate)){
                    outPosition=candidate;
                    return true;
                }
            }
        }
        return false;
    }

    // Generated v2+ Water stays logically at the hydrology center. Residents
    // interact from a deterministic dry bank cell that also avoids natural
    // obstacles and constructed facilities.
    if(!isFreshSurfaceWater(facts)){
        if(validAccess(exact)){
            outPosition=exact;
            return true;
        }
        return false;
    }

    const GridPos preferred=surfaceWaterGroundAccessGrid(facts);
    if(validAccess(preferred)){
        outPosition=preferred;
        return true;
    }

    const SurfaceWaterGroundTraversalProfile profile=
        deriveSurfaceWaterGroundTraversalProfile(facts);
    const GridPos center=surfaceWaterCenterGrid(facts);
    const double footprintRadius=profile.linearChannel
        ? profile.halfWidthCells
        : profile.radiusCells;
    const int baseDistance=std::max(
        1,
        static_cast<int>(std::ceil(footprintRadius))+1);

    const std::size_t startDirection=static_cast<std::size_t>(
        facts.surfaceWaterId % directions.size());

    for(int extra=0;extra<=4;++extra){
        const int distance=baseDistance+extra;
        for(std::size_t ordinal=0;ordinal<directions.size();++ordinal){
            const GridPos direction=
                directions[(startDirection+ordinal)%directions.size()];
            const GridPos candidate{
                center.x+direction.x*distance,
                center.y+direction.y*distance
            };
            if(validAccess(candidate)){
                outPosition=candidate;
                return true;
            }
        }
    }

    return false;
}

inline bool resolveCivilizationResourceAccessGridPosition(
    const World& world,ResourceNodeId id,GridPos& outPosition)
{
    const ResourceNode* node=findCivilizationResourceNodeSpatial(world,id);
    GridPos exact{};
    if(!node ||!resolveCivilizationResourceGridPosition(world,id,exact)) return false;
    return resolveCivilizationResourceAccessAtKnownPosition(world,id,node->material,exact,outPosition);
}

// Both internal and external direct use must debit the same live source
// at the already resolved bank. A bank cannot lie outside its source
// chunk (v1 uses the exact position). Use generated positions even for
// legacy nodes whose saved coordinates differ from their natural patch.
inline ResourceNode* naturalWaterNodeAtAccess(World& world,GridPos access)
{
    const ChunkCoord bankChunk=chunkCoordForGrid(access);
    ResourceNode* best=nullptr;
    for(auto& node:world.resourceNodes){
        if(node.id==0 || node.material!=MaterialKind::Water || node.quantity<=0
           || (best && node.id>=best->id)) continue;
        const auto* patch=findGeneratedNaturalResourcePatch(world,node);
        const GridPos exact=patch ? patch->pos : node.pos;
        if(chunkCoordForGrid(exact)!=bankChunk) continue;
        GridPos candidate{};
        if(resolveCivilizationResourceAccessAtKnownPosition(
               world,node.id,node.material,exact,candidate)
           && candidate.x==access.x && candidate.y==access.y) best=&node;
    }
    return best;
}

inline bool resolveCivilizationStorageGridPosition(
    const World& world,
    StorageId id,
    GridPos& outPosition)
{
    const StorageSite* storage=findCivilizationStorageSpatial(world,id);
    if(storage==nullptr) return false;
    outPosition=storage->pos;
    return true;
}

} // namespace lifelens
