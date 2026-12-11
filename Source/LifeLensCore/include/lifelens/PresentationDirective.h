#pragma once

#include <cstdint>
#include <optional>

#include "ContextAction.h"
#include "Planner.h"
#include "SmartObject.h"
#include "SleepEnvironment.h"

namespace lifelens {

enum class PresentationActionKind {
    None,
    Physical,
    Social,
    Civilization,
    Parenting,
    KnowledgeTeaching,
    Trade
};

enum class PresentationActionPhase {
    Idle,
    Moving,
    Interacting
};

struct ResidentPresentationObservation {
    CharacterId residentId=0;
    bool active=false;
    PresentationActionKind kind=PresentationActionKind::None;
    PresentationActionPhase phase=PresentationActionPhase::Idle;

    Goal physicalGoal=Goal::Idle;
    SocialIntent socialIntent=SocialIntent::None;
    CivilizationIntent civilizationIntent=CivilizationIntent::None;
    // Present only for the live, authoritative pending experiment token.
    std::optional<ExperimentKind> civilizationExperiment;
    MaterialKind civilizationMaterial=MaterialKind::Unknown;
    ItemKind civilizationItem=ItemKind::RawMaterial;
    TechniqueId civilizationTechnique=TechniqueId::None;
    int civilizationQuantity=0;
    double gatherHungerAtSelection=-1.0;
    ResourceNodeId civilizationResourceNode=0;
    StorageId civilizationStorage=0;
    FacilityBuildAction facilityAction=FacilityBuildAction::None;
    FacilityId facilityId=0;
    FacilityKind facilityKind=FacilityKind::PrimitiveStorage;
    ParentingAction parentingAction=ParentingAction::Comfort;
    bool dependentEscortReturning=false;
    TechniqueId knowledgeTeachingTechnique=TechniqueId::None;
    int issuedMinute=-1;

    CharacterId targetResidentId=0;
    bool hasTargetGrid=false;
    GridPos targetGrid{};

    bool hasObjectTarget=false;
    ObjectId objectId=0;
    ObjectKind objectKind=ObjectKind::Chair;

    SleepContext sleepContext=SleepContext::None;
    bool emergencyFallback=false;
    bool directNaturalWaterSource=false;
    bool designatedSanitationSite=false;
    SanitationSiteId sanitationSiteId=0;

    std::uint64_t contextActionToken=0;
    int durationTicks=0;
};

} // namespace lifelens

