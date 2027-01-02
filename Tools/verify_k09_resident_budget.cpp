// Native read-only K09 audit. Link against lifelens_core, C++17, -ffp-contract=off.
// A minute belongs to every resident alive at its start. Outcomes are separate
// from occupancy. Idle is not evidence of leisure. Deltas are net, not receipts.
#include <cmath>
#include <fstream>
#include "lifelens/SimulationSnapshotCodec.h"
#include <iostream>
#include <map>
#include <set>
#include <stdexcept>
#include "lifelens/Simulation.h"

using namespace lifelens;
namespace {
struct Observation {
    Needs needs;
    GridPos position;
    int food, water;
};
Observation read(const Simulation& simulation, const Character& resident) {
    GridPos position;
    if (!simulation.runtimePosition(resident.id, position))
        throw std::runtime_error("missing resident position");
    const auto& inventory = resident.civilization.inventory;
    return {resident.needs, position,
            inventory.count(ItemKind::RawMaterial, MaterialKind::PlantFood),
            portableWaterCount(inventory)};
}
struct Totals {
    int first, last;
    int minutes=0, care=0, movement=0, other=0;
    int foodDecrease=0, waterDecrease=0;
    double hungerRelief=0, thirstRelief=0, sleepRecovery=0;
};
void require(bool condition, const char* message) {
    if (!condition) throw std::runtime_error(message);
}
double relief(double before, double after) {
    require(std::isfinite(before) && std::isfinite(after), "invalid need");
    return std::max(0., before-after);
}
}

// Optional L08 inputs, in order: awake control and m811438 sleeping save.
int main(int argc, char** argv) {
    if (argc != 1) {
        require(argc == 3, "expected awake and sleeping saves");
        for (int i=1; i<=2; ++i) {
            std::ifstream f(argv[i],std::ios::binary);
            std::vector<std::uint8_t> bytes{std::istreambuf_iterator<char>(f),{}};
            SimulationStateSnapshot saved;
            std::string error;
            if (!decodeSimulationSnapshot(bytes,saved,&error)) throw std::runtime_error(error);
            Simulation run(saved.world.seed,0,CurrentWorldGenerationVersion,saved.ruleset);
            if (!run.restoreSnapshot(saved,&error)) throw std::runtime_error(error);
            int success=0, rejected=0;
            run.onCoreContextOutcome([&](const CoreContextOutcomeEvent& e) {
                if (e.token != (i==1 ? 5u : 8594u)) return;
                require(e.target==5 && e.actor==(i==1 ? 2 : 1)
                        && e.minute==(i==1 ? 481 : 811440), "wrong care receipt");
                success += e.code==CoreContextOutcomeCode::ParentingPerformed;
                rejected += e.code==CoreContextOutcomeCode::ParentingRejected;
                std::cout << argv[i] << ',' << e.minute << ',' << e.actor << ','
                          << e.target << ',' << e.token << ',' << success << ',' << rejected << std::endl;
            });
            run.runMinutes(i==1 ? 1 : 3);
            require(success==(i==1) && rejected==(i==2), "unexpected care outcome");
        }
        return 0;
    }
    Simulation sim(42);
    sim.setupNewGame();
    const int start = sim.world().minute;
    std::map<CharacterId, Totals> totals;
    std::set<std::uint64_t> tokens;
    std::set<CharacterId> care;
    sim.onCoreContextOutcome([&](const CoreContextOutcomeEvent& event) {
        if (event.code != CoreContextOutcomeCode::ParentingPerformed) return;
        require(event.token && tokens.insert(event.token).second, "duplicate care receipt");
        care.insert(event.actor);
    });
    std::cout << "days,id,alive_min,care_success_event_min,position_change_without_care_success_min,other_min,"
                 "plant_food_net_out,portable_water_net_out,hunger_relief,"
                 "thirst_relief,sleep_recovery,leisure_min,gross_consumption,care_duration_min\n";
    for (int elapsed=1; elapsed<=30*1440; ++elapsed) {
        std::map<CharacterId, Observation> before;
        for (const auto& c : sim.world().characters) {
            if (!c.alive) continue;
            require(before.emplace(c.id, read(sim, c)).second, "duplicate resident");
        }
        require(!before.empty(), "no live residents");
        care.clear();
        sim.step();
        require(sim.world().minute == start + elapsed, "minute skipped or repeated");
        for (const auto& c : sim.world().characters) {
            auto it = before.find(c.id);
            if (it == before.end()) continue;
            const auto& a = it->second;
            const auto b = read(sim, c);
            auto& t = totals.try_emplace(c.id, Totals{elapsed,elapsed-1}).first->second;
            require(t.last+1 == elapsed, "noncontiguous resident minutes");
            ++t.minutes;
            t.last = elapsed;
            if (care.erase(c.id)) ++t.care;
            else if (a.position.x != b.position.x || a.position.y != b.position.y)
                ++t.movement;
            else ++t.other;
            t.foodDecrease += std::max(0, a.food-b.food);
            t.waterDecrease += std::max(0, a.water-b.water);
            t.hungerRelief += relief(a.needs.hunger,b.needs.hunger);
            t.thirstRelief += relief(a.needs.thirst,b.needs.thirst);
            t.sleepRecovery += relief(a.needs.sleep,b.needs.sleep);
            before.erase(it);
        }
        require(before.empty() && care.empty(), "unmatched resident or care outcome");
        if (elapsed != 1440 && elapsed != 7*1440 && elapsed != 30*1440) continue;
        for (const auto& [id,t] : totals) {
            require(t.minutes == t.last-t.first+1 && t.minutes == t.care+t.movement+t.other,
                    "time budget mismatch");
            std::cout << elapsed/1440 << ',' << id << ',' << t.minutes << ',' << t.care
                      << ',' << t.movement << ',' << t.other << ',' << t.foodDecrease
                      << ',' << t.waterDecrease << ',' << t.hungerRelief << ','
                      << t.thirstRelief << ',' << t.sleepRecovery << ",NA,NA,NA\n";
        }
        std::cout.flush();
    }
}
