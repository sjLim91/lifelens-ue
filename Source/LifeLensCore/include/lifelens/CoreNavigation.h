#pragma once

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <limits>
#include <queue>
#include <unordered_map>
#include <utility>
#include <vector>

#include "ContinuousTerrain.h"
#include "EnvironmentalConsequences.h"
#include "Hydrology.h"
#include "SimulationClimate.h"
#include "World.h"

namespace lifelens {

struct CoreNavigationContract {
    static constexpr double ElevationPenaltyWeight=42.0;
    static constexpr double TerrainPenaltyWeight=1.75;
    static constexpr double WeatherFrictionWeight=1.50;
    static constexpr int MinimumSearchMarginCells=8;
    static constexpr int MaximumSearchMarginCells=28;
    static constexpr int SearchMarginDistanceDivisor=3;
    static constexpr int SearchMarginBaseCells=6;
    static constexpr long long MinimumExpandedNodes=2048;
    static constexpr long long MaximumExpandedNodes=40000;
    static constexpr double CostComparisonEpsilon=1e-9;
};

inline bool sameGridPos(GridPos a, GridPos b)
{
    return a.x == b.x && a.y == b.y;
}

inline std::int64_t coreGridAxisDistance(int a, int b)
{
    const std::int64_t delta = static_cast<std::int64_t>(a) - b;
    return delta < 0 ? -delta : delta;
}

inline bool gridWithinRadius(GridPos a, GridPos b, int radius)
{
    const int r = std::max(0, radius);
    // Extreme valid coordinates overflow int subtraction and abs(INT_MIN).
    return std::max(
        coreGridAxisDistance(a.x, b.x),
        coreGridAxisDistance(a.y, b.y)) <= r;
}

inline std::uint64_t gridRouteKey(GridPos p)
{
    return (
        static_cast<std::uint64_t>(
            static_cast<std::uint32_t>(p.x)) << 32U)
        | static_cast<std::uint32_t>(p.y);
}

inline GridPos gridRoutePos(std::uint64_t key)
{
    return {
        static_cast<std::int32_t>(key >> 32U),
        static_cast<std::int32_t>(key & 0xffffffffULL)
    };
}

inline bool coreGroundTraversable(const World& world, GridPos position)
{
    return GroundWaterAdmission(world.genesisIdentity(),
        chunkCoordForGrid(position)).allows(position);
}

inline double coreGroundTraversalCost(
    const World& world,
    GridPos from,
    GridPos to)
{
    const WorldGenesisIdentity identity = world.genesisIdentity();
    const MacroRegionFacts region =
        deriveMacroRegionFacts(identity, chunkCoordForGrid(to));

    const double elevationFrom =
        deriveContinuousSurfaceElevation01(identity, from);
    const double elevationTo =
        deriveContinuousSurfaceElevation01(identity, to);
    const double elevationPenalty =
        std::abs(elevationTo - elevationFrom) * CoreNavigationContract::ElevationPenaltyWeight;
    const double terrainPenalty =
        (1.0 - clampMacro01(region.traversalEase)) * CoreNavigationContract::TerrainPenaltyWeight;

    return 1.0 + terrainPenalty + elevationPenalty;
}

inline int coreGroundStepIntervalMinutes(
    const World& world,
    GridPos position)
{
    const DynamicEnvironmentObservation environment =
        deriveDynamicEnvironment(
            world.genesisIdentity(),
            chunkCoordForGrid(position),
            world.minute);
    const EnvironmentalConsequenceProfile consequence =
        deriveEnvironmentalConsequences(environment);
    return std::max(
        1,
        static_cast<int>(
            std::ceil(
                1.0
                + CoreNavigationContract::WeatherFrictionWeight
                    * consequence.travelFriction01)));
}


inline bool chooseTargetwardCoreGroundStep(
    const World& world,
    GridPos current,
    GridPos target,
    int arrivalRadius,
    GridPos& outStep)
{
    const int radius=std::max(0,arrivalRadius);
    if(gridWithinRadius(current,target,radius)) return false;

    std::vector<GridPos> candidates;
    candidates.reserve(2);

    // Direction must survive a target and current on opposite i32 extremes.
    const std::int64_t xDistance=coreGridAxisDistance(target.x,current.x);
    const std::int64_t yDistance=coreGridAxisDistance(target.y,current.y);
    if(xDistance>radius){
        candidates.push_back({
            current.x+(target.x>current.x ? 1 : -1),
            current.y
        });
    }
    if(yDistance>radius){
        candidates.push_back({
            current.x,
            current.y+(target.y>current.y ? 1 : -1)
        });
    }

    bool found=false;
    double bestCost=std::numeric_limits<double>::infinity();
    GridPos best{};

    for(const GridPos candidate:candidates){
        if(!coreGroundTraversable(world,candidate)) continue;
        const double cost=coreGroundTraversalCost(
            world,
            current,
            candidate);
        if(!found || cost<bestCost){
            found=true;
            bestCost=cost;
            best=candidate;
        }
    }

    if(!found) return false;
    outStep=best;
    return true;
}

template <typename TraversableFn>
inline bool tryBuildDirectCoreGroundRoute(
    GridPos start,
    GridPos target,
    int arrivalRadius,
    bool horizontalFirst,
    TraversableFn&& traversable,
    std::vector<GridPos>& outRoute)
{
    outRoute.clear();
    const int radius=std::max(0,arrivalRadius);
    GridPos current=start;

    const auto advanceAxis=[&](
        bool horizontal,
        std::vector<GridPos>& route)->bool
    {
        while(!gridWithinRadius(current,target,radius)){
            int* coordinate=horizontal ? &current.x : &current.y;
            const int targetCoordinate=horizontal ? target.x : target.y;
            if(*coordinate==targetCoordinate) break;

            *coordinate += *coordinate<targetCoordinate ? 1 : -1;
            if(!traversable(current)){
                route.clear();
                return false;
            }
            route.push_back(current);
        }
        return true;
    };

    if(horizontalFirst){
        if(!advanceAxis(true,outRoute)) return false;
        if(!advanceAxis(false,outRoute)) return false;
    }else{
        if(!advanceAxis(false,outRoute)) return false;
        if(!advanceAxis(true,outRoute)) return false;
    }

    return gridWithinRadius(current,target,radius);
}

struct CoreGroundRouteNode {
    GridPos pos{};
    double g = 0.0;
    double f = 0.0;
    std::uint64_t sequence = 0;
};

struct CoreGroundRouteNodeGreater {
    bool operator()(
        const CoreGroundRouteNode& a,
        const CoreGroundRouteNode& b) const
    {
        if(std::abs(a.f - b.f) > CoreNavigationContract::CostComparisonEpsilon) return a.f > b.f;
        if(std::abs(a.g - b.g) > CoreNavigationContract::CostComparisonEpsilon) return a.g > b.g;
        if(a.pos.x != b.pos.x) return a.pos.x > b.pos.x;
        if(a.pos.y != b.pos.y) return a.pos.y > b.pos.y;
        return a.sequence > b.sequence;
    }
};

inline bool buildCoreGroundRoute(
    const World& world,
    GridPos start,
    GridPos target,
    int arrivalRadius,
    std::vector<GridPos>& outRoute)
{
    outRoute.clear();
    const int radius = std::max(0, arrivalRadius);

    if(gridWithinRadius(start, target, radius)) return true;

    const WorldGenesisIdentity identity = world.genesisIdentity();
    struct ChunkTraversalFacts {
        MacroSurfaceFacts surface{};
        MacroRegionFacts region{};
        HydrologyFacts hydrology{};
    };
    std::unordered_map<std::uint64_t, ChunkTraversalFacts> chunkFacts;

    const auto chunkKey=[](ChunkCoord chunk)->std::uint64_t
    {
        return (
            static_cast<std::uint64_t>(
                static_cast<std::uint32_t>(chunk.x)) << 32U)
            | static_cast<std::uint32_t>(chunk.y);
    };

    const auto traversable=
        [&](GridPos position)->bool
        {
            const ChunkCoord chunk=chunkCoordForGrid(position);
            const std::uint64_t key=chunkKey(chunk);
            auto it=chunkFacts.find(key);
            if(it==chunkFacts.end()){
                ChunkTraversalFacts facts;
                facts.surface=deriveMacroSurfaceFacts(identity,chunk);
                facts.region=deriveMacroRegionFacts(identity,chunk);
                facts.hydrology=deriveHydrologyFacts(identity,chunk);
                it=chunkFacts.emplace(key,std::move(facts)).first;
            }

            if(it->second.surface.surfaceClass==MacroSurfaceClass::Ocean)
                return false;
            return !surfaceWaterGroundContainsGrid(
                it->second.hydrology,
                position);
        };

    if(!traversable(start)) return false;

    const auto traversalCost=
        [&](GridPos to,double fromElevation,double toElevation)->double
        {
            const ChunkCoord chunk=chunkCoordForGrid(to);
            const std::uint64_t key=chunkKey(chunk);
            auto factsIt=chunkFacts.find(key);
            if(factsIt==chunkFacts.end()){
                traversable(to);
                factsIt=chunkFacts.find(key);
            }

            const double elevationPenalty=
                std::abs(toElevation-fromElevation)
                * CoreNavigationContract::ElevationPenaltyWeight;
            const double terrainPenalty=
                (1.0-clampMacro01(factsIt->second.region.traversalEase))
                * CoreNavigationContract::TerrainPenaltyWeight;
            return 1.0+terrainPenalty+elevationPenalty;
        };

    // Most everyday movement is locally unobstructed. Resolve the two
    // deterministic Manhattan-L candidates first and reserve A* for actual
    // water/terrain detours. This keeps long-run headless simulation cheap
    // without bypassing Core traversal truth.
    std::vector<GridPos> horizontalFirst;
    if(tryBuildDirectCoreGroundRoute(
            start,target,radius,true,traversable,horizontalFirst)){
        outRoute=std::move(horizontalFirst);
        return true;
    }

    std::vector<GridPos> verticalFirst;
    if(tryBuildDirectCoreGroundRoute(
            start,target,radius,false,traversable,verticalFirst)){
        outRoute=std::move(verticalFirst);
        return true;
    }

    const int directDistance = manhattan(start, target);
    const int margin = std::max(
        CoreNavigationContract::MinimumSearchMarginCells,
        std::min(
            CoreNavigationContract::MaximumSearchMarginCells,
            directDistance
                / CoreNavigationContract::SearchMarginDistanceDivisor
                + CoreNavigationContract::SearchMarginBaseCells));
    // Search bounds stay representable when a valid coordinate sits at an i32
    // extreme; the margin addition/subtraction itself would overflow int.
    const auto clampToGrid=[](std::int64_t value){
        return static_cast<int>(std::max<std::int64_t>(
            std::numeric_limits<int>::min(),
            std::min<std::int64_t>(std::numeric_limits<int>::max(), value)));
    };
    const int minX = clampToGrid(
        static_cast<std::int64_t>(std::min(start.x, target.x)) - margin);
    const int maxX = clampToGrid(
        static_cast<std::int64_t>(std::max(start.x, target.x)) + margin);
    const int minY = clampToGrid(
        static_cast<std::int64_t>(std::min(start.y, target.y)) - margin);
    const int maxY = clampToGrid(
        static_cast<std::int64_t>(std::max(start.y, target.y)) + margin);

    const std::int64_t spanX = std::max<std::int64_t>(
        1, static_cast<std::int64_t>(maxX) - minX + 1);
    const std::int64_t spanY = std::max<std::int64_t>(
        1, static_cast<std::int64_t>(maxY) - minY + 1);
    const long long boundedSpanX = std::min<long long>(
        spanX, CoreNavigationContract::MaximumExpandedNodes);
    const long long boundedSpanY = std::min<long long>(
        spanY, CoreNavigationContract::MaximumExpandedNodes);
    const std::size_t maxExpanded = static_cast<std::size_t>(
        std::min(
            CoreNavigationContract::MaximumExpandedNodes,
            std::max(
                CoreNavigationContract::MinimumExpandedNodes,
                boundedSpanX * boundedSpanY)));

    std::priority_queue<
        CoreGroundRouteNode,
        std::vector<CoreGroundRouteNode>,
        CoreGroundRouteNodeGreater> open;
    // A node's score and predecessor change together on a successful
    // relaxation. One entry avoids independently hashing and allocating
    // the same visited key twice; queue and neighbor tie order stay intact.
    struct RouteVisit {
        double score;
        double elevation;
        std::uint64_t parent;
    };
    std::unordered_map<std::uint64_t, RouteVisit> best;

    std::uint64_t sequence = 0;
    const std::uint64_t startKey = gridRouteKey(start);
    best.emplace(startKey,RouteVisit{
        0.0,deriveContinuousSurfaceElevation01(identity,start),startKey
    });
    open.push({
        start,
        0.0,
        static_cast<double>(manhattan(start, target)),
        sequence++
    });

    const GridPos neighbours[4] = {
        {1, 0},
        {0, 1},
        {-1, 0},
        {0, -1}
    };

    std::uint64_t foundKey = 0;
    bool found = false;
    std::size_t expanded = 0;

    while(!open.empty() && expanded < maxExpanded){
        const CoreGroundRouteNode current = open.top();
        open.pop();

        const std::uint64_t currentKey = gridRouteKey(current.pos);
        const auto bestIt = best.find(currentKey);
        if(bestIt == best.end() || current.g > bestIt->second.score + CoreNavigationContract::CostComparisonEpsilon){
            continue;
        }

        if(gridWithinRadius(current.pos, target, radius)){
            foundKey = currentKey;
            found = true;
            break;
        }

        ++expanded;
        // Preserve the current elevation across insertions that may rehash.
        const double currentElevation=bestIt->second.elevation;

        for(const GridPos delta : neighbours){
            const std::int64_t nextX =
                static_cast<std::int64_t>(current.pos.x) + delta.x;
            const std::int64_t nextY =
                static_cast<std::int64_t>(current.pos.y) + delta.y;

            if(nextX < minX || nextX > maxX
               || nextY < minY || nextY > maxY){
                continue;
            }
            const GridPos next{
                static_cast<int>(nextX),
                static_cast<int>(nextY)
            };
            if(!traversable(next)) continue;

            const std::uint64_t nextKey = gridRouteKey(next);
            const auto [visit,inserted]=best.try_emplace(nextKey,RouteVisit{});
            // Coordinates have immutable terrain within this search. Cache
            // elevation alongside the score instead of hashing it per edge.
            if(inserted)
                visit->second.elevation=deriveContinuousSurfaceElevation01(identity,next);

            const double tentative=current.g
                + traversalCost(next,currentElevation,visit->second.elevation);
            if(!inserted
               && tentative >= visit->second.score - CoreNavigationContract::CostComparisonEpsilon)
                continue;
            visit->second.score=tentative;
            visit->second.parent=currentKey;

            const std::int64_t dx = std::max<std::int64_t>(
                0, coreGridAxisDistance(next.x, target.x) - radius);
            const std::int64_t dy = std::max<std::int64_t>(
                0, coreGridAxisDistance(next.y, target.y) - radius);
            const double heuristic = static_cast<double>(dx + dy);

            open.push({
                next,
                tentative,
                tentative + heuristic,
                sequence++
            });
        }
    }

    if(!found) return false;

    std::vector<GridPos> reversed;
    std::uint64_t cursor = foundKey;
    while(cursor != startKey){
        reversed.push_back(gridRoutePos(cursor));
        const auto it = best.find(cursor);
        if(it == best.end()){
            outRoute.clear();
            return false;
        }
        cursor = it->second.parent;
    }

    outRoute.assign(reversed.rbegin(), reversed.rend());
    return true;
}

} // namespace lifelens
