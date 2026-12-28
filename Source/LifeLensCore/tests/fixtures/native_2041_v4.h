#pragma once

#include <cassert>
#include <filesystem>
#include <fstream>
#include <iterator>

#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

// These witnesses depend on the original Native population, including the
// maker's exact practice history. Replay the untouched pre-fix start rather
// than synthesizing its people or making a seed exception in production.
// 2947ebbb, GCC 14.2: Simulation(2041,0,4), setupNewGame(), captureSnapshot()
// encoded with encodeSimulationSnapshot before the first step.
inline void restoreNative2041(lifelens::Simulation& sim)
{
    const auto path=std::filesystem::path(__FILE__).parent_path()/"native_2041_v4.bin";
    std::ifstream input(path,std::ios::binary);
    assert(input);
    const std::vector<std::uint8_t> bytes{
        std::istreambuf_iterator<char>(input),std::istreambuf_iterator<char>()};
    lifelens::SimulationStateSnapshot start;
    assert(lifelens::decodeSimulationSnapshot(bytes,start));
    assert(start.world.seed==2041 && start.world.generationVersion==4);
    assert(start.world.minute==480 && start.world.characters.size()==4);
    assert(sim.restoreSnapshot(start));
}
