#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/WorldGenerationSnapshotCodec.h"

#include <cassert>
#include <cstring>
#include <limits>
#include <string>
#include <vector>

using namespace lifelens;

namespace {

bool sameResourceNodes(const World& a, const World& b)
{
    if(a.resourceNodes.size()!=b.resourceNodes.size()) return false;
    for(std::size_t i=0;i<a.resourceNodes.size();++i){
        const auto& x=a.resourceNodes[i];
        const auto& y=b.resourceNodes[i];
        if(x.id!=y.id || x.material!=y.material || x.quantity!=y.quantity
           || x.maxQuantity!=y.maxQuantity || x.renewable!=y.renewable
           || x.regenerationPerDay!=y.regenerationPerDay) return false;
    }
    return true;
}

} // namespace

int main()
{
    const WorldSeed seed=874213954ULL;
    // Portable checkpoint baseline: FMA contraction changes these values by
    // one ULP and makes a valid native checkpoint unreadable by WASM.
    const auto portable=deriveGeneratedNaturalChunk(
        makeWorldGenesisIdentity(seed,1,2),{-12,-12},480);
    assert(portable.elevation==0x1.cb0aec011ac16p-2);
    assert(portable.hazardPotential==0x1.947a37a46f61bp-3);
    assert(portable.resourcePatches.size()>3);
    assert(portable.resourcePatches[3].nodeId==5756729336840270075ULL);
    assert(portable.resourcePatches[3].visualDensity==0x1.60eaa8e4efb64p-1);
    const PopulationSeed peopleA=111ULL;
    const PopulationSeed peopleB=222ULL;

    // Natural detail is independent of population randomness.
    const WorldGenesisIdentity identityA=makeWorldGenesisIdentity(seed,peopleA,1);
    const WorldGenesisIdentity identityB=makeWorldGenesisIdentity(seed,peopleB,1);
    const std::vector<ChunkCoord> probes={{0,0},{-1,2},{6,-7},{12,12}};
    for(const ChunkCoord coord:probes){
        const GeneratedNaturalChunk a=deriveGeneratedNaturalChunk(identityA,coord,480);
        const GeneratedNaturalChunk b=deriveGeneratedNaturalChunk(identityB,coord,480);
        assert(sameGeneratedNaturalChunkBaseline(a,b));
        assert(validGeneratedNaturalChunk(a));
    }

    // C1-F physical prerequisite foundation: copper and the rarer tin must
    // exist as deterministic, finite geology before Bronze can ever be learned.
    bool sawCopper=false;
    bool sawTin=false;
    for(int x=-24;x<=24 && !(sawCopper && sawTin);++x){
        for(int y=-24;y<=24 && !(sawCopper && sawTin);++y){
            const GeneratedNaturalChunk chunk=
                deriveGeneratedNaturalChunk(identityA,{x,y},480);
            for(const NaturalResourcePatch& patch:chunk.resourcePatches){
                if(patch.material==MaterialKind::CopperOre
                   || patch.material==MaterialKind::TinOre){
                    assert(!patch.renewable);
                    assert(patch.regenerationPerDay==0);
                    assert(patch.baselineQuantity>0);
                    assert(patch.maxQuantity==patch.baselineQuantity);
                    if(patch.material==MaterialKind::CopperOre) sawCopper=true;
                    if(patch.material==MaterialKind::TinOre) sawTin=true;
                }
            }
        }
    }
    assert(sawCopper);
    assert(sawTin);

    Simulation simulation(seed,peopleA,1);
    simulation.setupNewGame();
    World& world=simulation.world();
    const InitialStartRegionSelection selected=selectInitialStartRegion(identityA);

    assert(world.hasInitialStartRegionSelection);
    assert(world.initialStartRegionCoord==selected.region.coord);
    assert(world.initialStartRegionViability==selected.viability);
    assert(world.generatedNaturalChunks.size()==1);
    assert(world.storageSites.empty());
    assert(world.objects.empty());
    assert(world.primitiveSanitationSites.empty());

    const GeneratedNaturalChunk* startChunk=world.findGeneratedNaturalChunk(selected.region.coord);
    assert(startChunk!=nullptr);
    assert(!startChunk->resourcePatches.empty());
    assert(world.resourceNodes.size()==startChunk->resourcePatches.size());
    assert(validateWorldGenerationSnapshotState(world));

    // Founders now occupy authoritative positions inside the selected global
    // start chunk instead of all defaulting to {0,0}.
    for(const Character& founder:world.characters){
        GridPos pos{};
        assert(simulation.runtimePosition(founder.id,pos));
        assert(chunkCoordForGrid(pos)==selected.region.coord);
    }

    // Materialization order cannot change untouched detail or global resource ordering.
    World orderA(seed,peopleA,1);
    World orderB(seed,peopleB,1);
    orderA.resourceNodes.clear(); orderA.generatedNaturalChunks.clear();
    orderB.resourceNodes.clear(); orderB.generatedNaturalChunks.clear();
    orderA.materializeNaturalChunk({3,-2});
    orderA.materializeNaturalChunk({-4,5});
    orderB.materializeNaturalChunk({-4,5});
    orderB.materializeNaturalChunk({3,-2});
    assert(sameGeneratedNaturalChunkBaseline(
        *orderA.findGeneratedNaturalChunk({3,-2}),
        *orderB.findGeneratedNaturalChunk({3,-2})));
    assert(sameGeneratedNaturalChunkBaseline(
        *orderA.findGeneratedNaturalChunk({-4,5}),
        *orderB.findGeneratedNaturalChunk({-4,5})));
    assert(sameResourceNodes(orderA,orderB));

    // Depletion is history, not generator input. Save/load must restore the exact
    // generated registry and current resource quantity without rerolling patches.
    assert(!world.resourceNodes.empty());
    const ResourceNodeId depletedId=world.resourceNodes.front().id;
    world.resourceNodes.front().quantity=std::max(0,world.resourceNodes.front().quantity-7);
    const int depletedQuantity=world.resourceNodes.front().quantity;
    const GeneratedNaturalChunk baselineBefore=*startChunk;

    std::vector<std::uint8_t> bytes;
    std::string error;
    assert(encodeSimulationSnapshot(simulation.captureSnapshot(),bytes,&error));
    assert(error.empty());
    assert(bytes.size()>64);

    SimulationStateSnapshot decoded;
    assert(decodeSimulationSnapshot(bytes,decoded,&error));
    assert(error.empty());
    assert(decoded.world.populationSeed==peopleA);
    assert(decoded.world.generationVersion==1);
    assert(decoded.world.hasInitialStartRegionSelection);
    assert(decoded.world.initialStartRegionCoord==selected.region.coord);
    const GeneratedNaturalChunk* decodedChunk=decoded.world.findGeneratedNaturalChunk(selected.region.coord);
    assert(decodedChunk!=nullptr);
    assert(sameGeneratedNaturalChunkBaseline(baselineBefore,*decodedChunk));
    const ResourceNode* decodedResource=findWorldGenerationResourceNode(decoded.world,depletedId);
    assert(decodedResource!=nullptr);
    assert(decodedResource->quantity==depletedQuantity);

    Simulation restored(1);
    assert(restored.restoreSnapshot(decoded,&error));
    GridPos restoredPos{};
    assert(restored.runtimePosition(restored.world().characters.front().id,restoredPos));
    assert(chunkCoordForGrid(restoredPos)==selected.region.coord);

    std::vector<std::uint8_t> reencoded;
    assert(encodeSimulationSnapshot(restored.captureSnapshot(),reencoded,&error));
    assert(bytes==reencoded);

    // Non-finite start-region viability used to pass every range check because
    // NaN < 0.0 and NaN > 1.0 are both false. The world generation snapshot
    // validator and the decoder must reject it instead of restoring NaN as
    // authoritative World state.
    {
        const double nan=std::numeric_limits<double>::quiet_NaN();
        SimulationStateSnapshot nanViability=simulation.captureSnapshot();
        assert(nanViability.world.hasInitialStartRegionSelection);
        nanViability.world.initialStartRegionViability=nan;
        assert(!validateWorldGenerationSnapshotState(nanViability.world));
        std::vector<std::uint8_t> nanEncoded;
        std::string nanError;
        assert(!encodeSimulationSnapshot(nanViability,nanEncoded,&nanError));
        assert(!nanError.empty());

        // Well-formed saved bytes whose start-region viability value is NaN
        // must fail decode and leave the non-empty error.
        std::vector<std::uint8_t> corrupted=bytes;
        const double finiteViability=simulation.world().initialStartRegionViability;
        std::uint8_t finiteBytes[sizeof(double)]{};
        std::memcpy(finiteBytes,&finiteViability,sizeof(double));
        std::uint8_t nanBytes[sizeof(double)]{};
        std::memcpy(nanBytes,&nan,sizeof(nanBytes));
        std::size_t patched=0;
        for(std::size_t i=0;i+sizeof(double)<=corrupted.size();++i){
            if(std::memcmp(corrupted.data()+i,finiteBytes,sizeof(double))==0){
                std::memcpy(corrupted.data()+i,nanBytes,sizeof(double));
                ++patched;
            }
        }
        assert(patched==1);
        SimulationStateSnapshot rejected;
        nanError.clear();
        assert(!decodeSimulationSnapshot(corrupted,rejected,&nanError));
        assert(!nanError.empty());
        assert(!validateWorldGenerationSnapshotState(nanViability.world));
    }

    // Same world, different people: terrain/resources stay exact while founder
    // randomization remains free to differ.
    Simulation otherPeople(seed,peopleB,1);
    otherPeople.setupNewGame();
    const GeneratedNaturalChunk* otherChunk=otherPeople.world().findGeneratedNaturalChunk(selected.region.coord);
    assert(otherChunk!=nullptr);
    assert(sameGeneratedNaturalChunkBaseline(baselineBefore,*otherChunk));

    return 0;
}
