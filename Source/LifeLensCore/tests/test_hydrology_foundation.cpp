#include "lifelens/Hydrology.h"

#include <cassert>
#include <cstdint>
#include <limits>
#include <map>
#include <utility>

using namespace lifelens;

namespace {

bool sameHydrology(const HydrologyFacts& a, const HydrologyFacts& b)
{
    return a.coord == b.coord
        && a.surfaceKind == b.surfaceKind
        && a.salinity == b.salinity
        && a.surfaceWaterId == b.surfaceWaterId
        && a.surfaceAvailability == b.surfaceAvailability
        && a.flowPotential == b.flowPotential
        && a.groundwaterPotential == b.groundwaterPotential
        && a.rechargePotential == b.rechargePotential
        && a.runoffPotential == b.runoffPotential
        && a.drainageAccumulationPotential == b.drainageAccumulationPotential
        && a.drainageSystemId == b.drainageSystemId
        && a.hasDownstream == b.hasDownstream
        && a.downstream == b.downstream
        && a.hasMarineNeighbour == b.hasMarineNeighbour
        && a.marineNeighbour == b.marineNeighbour;
}

} // namespace

int main()
{
    const WorldSeed seed = 874213954ULL;
    const WorldGenesisIdentity peopleA =
        makeWorldGenesisIdentity(seed, 111ULL, CurrentWorldGenerationVersion);
    const WorldGenesisIdentity peopleB =
        makeWorldGenesisIdentity(seed, 222ULL, CurrentWorldGenerationVersion);

    int surfaceCount = 0;
    int flowingCount = 0;
    int freshCount = 0;
    int coastCount = 0;
    int oceanCount = 0;
    int saltOrBrackishCount = 0;
    std::map<std::pair<int,int>, WaterBodyId> ids;

    for(int y = -24; y <= 24; ++y){
        for(int x = -24; x <= 24; ++x){
            const ChunkCoord coord{x,y};
            const HydrologyFacts a = deriveHydrologyFacts(peopleA, coord);
            const HydrologyFacts b = deriveHydrologyFacts(peopleB, coord);

            // Population randomization must never move geography/hydrology.
            assert(sameHydrology(a,b));
            assert(validHydrologyFacts(a));

            if(a.surfaceKind != SurfaceWaterKind::None){
                ++surfaceCount;
                assert(a.surfaceWaterId != 0);
                ids[{x,y}] = a.surfaceWaterId;
            }
            if(a.surfaceKind == SurfaceWaterKind::Stream
               || a.surfaceKind == SurfaceWaterKind::River){
                ++flowingCount;
                assert(a.hasDownstream);
            }
            if(isFreshSurfaceWater(a)){
                ++freshCount;

                const SurfaceWaterGroundTraversalProfile profile =
                    deriveSurfaceWaterGroundTraversalProfile(a);
                assert(profile.blocksGroundTraversal);
                if(profile.linearChannel){
                    assert(profile.halfWidthCells > 0.0);
                }else{
                    assert(profile.radiusCells > 0.0);
                }

                const GridPos center = surfaceWaterCenterGrid(a);
                const GridPos access = surfaceWaterGroundAccessGrid(a);
                assert(surfaceWaterGroundContainsGrid(a, center));
                assert(!surfaceWaterGroundContainsGrid(a, access));
                assert(chunkCoordForGrid(access) == a.coord);

                const SurfaceWaterGroundTraversalProfile replayProfile =
                    deriveSurfaceWaterGroundTraversalProfile(b);
                assert(profile.blocksGroundTraversal == replayProfile.blocksGroundTraversal);
                assert(profile.linearChannel == replayProfile.linearChannel);
                assert(profile.halfWidthCells == replayProfile.halfWidthCells);
                assert(profile.radiusCells == replayProfile.radiusCells);
                const GridPos replayAccess = surfaceWaterGroundAccessGrid(b);
                assert(access.x == replayAccess.x);
                assert(access.y == replayAccess.y);
            }else{
                const SurfaceWaterGroundTraversalProfile profile =
                    deriveSurfaceWaterGroundTraversalProfile(a);
                assert(!profile.blocksGroundTraversal);
            }
            if(a.surfaceKind == SurfaceWaterKind::Coast){
                ++coastCount;
                assert(a.salinity == WaterSalinity::Brackish);
                assert(a.hasMarineNeighbour);
                assert(isCardinalNeighbour(a.coord, a.marineNeighbour));
                assert(!isFreshSurfaceWater(a));
            }
            if(a.surfaceKind == SurfaceWaterKind::Ocean){
                ++oceanCount;
                assert(a.salinity == WaterSalinity::Salt);
                assert(!isFreshSurfaceWater(a));
            }
            if(a.salinity != WaterSalinity::Fresh){
                ++saltOrBrackishCount;
            }
        }
    }

    // The foundation must actually produce usable natural surface water over a
    // broad deterministic area, not merely expose enum names.
    assert(surfaceCount > 0);
    assert(flowingCount > 0);
    assert(freshCount > 0);
    assert(coastCount > 0);
    assert(oceanCount > 0);
    assert(saltOrBrackishCount > 0);

    const InitialStartRegionSelection dryStart =
        selectInitialFreshwaterAdjacentRegion(peopleA);
    const HydrologyFacts dryStartHydrology =
        deriveHydrologyFacts(peopleA, dryStart.region.coord);
    assert(dryStartHydrology.surfaceKind == SurfaceWaterKind::None);

    ChunkCoord nearbyFreshwater{};
    assert(findNearestFreshSurfaceWaterChunk(
        peopleA,
        dryStart.region.coord,
        nearbyFreshwater,
        FreshSurfaceNeighbourRadiusChunks));
    const HydrologyFacts nearbyFreshwaterFacts =
        deriveHydrologyFacts(peopleA, nearbyFreshwater);
    assert(isFreshSurfaceWater(nearbyFreshwaterFacts));
    assert(nearbyFreshwaterFacts.surfaceWaterId != 0);

    // Stable ids reproduce exactly for the same seed/coord/kind.
    for(const auto& entry : ids){
        const ChunkCoord coord{entry.first.first, entry.first.second};
        const HydrologyFacts replay = deriveHydrologyFacts(peopleA, coord);
        assert(replay.surfaceWaterId == entry.second);
    }

    // Generator v1 compatibility: old saves must never be silently reclassified
    // through the v2 sea-level topology.
    const WorldGenesisIdentity legacyV1 =
        makeWorldGenesisIdentity(seed, 111ULL, 1);
    for(int y = -12; y <= 12; ++y){
        for(int x = -12; x <= 12; ++x){
            const HydrologyFacts legacy =
                deriveHydrologyFacts(legacyV1, {x,y});
            assert(legacy.surfaceKind != SurfaceWaterKind::Coast);
            assert(legacy.surfaceKind != SurfaceWaterKind::Ocean);
            assert(legacy.salinity == WaterSalinity::Fresh);
        }
    }

    // A different world must differ in at least one hydrology fact.
    const WorldGenesisIdentity other =
        makeWorldGenesisIdentity(seed + 1ULL, 111ULL, CurrentWorldGenerationVersion);
    bool differs = false;
    for(int y = -8; y <= 8 && !differs; ++y){
        for(int x = -8; x <= 8 && !differs; ++x){
            differs = !sameHydrology(
                deriveHydrologyFacts(peopleA,{x,y}),
                deriveHydrologyFacts(other,{x,y}));
        }
    }
    assert(differs);

    // Marine surface is now generated from the deterministic macro sea-level
    // contract; validation still rejects impossible fresh oceans.
    HydrologyFacts invalidOcean;
    invalidOcean.coord = {0,0};
    invalidOcean.surfaceKind = SurfaceWaterKind::Ocean;
    invalidOcean.surfaceWaterId = 1;
    invalidOcean.salinity = WaterSalinity::Fresh;
    assert(!validHydrologyFacts(invalidOcean));

    // E04: valid chunk coordinates include the i32 limits. Cardinal neighbour
    // checks and neighbour steps must widen to 64 bits or saturate instead of
    // overflowing int and wrapping to the opposite coordinate limit.
    const int minInt = std::numeric_limits<int>::min();
    const int maxInt = std::numeric_limits<int>::max();
    assert(!isCardinalNeighbour({maxInt,0},{minInt,0}));
    assert(!isCardinalNeighbour({minInt,0},{maxInt,0}));
    assert(!isCardinalNeighbour({0,maxInt},{0,minInt}));
    assert(isCardinalNeighbour({maxInt,0},{maxInt-1,0}));
    assert(isCardinalNeighbour({minInt,0},{minInt+1,0}));

    const HydrologyFacts extremeLegacy =
        deriveHydrologyFacts(legacyV1, {maxInt,0});
    assert(extremeLegacy.coord.x == maxInt && extremeLegacy.coord.y == 0);
    assert(validHydrologyFacts(extremeLegacy));
    if(extremeLegacy.hasDownstream){
        const long long dx =
            static_cast<long long>(extremeLegacy.downstream.x) - maxInt;
        const long long dy =
            static_cast<long long>(extremeLegacy.downstream.y);
        assert((dx < 0 ? -dx : dx) + (dy < 0 ? -dy : dy) == 1);
    }
    if(extremeLegacy.hasMarineNeighbour){
        const long long dx =
            static_cast<long long>(extremeLegacy.marineNeighbour.x) - maxInt;
        const long long dy =
            static_cast<long long>(extremeLegacy.marineNeighbour.y);
        assert((dx < 0 ? -dx : dx) + (dy < 0 ? -dy : dy) == 1);
    }

    return 0;
}
