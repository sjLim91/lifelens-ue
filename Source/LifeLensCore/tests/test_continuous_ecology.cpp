#include "lifelens/ContinuousEcology.h"
#include "lifelens/CultivationProgression.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

#include <algorithm>
#include <cassert>
#include <cmath>
#include <cstdlib>
#include <iostream>
#include <map>

using namespace lifelens;

static double previousInfluence(const WorldGenesisIdentity& identity,GridPos p)
{
    const auto coord=chunkCoordForGrid(p);
    double influence=clampMacro01(0.62*continuousMoistureAtGrid(identity,p)
        +0.38*deriveMacroRegionFacts(identity,coord).waterPotential);
    if(identity.generationVersion<ContinuousTerrainGenerationVersion)return influence;
    const auto water=deriveHydrologyFacts(identity,coord);
    if(water.surfaceKind==SurfaceWaterKind::River ||water.surfaceKind==SurfaceWaterKind::Stream
       ||water.surfaceKind==SurfaceWaterKind::Spring ||water.surfaceKind==SurfaceWaterKind::Lake
       ||water.surfaceKind==SurfaceWaterKind::Wetland)
        influence=clampMacro01(influence+0.16+0.12*water.surfaceAvailability);
    else if(water.surfaceKind==SurfaceWaterKind::Coast)
        influence=clampMacro01(influence+0.08);
    return influence;
}

static void checkDrySoilSeam(const WorldGenesisIdentity& identity)
{
    bool found=false;
    constexpr int span=WorldChunkSpanGridCells;
    for(int cy=-20;cy<=20&&!found;++cy)for(int cx=-20;cx<=20&&!found;++cx){
        const ChunkCoord west{cx,cy},east{cx+1,cy};
        if(deriveHydrologyFacts(identity,west).surfaceKind!=SurfaceWaterKind::None
           ||deriveHydrologyFacts(identity,east).surfaceKind!=SurfaceWaterKind::None)continue;
        const auto edge=chunkOriginGrid(east);
        const int y=edge.y+span/2;
        const GridPos left{edge.x-1,y},right{edge.x,y};
        const double before=std::abs(previousInfluence(identity,right)-previousInfluence(identity,left));
        if(before<.012)continue; // Significant old seam, isolated from any wet boost.
        found=true;
        const auto a=deriveContinuousEcologySample(identity,left);
        const auto b=deriveContinuousEcologySample(identity,right);
        const double after=std::abs(a.waterInfluence01-b.waterInfluence01);
        const double previousStep=std::abs(a.waterInfluence01
            -continuousWaterInfluenceAtGrid(identity,{edge.x-2,y}));
        const double nextStep=std::abs(continuousWaterInfluenceAtGrid(identity,{edge.x+1,y})
            -b.waterInfluence01);
        std::cout << "dry Core seam " << edge.x << ',' << y << " old=" << before
            << " new=" << after << " adjacent=" << previousStep << ',' << nextStep
            << std::endl;
        if(!(after<before*.25 &&after<=std::max(previousStep,nextStep)+.0001)){
            std::cerr << "dry Core water influence retains a grid-owner jump" << std::endl;
            std::abort();
        }
        assert(!surfaceWaterGroundContainsGrid(deriveHydrologyFacts(identity,west),left));
        assert(!surfaceWaterGroundContainsGrid(deriveHydrologyFacts(identity,east),right));
    }
    assert(found);
}

