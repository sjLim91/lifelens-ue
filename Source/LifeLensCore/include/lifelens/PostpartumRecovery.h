#pragma once

#include <cstdint>

#include "Birth.h"
#include "Health.h"
#include "SimulationRuleset.h"

namespace lifelens {

enum class PostpartumRecoveryPhase : std::uint8_t {
    NoBirthReceipt,
    MinimumRecovery,
    NeedsSupport,
    Recovered
};

struct PostpartumRecoveryRules {
    // LifeLens game-policy bounds, not clinical timings. At least one full
    // simulation day since delivery; measurable strain can defer eligibility
    // during the rest of the first simulation week. After that this layer
    // does not replace ordinary reproductive/health eligibility.
    static constexpr int minimumRecoveryMinutes=PregnancyMinutePerDay;
    static constexpr int maximumRecoveryMinutes=7*PregnancyMinutePerDay;
    double urgentNeedThreshold=DefaultSimulationRuleset.utilityAI.urgentThreshold;
};

inline constexpr PostpartumRecoveryRules DefaultPostpartumRecoveryRules{};

struct PostpartumRecoveryObservation {
    PostpartumRecoveryPhase phase=PostpartumRecoveryPhase::NoBirthReceipt;
    CharacterId sourceChildId=0;
    int birthMinute=-1;
    std::int64_t elapsedMinutes=-1;
    bool urgentHunger=false;
    bool urgentThirst=false;
    bool urgentSleep=false;
    bool acuteHealth=false;
    bool ignoredInvalidReceipt=false;

    bool blocksConception() const {
        return phase==PostpartumRecoveryPhase::MinimumRecovery
            || phase==PostpartumRecoveryPhase::NeedsSupport;
    }
};

// Pure view of authoritative saved birth plus present needs/health. No
// elapsed-time accumulator, archive mutation, RNG, desire, or consent. This
// cannot authorize a pregnancy; it can only defer the normal Core pathway.
inline PostpartumRecoveryObservation observePostpartumRecovery(
    const BirthBook& births,const Character& gestationalParent,int currentMinute,
    const PostpartumRecoveryRules& rules=DefaultPostpartumRecoveryRules)
{
    PostpartumRecoveryObservation result;
    if(gestationalParent.id==0||currentMinute<0)return result;

    const BirthRecord* latest=nullptr;
    for(const auto& receipt:births.all()){
        // performBirth writes the gestational actor as parentA. The other
        // parent's record, child survival, and relationship status are not
        // evidence for (and cannot end) this actor's recovery.
        if(receipt.parentA!=gestationalParent.id)continue;
        if(receipt.birthMinute<0||receipt.birthMinute>currentMinute){
            result.ignoredInvalidReceipt=true;
            continue;
        }
        if(latest==nullptr || receipt.birthMinute>latest->birthMinute ||
           (receipt.birthMinute==latest->birthMinute && receipt.childId<latest->childId))
            latest=&receipt;
    }
    if(latest==nullptr)return result;

    result.sourceChildId=latest->childId;
    result.birthMinute=latest->birthMinute;
    result.elapsedMinutes=static_cast<std::int64_t>(currentMinute)-result.birthMinute;
    if(result.elapsedMinutes<PostpartumRecoveryRules::minimumRecoveryMinutes){
        result.phase=PostpartumRecoveryPhase::MinimumRecovery;
        return result;
    }
    if(result.elapsedMinutes>=PostpartumRecoveryRules::maximumRecoveryMinutes){
        result.phase=PostpartumRecoveryPhase::Recovered;
        return result;
    }

    // validSimulationRuleset accepts urgentThreshold on [0,1] inclusive, so a
    // configured boundary value of 0.0 is honored like every other Core urgent
    // check; only out-of-domain values (negative, >1, NaN) use the default.
    const double threshold=rules.urgentNeedThreshold>=0.0 && rules.urgentNeedThreshold<=1.0
        ? rules.urgentNeedThreshold : DefaultPostpartumRecoveryRules.urgentNeedThreshold;
    result.urgentHunger=gestationalParent.needs.hunger>=threshold;
    result.urgentThirst=gestationalParent.needs.thirst>=threshold;
    result.urgentSleep=gestationalParent.needs.sleep>=threshold;
    const auto health=healthStage(gestationalParent.health);
    result.acuteHealth=health==HealthStage::Ill || health==HealthStage::Injured
        || health==HealthStage::Critical;
    result.phase=result.urgentHunger||result.urgentThirst||result.urgentSleep||result.acuteHealth
        ? PostpartumRecoveryPhase::NeedsSupport : PostpartumRecoveryPhase::Recovered;
    return result;
}

} // namespace lifelens
