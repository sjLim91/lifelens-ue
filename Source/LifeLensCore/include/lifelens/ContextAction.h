#pragma once

#include <algorithm>
#include <cstdint>
#include <cmath>

#include "CivilizationDecision.h"
#include "CivilizationSpatial.h"
#include "Parenting.h"
#include "SocialUtility.h"
#include "AutonomousGoalActionLink.h"
#include "ResidentGatherGoal.h"
#include "ResidentCognitiveActionLink.h"

namespace lifelens {

enum class ContextActionKind {
    None,
    Social,
    Civilization,
    Parenting,
    KnowledgeTeaching,
    // C6-C: long-range resident-to-resident trade. Appended to preserve
    // persisted enum ordinals used by the current snapshot codec.
    Trade
};

struct PendingContextAction {
    std::uint64_t token=0;
    ContextActionKind kind=ContextActionKind::None;
    int issuedMinute=-1;

    SocialUtilityDecision social{};
    // Optional Core-only link from a verified autonomous relationship goal
    // to this same pending social token; clear() drops both atomically.
    AutonomousGoalActionLink autonomousGoal{};
    ResidentGatherGoalLink gatherGoal{};
    // Core-verified optional provenance for an issued civilization action.
    ResidentCognitiveActionLink cognitiveGoal{};
    CivilizationUtilityDecision civilization{};
    CharacterId parentingTarget=0;
    ParentingAction parentingAction=ParentingAction::Comfort;
    ParentingContext parentingContext{};

    CharacterId knowledgeTeachingTarget=0;
    TechniqueId knowledgeTeachingTechnique=TechniqueId::None;
    double knowledgeTeachingScore=0.0;

    // Trade intentionally reuses social.target as the resident counterpart.
    // This keeps the pending-context binary layout unchanged while making the
    // target relationship explicit in runtime semantics.
    bool hasSpatialTarget=false;
    GridPos targetPos{};
    SanitationSiteId sanitationSiteId=0;

    bool active() const { return token!=0 && kind!=ContextActionKind::None; }
    void clear() { *this=PendingContextAction{}; }
};

struct TradeContextPayload {
    CharacterId partner=0;
    double utility=0.0;
    std::uint64_t originSettlement=0;
    std::uint64_t destinationSettlement=0;
    GridPos originPos{};
    bool returning=false;
};


struct TradeJourneyState {
    bool active=false;
    CharacterId partner=0;
    double utility=0.0;
    std::uint64_t originSettlement=0;
    std::uint64_t destinationSettlement=0;
    GridPos originPos{};
    MaterialKind firstGives=MaterialKind::Unknown;
    MaterialKind secondGives=MaterialKind::Unknown;
    int quantityEach=0;
    int legStartedMinute=-1;
    bool returning=false;
    bool exchanged=false;