static void checkCultivationInputAcrossRestore(WorldGenerationVersion generation)
{
    constexpr WorldSeed seed=26092841;
    Simulation sim(seed,0,generation);
    sim.setupNewGame();
    World& world=sim.world();
    auto& actor=world.characters.front();
    actor.civilization.knowledge.learn(
        TechniqueId::DiggingStick,KnowledgeLevel::Reproducible,.95);
    actor.civilization.knowledge.learn(
        TechniqueId::Cultivation,KnowledgeLevel::Reproducible,.92);
    actor.civilization.inventory.add({ItemKind::DiggingStick,MaterialKind::Wood,1,.8,1.0});
    actor.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::PlantFood,2,.7,1.0});
    const auto site=chooseCultivatedPlotSite(world,actor.id,world.initialStartRegionCenterGrid());
    assert(site.available &&cultivationTerrainSuitable(world,site.pos));
    auto* plot=establishCultivatedPlotProject(world,actor.id,site.pos);
    assert(plot!=nullptr);
    const auto plotId=plot->id;
    for(const auto& need:plot->requirements){
        const int missing=facilityMissingMaterial(*plot,need.material);
        actor.civilization.inventory.add({ItemKind::RawMaterial,need.material,missing,.6,1.0});
        assert(deliverFacilityMaterial(*plot,actor.civilization.inventory,need.material,missing)==missing);
    }
    for(int i=0;i<16&&plot->state!=FacilityState::Operational;++i){
        assert(workOnCultivatedPlot(world,actor,plotId,2.0).worked);
        plot=&world.facilities.front();
    }
    assert(plot->state==FacilityState::Operational);
    const auto sample=deriveContinuousEcologySample(world.genesisIdentity(),site.pos);
    const auto climate=deriveDynamicEnvironment(world.genesisIdentity(),chunkCoordForGrid(site.pos),world.minute);
    const double priorInfluence=previousInfluence(world.genesisIdentity(),site.pos);
    const double currentMoisture=cultivationClamp01(0.42*sample.moisture01
        +0.28*sample.waterInfluence01+0.20*climate.surfaceWetness01+0.10*climate.humidity01);
    const double priorMoisture=cultivationClamp01(0.42*sample.moisture01
        +0.28*priorInfluence+0.20*climate.surfaceWetness01+0.10*climate.humidity01);
    if(generation==3){
        assert(sample.waterInfluence01==priorInfluence);
        assert(currentMoisture==priorMoisture);
    }else{
        // This genuine chosen site lies off the fixed chunk-center anchors.
        assert(std::abs(currentMoisture-priorMoisture)>1e-6);
    }
    assert(observeCultivationEnvironment(world,site.pos,world.minute).naturalMoisture01==currentMoisture);
    const auto encode=[](const Simulation& simulation){
        std::vector<std::uint8_t> bytes;std::string error;
        assert(encodeSimulationSnapshot(simulation.captureSnapshot(),bytes,&error));
        return bytes;
    };
    const auto before=encode(sim);
    SimulationStateSnapshot decoded;std::string error;
    assert(decodeSimulationSnapshot(before,decoded,&error));
    Simulation restored(seed,0,generation);
    assert(restored.restoreSnapshot(decoded,&error));
    assert(encode(restored)==before);
    assert(plantCultivatedPlot(world,actor,*plot));
    auto& restoredWorld=restored.world();
    assert(plantCultivatedPlot(restoredWorld,restoredWorld.characters.front(),restoredWorld.facilities.front()));
    assert(plot->cropMoisture01==cultivationClamp01(0.12+0.42*currentMoisture));
    advanceCultivatedPlotOneDay(world,*plot);
    advanceCultivatedPlotOneDay(restoredWorld,restoredWorld.facilities.front());
    assert(encode(restored)==encode(sim));
    std::cout << "cultivation ecology generation=" << generation << " site=" << site.pos.x << ',' << site.pos.y
        << " inherited-moisture=" << priorMoisture << " observed-moisture=" << currentMoisture << std::endl;
}

