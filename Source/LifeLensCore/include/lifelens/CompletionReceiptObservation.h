#pragma once
#include <cmath>
#include <cstdint>
#include <string>

#include "Ids.h"
#include "Needs.h"
#include "Parenting.h"
#include "Planner.h"
#include "UtilityAI.h"

namespace lifelens {

// L03 Tier B — opt-in completion-receipt observation only.
//
// This header is a pure, non-authoritative observation ledger for real Eat,
// Drink, Sleep and Feed/nursing action boundaries. It follows the existing
// SimulationSleepDiagnostics precedent: default OFF, never serialized or
// restored, never consulted by AI/planner/physiology, and never allowed to
// change state, branches, RNG, event strings, or saved bytes.
//
// Physical quantities (g, mL, kJ, body weight, nutrient composition, milk
// volume, fetal state) are not represented by the current product save.
// They are therefore always recorded as unknown and are never estimated,
// converted, or derived from need indices.
inline constexpr const char* CompletionReceiptUnknownQuantity = "unknown";

enum class CompletionReceiptKind {
    Eat,
    Drink,
    Sleep,
    Feed
};

enum class CompletionReceiptOutcome {
    Completed,
    Failed,
    Rejected,
    Interrupted,
    Expired,
    SleepMinuteCredit,
    AtSourceWaterGrant
};

enum class CompletionReceiptStage {
    None,
    Planned,
    PaymentTick,
    InProgress,
    FinalTick,
    SessionMinute,
    SessionEnd,
    CareContact
};

enum class CompletionReceiptReason {
    None,
    Rested,
    Budget,
    UrgentNeed,
    Replan,
    PlanFailure,
    CriticalSurvivalPreemption,
    PredatorEscape,
    DependentCarePreemption,
    DependentDied,
    SupersededByCompetingCare,
    CaregiverIneligible,
    ParentingRejected,
    Expired,
    RuntimeActivityCleared,
    Death,
    AtSourceWater
};

enum class CompletionReceiptTargetKind {
    None,
    SmartObject,
    GroundTile,
    NaturalWaterAccess,
    SettlementFacility,
    DependentChild
};

struct CompletionReceipt {
    std::uint64_t sequence = 0;
    int minute = -1;
    CompletionReceiptKind kind = CompletionReceiptKind::Eat;
    CompletionReceiptOutcome outcome = CompletionReceiptOutcome::Completed;
    CompletionReceiptStage stage = CompletionReceiptStage::None;
    CompletionReceiptReason reason = CompletionReceiptReason::None;

    CharacterId actor = 0;
    CharacterId recipient = 0;
    CharacterId targetCharacter = 0;
    ObjectId targetObject = 0;
    FacilityId targetFacility = 0;
    CompletionReceiptTargetKind targetKind = CompletionReceiptTargetKind::None;
    GridPos targetPos{};

    Goal goal = Goal::Idle;
    ActionType actionType = ActionType::Idle;
    int actionRemainingBefore = 0;
    int actionRemainingAfter = 0;
    int actionDurationTicks = 0;
    bool routeFailure = false;

    std::uint64_t pendingToken = 0;
    int issuedMinute = -1;
    int elapsedMinutes = -1;
    bool hasSpatialTarget = false;

    bool nursing = false;
    bool consumedFood = false;
    bool consumedWater = false;
    bool consumedNaturalWater = false;
    bool additionalRecipientUnitConsumed = false;
    bool recipientReceivedCare = false;
    bool paid = false;

    double nominalCaregiverHungerCost = 0.0;
    double nominalCaregiverThirstCost = 0.0;
    double caregiverHungerDelta = 0.0;
    double caregiverThirstDelta = 0.0;
    double recipientHungerDelta = 0.0;
    double recipientThirstDelta = 0.0;

    Needs actorNeedsBefore{};
    Needs actorNeedsAfter{};
    Needs recipientNeedsBefore{};
    Needs recipientNeedsAfter{};
    int actorFoodUnitsBefore = 0;
    int actorFoodUnitsAfter = 0;
    int actorWaterUnitsBefore = 0;
    int actorWaterUnitsAfter = 0;

    double sleepRecoveryGross = 0.0;
    double sleepRecoveryApplied = 0.0;
    bool protectedSleep = false;
    bool exposedEmergencyOnly = false;