    void clear(){ *this=TradeJourneyState{}; }
};

inline bool validTradeJourneyMaterial(MaterialKind material)
{
    switch(material){
        case MaterialKind::Stone:
        case MaterialKind::Flint:
        case MaterialKind::Wood:
        case MaterialKind::Fiber:
        case MaterialKind::Clay:
        case MaterialKind::Water:
        case MaterialKind::PlantFood:
        case MaterialKind::Bone:
        case MaterialKind::Hide:
        case MaterialKind::CopperOre:
        case MaterialKind::TinOre:
        case MaterialKind::IronOre:
        case MaterialKind::Charcoal:
        case MaterialKind::CopperMetal:
        case MaterialKind::TinMetal:
        case MaterialKind::Bronze:
            return true;
        case MaterialKind::Unknown:
        default:
            return false;
    }
}

inline bool validTradeJourneyState(const TradeJourneyState& journey)
{
    if(!journey.active) return true;
    return journey.partner!=0
        && std::isfinite(journey.utility)
        && journey.utility>=0.0
        && journey.utility<=1.0
        && journey.originSettlement!=0
        && journey.destinationSettlement!=0
        && journey.originSettlement!=journey.destinationSettlement
        && validTradeJourneyMaterial(journey.firstGives)
        && validTradeJourneyMaterial(journey.secondGives)
        && journey.firstGives!=journey.secondGives
        && journey.quantityEach>0
        && journey.legStartedMinute>=0
        && (!journey.exchanged || journey.returning);
}

inline SocietyExchangePlan tradeJourneyExchangePlan(
    CharacterId traveler,
    const TradeJourneyState& journey)
{
    SocietyExchangePlan plan;
    if(!journey.active || traveler==0) return plan;
    plan.first=traveler;
    plan.second=journey.partner;
    plan.firstGives=journey.firstGives;
    plan.secondGives=journey.secondGives;
    plan.quantityEach=journey.quantityEach;
    plan.score=journey.utility;
    return plan;
}

// PendingContextAction predates inter-settlement trade and its binary layout is
// already part of the save contract. Trade therefore uses the otherwise-idle
// Social/Civilization payload slots as a tagged union instead of silently
// breaking every existing snapshot. These helpers are the only place that
// knows the compatibility packing.
inline TradeContextPayload tradeContextPayload(
    const PendingContextAction& action)
{
    TradeContextPayload payload;
    if(action.kind!=ContextActionKind::Trade) return payload;
    payload.partner=action.social.target;
    payload.utility=action.social.utility;
    payload.originSettlement=
        static_cast<std::uint64_t>(action.civilization.facility);
    payload.destinationSettlement=
        static_cast<std::uint64_t>(action.civilization.storage);
    payload.originPos=action.civilization.facilityTargetPos;
    payload.returning=action.civilization.quantity==1;
    return payload;
}

inline void setTradeContextPayload(
    PendingContextAction& action,
    const TradeContextPayload& payload)
{
    action.kind=ContextActionKind::Trade;
    action.social.target=payload.partner;
    action.social.utility=payload.utility;
    action.civilization.facility=
        static_cast<FacilityId>(payload.originSettlement);
    action.civilization.storage=
        static_cast<StorageId>(payload.destinationSettlement);
    action.civilization.hasFacilityTarget=true;
    action.civilization.facilityTargetPos=payload.originPos;
    action.civilization.quantity=payload.returning ? 1 : 0;
}

struct PendingContextActionObservation {
    CharacterId actor=0;
    bool active=false;
    std::uint64_t token=0;
    ContextActionKind kind=ContextActionKind::None;
    int issuedMinute=-1;
    int durationTicks=0;
    ResidentGatherGoalLink gatherGoal{};

    SocialIntent socialIntent=SocialIntent::None;
    CharacterId targetResident=0;

    CivilizationIntent civilizationIntent=CivilizationIntent::None;
    MaterialKind material=MaterialKind::Unknown;
    ItemKind item=ItemKind::RawMaterial;
    TechniqueId technique=TechniqueId::None;
    int quantity=0;
    ResourceNodeId resourceNode=0;
    StorageId storage=0;
    FacilityBuildAction facilityAction=FacilityBuildAction::None;
    FacilityId facility=0;
    FacilityKind facilityKind=FacilityKind::PrimitiveStorage;

    ParentingAction parentingAction=ParentingAction::Comfort;