static void checkWetlandBiomeReachable()
{
    // The wetland coverage subtracts a 0.42 dry offset before clamping, so its
    // attainable ceiling is 0.58, and generated moisture stays below 1.0.
    // The former 0.58 cut could therefore never fire and Wetland was dead.
    const double maxLattice =
        static_cast<double>((1ULL << 53U) - 1ULL)
        / static_cast<double>(1ULL << 53U);
    const double maxMoisture = clampMacro01(0.72 * maxLattice + 0.28 * maxLattice);
    assert(maxMoisture < 1.0);
    ContinuousEcologySample saturated;
    saturated.elevation01 = 0.5;
    saturated.slope01 = 0.0;
    saturated.moisture01 = maxMoisture;
    saturated.temperature01 = 0.55;
    saturated.waterInfluence01 = 1.0;
    saturated.wetlandCoverage01 = clampMacro01(
        0.44 * saturated.moisture01
        + 0.40 * saturated.waterInfluence01
        + 0.16 * (1.0 - saturated.slope01)
        - 0.42);
    assert(saturated.wetlandCoverage01 < 0.58);
    assert(classifyContinuousEcologyBiome(saturated, MacroSurfaceClass::Land)
        == ContinuousEcologyBiome::Wetland);

    // A drier sample with the same neutral fields must not become Wetland.
    ContinuousEcologySample dry = saturated;
    dry.moisture01 = 0.30;
    dry.waterInfluence01 = 0.30;
    dry.wetlandCoverage01 = clampMacro01(
        0.44 * dry.moisture01
        + 0.40 * dry.waterInfluence01
        + 0.16 * (1.0 - dry.slope01)
        - 0.42);
    assert(classifyContinuousEcologyBiome(dry, MacroSurfaceClass::Land)
        != ContinuousEcologyBiome::Wetland);

    // Generated worlds must contain the Wetland biome somewhere on land.
    const WorldGenesisIdentity wetWorld = makeWorldGenesisIdentity(
        26092841ULL, 111, ContinuousEcologyWaterInfluenceGenerationVersion);
    int landChunks = 0;
    int wetlandChunks = 0;
    for (int cy = -24; cy <= 24; ++cy) {
        for (int cx = -24; cx <= 24; ++cx) {
            const GridPos p{
                cx * WorldChunkSpanGridCells + WorldChunkSpanGridCells / 2,
                cy * WorldChunkSpanGridCells + WorldChunkSpanGridCells / 2
            };
            const ContinuousEcologySample sample =
                deriveContinuousEcologySample(wetWorld, p);
            if (sample.biome == ContinuousEcologyBiome::Ocean
                || sample.biome == ContinuousEcologyBiome::Coast) {
                continue;
            }
            ++landChunks;
            if (sample.biome == ContinuousEcologyBiome::Wetland) {
                ++wetlandChunks;
                assert(sample.wetlandCoverage01 > 0.0);
            }
        }
    }
    std::cout << "wetland biome land chunks=" << landChunks
        << " wetland=" << wetlandChunks << std::endl;
    assert(wetlandChunks > 0);
}

