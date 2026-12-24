#pragma once
#include <algorithm>
#include <cstddef>
#include <cstdint>
#include <iterator>
#include <vector>

#include "CivilizationSpatial.h"
#include "ResidentMind.h"

namespace lifelens {

// M1-01: bounded read-only spatial awareness, not a memory, path permission,
// line-of-sight proof or objective ability to infer remote resources.
// A resource must already be materialized in Core at a reachable *distance
// to inspect*; actual movement, occlusion and pickup remain independent Core
// contracts. In particular this view must NEVER expose all World resources.
inline constexpr int ResidentLocalPerceptionMaxRadius=8;
inline constexpr std::size_t ResidentLocalPerceptionMaxFacts=12;

enum class ObservedResourceAbundance { Scarce, Present, DepletedKnown };

struct ObservedLocalResource {
    ResourceNodeId nodeId=0;
    MaterialKind material=MaterialKind::Unknown;
    GridPos position{};
    int distanceCells=0;
    ObservedResourceAbundance abundance=ObservedResourceAbundance::Scarce;
};

struct ResidentLocalPerception {
    CharacterId actor=0;
    GridPos observerPosition{};
    int minute=-1;
    int radiusCells=0;
    std::vector<ObservedLocalResource> nearbyResources;
    // True only as a statement about a local radius-limited scan, NOT a
    // claim that the world has no other resources or that LOS is solved.
    bool proximityOnly=true;
};

inline std::int64_t perceptionGridDistance(GridPos a,GridPos b)
{
    const auto dx=static_cast<std::int64_t>(a.x)-b.x;
    const auto dy=static_cast<std::int64_t>(a.y)-b.y;
    return (dx<0?-dx:dx)+(dy<0?-dy:dy);
}

namespace resident_resource_perception_detail {

// The civilization v1 extension did not carry live node coordinates. Only
// an agreeing immutable generated patch supplies that missing position; an
// unpaired node at the true origin stays there. No stock or state is changed.
class Positions {
public:
    explicit Positions(const World& world):world_(world){}

    GridPos position(const ResourceNode& node)
    {
        if(!needsGeneratedResourceCompatibilityPosition(node)
           ||world_.generatedNaturalChunks.empty()) return node.pos;
        if(!initialized_){
            findGeneratedResourceCompatibilityPositions(world_,legacy_,
                [](const ResourceNode& candidate){
                    return candidate.material!=MaterialKind::Unknown
                        &&candidate.quantity>=0;
                });
            initialized_=true;
        }
        const auto match=legacy_.find(node.id);
        if(match==legacy_.end() ||match->second==nullptr) return node.pos;
        const auto& patch=*match->second;
        if(patch.material!=node.material ||patch.maxQuantity!=node.maxQuantity
           ||patch.renewable!=node.renewable) return node.pos;
        // The live regeneration rate can differ from the baseline (weather).
        return patch.pos;
    }

private:
    const World& world_;
    GeneratedResourceCompatibilityPositions legacy_;
    bool initialized_=false;
};

inline ResidentLocalPerception observe(
    const World& world,CharacterId actor,GridPos actualPosition,
    int requestedRadius,std::size_t maxFacts,
    const std::vector<ObservedLocalResource>* knownSources,Positions& positions)
{
    ResidentLocalPerception view;
    if(actor==0 ||world.minute<0 ||requestedRadius<1 ||maxFacts==0)
        return view;
    const auto living=std::find_if(
        world.characters.begin(),world.characters.end(),
        [&](const Character& c){return c.id==actor &&c.alive;});
    if(living==world.characters.end()) return view;
    view.actor=actor;
    view.minute=world.minute;
    view.observerPosition=actualPosition;
    view.radiusCells=std::min(
        requestedRadius,ResidentLocalPerceptionMaxRadius);
    // Bound BOTH the returned facts and working memory while scanning.
    // Crowded generated chunks can hold thousands of nodes; collecting and
    // sorting the entire world would make each resident's private perception
    // an unbounded O(N log N) allocation. Keep only the nearest 12 facts.
    const auto cap=std::min(maxFacts,ResidentLocalPerceptionMaxFacts);
    view.nearbyResources.reserve(cap);
    const auto closer=[](const ObservedLocalResource& a,
                         const ObservedLocalResource& b){
        // A cache recheck may use unused observation slots, but cannot
        // evict any ordinary positive fact from the existing sensor budget.
        const bool depletedA=a.abundance==ObservedResourceAbundance::DepletedKnown;
        const bool depletedB=b.abundance==ObservedResourceAbundance::DepletedKnown;
        if(depletedA!=depletedB) return !depletedA;
        if(a.distanceCells!=b.distanceCells)
            return a.distanceCells<b.distanceCells;
        return a.nodeId<b.nodeId;
    };
    for(const auto& node:world.resourceNodes){
        if(node.id==0 ||node.material==MaterialKind::Unknown
           ||node.quantity<0 ||(node.quantity==0 &&knownSources==nullptr))
            continue;
        const GridPos position=positions.position(node);
        const auto distance=perceptionGridDistance(actualPosition,position);
        if(distance>view.radiusCells) continue;
        if(node.quantity==0 &&std::none_of(knownSources->begin(),knownSources->end(),
            [&](const auto& known){
                return known.nodeId==node.id &&known.material==node.material
                    &&known.position.x==position.x &&known.position.y==position.y;
            })) continue;
        if(!residentHasLineOfSight(world,actualPosition,position)) continue;
        ObservedLocalResource candidate{
            node.id,node.material,position,static_cast<int>(distance),
            node.quantity==0 ?ObservedResourceAbundance::DepletedKnown
                :node.quantity<3 ?ObservedResourceAbundance::Scarce
                :ObservedResourceAbundance::Present
        };
        // The ordering within each class remains distance first, then immutable Core
        // node ID. Equal keys preserve their original scan order.
        auto insertion=std::upper_bound(
            view.nearbyResources.begin(),view.nearbyResources.end(),
            candidate,[&](const auto& value,const auto& prior){
                return closer(value,prior);
            });
        if(view.nearbyResources.size()==cap
           &&insertion==view.nearbyResources.end()) continue;
        const auto insertAt=std::distance(
            view.nearbyResources.begin(),insertion);
        // Discard the farthest BEFORE insertion, otherwise a full list
        // temporarily allocates cap+1 facts and defeats the memory bound.
        if(view.nearbyResources.size()==cap)
            view.nearbyResources.pop_back();
        view.nearbyResources.insert(
            view.nearbyResources.begin()+insertAt,std::move(candidate));
    }
    return view;
}

} // namespace resident_resource_perception_detail

inline ResidentLocalPerception observeLocalResourceProximity(
    const World& world,CharacterId actor,GridPos actualPosition,
    int requestedRadius=6,std::size_t maxFacts=ResidentLocalPerceptionMaxFacts,
    const std::vector<ObservedLocalResource>* knownSources=nullptr)
{
    resident_resource_perception_detail::Positions positions(world);
    return resident_resource_perception_detail::observe(
        world,actor,actualPosition,requestedRadius,maxFacts,knownSources,positions);
}

} // namespace lifelens