    // Built-in explicit acknowledgement that the current authoritative save
    // has no physical-unit representation for these observed actions.
    bool physicalQuantitiesUnknown = true;
};

inline const char* completionReceiptKindName(CompletionReceiptKind kind)
{
    switch(kind){
        case CompletionReceiptKind::Eat: return "Eat";
        case CompletionReceiptKind::Drink: return "Drink";
        case CompletionReceiptKind::Sleep: return "Sleep";
        case CompletionReceiptKind::Feed: return "Feed";
    }
    return "Unknown";
}

inline const char* completionReceiptOutcomeName(CompletionReceiptOutcome outcome)
{
    switch(outcome){
        case CompletionReceiptOutcome::Completed: return "Completed";
        case CompletionReceiptOutcome::Failed: return "Failed";
        case CompletionReceiptOutcome::Rejected: return "Rejected";
        case CompletionReceiptOutcome::Interrupted: return "Interrupted";
        case CompletionReceiptOutcome::Expired: return "Expired";
        case CompletionReceiptOutcome::SleepMinuteCredit: return "SleepMinuteCredit";
        case CompletionReceiptOutcome::AtSourceWaterGrant: return "AtSourceWaterGrant";
    }
    return "Unknown";
}

inline const char* completionReceiptStageName(CompletionReceiptStage stage)
{
    switch(stage){
        case CompletionReceiptStage::None: return "None";
        case CompletionReceiptStage::Planned: return "Planned";
        case CompletionReceiptStage::PaymentTick: return "PaymentTick";
        case CompletionReceiptStage::InProgress: return "InProgress";
        case CompletionReceiptStage::FinalTick: return "FinalTick";
        case CompletionReceiptStage::SessionMinute: return "SessionMinute";
        case CompletionReceiptStage::SessionEnd: return "SessionEnd";
        case CompletionReceiptStage::CareContact: return "CareContact";
    }
    return "Unknown";
}

inline const char* completionReceiptReasonName(CompletionReceiptReason reason)
{
    switch(reason){
        case CompletionReceiptReason::None: return "None";
        case CompletionReceiptReason::Rested: return "Rested";
        case CompletionReceiptReason::Budget: return "Budget";
        case CompletionReceiptReason::UrgentNeed: return "UrgentNeed";
        case CompletionReceiptReason::Replan: return "Replan";
        case CompletionReceiptReason::PlanFailure: return "PlanFailure";
        case CompletionReceiptReason::CriticalSurvivalPreemption: return "CriticalSurvivalPreemption";
        case CompletionReceiptReason::PredatorEscape: return "PredatorEscape";
        case CompletionReceiptReason::DependentCarePreemption: return "DependentCarePreemption";
        case CompletionReceiptReason::DependentDied: return "DependentDied";
        case CompletionReceiptReason::SupersededByCompetingCare: return "SupersededByCompetingCare";
        case CompletionReceiptReason::CaregiverIneligible: return "CaregiverIneligible";
        case CompletionReceiptReason::ParentingRejected: return "ParentingRejected";
        case CompletionReceiptReason::Expired: return "Expired";
        case CompletionReceiptReason::RuntimeActivityCleared: return "RuntimeActivityCleared";
        case CompletionReceiptReason::Death: return "Death";
        case CompletionReceiptReason::AtSourceWater: return "AtSourceWater";
    }
    return "Unknown";
}

inline const char* completionReceiptTargetKindName(CompletionReceiptTargetKind kind)
{
    switch(kind){
        case CompletionReceiptTargetKind::None: return "None";
        case CompletionReceiptTargetKind::SmartObject: return "SmartObject";
        case CompletionReceiptTargetKind::GroundTile: return "GroundTile";
        case CompletionReceiptTargetKind::NaturalWaterAccess: return "NaturalWaterAccess";
        case CompletionReceiptTargetKind::SettlementFacility: return "SettlementFacility";
        case CompletionReceiptTargetKind::DependentChild: return "DependentChild";
    }
    return "Unknown";
}

inline CompletionReceiptKind completionReceiptKindForGoal(Goal goal)
{
    switch(goal){
        case Goal::Eat: return CompletionReceiptKind::Eat;
        case Goal::Drink: return CompletionReceiptKind::Drink;
        case Goal::Sleep: return CompletionReceiptKind::Sleep;
        default: return CompletionReceiptKind::Eat;
    }
}

inline bool isCompletionReceiptGoal(Goal goal)
{
    return goal==Goal::Eat || goal==Goal::Drink || goal==Goal::Sleep;
}

} // namespace lifelens
