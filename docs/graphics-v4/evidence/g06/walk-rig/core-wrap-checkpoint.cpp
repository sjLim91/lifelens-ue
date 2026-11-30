#include "lifelens/Civilization.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

#include <fstream>
#include <iostream>
#include <stdexcept>

using namespace lifelens;

void save(Simulation& sim, const std::string& path) {
    std::vector<std::uint8_t> bytes;
    std::string error;
    if (!encodeSimulationSnapshot(sim.captureSnapshot(), bytes, &error))
        throw std::runtime_error(error);
    std::ofstream file(path, std::ios::binary);
    file.write(reinterpret_cast<const char*>(bytes.data()), bytes.size());
    if (!file) throw std::runtime_error("checkpoint write failed");
}

int main(int argc, char** argv) {
    if (argc != 2) return 2;
    const std::string prefix = argv[1];
    Simulation sim(2, 0, 4);
    sim.setupNewGame();
    save(sim, prefix + "-base.bin");
    std::cout << "{\"worldSeed\":\"2\",\"minute\":" << sim.world().minute << ",\"worn\":[";
    bool first = true;
    for (auto& resident : sim.world().characters) {
        auto& state = resident.civilization;
        state.inventory.add({ItemKind::RawMaterial, MaterialKind::Fiber, 2, .8, 1});
        state.inventory.add({ItemKind::Cordage, MaterialKind::Fiber, 1, .8, 1});
        state.knowledge.learn(TechniqueId::FiberCordage, KnowledgeLevel::Reproducible, .9);
        for (int i = 0; i < 3; ++i) state.knowledge.recordSuccessfulUse(TechniqueId::FiberCordage);

        ExperimentContext experiment;
        experiment.worldSeed = 2;
        experiment.actor = resident.id;
        experiment.kind = ExperimentKind::WeavePrimitiveWrap;
        experiment.material = MaterialKind::Fiber;
        experiment.learningSkill = .6;
        experiment.curiosity = .6;
        experiment.patience = .6;
        const double chance = experimentBaseChance(experiment.kind, experiment.material)
            + .6 * (.22 + .12 + .08);
        while (experiment.attemptIndex < 10000 && civilizationRoll(experiment) >= chance)
            ++experiment.attemptIndex;
        const auto outcome = attemptExperiment(experiment, state.inventory, state.knowledge);
        const auto observation = sim.observeResidentCivilization(resident.id);
        if (!outcome.success || !outcome.producedItem || !observation.hasWornGarment
            || observation.wornGarment.item != ItemKind::PrimitiveWrap
            || state.inventory.count(ItemKind::RawMaterial, MaterialKind::Fiber) != 0
            || state.inventory.count(ItemKind::Cordage, MaterialKind::Fiber) != 0)
            throw std::runtime_error("Core did not weave and observe the wrap");
        if (!first) std::cout << ',';
        first = false;
        std::cout << "{\"id\":\"" << resident.id << "\",\"sex\":\""
                  << (resident.sex == Sex::Female ? "Female" : "Male")
                  << "\",\"attempt\":" << experiment.attemptIndex << '}';
    }
    std::cout << "]}\n";
    save(sim, prefix + "-worn.bin");
}
