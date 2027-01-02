#pragma once
#include <algorithm>
#include <cmath>
#include "SimulationRuleset.h"
namespace lifelens {
struct NeedsDelta { double hunger=0, thirst=0, sleep=0, bladder=0, hygiene=0; };
struct Needs {
    double hunger=0, thirst=0, sleep=0, bladder=0, hygiene=0;
    static double clamp01(double v) { return std::max(0.0, std::min(1.0, v)); }
    void apply(const NeedsDelta& d) {
        hunger=clamp01(hunger+d.hunger); thirst=clamp01(thirst+d.thirst);
        sleep=clamp01(sleep+d.sleep); bladder=clamp01(bladder+d.bladder); hygiene=clamp01(hygiene+d.hygiene);
    }
    void decay(const NeedsRuleset& rules,double metabolism=1.0,double sleepTendency=1.0) {
        apply({
            rules.hungerPerMinute*metabolism,
            rules.thirstPerMinute*metabolism,
            rules.sleepPerMinute*sleepTendency,
            rules.bladderPerMinute*metabolism,
            rules.hygienePerMinute
        });
    }
    void decay(double metabolism=1.0,double sleepTendency=1.0) {
        decay(DefaultSimulationRuleset.needs,metabolism,sleepTendency);
    }
};
// Persisted physiology contract: Needs stay inside [0,1] and the basal
// metabolism/sleep tendency multipliers that derive their per-minute
// accumulation cannot be zero/negative or non-finite. A zero or negative
// metabolism multiplier would freeze or invert hunger/thirst/bladder decay
// for the rest of the world's life.
inline bool validPhysiologyState(
    const Needs& needs,
    double baseMetabolism,double metabolism,
    double baseSleepTendency,double sleepTendency)
{
    const auto in01=[](double value){
        return std::isfinite(value) && value>=0.0 && value<=1.0;
    };
    const auto positive=[](double value){
        return std::isfinite(value) && value>0.0;
    };
    const auto nonNegative=[](double value){
        return std::isfinite(value) && value>=0.0;
    };
    return in01(needs.hunger) && in01(needs.thirst) && in01(needs.sleep)
        && in01(needs.bladder) && in01(needs.hygiene)
        && positive(baseMetabolism) && positive(metabolism)
        && nonNegative(baseSleepTendency) && nonNegative(sleepTendency);
}
}