    bool hasSpatialTarget=false;
    GridPos targetPos{};
    SanitationSiteId sanitationSiteId=0;
};

inline constexpr std::uint64_t InitialContextActionToken=1;

inline std::uint64_t consumeContextActionToken(std::uint64_t& nextToken)
{
    if(nextToken==0) nextToken=InitialContextActionToken;
    const std::uint64_t token=nextToken++;
    if(nextToken==0) nextToken=InitialContextActionToken;
    return token;
}

inline int contextActionTimeoutMinutes(ContextActionKind kind)
{
    switch(kind){
        case ContextActionKind::Social: return 45;
        case ContextActionKind::Parenting: return 45;
        // Teaching is scheduled only when residents are already within a
        // bounded local opportunity. A three-hour ceiling covers local pathing
        // without allowing education travel to monopolize multi-day budgets.
        case ContextActionKind::KnowledgeTeaching: return 3*60;
        case ContextActionKind::Trade: return 3*24*60;
        case ContextActionKind::Civilization: return 120;
        case ContextActionKind::None:
        default: return 0;
    }
}

inline int contextActionDurationTicks(const PendingContextAction& action)
{
    switch(action.kind){
        case ContextActionKind::Social:
            return action.social.intent==SocialIntent::Avoid ? 1 : 3;
        case ContextActionKind::KnowledgeTeaching:
            return 6;
        case ContextActionKind::Trade:
            return 5;
        case ContextActionKind::Parenting:
            switch(action.parentingAction){
                case ParentingAction::Feed: return 3;
                case ParentingAction::PutToSleep: return 4;
                case ParentingAction::Bathe: return 5;
                case ParentingAction::ToiletAssist: return 4;
                case ParentingAction::Hold: return 3;
                case ParentingAction::Play: return 5;
                case ParentingAction::Educate: return 6;
                case ParentingAction::Discipline: return 3;
                case ParentingAction::Comfort: return 4;
                case ParentingAction::HealthCare: return 6;
            }
            return 3;
        case ContextActionKind::Civilization:
            if(action.civilization.intent==CivilizationIntent::Craft
               && action.civilization.facilityAction!=FacilityBuildAction::None){
                switch(action.civilization.facilityAction){
                    case FacilityBuildAction::Plan: return 4;
                    case FacilityBuildAction::DeliverMaterial: return 4;
                    case FacilityBuildAction::Work: return 8;
                    case FacilityBuildAction::Repair: return 7;
                    case FacilityBuildAction::Improve: return 10;
                    case FacilityBuildAction::Fuel: return 4;
                    case FacilityBuildAction::Ignite: return 6;
                    case FacilityBuildAction::CollectCharcoal: return 4;
                    case FacilityBuildAction::LoadSmeltCharge: return 5;
                    case FacilityBuildAction::CollectMetal: return 4;
                    case FacilityBuildAction::Plant: return 7;
                    case FacilityBuildAction::Water: return 5;
                    case FacilityBuildAction::Tend: return 8;
                    case FacilityBuildAction::Harvest: return 7;
                    case FacilityBuildAction::None:
                    default: return 1;
                }
            }
            switch(action.civilization.intent){
                case CivilizationIntent::Explore: return 6;
                case CivilizationIntent::Gather: return 5;
                case CivilizationIntent::Hunt: return 20;
                case CivilizationIntent::Store: return 3;
                case CivilizationIntent::Retrieve: return 3;
                case CivilizationIntent::Experiment:
                    if(action.civilization.experiment==ExperimentKind::ComposeMaterials)
                        return std::clamp(action.civilization.quantity,7,90);
                    return 7;
                case CivilizationIntent::Craft: return 8;
                case CivilizationIntent::None:
                default: return 1;
            }
        case ContextActionKind::None:
        default:
            return 1;
    }
}

inline bool contextActionExpired(const PendingContextAction& action,int currentMinute)
{
    if(!action.active()) return false;
    // A replacement token does not restart the resident's original goal
    // deadline. Apply this at observation, navigation and execution alike.
    if(action.gatherGoal.active()
       &&currentMinute>=action.gatherGoal.expiresMinute) return true;
    const int timeout=
        action.kind==ContextActionKind::Civilization
            && action.civilization.intent==CivilizationIntent::Explore
            ? 3*24*60
            : contextActionTimeoutMinutes(action.kind);
    return timeout>0 && currentMinute-action.issuedMinute>=timeout;
}

// A GridPos coordinate is any valid int, so a resolved position and its action
// target can sit on opposite i32 extremes. The int subtraction (and
// std::abs(INT_MIN)) then overflows, and a wrapped negative axis distance would
// report a target two billion cells away as already reached. Measure in 64 bits
// so the committed token's proximity gate keeps its exact meaning.
inline std::int64_t contextActionAxisDistance(int a,int b)
{
    const std::int64_t delta=static_cast<std::int64_t>(a)-b;
    return delta<0 ? -delta : delta;
}

inline bool contextActionNearTarget(GridPos resolved,GridPos target,int maxGridDelta=1)
{
    const std::int64_t bounded=std::max(0,maxGridDelta);
    return contextActionAxisDistance(resolved.x,target.x)<=bounded
        && contextActionAxisDistance(resolved.y,target.y)<=bounded;
}

// A hunt token owns only the approach endpoint actually recorded on it:
// never a newer unrelated route, an independent physical plan or a route
// with a different arrival radius. Native invalid-prey retirement and
// completeContextAction share this ownership contract.
template<typename RuntimeState>
inline bool huntApproachOwnedByToken(const World& world,const RuntimeState& runtime)
{
    const auto& pending=runtime.pendingContext;
    if(pending.kind!=ContextActionKind::Civilization
       ||pending.civilization.intent!=CivilizationIntent::Hunt
       ||!pending.hasSpatialTarget ||!runtime.navigationHasTarget
       ||!sameGridPos(runtime.navigationTarget,pending.targetPos)
       ||!runtime.plan.empty() ||runtime.dependentEscort.active()
       ||runtime.gatherProspect.active() ||runtime.tradeJourney.active)
        return false;
    // An obstructed diagonal uses radius zero, unlike an ordinary adjacent
    // hunt. A different radius can belong to another action.
    const bool blockedCorner=contextActionNearTarget(runtime.pos,pending.targetPos,1)
        &&!subsistenceHuntContact(world,runtime.pos,pending.targetPos);
    return runtime.navigationArrivalRadius==(blockedCorner?0:1);
}

inline bool resolveCivilizationContextTarget(
    const World& world,
    const Character& actor,
    const CivilizationUtilityDecision& decision,
    GridPos authoritativePosition,
    GridPos& outTarget,
    SanitationSiteId& outSanitationSiteId,
    const SettlementPopulation* population=nullptr)
{
    outTarget={};
    outSanitationSiteId=0;

    switch(decision.intent){
        case CivilizationIntent::Explore: {
            const bool criticalExplore=
                (decision.material==MaterialKind::PlantFood
                 && actor.needs.hunger>=CriticalSurvivalPreemptThreshold)
                || (decision.material==MaterialKind::Water
                    && actor.needs.thirst>=CriticalSurvivalPreemptThreshold);
            const MigrationPressureObservation migration=
                observeMigrationPressure(
                    world,actor,authoritativePosition,population);
            const bool migrationExplore=
                migrationPressureWarrantsLongRangeExploration(
                    migration,decision.material);
            const ResourceExplorationOpportunity opportunity=
                (criticalExplore || migrationExplore)
                    ? chooseCriticalResourceExplorationOpportunity(
                        world,actor.id,decision.material,authoritativePosition)
                    : chooseResourceExplorationOpportunity(
                        world,actor.id,decision.material,authoritativePosition);
            if(!opportunity.available) return false;
            outTarget=opportunity.target;
            return true;
        }
        case CivilizationIntent::Hunt: {
            const auto* animal=findSubsistenceAnimal(world,decision.resourceNode);
            if(!animal ||!residentCanHuntSpecies(actor,animal->species)
               ||!subsistenceHuntSafe(world,animal->position)) return false;
            outTarget=animal->position;
            return true;
        }
        case CivilizationIntent::Gather:
            return resolveCivilizationResourceAccessGridPosition(
                world,decision.resourceNode,outTarget);
        case CivilizationIntent::Store:
        case CivilizationIntent::Retrieve:
            return resolveCivilizationStorageGridPosition(world,decision.storage,outTarget);
        case CivilizationIntent::Experiment:
            if(decision.experiment==ExperimentKind::DesignateSanitationArea){
                const PrimitiveSanitationOpportunity opportunity=evaluatePrimitiveSanitationOpportunity(
                    world.seed,actor,world.environmentalResidues,world.minute,
                    authoritativePosition);
                if(!opportunity.siteAvailable) return false;
                outTarget=opportunity.suggestedSite;
                return true;
            }
            if(decision.experiment==ExperimentKind::DigSanitationPit){
                const DugSanitationPitOpportunity opportunity=evaluateDugSanitationPitOpportunity(
                    actor,world.environmentalResidues,world.primitiveSanitationSites);
                if(!opportunity.candidateAvailable) return false;
                outTarget=opportunity.pos;
                outSanitationSiteId=opportunity.siteId;
                return true;
            }
            if(decision.experiment==ExperimentKind::SmeltCopperOre){
                const ConstructedFacility* furnace=primitiveFurnaceProject(world);
                if(furnace==nullptr || furnace->state!=FacilityState::Operational || !furnace->active) return false;
                outTarget=furnace->pos;
                return true;
            }
            return false;
        case CivilizationIntent::Craft:
            if(decision.facilityAction==FacilityBuildAction::Improve){
                if(!matchesBuildingImprovement(world,actor,decision,authoritativePosition,population)) return false;
                outTarget=decision.facilityTargetPos;
                return true;
            }
            if(decision.facilityKind==FacilityKind::WorkSurface
               && decision.facilityAction==FacilityBuildAction::None
               && decision.facility!=0
               && decision.hasFacilityTarget){
                for(const auto& facility:world.facilities){
                    if(facility.id!=decision.facility
                       || facility.kind!=FacilityKind::WorkSurface
                       || !facilityOperationalAndActive(facility)) continue;
                    if(facility.pos.x!=decision.facilityTargetPos.x
                       || facility.pos.y!=decision.facilityTargetPos.y) return false;
                    outTarget=facility.pos;
                    return true;
                }
                return false;
            }
            if(isSettlementFoundationFacility(decision.facilityKind)
               && decision.facilityAction!=FacilityBuildAction::None){
                if(!decision.hasFacilityTarget) return false;
                if(decision.facilityAction==FacilityBuildAction::Plan){
                    const SettlementFacilitySiteOpportunity opportunity=
                        chooseSettlementFacilitySite(
                            world,actor.id,decision.facilityKind,
                            authoritativePosition,population);
                    if(!opportunity.available
                       || opportunity.pos.x!=decision.facilityTargetPos.x
                       || opportunity.pos.y!=decision.facilityTargetPos.y) return false;
                    outTarget=decision.facilityTargetPos;
                    return true;
                }
                for(const auto& facility:world.facilities){
                    if(facility.id!=decision.facility
                       || facility.kind!=decision.facilityKind
                       || !isSettlementFoundationFacility(facility.kind)) continue;
                    if(facility.pos.x!=decision.facilityTargetPos.x
                       || facility.pos.y!=decision.facilityTargetPos.y) return false;

                    if(decision.facilityAction==FacilityBuildAction::Repair){
                        if(!settlementFacilityNeedsMaintenance(facility)) return false;
                        outTarget=facility.pos;
                        return true;
                    }

                    if(facility.state==FacilityState::Operational
                       || facility.state==FacilityState::Ruined) return false;
                    if(decision.facilityAction!=FacilityBuildAction::DeliverMaterial
                       && decision.facilityAction!=FacilityBuildAction::Work) return false;
                    outTarget=facility.pos;
                    return true;
                }
                return false;
            }
            if(decision.technique==TechniqueId::Cultivation
               && decision.facilityKind==FacilityKind::CultivatedPlot){
                if(!decision.hasFacilityTarget) return false;
                if(decision.facilityAction==FacilityBuildAction::Plan){
                    const CultivatedPlotSiteOpportunity opportunity=
                        chooseCultivatedPlotSite(
                            world,actor.id,authoritativePosition);
                    if(!opportunity.available
                       || opportunity.pos.x!=decision.facilityTargetPos.x
                       || opportunity.pos.y!=decision.facilityTargetPos.y) return false;
                    outTarget=decision.facilityTargetPos;
                    return true;
                }

                for(const auto& facility:world.facilities){
                    if(facility.id!=decision.facility
                       || facility.kind!=FacilityKind::CultivatedPlot
                       || facility.state==FacilityState::Ruined) continue;
                    if(facility.pos.x!=decision.facilityTargetPos.x
                       || facility.pos.y!=decision.facilityTargetPos.y) return false;

                    const bool operational=
                        facilityOperationalAndActive(facility);
                    if((decision.facilityAction==FacilityBuildAction::DeliverMaterial
                        || decision.facilityAction==FacilityBuildAction::Work)
                       && operational) return false;

                    if(decision.facilityAction==FacilityBuildAction::Plant){
                        if(!operational || facility.cropPlanted) return false;
                    }else if(decision.facilityAction==FacilityBuildAction::Water
                             || decision.facilityAction==FacilityBuildAction::Tend){
                        if(!operational || !facility.cropPlanted
                           || facility.cropHarvestUnits>0) return false;
                    }else if(decision.facilityAction==FacilityBuildAction::Harvest){
                        if(!operational || !facility.cropPlanted
                           || facility.cropHarvestUnits<=0
                           || facility.cropGrowth01<1.0) return false;
                    }else if(decision.facilityAction!=FacilityBuildAction::DeliverMaterial
                             && decision.facilityAction!=FacilityBuildAction::Work){
                        return false;
                    }

                    outTarget=facility.pos;
                    return true;
                }
                return false;
            }
            if(decision.technique==TechniqueId::PrimitiveStorage){
                if(!decision.hasFacilityTarget) return false;
                if(decision.facilityAction==FacilityBuildAction::Plan){
                    const PrimitiveStorageSiteOpportunity opportunity=
                        choosePrimitiveStorageSite(
                            world,actor.id,authoritativePosition);
                    if(!opportunity.available
                       || opportunity.pos.x!=decision.facilityTargetPos.x
                       || opportunity.pos.y!=decision.facilityTargetPos.y) return false;
                    outTarget=decision.facilityTargetPos;
                    return true;
                }
                for(const auto& facility:world.facilities){
                    if(facility.id!=decision.facility
                       || facility.kind!=FacilityKind::PrimitiveStorage
                       || facility.state==FacilityState::Operational
                       || facility.state==FacilityState::Ruined) continue;
                    if(facility.pos.x!=decision.facilityTargetPos.x
                       || facility.pos.y!=decision.facilityTargetPos.y) return false;
                    outTarget=facility.pos;
                    return true;
                }
                return false;
            }
            if(decision.technique==TechniqueId::FireMaking
               && decision.facilityKind==FacilityKind::FirePit){
                if(!decision.hasFacilityTarget) return false;
                if(decision.facilityAction==FacilityBuildAction::Plan){
                    const PrimitiveFirePitSiteOpportunity opportunity=
                        choosePrimitiveFirePitSite(
                            world,actor.id,authoritativePosition);
                    if(!opportunity.available
                       || opportunity.pos.x!=decision.facilityTargetPos.x
                       || opportunity.pos.y!=decision.facilityTargetPos.y) return false;
                    outTarget=decision.facilityTargetPos;
                    return true;
                }
                for(const auto& facility:world.facilities){
                    if(facility.id!=decision.facility
                       || facility.kind!=FacilityKind::FirePit
                       || facility.state==FacilityState::Ruined) continue;
                    if(facility.pos.x!=decision.facilityTargetPos.x
                       || facility.pos.y!=decision.facilityTargetPos.y) return false;
                    const bool operational=facility.state==FacilityState::Operational && facility.active;
                    if((decision.facilityAction==FacilityBuildAction::DeliverMaterial
                        || decision.facilityAction==FacilityBuildAction::Work) && operational) return false;
                    if((decision.facilityAction==FacilityBuildAction::Fuel
                        || decision.facilityAction==FacilityBuildAction::Ignite
                        || decision.facilityAction==FacilityBuildAction::CollectCharcoal) && !operational) return false;
                    outTarget=facility.pos;
                    return true;
                }
                return false;
            }
            if(decision.facilityKind==FacilityKind::Furnace
               && (decision.technique==TechniqueId::FireMaking
                   || decision.technique==TechniqueId::CopperSmelting)){
                if(!decision.hasFacilityTarget) return false;
                if(decision.facilityAction==FacilityBuildAction::Plan){
                    const PrimitiveFurnaceSiteOpportunity opportunity=
                        choosePrimitiveFurnaceSite(
                            world,actor.id,authoritativePosition);
                    if(!opportunity.available
                       || opportunity.pos.x!=decision.facilityTargetPos.x
                       || opportunity.pos.y!=decision.facilityTargetPos.y) return false;
                    outTarget=decision.facilityTargetPos;
                    return true;
                }
                for(const auto& facility:world.facilities){
                    if(facility.id!=decision.facility
                       || facility.kind!=FacilityKind::Furnace
                       || facility.state==FacilityState::Ruined) continue;
                    if(facility.pos.x!=decision.facilityTargetPos.x
                       || facility.pos.y!=decision.facilityTargetPos.y) return false;
                    const bool operational=facility.state==FacilityState::Operational && facility.active;
                    if((decision.facilityAction==FacilityBuildAction::DeliverMaterial
                        || decision.facilityAction==FacilityBuildAction::Work) && operational) return false;
                    if((decision.facilityAction==FacilityBuildAction::LoadSmeltCharge
                        || decision.facilityAction==FacilityBuildAction::Ignite
                        || decision.facilityAction==FacilityBuildAction::CollectMetal) && !operational) return false;
                    outTarget=facility.pos;
                    return true;
                }
                return false;
            }
            if(decision.technique==TechniqueId::DesignatedSanitationArea){
                const PrimitiveSanitationOpportunity opportunity=evaluateDesignatedSanitationSiteCreationOpportunity(
                    world.seed,actor,world.environmentalResidues,world.minute,
                    authoritativePosition);
                if(!opportunity.siteAvailable) return false;
                outTarget=opportunity.suggestedSite;
                return true;
            }
            if(decision.technique==TechniqueId::DugSanitationPit){
                // Match craft availability and settlement-local execution.
                const PrimitiveSanitationSite* site=activePrimitiveSanitationSiteNear(
                    world.primitiveSanitationSites,authoritativePosition,
                    SettlementServiceRadiusGrid);
                if(site==nullptr || site->kind!=PrimitiveSanitationSiteKind::DesignatedArea)
                    return false;
                outTarget=site->pos;
                outSanitationSiteId=site->id;
                return true;
            }
            return false;
        case CivilizationIntent::None:
        default:
            return false;
    }
}

inline bool civilizationContextRequiresSpatialTarget(const CivilizationUtilityDecision& decision)
{
    if(decision.intent==CivilizationIntent::Explore
       || decision.intent==CivilizationIntent::Hunt
       || decision.intent==CivilizationIntent::Gather
       || decision.intent==CivilizationIntent::Store
       || decision.intent==CivilizationIntent::Retrieve) return true;
    if(decision.intent==CivilizationIntent::Experiment){
        return decision.experiment==ExperimentKind::DesignateSanitationArea
            || decision.experiment==ExperimentKind::DigSanitationPit
            || decision.experiment==ExperimentKind::SmeltCopperOre;
    }
    if(decision.intent==CivilizationIntent::Craft){
        return decision.facilityAction==FacilityBuildAction::Improve
            || (decision.facilityKind==FacilityKind::WorkSurface
                && decision.facilityAction==FacilityBuildAction::None
                && decision.facility!=0
                && decision.hasFacilityTarget)
            || (isSettlementFoundationFacility(decision.facilityKind)
                && decision.facilityAction!=FacilityBuildAction::None)
            || decision.technique==TechniqueId::DesignatedSanitationArea
            || decision.technique==TechniqueId::DugSanitationPit
            || decision.technique==TechniqueId::PrimitiveStorage
            || (decision.technique==TechniqueId::Cultivation
                && decision.facilityKind==FacilityKind::CultivatedPlot
                && decision.facilityAction!=FacilityBuildAction::None)
            || (decision.technique==TechniqueId::FireMaking
                && decision.facilityKind==FacilityKind::FirePit
                && decision.facilityAction!=FacilityBuildAction::None)
            || (decision.facilityKind==FacilityKind::Furnace
                && (decision.technique==TechniqueId::FireMaking
                    || decision.technique==TechniqueId::CopperSmelting)
                && decision.facilityAction!=FacilityBuildAction::None);
    }
    return false;
}

inline PendingContextActionObservation observePendingContextAction(
    CharacterId actor,
    const PendingContextAction& pending)
{
    PendingContextActionObservation result;
    result.actor=actor;
    if(!pending.active()) return result;

    result.active=true;
    result.token=pending.token;
    result.kind=pending.kind;
    result.issuedMinute=pending.issuedMinute;
    result.durationTicks=contextActionDurationTicks(pending);
    result.gatherGoal=pending.gatherGoal;
    result.hasSpatialTarget=pending.hasSpatialTarget;
    result.targetPos=pending.targetPos;
    result.sanitationSiteId=pending.sanitationSiteId;

    switch(pending.kind){
        case ContextActionKind::Social:
            result.socialIntent=pending.social.intent;
            result.targetResident=pending.social.target;
            break;
        case ContextActionKind::Civilization:
            result.civilizationIntent=pending.civilization.intent;
            result.material=pending.civilization.material;
            result.item=pending.civilization.item;
            result.technique=pending.civilization.technique;
            result.quantity=pending.civilization.quantity;
            result.resourceNode=pending.civilization.resourceNode;
            result.storage=pending.civilization.storage;
            result.facilityAction=pending.civilization.facilityAction;
            result.facility=pending.civilization.facility;
            result.facilityKind=pending.civilization.facilityKind;
            break;
        case ContextActionKind::Parenting:
            result.parentingAction=pending.parentingAction;
            result.targetResident=pending.parentingTarget;
            break;
        case ContextActionKind::KnowledgeTeaching:
            result.targetResident=pending.knowledgeTeachingTarget;
            result.technique=pending.knowledgeTeachingTechnique;
            break;
        case ContextActionKind::Trade: {
            const TradeContextPayload trade=
                tradeContextPayload(pending);
            result.targetResident=
                trade.returning ? 0 : trade.partner;
            break;
        }
        case ContextActionKind::None:
        default:
            break;
    }
    return result;
}

} // namespace lifelens

