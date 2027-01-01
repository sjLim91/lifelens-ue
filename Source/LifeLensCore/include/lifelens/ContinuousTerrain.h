#pragma once

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>

#include "DeterministicPow.h"
#include "MacroWorldGenesis.h"

namespace lifelens {

// World Architecture v2 continuous-terrain contract. The current production
// generation version remains unchanged until terrain + hydrology + presentation
// migration are ready to switch together. Version 3 is the first version that
// may consume this field as authoritative natural terrain.
inline constexpr WorldGenerationVersion ContinuousTerrainGenerationVersion = 3;

struct ContinuousTerrainSample {
    GridPos grid{};
    ChunkCoord chunk{};
    double elevation01 = 0.5;
    double macroElevation01 = 0.5;
    double gradientXPerGrid = 0.0;
    double gradientYPerGrid = 0.0;
};

inline double surfaceValueNoiseAtGrid(
    const WorldGenesisIdentity& identity,
    GridPos grid,
    std::uint64_t domain,
    int latticeSpanGridCells)
{
    const int span = std::max(1, latticeSpanGridCells);
    const int cellX = floorDivWorldGrid(grid.x, span);
    const int cellY = floorDivWorldGrid(grid.y, span);
    const int originX = cellX * span;
    const int originY = cellY * span;

    const double fx =
        static_cast<double>(grid.x - originX) / static_cast<double>(span);
    const double fy =
        static_cast<double>(grid.y - originY) / static_cast<double>(span);
    const double sx = macroSmoothStep(fx);
    const double sy = macroSmoothStep(fy);

    // Grid samples in the same lattice cell share immutable corners.
    // The slot hash selects a candidate; the exact key still decides reuse.
    struct Corners {
        WorldSeed worldSeed = 0;
        std::uint64_t domain = 0;
        WorldGenerationVersion generation = 0;
        int x = 0;
        int y = 0;
        bool valid = false;
        std::array<double, 4> values{};
    };
    constexpr std::size_t SlotCount = 64;
    static_assert(sizeof(Corners) * SlotCount <= 4096,
        "terrain corner memo must stay within 4 KiB per thread");
    static thread_local std::array<Corners, SlotCount> memo{};
    const auto slotHash = domain ^ (domain >> 32U)
        ^ (static_cast<std::uint64_t>(static_cast<std::uint32_t>(cellX)) * 0x9e3779b1ULL)
        ^ (static_cast<std::uint64_t>(static_cast<std::uint32_t>(cellY)) * 0x85ebca77ULL);
    auto& slot = memo[static_cast<std::size_t>(slotHash % SlotCount)];
    if(!slot.valid || slot.worldSeed != identity.worldSeed
        || slot.generation != identity.generationVersion
        || slot.domain != domain || slot.x != cellX || slot.y != cellY){
        slot = {identity.worldSeed, domain, identity.generationVersion, cellX, cellY, true, {
            macroLatticeValue(identity, cellX, cellY, domain),
            macroLatticeValue(identity, cellX + 1, cellY, domain),
            macroLatticeValue(identity, cellX, cellY + 1, domain),
            macroLatticeValue(identity, cellX + 1, cellY + 1, domain),
        }};
    }

    return macroLerp(
        macroLerp(slot.values[0], slot.values[1], sx),
        macroLerp(slot.values[2], slot.values[3], sx),
        sy);
}

inline double deriveContinuousSurfaceElevation01(
    const WorldGenesisIdentity& identity,
    GridPos grid)
{
    // Preserve old save/replay semantics exactly until a generation-version
    // migration explicitly opts into the continuous field.
    if (identity.generationVersion < ContinuousTerrainGenerationVersion)
    {
        return deriveMacroRegionFacts(
            identity,
            chunkCoordForGrid(grid)).elevation;
    }

    constexpr std::uint64_t ContinentalDomain = 0x573254455252434fULL; // W2TERRCO
    constexpr std::uint64_t RegionalDomain    = 0x5732544552525247ULL; // W2TERRRG
    constexpr std::uint64_t HillDomain        = 0x573254455252484cULL; // W2TERRHL
    constexpr std::uint64_t RidgeDomain       = 0x5732544552525244ULL; // W2TERRRD
    constexpr std::uint64_t DetailDomain      = 0x5732544552524454ULL; // W2TERRDT

    constexpr int Chunk = WorldChunkSpanGridCells;
    const double continental =
        surfaceValueNoiseAtGrid(identity, grid, ContinentalDomain, Chunk * 48);
    const double regional =
        surfaceValueNoiseAtGrid(identity, grid, RegionalDomain, Chunk * 16);
    const double hills =
        surfaceValueNoiseAtGrid(identity, grid, HillDomain, Chunk * 6);
    const double ridgeNoise =
        surfaceValueNoiseAtGrid(identity, grid, RidgeDomain, Chunk * 9);
    const double detail =
        surfaceValueNoiseAtGrid(identity, grid, DetailDomain, Chunk * 2);

    // Broad continents dominate. Regional/hill/detail bands add readable
    // valleys and slopes without allowing a chunk boundary to become a shape
    // boundary. Ridge contribution is centered so it adds relief, not a global
    // elevation bias.
    const double ridge =
        1.0 - std::abs(ridgeNoise * 2.0 - 1.0);
    const double elevation =
        continental * 0.48
        + regional * 0.27
        + hills * 0.16
        + detail * 0.09
        + (ridge - 0.5) * 0.10;

    if(identity.generationVersion>=4){
        const double tectonic=surfaceValueNoiseAtGrid(identity,grid,0x4c4c544543544f4eULL,Chunk*18);
        const double ridgeFine=surfaceValueNoiseAtGrid(identity,grid,0x4c4c524944474534ULL,Chunk*2);
        // V4 terrain feeds this sharp ridge into persisted decisions and
        // observer elevation JSON. Platform std::pow differs by one bit
        // between Native glibc and the published Web musl (Emscripten 3.1.69)
        // on rare inputs, so keep the fixed published Web evaluation.
        const double ridgeSharp=terrain_detail::deterministicPow(
            1.0-std::abs(ridgeFine*2.0-1.0),3.0);
        const double mountain=macroSmoothStep(clampMacro01((tectonic-0.42)*3.0));
        const double valley=surfaceValueNoiseAtGrid(identity,grid,0x4c4c56414c4c4559ULL,Chunk*4);
        // Continuous plate/ridge bands, locally incised valleys and bedrock
        // scarps. Hydrology/navigation read this same versioned field.
        const double scarp=macroSmoothStep(clampMacro01((valley-0.46)*10.0));
        return clampMacro01(elevation + mountain*(0.20*ridgeSharp+0.07*scarp)-0.05*(1.0-valley));
    }
    return clampMacro01(elevation);
}

inline ContinuousTerrainSample deriveContinuousTerrainSample(
    const WorldGenesisIdentity& identity,
    GridPos grid)
{
    ContinuousTerrainSample result;
    result.grid = grid;
    result.chunk = chunkCoordForGrid(grid);
    result.macroElevation01 =
        deriveMacroRegionFacts(identity, result.chunk).elevation;
    result.elevation01 =
        deriveContinuousSurfaceElevation01(identity, grid);

    const GridPos west{grid.x - 1, grid.y};
    const GridPos east{grid.x + 1, grid.y};
    const GridPos south{grid.x, grid.y - 1};
    const GridPos north{grid.x, grid.y + 1};

    result.gradientXPerGrid =
        (deriveContinuousSurfaceElevation01(identity, east)
            - deriveContinuousSurfaceElevation01(identity, west)) * 0.5;
    result.gradientYPerGrid =
        (deriveContinuousSurfaceElevation01(identity, north)
            - deriveContinuousSurfaceElevation01(identity, south)) * 0.5;
    return result;
}

} // namespace lifelens