int main()
{
    checkWetlandBiomeReachable();
    checkCultivationInputAcrossRestore(3);
    checkCultivationInputAcrossRestore(ContinuousEcologyWaterInfluenceGenerationVersion);
    const WorldSeed seed = 0x32541abcULL;
    const WorldGenesisIdentity a =
        makeWorldGenesisIdentity(seed, 111, ContinuousEcologyWaterInfluenceGenerationVersion);
    const WorldGenesisIdentity b =
        makeWorldGenesisIdentity(seed, 999, ContinuousEcologyWaterInfluenceGenerationVersion);

    checkDrySoilSeam(a);
    checkDrySoilSeam(makeWorldGenesisIdentity(77,0,ContinuousEcologyWaterInfluenceGenerationVersion));
    for(const WorldGenerationVersion generation:{2,3}){
        const auto legacy=makeWorldGenesisIdentity(seed,111,generation);
        for(const GridPos p: {GridPos{-47,-32},GridPos{3,15},GridPos{49,65}})
            assert(continuousWaterInfluenceAtGrid(legacy,p)==previousInfluence(legacy,p));
    }

    std::map<ContinuousEcologyBiome,int> biomeCounts;
    double minForest = 1.0;
    double maxForest = 0.0;
    double minRock = 1.0;
    double maxRock = 0.0;

    for (int cy = -28; cy <= 28; cy += 2) {
        for (int cx = -28; cx <= 28; cx += 2) {
            const GridPos p{
                cx * WorldChunkSpanGridCells + WorldChunkSpanGridCells / 2,
                cy * WorldChunkSpanGridCells + WorldChunkSpanGridCells / 2
            };
            const ContinuousEcologySample ea =
                deriveContinuousEcologySample(a, p);
            const ContinuousEcologySample eb =
                deriveContinuousEcologySample(b, p);

            assert(validContinuousEcologySample(ea));
            // The sampled Web chunk center, water-source boost and original
            // generation factors remain bit-identical at every tested anchor.
            assert(ea.waterInfluence01==previousInfluence(a,p));

            // Population randomization must not alter the natural baseline.
            assert(ea.elevation01 == eb.elevation01);
            assert(ea.slope01 == eb.slope01);
            assert(ea.moisture01 == eb.moisture01);
            assert(ea.temperature01 == eb.temperature01);
            assert(ea.waterInfluence01 == eb.waterInfluence01);
            assert(ea.forestCoverage01 == eb.forestCoverage01);
            assert(ea.grassCoverage01 == eb.grassCoverage01);
            assert(ea.shrubCoverage01 == eb.shrubCoverage01);
            assert(ea.rockCoverage01 == eb.rockCoverage01);
            assert(ea.wetlandCoverage01 == eb.wetlandCoverage01);
            assert(ea.biome == eb.biome);

            ++biomeCounts[ea.biome];
            minForest = std::min(minForest, ea.forestCoverage01);
            maxForest = std::max(maxForest, ea.forestCoverage01);
            minRock = std::min(minRock, ea.rockCoverage01);
            maxRock = std::max(maxRock, ea.rockCoverage01);

            if (ea.biome == ContinuousEcologyBiome::Ocean) {
                assert(ea.forestCoverage01 == 0.0);
                assert(ea.grassCoverage01 == 0.0);
                assert(ea.shrubCoverage01 == 0.0);
            }
        }
    }

    // Coverage must actually vary. A constant green carpet is a regression.
    assert(maxForest - minForest > 0.15);
    assert(maxRock - minRock > 0.10);
    assert(biomeCounts.size() >= 3);
    assert(biomeCounts[ContinuousEcologyBiome::Ocean] > 0);
    assert(
        biomeCounts[ContinuousEcologyBiome::TemperateForest]
        + biomeCounts[ContinuousEcologyBiome::Meadow]
        + biomeCounts[ContinuousEcologyBiome::Plains]
        + biomeCounts[ContinuousEcologyBiome::DryScrub]
        + biomeCounts[ContinuousEcologyBiome::ColdSteppe]
        + biomeCounts[ContinuousEcologyBiome::RockyHighland]
        > 0);

    // Inland coverage must cross a logical chunk border smoothly. Marine/land
    // topology can legitimately introduce a hard ecological boundary, so find
    // one land-land edge and validate the continuous fields there.
    bool checkedLandEdge = false;
    for (int cy = -16; cy <= 16 && !checkedLandEdge; ++cy) {
        for (int cx = -16; cx <= 16 && !checkedLandEdge; ++cx) {
            const ChunkCoord leftChunk{cx,cy};
            const ChunkCoord rightChunk{cx+1,cy};
            if (deriveContinuousHydrologySurfaceFacts(a,leftChunk).surfaceClass
                    != MacroSurfaceClass::Land
                || deriveContinuousHydrologySurfaceFacts(a,rightChunk).surfaceClass
                    != MacroSurfaceClass::Land) {
                continue;
            }

            const int edgeX = (cx + 1) * WorldChunkSpanGridCells;
            const int y = cy * WorldChunkSpanGridCells
                + WorldChunkSpanGridCells / 2;
            const ContinuousEcologySample left =
                deriveContinuousEcologySample(a,{edgeX-1,y});
            const ContinuousEcologySample right =
                deriveContinuousEcologySample(a,{edgeX,y});

            assert(std::abs(left.moisture01-right.moisture01) < 0.08);
            assert(std::abs(left.temperature01-right.temperature01) < 0.08);
            assert(std::abs(left.forestCoverage01-right.forestCoverage01) < 0.18);
            assert(std::abs(left.grassCoverage01-right.grassCoverage01) < 0.18);
            checkedLandEdge = true;
        }
    }
    assert(checkedLandEdge);

    // Different worlds must differ in ecology somewhere.
    const WorldGenesisIdentity other =
        makeWorldGenesisIdentity(seed + 1,111,ContinuousEcologyWaterInfluenceGenerationVersion);
    bool differs = false;
    for (int y = -6; y <= 6 && !differs; ++y) {
        for (int x = -6; x <= 6 && !differs; ++x) {
            const GridPos p{
                x * WorldChunkSpanGridCells,
                y * WorldChunkSpanGridCells
            };
            const ContinuousEcologySample e0 =
                deriveContinuousEcologySample(a,p);
            const ContinuousEcologySample e1 =
                deriveContinuousEcologySample(other,p);
            differs =
                e0.forestCoverage01 != e1.forestCoverage01
                || e0.moisture01 != e1.moisture01
                || e0.biome != e1.biome;
        }
    }
    assert(differs);

    return 0;
}
