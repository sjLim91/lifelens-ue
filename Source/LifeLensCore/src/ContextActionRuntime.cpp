#include "lifelens/ResidentCognitiveActionLinkSnapshotCodec.h"
#include "lifelens/Simulation.h"
#include "lifelens/ResidentResourceClaim.h"
#include "lifelens/EmotionRuntime.h"
#include "lifelens/AutonomousSocialOutcomeLearning.h"
#include "lifelens/ResidentCivilizationOutcomeLearning.h"
#include "lifelens/ResidentInjuryProvisionCare.h"
#include "lifelens/ResidentPredatorResponse.h"
#include "lifelens/ToolEffectiveness.h"
#include "lifelens/SocietyEconomy.h"

#include <algorithm>
#include <iomanip>
#include <sstream>

namespace lifelens {
namespace {

Character* findContextCharacter(World& world,CharacterId id)
{
    for(auto& character:world.characters) if(character.id==id) return &character;
    return nullptr;
}

const char* contextParentingActionName(ParentingAction action)
{
    switch(action){
        case ParentingAction::Feed: return "Feed";
        case ParentingAction::PutToSleep: return "PutToSleep";
        case ParentingAction::Bathe: return "Bathe";
        case ParentingAction::ToiletAssist: return "ToiletAssist";
        case ParentingAction::Hold: return "Hold";
        case ParentingAction::Play: return "Play";
        case ParentingAction::Educate: return "Educate";
        case ParentingAction::Discipline: return "Discipline";
        case ParentingAction::Comfort: return "Comfort";
        case ParentingAction::HealthCare: return "HealthCare";
    }
    return "Care";
}

bool sameGridPosition(GridPos a,GridPos b)
{
    return a.x==b.x && a.y==b.y;
}

bool sameDependentCareHousehold(
    const HouseholdBook& households,
    CharacterId caregiver,
    CharacterId child)
{
    const Household* caregiverHome=households.householdOf(caregiver);
    const Household* childHome=households.householdOf(child);
    return caregiverHome!=nullptr
        && childHome!=nullptr
        && caregiverHome->id==childHome->id;
}

bool closeDependentCareKin(
    const GenealogyBook& genealogy,
    CharacterId caregiver,
    CharacterId child)
{
    const KinshipType kinship=genealogy.relationBetween(caregiver,child);
    return kinship==KinshipType::Grandparent
        || kinship==KinshipType::Sibling
        || kinship==KinshipType::HalfSibling;
}

bool hasLivingBiologicalParent(
    const World& world,
    const Character& child)
{
    for(CharacterId parentId:child.parentIds){
        const Character* parent=findObservedCharacter(world,parentId);
        if(parent!=nullptr && parent->alive) return true;
    }
    return false;
}

bool validatePendingSanitationSite(const World& world,const PendingContextAction& pending)
{
    if(!pending.hasSpatialTarget || pending.sanitationSiteId==0) return false;
    const PrimitiveSanitationSite* site=findPrimitiveSanitationSite(
        world.primitiveSanitationSites,pending.sanitationSiteId);
    return site!=nullptr && site->active && sameGridPosition(site->pos,pending.targetPos);
}

bool canSettlePendingDesignatedAreaAt(const World& world,GridPos targetPos)
{
    // The planner's settlement-local service radius at the frozen
    // destination. An occupied nearby area invalidates an in-flight plan;
    // a distant settlement's site does not.
    return activePrimitiveSanitationSiteNear(
        world.primitiveSanitationSites,targetPos,SettlementServiceRadiusGrid)==nullptr
        && world.environmentalResidues.exposureAt(targetPos)
            < PrimitiveSanitationCleanSiteExposureLimit;
}

bool validatePendingDesignatedAreaTarget(
    const World& world,
    const Character& actor,
    const PendingContextAction& pending)
{
    // Only the already learned construction action uses the planner's
    // settlement service radius. An experiment, or a technique that is no
    // longer reproducible, keeps the original world-wide occupancy check so a
    // distant site cancels the pending action without fabricating an attempt.
    if(pending.civilization.intent==CivilizationIntent::Craft
       &&pending.civilization.technique==TechniqueId::DesignatedSanitationArea
       &&actor.civilization.knowledge.knowsAtLeast(
           TechniqueId::DesignatedSanitationArea,KnowledgeLevel::Reproducible))
        return pending.hasSpatialTarget
            && canSettlePendingDesignatedAreaAt(world,pending.targetPos);
    return pending.hasSpatialTarget
        && activePrimitiveSanitationSite(world.primitiveSanitationSites)==nullptr
        && world.environmentalResidues.exposureAt(pending.targetPos)
            < PrimitiveSanitationCleanSiteExposureLimit;
}

CivilizationExecutionResult establishPendingDesignatedSanitationArea(
    World& world,
    Character& actor,
    GridPos targetPos)
{
    CivilizationExecutionResult result;
    if(!actor.civilization.knowledge.knowsAtLeast(
        TechniqueId::DesignatedSanitationArea,KnowledgeLevel::Reproducible)) return result;
    if(!canSettlePendingDesignatedAreaAt(world,targetPos)) return result;

    PrimitiveSanitationSite site;
    site.id=nextPrimitiveSanitationSiteId(world.primitiveSanitationSites);
    site.kind=PrimitiveSanitationSiteKind::DesignatedArea;
    site.pos=targetPos;
    site.establishedBy=actor.id;
    site.establishedMinute=world.minute;
    site.active=true;
    site.useCount=0;
    world.primitiveSanitationSites.push_back(site);

    result.executed=true;
    result.success=true;
    result.sanitationSiteId=site.id;
    result.sanitationSitePos=site.pos;
    result.craft.success=true;
    result.craft.event.actor=actor.id;
    result.craft.event.type=CivilizationEventType::Crafted;
    result.craft.event.technique=TechniqueId::DesignatedSanitationArea;
    result.event=result.craft.event;
    actor.civilization.knowledge.recordSuccessfulUse(TechniqueId::DesignatedSanitationArea);
    actor.civilization.craftingSkill=clampCivilization01(
        actor.civilization.craftingSkill+0.004);
    return result;
}

} // namespace

PendingContextActionObservation Simulation::observePendingContextAction(CharacterId id) const
{
    const auto runtimeIt=runtime_.find(id);
    if(runtimeIt==runtime_.end()) return PendingContextActionObservation{};
    const Character* character=findObservedCharacter(world_,id);
    if(character==nullptr || !character->alive) return PendingContextActionObservation{};
    if(contextActionExpired(runtimeIt->second.pendingContext,world_.minute))
        return PendingContextActionObservation{};
    return lifelens::observePendingContextAction(id,runtimeIt->second.pendingContext);
}

bool Simulation::completeExternalContextAction(
    CharacterId id,
    std::uint64_t token,
    GridPos resolvedPosition)
{
    if(!world_.externalPhysicalExecution || token==0) return false;
    auto runtimeIt=runtime_.find(id);
    if(runtimeIt==runtime_.end()) return false;
    Character* actor=findContextCharacter(world_,id);
    if(actor==nullptr || !actor->alive) return false;
    const bool completed=completeContextAction(*actor,runtimeIt->second,token,resolvedPosition);
    reconcileCognitiveSteps();
    return completed;
}

Simulation::CaregiverRole Simulation::existingCaregiverRole(
    const World& world,const HouseholdBook& households,
    const GenealogyBook& genealogy,const Character& actor,
    const Character* child)
{
    // The same authorization is read from the live or incoming saved world.
    if(!actor.alive || child==nullptr || !child->alive) return CaregiverRole::Ineligible;
    if(isParentOf(actor,*child)) return CaregiverRole::BiologicalParent;
    if(!lifeStageProfile(actor.lifeStage).canParent) return CaregiverRole::Ineligible;
    const bool householdCaregiver=sameDependentCareHousehold(households,actor.id,child->id);
    const bool kinCaregiver=closeDependentCareKin(genealogy,actor.id,child->id);
    const bool orphanCommunityCaregiver=!hasLivingBiologicalParent(world,*child);
    const bool fallbackCaregiver=householdCaregiver || kinCaregiver || orphanCommunityCaregiver;
    return fallbackCaregiver ? CaregiverRole::ExistingFallback : CaregiverRole::Ineligible;
}

bool Simulation::completeContextAction(
    Character& actor,
    Runtime& runtime,
    std::uint64_t token,
    GridPos resolvedPosition)
{
    PendingContextAction& pending=runtime.pendingContext;
    if(!actor.alive || !pending.active() || pending.token!=token) return false;
    // Arbitration retires only the matching context route, never an independent
    // physical plan or a continuing transport obligation.
    const auto cancelOwnedContext=[this](Runtime& other,int requiredRadius=-1){
        const auto& action=other.pendingContext;
        if(action.hasSpatialTarget &&other.navigationHasTarget
           &&sameGridPos(other.navigationTarget,action.targetPos)
           &&(requiredRadius<0 ||other.navigationArrivalRadius==requiredRadius)
           &&other.plan.empty() &&!other.dependentEscort.active()
           &&!other.gatherProspect.active() &&!other.tradeJourney.active)
            clearNavigation(other);
        other.pendingContext.clear();
    };
    // A hunt token owns only the approach endpoint actually recorded on it:
    // never a newer unrelated route, an independent physical plan or a route
    // with a different arrival radius.
    const auto clearOwnedHuntApproach=[&]{
        if(pending.kind!=ContextActionKind::Civilization
           ||pending.civilization.intent!=CivilizationIntent::Hunt
           ||!pending.hasSpatialTarget ||!runtime.navigationHasTarget
           ||!sameGridPos(runtime.navigationTarget,pending.targetPos)
           ||!runtime.plan.empty() ||runtime.dependentEscort.active()
           ||runtime.gatherProspect.active() ||runtime.tradeJourney.active)
            return;
        // An obstructed diagonal uses radius zero, unlike an ordinary
        // adjacent hunt. A different radius can belong to another action.
        const bool blockedCorner=contextActionNearTarget(runtime.pos,pending.targetPos,1)
            &&!subsistenceHuntContact(world_,runtime.pos,pending.targetPos);
        if(runtime.navigationArrivalRadius==(blockedCorner?0:1))
            clearNavigation(runtime);
    };
    if(contextActionExpired(pending,world_.minute)){
        // Native, delegated-tick and explicit completion all retire the same
        // expired hunt. A moving animal does not own a newer unrelated route:
        // only the approach endpoint actually recorded on this token counts.
        clearOwnedHuntApproach();
        if(pending.gatherGoal.active()){
            const auto* node=findCivilizationResourceNodeSpatial(
                world_,pending.civilization.resourceNode);
            reportGatherGoalResult(actor,pending,
                actor.civilization.inventory.count(ItemKind::RawMaterial,pending.civilization.material),
                node ? node->quantity : 0,"expired");
        }
        finishCognitiveStep(actor.id,token,CognitiveStepResult::Expired,"action-expired");
        if(pending.kind==ContextActionKind::KnowledgeTeaching
           &&pending.knowledgeTeachingTechnique!=TechniqueId::None)
            cancelOwnedContext(runtime,1);
        else if(pending.kind==ContextActionKind::Civilization
                &&pending.civilization.intent==CivilizationIntent::Retrieve)
            // Only the original radius-one storage approach is owned by
            // the expired retrieval, never another physical plan.
            cancelOwnedContext(runtime,1);
        else if(pending.kind==ContextActionKind::Civilization
                &&pending.civilization.intent==CivilizationIntent::Gather
                &&pending.gatherGoal.active())
            // The original linked goal owns only its radius-one resource
            // approach, not a separate physical commitment.
            cancelOwnedContext(runtime,1);
        else if(pending.kind==ContextActionKind::Parenting
                &&pending.parentingAction==ParentingAction::Feed){
            // An old approach can target the child's previous OR current
            // cell. Do not retire a separate route or the actor's own plan.
            if(completionReceiptObservationEnabled_){
                CompletionReceipt receipt;
                receipt.minute=world_.minute;
                receipt.kind=CompletionReceiptKind::Feed;
                receipt.outcome=CompletionReceiptOutcome::Expired;
                receipt.stage=CompletionReceiptStage::CareContact;
                receipt.reason=CompletionReceiptReason::Expired;
                receipt.actor=actor.id;
                receipt.recipient=pending.parentingTarget;
                receipt.targetCharacter=pending.parentingTarget;
                receipt.targetKind=CompletionReceiptTargetKind::DependentChild;
                receipt.targetPos=pending.hasSpatialTarget
                    ? pending.targetPos : runtime.pos;
                receipt.pendingToken=pending.token;
                receipt.issuedMinute=pending.issuedMinute;
                receipt.elapsedMinutes=pending.issuedMinute>=0
                    ? world_.minute-pending.issuedMinute : -1;
                receipt.hasSpatialTarget=pending.hasSpatialTarget;
                receipt.actorNeedsBefore=actor.needs;
                receipt.actorNeedsAfter=actor.needs;
                receipt.actorFoodUnitsBefore=actor.civilization.inventory.count(
                    ItemKind::RawMaterial,MaterialKind::PlantFood);
                receipt.actorFoodUnitsAfter=receipt.actorFoodUnitsBefore;
                receipt.actorWaterUnitsBefore=portableWaterCount(
                    actor.civilization.inventory);
                receipt.actorWaterUnitsAfter=receipt.actorWaterUnitsBefore;
                if(const Character* child=findContextCharacter(
                        world_,pending.parentingTarget)){
                    receipt.recipientNeedsBefore=child->needs;
                    receipt.recipientNeedsAfter=child->needs;
                }
                appendCompletionReceipt(receipt);
            }
            const auto child=runtime_.find(pending.parentingTarget);
            const bool feedRoute=runtime.navigationHasTarget &&runtime.navigationArrivalRadius==1
                &&((pending.hasSpatialTarget &&sameGridPos(runtime.navigationTarget,pending.targetPos))
                   ||(child!=runtime_.end() &&sameGridPos(runtime.navigationTarget,child->second.pos)));
            if(feedRoute &&runtime.plan.empty() &&!runtime.dependentEscort.active()
               &&!runtime.gatherProspect.active() &&!runtime.tradeJourney.active)
                clearNavigation(runtime);
            pending.clear();
        }else pending.clear();
        return false;
    }
    SubsistenceAnimalLookup huntTarget;
    const bool hunting=pending.kind==ContextActionKind::Civilization
        &&pending.civilization.intent==CivilizationIntent::Hunt;
    if(hunting){
        huntTarget=lookupSubsistenceAnimal(world_,pending.civilization.resourceNode);
        if(huntTarget.ambiguous){
            finishCognitiveStep(actor.id,token,CognitiveStepResult::Cancelled,
                "ambiguous-hunt-target");
            clearOwnedHuntApproach();
            pending.clear();
            return false;
        }
    }
    if(pending.hasSpatialTarget && !contextActionNearTarget(resolvedPosition,pending.targetPos,1))
        return false;

    const bool artifactWork=pending.kind==ContextActionKind::Civilization
        &&pending.civilization.intent==CivilizationIntent::Experiment
        &&pending.civilization.experiment>=ExperimentKind::ComposeMaterials;
    const bool artifactTeaching=pending.kind==ContextActionKind::KnowledgeTeaching
        &&pending.knowledgeTeachingTechnique==TechniqueId::None
        &&pending.civilization.experiment==ExperimentKind::ComposeMaterials
        &&pending.civilization.resourceNode;
    if(artifactWork ||artifactTeaching){
        int duration=artifactTeaching?6:7;
        if(artifactWork &&pending.civilization.experiment==ExperimentKind::ComposeMaterials){
            const auto hypothesis=proposeArtifact(actor);
            if(hypothesis)duration=static_cast<int>(std::ceil(measureArtifact(hypothesis->design).work));
        }
        if(world_.minute-pending.issuedMinute<duration)return false;
    }

    if(hunting){
        // Elapsed time and real contact precede any attempt or failure
        // learning. A premature or shore-blocked ACK keeps the issued token.
        if(!huntTarget.animal
           ||world_.minute-pending.issuedMinute<contextActionDurationTicks(pending)
           ||!subsistenceHuntContact(world_,resolvedPosition,huntTarget.animal->position))
            return false;
    }

    if(pending.kind==ContextActionKind::Parenting){
        for(const auto& entry:runtime_){
            if(entry.first!=actor.id
               &&entry.second.dependentEscort.child==pending.parentingTarget){
                cancelOwnedContext(runtime);
                return false;
            }
        }
    }
    // Return ACK completes transport only; it must never apply toilet care twice.
    if(pending.kind==ContextActionKind::Parenting
       &&pending.parentingAction==ParentingAction::ToiletAssist
       &&pending.sanitationSiteId!=0 &&pending.civilization.quantity==2){
        // A destination ACK is not evidence that the child was picked up.
        if(runtime.dependentEscort.child!=pending.parentingTarget){
            cancelOwnedContext(runtime,0);
            return false;
        }
        auto child=runtime_.find(pending.parentingTarget);
        if(child==runtime_.end() ||!sameGridPosition(resolvedPosition,pending.targetPos))
            return false;
        const auto* dependent=findContextCharacter(world_,pending.parentingTarget);
        if(!dependent ||!dependent->alive)return false;
        runtime.pos=resolvedPosition;
        child->second.pos=resolvedPosition;
        runtime.dependentEscort.clear();
        pending.clear();
        clearNavigation(runtime);
        return true;
    }
    bool completed=false;
    // Preserve the original physical action until its event, inventory,
    // tool-use and experience have been committed. Only then may a genuinely
    // partial Gather issue a distinct Core token for its remaining predicate.
    PendingContextAction partialGatherToContinue;
    bool hasPartialGatherToContinue=false;

    switch(pending.kind){
        case ContextActionKind::Social: {
            Character* target=findContextCharacter(world_,pending.social.target);
            if(target==nullptr || !target->alive || target->id==actor.id){
                pending.clear();
                return false;
            }

            const auto targetRuntime=runtime_.find(target->id);
            if(targetRuntime==runtime_.end()){
                pending.clear();
                return false;
            }
            if(pending.social.intent==SocialIntent::Avoid){
                const int dx=std::abs(resolvedPosition.x-targetRuntime->second.pos.x);
                const int dy=std::abs(resolvedPosition.y-targetRuntime->second.pos.y);
                if(std::max(dx,dy)<1) return false;
            }else if(!contextActionNearTarget(resolvedPosition,targetRuntime->second.pos,1)){
                return false;
            }

            if(pending.social.intent==SocialIntent::FamilyPlanning){
                // Only native routing can put this action at the recipient.
                // The external adapter cannot grant a synthetic local ACK.
                if(world_.externalPhysicalExecution ||!sameGridPos(runtime.pos,resolvedPosition)
                   || world_.minute-pending.issuedMinute<contextActionDurationTicks(pending))
                    return false;
                resolveFamilyPlanningInteraction(actor,*target,pending);
                runtime.socialCooldownUntilMinute=world_.minute+20;
                completed=true;
                break;
            }

            auto cognitiveLearning=observeCognitiveLearning(actor,pending.social.target,socialMoodExperienceProposition(pending.social.intent));
            const double selfMoodBefore=actor.emotion.valence;
            // A relationship goal is the actor's OWN directional trust, not
            // the recipient's private feelings. Sample immediately before
            // execution to avoid credit for changes during the journey.
            const AutonomousGoalActionLink goalLink=pending.autonomousGoal;
            const auto selfTrust=[&]() -> std::optional<double> {
                const Relationship* mine=relationships_.find(actor.id,target->id);
                return mine ? std::optional<double>(mine->trust) : std::nullopt;
            };
            const auto selfTrustBefore=goalLink.active()
                ?selfTrust():std::optional<double>{};
            const DecisionExecutionResult result=executeSocialDecision(
                world_,relationships_,actor.id,pending.social,"simulation");
            if(!result.socialExecuted){
                finishCognitiveStep(actor.id,token,CognitiveStepResult::Failed,"social-core-rejected",true);
                pending.clear();
                return false;
            }
            // Actual Core execution only: record the actor's OWN directly
            // felt change. The target's private trust is not available to
            // the actor as direct evidence of goal completion.
            rememberExperiencedSocialMoodOutcome(
                actor,target->id,pending.social.intent,world_.minute,
                selfMoodBefore,actor.emotion.valence);
            completeCognitiveLearning(cognitiveLearning,actor,world_.minute);
            finishCognitiveStep(actor.id,token,CognitiveStepResult::Succeeded,"social-executed",true,cognitiveLearning);
            if(goalLink.active()
               &&goalLink.token==token
               &&goalLink.actor==actor.id
               &&goalLink.target==target->id
               &&goalLink.intent==pending.social.intent){
                const auto outcome=classifyAutonomousGoalActionOutcome(
                    goalLink,selfTrustBefore,selfTrust());
                if(rememberAutonomousGoalActionOutcome(
                       actor,goalLink,token,world_.minute,outcome)){
                    // The event records the observed goal verdict for
                    // diagnostics, not a fabricated change to Core trust.
                    std::ostringstream evidence;
                    evidence<<"COG_GOAL_OUTCOME actor="<<actor.id
                            <<" target="<<target->id
                            <<" actionToken="<<token
                            <<" issueMinute="<<goalLink.issuedMinute
                            <<" result="<<autonomousGoalActionOutcomeName(outcome);
                    emit(evidence.str());
                }
            }
            if(result.generatedSocialEvent){
                recordSocialEvent(result.socialEvent);
                if(pending.social.intent==SocialIntent::Approach
                   &&result.socialEvent.type==SocialEventType::PositiveInteraction){
                    shareRecentHarvestReport(socialKnowledge_,actor,*target,
                        world_.seed,world_.minute,
                        learnerTrustInTeacher(relationships_,target->id,actor.id));
                }
            }
            // Only a Core-confirmed, physically co-located Comfort may give
            // provisions. Target consumes them in a later real survival action;
            // no free Need relief, instant healing, or imaginary care.
            if(pending.social.intent==SocialIntent::Comfort){
                const auto given=provideInjuryRecoveryProvisions(
                    actor,*target,world_.minute);
                if(given!=InjuryProvisionGift::None){
                    emit(actor.name+" 실제 생존 물품 "
                        +injuryProvisionGiftName(given)+" 1개를 다친 "
                        +target->name+"에게 전달");
                }
            }

            int cooldown=20;
            if(pending.social.intent==SocialIntent::Avoid) cooldown=15;
            else if(pending.social.intent==SocialIntent::Repair) cooldown=30;
            else if(pending.social.intent==SocialIntent::Comfort) cooldown=25;
            runtime.socialCooldownUntilMinute=world_.minute+cooldown;
            runtime.pos=resolvedPosition;

            std::ostringstream log;
            log<<actor.name<<" -> "<<socialIntentName(pending.social.intent)<<" "<<target->name
               <<" (social utility "<<std::fixed<<std::setprecision(2)<<pending.social.utility<<")";
            emit(log.str());
            completed=true;
            break;
        }

        case ContextActionKind::Civilization: {
            const PendingContextAction issued=pending;
            CivilizationUtilityDecision decision=pending.civilization;
            const int inventoryBefore=actor.civilization.inventory.count(
                ItemKind::RawMaterial,decision.material);
            const auto* sourceBefore=decision.intent==CivilizationIntent::Gather
                ?findCivilizationResourceNodeSpatial(world_,decision.resourceNode):nullptr;
            const int resourceBefore=sourceBefore ? sourceBefore->quantity : 0;
            if(pending.gatherGoal.active()
               &&inventoryBefore>=pending.gatherGoal.targetQuantity){
                reportGatherGoalResult(actor,pending,inventoryBefore,
                    resourceBefore,"already-satisfied");
                pending.clear();
                return false;
            }
            // Personal water can be used while walking to an autonomous deposit.
            // Cancel that issued surplus order without changing its amount or
            // disabling an explicit low-level local transfer of owned water.
            if(decision.intent==CivilizationIntent::Store && decision.item==ItemKind::RawMaterial
               && decision.material==MaterialKind::Water
               && portableWaterCount(actor.civilization.inventory)-PortableProvisionCarryTarget
                      <std::max(1,decision.quantity)){
                finishCognitiveStep(actor.id,token,CognitiveStepResult::Cancelled,
                    "closed-without-execution-evidence");
                cancelOwnedContext(runtime,1);
                return false;
            }
            GatherToolUseProfile gatherTool;
            if(decision.intent==CivilizationIntent::Gather){
                gatherTool=inspectGatherTool(actor.civilization.inventory,decision.material);
                if(gatherTool.available){
                    decision.quantity=gatheringQuantityWithTool(
                        actor.civilization.inventory,
                        decision.material,
                        decision.quantity);
                }
            }

            const ResourceNodeId resourceNode=decision.resourceNode;
            const StorageId storage=decision.storage;
            const bool hadSpatialTarget=pending.hasSpatialTarget;
            const GridPos targetPos=pending.targetPos;
            const SanitationSiteId targetSite=pending.sanitationSiteId;

            if(decision.intent==CivilizationIntent::Experiment
               && decision.experiment==ExperimentKind::DesignateSanitationArea
               && !validatePendingDesignatedAreaTarget(world_,actor,pending)){
                pending.clear();
                return false;
            }
            if((decision.intent==CivilizationIntent::Experiment
                    && decision.experiment==ExperimentKind::DigSanitationPit)
               || (decision.intent==CivilizationIntent::Craft
                    && decision.technique==TechniqueId::DugSanitationPit)){
                if(!validatePendingSanitationSite(world_,pending)){
                    pending.clear();
                    return false;
                }
            }

            // This frontier can have been opened by another resident while
            // our own token was walking. Reaching that already-satisfied
            // parcel is neither a second discovery nor a failed attempt.
            if(decision.intent==CivilizationIntent::Explore &&pending.hasSpatialTarget
               &&validNaturalResourceMaterial(decision.material)){
                const ChunkCoord parcel=chunkCoordForGrid(resolvedPosition);
                const auto* known=parcel==chunkCoordForGrid(pending.targetPos)
                    ?world_.findGeneratedNaturalChunk(parcel):nullptr;
                if(known &&known->materializedMinute>pending.issuedMinute
                   &&coreGroundTraversable(world_,resolvedPosition)){
                    finishCognitiveStep(actor.id,token,CognitiveStepResult::Cancelled,
                        "closed-without-execution-evidence");
                    pending.clear();
                    clearNavigation(runtime);
                    return false;
                }
            }

            auto cognitiveLearning=observeCognitiveLearning(actor,0,actionExperienceProposition(civilizationActionExperienceKey(decision).c_str()));
            CivilizationExecutionResult result;
            if(decision.intent==CivilizationIntent::Craft
               && decision.technique==TechniqueId::DesignatedSanitationArea){
                if(!validatePendingDesignatedAreaTarget(world_,actor,pending)){
                    pending.clear();
                    return false;
                }
                result=establishPendingDesignatedSanitationArea(
                    world_,actor,pending.targetPos);
            }else{
                const auto population=settlementPopulation();
                // The arrival radius permits standing next to the issued site.
                // Settlement must not switch to another nearby site at arrival.
                result=executeCivilizationDecisionAtPosition(
                    world_,actor,decision,resolvedPosition,&population,targetSite);
            }
            if(!result.executed){
                // A real Core attempt at the reached target failed. The
                // resident can learn this outcome, but no plan-only AI
                // proposal is ever credited as an attempt.
                const ResidentGatherFailureCause cause=
                    diagnoseResidentGatherFailure(
                        world_,actor,decision,resolvedPosition);
                rememberCivilizationAttemptOutcome(
                    actor,decision,world_.minute,false,cause);
                if(cause==ResidentGatherFailureCause::SourceExhausted)
                    recordResourceClaimDepletion(socialKnowledge_,actor,decision,world_.seed,world_.minute);
                completeCognitiveLearning(cognitiveLearning,actor,world_.minute);
                finishCognitiveStep(actor.id,token,CognitiveStepResult::Failed,"civilization-core-rejected",true,cognitiveLearning);
                // We reached this issued Gather, but another actor consumed
                // the source first. This is an experienced failed action,
                // unlike a canceled trip or an invalid completion request.
                // A restored same-minute receipt must not trigger this twice.
                if(cause==ResidentGatherFailureCause::SourceExhausted &&cognitiveLearning.changed)
                    applyCivilizationOutcomeEmotion(actor,false);
                // Real attempted command failed at Core execution, not at
                // model planning. Match it to an issued cognition step by the
                // immutable original pending token in the audit log.
                emit("AL2_CORE_STEP_FAILED actor="+std::to_string(actor.id)
                    +" step_token="+std::to_string(token)
                    +" result_minute="+std::to_string(world_.minute)
                    +" intent="+civilizationIntentName(decision.intent));
                reportGatherGoalResult(actor,issued,inventoryBefore,
                    resourceBefore,"failed");
                if(decision.intent==CivilizationIntent::Gather)
                    emit(actor.name+" AL1_CORE_GATHER_FAILURE actor="
                        +std::to_string(actor.id)+" pending_token="+std::to_string(token)
                        +" source="+std::to_string(decision.resourceNode)
                        +" cause="+residentGatherFailureCauseName(cause));
                pending.clear();
                clearNavigation(runtime);
                recoverGatherGoal(actor,runtime,issued,true,false,1,
                    cause==ResidentGatherFailureCause::SourceExhausted);
                return false;
            }
            rememberCivilizationAttemptOutcome(
                actor,decision,world_.minute,result.success,
                ResidentGatherFailureCause::Unknown,result.event.quantity);
            completeCognitiveLearning(cognitiveLearning,actor,world_.minute);
            finishCognitiveStep(actor.id,token,result.success?CognitiveStepResult::Succeeded:CognitiveStepResult::Failed,
                result.success?"civilization-executed":"civilization-attempt-failed",true,cognitiveLearning);
            if(issued.gatherGoal.active()){
                const int held=actor.civilization.inventory.count(
                    ItemKind::RawMaterial,decision.material);
                reportGatherGoalResult(actor,issued,inventoryBefore,resourceBefore,
                    held>=issued.gatherGoal.targetQuantity ? "achieved"
                    : held>inventoryBefore ? "progress-unmet" : "failed");
                // A real positive extraction can be short of the original
                // inventory predicate. Carry the existing goal through ONE
                // further bounded Core step when the same physical source still
                // has stock. Never claim goal completion from a partial batch,
                // invent a replacement source, or override urgent body needs.
                const auto* remainingSource=findCivilizationResourceNodeSpatial(
                    world_,decision.resourceNode);
                // A real recovery has retained this concrete predicate too.
                // Its first successful batch must not silently discard the
                // original goal merely because it originated in native needs.
                if((issued.gatherGoal.composed ||issued.gatherGoal.attempt>1)
                   &&result.success &&result.event.type==CivilizationEventType::Gathered
                   &&held>inventoryBefore &&held<issued.gatherGoal.targetQuantity
                   &&remainingSource &&resourceBefore>remainingSource->quantity
                   &&world_.minute<issued.gatherGoal.expiresMinute
                   &&issued.gatherGoal.attempt<ResidentGatherGoalMaxAttempts){
                    partialGatherToContinue=issued;
                    hasPartialGatherToContinue=true;
                }
            }

            if(decision.intent==CivilizationIntent::Gather
               && result.event.type==CivilizationEventType::Gathered
               && result.event.quantity>0
               && gatherTool.available){
                GatherToolUseProfile consumedTool;
                if(consumeGatherToolUse(
                    actor.civilization.inventory,
                    decision.material,
                    &consumedTool)){
                    gatherTool=consumedTool;
                    if(consumedTool.artifactId)
                        rememberArtifactUse(actor,consumedTool.artifactId,world_.minute,
                            result.event.quantity,consumedTool.broken);
                }
            }

            // These committed steps prepare a fire pit; none starts a fire.
            // Keep their ordinary action receipts separate from a technique demonstration.
            const bool paidFirePitPreparation = result.event.quantity>0
                && ((result.facilityAction==FacilityBuildAction::DeliverMaterial
                     && (result.event.material==MaterialKind::Stone
                         || result.event.material==MaterialKind::Wood))
                    || (result.facilityAction==FacilityBuildAction::Fuel
                        && result.event.material==MaterialKind::Wood));
            const bool firePitPreparation =
                result.success && decision.intent==CivilizationIntent::Craft
                && result.facilityKind==FacilityKind::FirePit
                && result.event.type==CivilizationEventType::Crafted
                && result.event.technique==TechniqueId::FireMaking
                && (result.facilityAction==FacilityBuildAction::Plan
                    || paidFirePitPreparation);
            if(!firePitPreparation){
                processCivilizationKnowledgeEvent(actor,result.event);
            }
            if(result.event.type==CivilizationEventType::Stored
               && result.event.material!=MaterialKind::Unknown
               && result.event.quantity>0
               && residentInstitutionMember(
                    socialKnowledge_,actor.id,
                    SocietyInstitutionKind::StorageCommons)){
                registerSocietySharedContributionFact(
                    socialKnowledge_,actor,result.event.material,
                    result.event.quantity,world_.minute,world_.seed);
            }
            runtime.civilizationActive=true;
            runtime.civilizationEvent=result.event;
            runtime.civilizationReadRecordCompleted=result.success
                &&decision.intent==CivilizationIntent::Experiment
                &&decision.experiment==ExperimentKind::ReadArtifactRecord;
            runtime.civilizationGatherHungerAtSelection=decision.gatherHungerAtSelection;
            runtime.civilizationActivityMinute=world_.minute;
            runtime.civilizationResourceNode=resourceNode;
            runtime.civilizationStorage=storage;
            runtime.civilizationHasSpatialTarget=hadSpatialTarget || result.sanitationSiteId!=0;
            runtime.civilizationTargetPos=result.sanitationSiteId!=0
                ? result.sanitationSitePos
                : targetPos;
            runtime.civilizationSanitationSiteId=result.sanitationSiteId!=0
                ? static_cast<std::uint64_t>(result.sanitationSiteId)
                : static_cast<std::uint64_t>(targetSite);
            runtime.pos=resolvedPosition;
            applyCivilizationOutcomeEmotion(
                actor,result.success,
                result.event.type==CivilizationEventType::Discovered
                    || result.event.type==CivilizationEventType::Rediscovered);

            std::ostringstream log;
            log<<actor.name<<" -> Civilization "<<civilizationIntentName(decision.intent);
            switch(result.event.type){
                case CivilizationEventType::Hunted:
                    log<<" 사냥 성공, 현장 식사 완료";
                    break;
                case CivilizationEventType::HuntFailed:
                    log<<" 사냥 실패, 음식 획득 없음";
                    break;
                case CivilizationEventType::Gathered:
                    log<<" "<<materialName(result.event.material)<<" x"<<result.event.quantity;
                    // A successful harvest is Core-owned, not a submitted
                    // cognitive goal or merely a pending movement. Attach the
                    // matched pending token to the existing action log so a
                    // true AL1_CORE_RESOURCE_REPLAN issuance can be reconciled
                    // with the eventual extracted resource, without another
                    // persistent field, phantom result, or extra log entry.
                    log<<" AL1_CORE_GATHER_RESULT actor="<<actor.id
                       <<" pending_token="<<token
                       <<" source="<<resourceNode
                       <<" actual_quantity="<<result.event.quantity;
                    break;
                case CivilizationEventType::Stored:
                    log<<" "<<materialName(result.event.material)<<" x"<<result.event.quantity;
                    break;
                case CivilizationEventType::Retrieved:
                    log<<" "<<materialName(result.event.material)<<" x"<<result.event.quantity;
                    break;
                case CivilizationEventType::Explored:
                    log<<" frontier for "<<materialName(result.event.material);
                    break;
                case CivilizationEventType::ExperimentFailed:
                    log<<" failed "<<techniqueName(result.event.technique);
                    break;
                case CivilizationEventType::Discovered:
                    log<<" discovered "<<techniqueName(result.event.technique);
                    break;
                case CivilizationEventType::Rediscovered:
                    log<<" rediscovered "<<techniqueName(result.event.technique);
                    break;
                case CivilizationEventType::Crafted:
                    log<<" crafted "<<techniqueName(result.event.technique);
                    break;
                default:
                    break;
            }
            if(gatherTool.used){
                log<<" tool="<<toolItemName(gatherTool.tool.kind)
                   <<" q="<<std::fixed<<std::setprecision(2)<<gatherTool.tool.quality
                   <<" durability="<<gatherTool.durabilityBefore
                   <<"->"<<gatherTool.durabilityAfter;
                if(gatherTool.broken) log<<" broken";
            }
            log<<" (civilization utility "<<std::fixed<<std::setprecision(2)
               <<decision.utility<<")"
               <<" core_step_token="<<token;
            emit(log.str());
            completed=true;
            break;
        }

        case ContextActionKind::Trade: {
            TradeContextPayload trade=
                tradeContextPayload(pending);
            TradeJourneyState* journey=
                runtime.tradeJourney.active
                    ? &runtime.tradeJourney
                    : nullptr;

            if(journey!=nullptr){
                trade.partner=journey->partner;
                trade.utility=journey->utility;
                trade.originSettlement=journey->originSettlement;
                trade.destinationSettlement=journey->destinationSettlement;
                trade.originPos=journey->originPos;
                trade.returning=journey->returning;
            }

            if(trade.returning){
                if(!contextActionNearTarget(
                        resolvedPosition,trade.originPos,1)){
                    return false;
                }
                runtime.pos=resolvedPosition;
                std::ostringstream log;
                log<<actor.name
                   <<" returned from inter-settlement trade to settlement "
                   <<trade.originSettlement;
                emit(log.str());
                emitCoreContextOutcome(
                    actor,pending,trade.partner,
                    CoreContextOutcomeCode::TradeReturned);
                if(journey!=nullptr) journey->clear();
                completed=true;
                break;
            }

            Character* partner=findContextCharacter(
                world_,trade.partner);
            if(partner==nullptr || !partner->alive || partner->id==actor.id){
                emitCoreContextOutcome(
                    actor,pending,trade.partner,
                    CoreContextOutcomeCode::TradeExchangeRejected);
                if(journey!=nullptr){
                    transitionTradeJourneyToReturn(
                        actor,runtime,"trade partner unavailable at destination");
                }else{
                    pending.clear();
                }
                return false;
            }
            const auto partnerRuntime=runtime_.find(partner->id);
            if(partnerRuntime==runtime_.end()
               || !contextActionNearTarget(
                    resolvedPosition,partnerRuntime->second.pos,1)){
                return false;
            }

            SocietyExchangePlan exchange;
            if(journey!=nullptr){
                exchange=tradeJourneyExchangePlan(actor.id,*journey);
            }else{
                // Backward-compatible continuation for a pre-extension
                // snapshot that persisted an old pending Trade but no journey.
                exchange=bestMutualExchangePlan(
                    actor,*partner,relationships_);
                if(exchange.valid() && exchange.first!=actor.id){
                    exchange=reversedSocietyExchangePlan(exchange);
                }
            }

            if(!exchange.valid()
               || exchange.first!=actor.id
               || exchange.second!=partner->id){
                emitCoreContextOutcome(
                    actor,pending,partner->id,
                    CoreContextOutcomeCode::TradeExchangeRejected);
                if(journey!=nullptr){
                    transitionTradeJourneyToReturn(
                        actor,runtime,"agreed exchange is no longer valid");
                }else{
                    pending.clear();
                }
                return false;
            }

            if(hasSocietyTradePartnership(
                    socialKnowledge_,actor.id,partner->id)){
                exchange.score=societyClamp01(exchange.score+0.08);
            }
            if(residentInstitutionMember(
                    socialKnowledge_,actor.id,
                    SocietyInstitutionKind::ExchangeNetwork)
               && residentInstitutionMember(
                    socialKnowledge_,partner->id,
                    SocietyInstitutionKind::ExchangeNetwork)){
                exchange.score=societyClamp01(exchange.score+0.05);
            }
            if(trade.utility<InterSettlementTradeMissionThreshold
               || !executeMutualExchange(actor,*partner,exchange)){
                emitCoreContextOutcome(
                    actor,pending,partner->id,
                    CoreContextOutcomeCode::TradeExchangeRejected);
                if(journey!=nullptr){
                    transitionTradeJourneyToReturn(
                        actor,runtime,"agreed exchange could not execute");
                }else{
                    pending.clear();
                }
                return false;
            }

            emitCoreContextOutcome(
                actor,pending,partner->id,
                CoreContextOutcomeCode::TradeExchanged);
            registerSocietyExchangeFact(
                socialKnowledge_,actor,*partner,exchange,
                world_.minute,world_.seed);
            registerInterSettlementTradeFact(
                socialKnowledge_,
                actor,
                *partner,
                trade.originSettlement,
                trade.destinationSettlement,
                exchange,
                world_.minute,
                world_.seed);

            const bool hadPartnership=
                hasSocietyTradePartnership(
                    socialKnowledge_,actor.id,partner->id);
            const SocialFact* partnership=
                registerSocietyTradePartnershipIfQualified(
                    socialKnowledge_,actor,*partner,
                    world_.minute,world_.seed);

            relationships_.getOrCreate(actor.id,partner->id).apply(
                relationshipDeltaFor(
                    RelationshipEvent::SharedPositiveExperience,0.35));
            relationships_.getOrCreate(partner->id,actor.id).apply(
                relationshipDeltaFor(
                    RelationshipEvent::SharedPositiveExperience,0.35));

            runtime.pos=resolvedPosition;
            runtime.socialCooldownUntilMinute=world_.minute+30;
            partnerRuntime->second.socialCooldownUntilMinute=
                std::max(
                    partnerRuntime->second.socialCooldownUntilMinute,
                    world_.minute+20);

            std::ostringstream log;
            log<<actor.name<<" traveled from settlement "
               <<trade.originSettlement<<" to settlement "
               <<trade.destinationSettlement<<" and exchanged "
               <<materialName(exchange.firstGives)
               <<" with "<<partner->name<<" for "
               <<materialName(exchange.secondGives);
            if(partnership!=nullptr && !hadPartnership){
                log<<" -> trade partnership";
            }
            emit(log.str());

            // The trade is not complete until the carrier returns. Persist the
            // journey phase independently from the currently-running context
            // action so survival may preempt without erasing the obligation.
            if(journey!=nullptr){
                journey->exchanged=true;
                journey->returning=true;
                journey->legStartedMinute=world_.minute;
                trade.partner=journey->partner;
                trade.utility=journey->utility;
                trade.originSettlement=journey->originSettlement;
                trade.destinationSettlement=journey->destinationSettlement;
                trade.originPos=journey->originPos;
            }
            trade.returning=true;
            setTradeContextPayload(pending,trade);
            pending.issuedMinute=world_.minute;
            pending.hasSpatialTarget=true;
            pending.targetPos=trade.originPos;
            clearNavigation(runtime);
            return false;
        }

        case ContextActionKind::KnowledgeTeaching: {
            Character* learner=findContextCharacter(world_,pending.knowledgeTeachingTarget);
            if(learner==nullptr || !learner->alive || learner->id==actor.id){
                emitCoreContextOutcome(
                    actor,pending,pending.knowledgeTeachingTarget,
                    CoreContextOutcomeCode::TeachingRejected);
                pending.clear();
                return false;
            }
            const auto learnerRuntime=runtime_.find(learner->id);
            if(learnerRuntime==runtime_.end()
               || !contextActionNearTarget(resolvedPosition,learnerRuntime->second.pos,1)){
                return false;
            }

            if(pending.knowledgeTeachingTechnique==TechniqueId::None
               &&pending.civilization.experiment==ExperimentKind::ComposeMaterials
               &&pending.civilization.resourceNode){
                const bool advanced=demonstrateArtifact(actor,*learner,world_.minute,
                    learnerTrustInTeacher(relationships_,learner->id,actor.id),
                    pending.civilization.resourceNode);
                if(advanced){
                    registerSocietyApprenticeshipIfQualified(
                        socialKnowledge_,actor,*learner,world_.minute,world_.seed);
                    for(const auto& a:actor.civilization.inventory.artifacts)
                        if(a.id==pending.civilization.resourceNode){
                            transferArtifactRecord(actor,*learner,artifactDesignId(a.design),
                                resolvedPosition,learnerRuntime->second.pos);break;
                        }
                }
                emitCoreContextOutcome(actor,pending,learner->id,
                    advanced?CoreContextOutcomeCode::TeachingAdvanced:CoreContextOutcomeCode::TeachingRejected);
                pending.clear();return advanced;
            }
            const TechniqueId technique=pending.knowledgeTeachingTechnique;
            // A formal lesson admitted before the learner took custody did
            // not occur. Contact alone cannot pay for or teach that lesson.
            if(technique!=TechniqueId::None &&learnerRuntime->second.dependentEscort.active()){
                finishCognitiveStep(actor.id,token,CognitiveStepResult::Cancelled,
                    "learner-escorting-dependent");
                cancelOwnedContext(runtime,1);
                return false;
            }
            if(technique==TechniqueId::None
               || !actor.civilization.knowledge.knowsAtLeast(
                    technique,KnowledgeLevel::Reproducible)
               || learner->civilization.knowledge.knowsAtLeast(
                    technique,KnowledgeLevel::Reproducible)
               || bestTechniqueFactForTeaching(
                    socialKnowledge_,actor.id,learner->id,technique)==nullptr){
                emitCoreContextOutcome(
                    actor,pending,learner->id,
                    CoreContextOutcomeCode::TeachingRejected);
                pending.clear();
                return false;
            }

            // A valid lesson can find its learner already resting. The teacher
            // who actually arrived experienced a rejected attempt, not a test
            // of the pupil's comprehension or trust. A remote ACK cannot
            // supply that firsthand evidence.
            const auto& pupil=learnerRuntime->second;
            if(pupil.goal==Goal::Sleep &&pupil.announced
               &&pupil.actionIndex<pupil.plan.size() &&!sleepInterruptedByUrgentNeed(*learner)){
                const auto action=pupil.plan[pupil.actionIndex].type;
                if(action==ActionType::Use ||(action==ActionType::EmergencyUse
                   &&(!pupil.navigationHasTarget ||pupil.navigationArrived))){
                    if(!contextActionNearTarget(runtime.pos,pupil.pos,1))return false;
                    runtime.socialCooldownUntilMinute=world_.minute+20;
                    emitCoreContextOutcome(actor,pending,learner->id,CoreContextOutcomeCode::TeachingRejected);
                    // The teacher did spend this action at the target. Use the
                    // standard completed-attempt settlement used by other failed
                    // lessons; the outcome records no successful instruction.
                    completed=true;
                    break;
                }
            }
            const TechniqueTransmissionOutcome outcome=teachTechnique(
                socialKnowledge_,actor,*learner,technique,relationships_,
                world_.seed,world_.minute,
                static_cast<std::uint64_t>(std::max(0,pending.issuedMinute/60)));

            if(outcome.result==TechniqueTeachingResult::Invalid
               || outcome.result==TechniqueTeachingResult::NoFact
               || outcome.result==TechniqueTeachingResult::DuplicateOrLoop
               || outcome.result==TechniqueTeachingResult::AlreadyKnown){
                emitCoreContextOutcome(
                    actor,pending,learner->id,
                    CoreContextOutcomeCode::TeachingRejected);
                pending.clear();
                return false;
            }

            runtime.pos=resolvedPosition;
            runtime.socialCooldownUntilMinute=world_.minute+20;

            const SocialFact* apprenticeship=nullptr;
            if(outcome.receiptAccepted){
                apprenticeship=registerSocietyApprenticeshipIfQualified(
                    socialKnowledge_,actor,*learner,
                    world_.minute,world_.seed);
            }

            std::ostringstream log;
            if(outcome.result==TechniqueTeachingResult::Advanced){
                log<<actor.name<<" taught "<<learner->name<<" "
                   <<techniqueName(technique)<<" -> knowledge "
                   <<static_cast<int>(outcome.before)<<"->"<<static_cast<int>(outcome.after);
            }else if(outcome.result==TechniqueTeachingResult::ComprehensionFailed){
                log<<actor.name<<" tried teaching "<<learner->name<<" "
                   <<techniqueName(technique)<<" but comprehension failed";
            }else{
                log<<actor.name<<" tried teaching "<<learner->name<<" "
                   <<techniqueName(technique)<<" but trust/clarity was too weak";
            }
            log<<" (teaching "<<std::fixed<<std::setprecision(2)
               <<pending.knowledgeTeachingScore<<")";
            if(apprenticeship!=nullptr){
                log<<" apprenticeship";
            }
            emit(log.str());
            emitCoreContextOutcome(
                actor,pending,learner->id,
                outcome.result==TechniqueTeachingResult::Advanced
                    ?CoreContextOutcomeCode::TeachingAdvanced
                    :(outcome.result==TechniqueTeachingResult::ComprehensionFailed
                        ?CoreContextOutcomeCode::TeachingComprehensionFailed
                        :CoreContextOutcomeCode::TeachingClarityFailed));
            completed=true;
            break;
        }

        case ContextActionKind::Parenting: {
            Character* child=findContextCharacter(world_,pending.parentingTarget);
            const bool feedObservation=completionReceiptObservationEnabled_
                && pending.parentingAction==ParentingAction::Feed;
            const Needs feedActorBefore=actor.needs;
            const Needs feedChildBefore=child!=nullptr ? child->needs : Needs{};
            const int feedFoodBefore=actor.civilization.inventory.count(
                ItemKind::RawMaterial,MaterialKind::PlantFood);
            const int feedWaterBefore=portableWaterCount(
                actor.civilization.inventory);
            const auto emitFeedReceipt=[&](CompletionReceiptOutcome outcome,
                CompletionReceiptReason reason,bool nursingFlag,
                bool consumedFoodFlag,bool consumedWaterFlag,
                bool recipientCare,bool paidFlag,
                double nominalHunger,double nominalThirst){
                if(!feedObservation) return;
                CompletionReceipt receipt;
                receipt.minute=world_.minute;
                receipt.kind=CompletionReceiptKind::Feed;
                receipt.outcome=outcome;
                receipt.stage=CompletionReceiptStage::CareContact;
                receipt.reason=reason;
                receipt.actor=actor.id;
                receipt.recipient=pending.parentingTarget;
                receipt.targetCharacter=pending.parentingTarget;
                receipt.targetKind=CompletionReceiptTargetKind::DependentChild;
                receipt.targetPos=pending.hasSpatialTarget
                    ? pending.targetPos : runtime.pos;
                receipt.pendingToken=pending.token;
                receipt.issuedMinute=pending.issuedMinute;
                receipt.elapsedMinutes=pending.issuedMinute>=0
                    ? world_.minute-pending.issuedMinute : -1;
                receipt.hasSpatialTarget=pending.hasSpatialTarget;
                receipt.nursing=nursingFlag;
                receipt.consumedFood=consumedFoodFlag;
                receipt.consumedWater=consumedWaterFlag;
                receipt.recipientReceivedCare=recipientCare;
                receipt.paid=paidFlag;
                receipt.nominalCaregiverHungerCost=nominalHunger;
                receipt.nominalCaregiverThirstCost=nominalThirst;
                receipt.actorNeedsBefore=feedActorBefore;
                receipt.actorNeedsAfter=actor.needs;
                receipt.caregiverHungerDelta=actor.needs.hunger-feedActorBefore.hunger;
                receipt.caregiverThirstDelta=actor.needs.thirst-feedActorBefore.thirst;
                receipt.recipientNeedsBefore=feedChildBefore;
                receipt.recipientNeedsAfter=child!=nullptr ? child->needs : feedChildBefore;
                receipt.recipientHungerDelta=receipt.recipientNeedsAfter.hunger
                    -receipt.recipientNeedsBefore.hunger;
                receipt.recipientThirstDelta=receipt.recipientNeedsAfter.thirst
                    -receipt.recipientNeedsBefore.thirst;
                receipt.actorFoodUnitsBefore=feedFoodBefore;
                receipt.actorFoodUnitsAfter=actor.civilization.inventory.count(
                    ItemKind::RawMaterial,MaterialKind::PlantFood);
                receipt.actorWaterUnitsBefore=feedWaterBefore;
                receipt.actorWaterUnitsAfter=portableWaterCount(
                    actor.civilization.inventory);
                appendCompletionReceipt(receipt);
            };
            const auto role=existingCaregiverRole(world_,households_,genealogy_,actor,child);
            const bool fallbackCaregiver=role==CaregiverRole::ExistingFallback;
            if(role==CaregiverRole::Ineligible){
                emitFeedReceipt(CompletionReceiptOutcome::Rejected,
                    CompletionReceiptReason::CaregiverIneligible,false,false,
                    false,false,false,0.0,0.0);
                emitCoreContextOutcome(
                    actor,pending,pending.parentingTarget,
                    CoreContextOutcomeCode::ParentingRejected);
                pending.clear();
                return false;
            }
            const auto childRuntime=runtime_.find(child->id);
            if(childRuntime==runtime_.end()
               || !contextActionNearTarget(resolvedPosition,childRuntime->second.pos,1)){
                return false;
            }

            // Fail before touching the child, relationships, inventories or
            // actor position. A sanitation site can be deactivated while a
            // caregiver is escorting a dependent to the originally chosen pit.
            // The former post-apply check could return false after reducing
            // the child's bladder need without recording waste or success.
            if(pending.parentingAction==ParentingAction::ToiletAssist
               &&pending.sanitationSiteId!=0){
                const PrimitiveSanitationSite* site=findPrimitiveSanitationSite(
                    world_.primitiveSanitationSites,pending.sanitationSiteId);
                if(site==nullptr || !site->active
                   || !validPrimitiveSanitationSiteKind(site->kind)
                   || !sameGridPosition(site->pos,resolvedPosition)){
                    // A remote ACK or stale reference is not a personal trial.
                    // The actor and child reached the named, now-closed site.
                    if(pending.hasSpatialTarget &&sameGridPosition(runtime.pos,resolvedPosition)
                       &&parentingActionAllowed(pending.parentingAction,child->lifeStage)
                       &&reachedClosedSanitationSite(site,pending.targetPos,runtime.pos,childRuntime->second.pos)){
                        emitCoreContextOutcome(actor,pending,child->id,
                            CoreContextOutcomeCode::ParentingRejected);
                    }
                    pending.clear();
                    return false;
                }
            }

            // The resolved contact is real (including an external executor's arrival),
            // but a directly resting dependent did not participate in a play session.
            if(pending.parentingAction==ParentingAction::Play
               && requiresDirectCare(child->lifeStage) && childRuntime->second.dependentRest.active()){
                runtime.pos=resolvedPosition;
                emitCoreContextOutcome(actor,pending,child->id,CoreContextOutcomeCode::ParentingRejected);
                completed=true; // Settle the caregiver's attempt, not a success for the child.
                break;
            }

            const bool dependentSleep=pending.parentingAction==ParentingAction::PutToSleep
                && requiresDirectCare(child->lifeStage);
            if(dependentSleep
               && (!timedDependentSleepCaregiverEligible(actor)
                   || childRuntime->second.dependentRest.active()
                   || child->needs.sleep<=RestedSleepNeedTarget
                   || runtime.dependentEscort.child==child->id
                   || sleepInterruptedByUrgentNeed(*child)
                   || observeResidentPredatorThreat(world_,childRuntime->second.pos).detected)){
                emitCoreContextOutcome(
                    actor,pending,child->id,CoreContextOutcomeCode::ParentingRejected);
                pending.clear();
                return false;
            }

            ParentingContext context=pending.parentingContext;
            const bool nursing=
                pending.parentingAction==ParentingAction::Feed
                && nursingCareAvailable(births_,actor,*child,world_.minute);
            const bool carriedFood=
                actor.civilization.inventory.count(
                    ItemKind::RawMaterial,MaterialKind::PlantFood)>0;
            const bool carriedWater=
                portableWaterCount(actor.civilization.inventory)>0;
            context.foodAvailable=nursing || carriedFood;
            context.waterAvailable=nursing || carriedWater;
            const bool consumeFood=pending.parentingAction==ParentingAction::Feed
                && !nursing && carriedFood && child->needs.hunger>0.05;
            const bool consumeWater=pending.parentingAction==ParentingAction::Feed
                && !nursing && carriedWater && child->needs.thirst>0.05;

            // Reaching the child can still end in a genuine rejection (for
            // example, the caregiver no longer has usable bath water). Do not
            // add a social edge until the care was actually performed.
            Relationship parentToChild{};
            Relationship childToParent{};
            if(const auto* existing=relationships_.find(actor.id,child->id))
                parentToChild=*existing;
            if(const auto* existing=relationships_.find(child->id,actor.id))
                childToParent=*existing;
            parentToChild.from=actor.id;
            parentToChild.to=child->id;
            childToParent.from=child->id;
            childToParent.to=actor.id;
            const ParentingResult result=applyParentingAction(
                actor,*child,parentToChild,childToParent,
                pending.parentingAction,context,fallbackCaregiver);
            if(result!=ParentingResult::Performed){
                emitFeedReceipt(CompletionReceiptOutcome::Rejected,
                    CompletionReceiptReason::ParentingRejected,false,false,
                    false,false,false,0.0,0.0);
                emitCoreContextOutcome(
                    actor,pending,child->id,
                    CoreContextOutcomeCode::ParentingRejected);
                pending.clear();
                return false;
            }
            relationships_.getOrCreate(actor.id,child->id)=parentToChild;
            relationships_.getOrCreate(child->id,actor.id)=childToParent;

            for(auto& runtimeEntry:runtime_){
                if(runtimeEntry.first==actor.id) continue;
                PendingContextAction& competing=runtimeEntry.second.pendingContext;
                if(competing.active()
                   && competing.kind==ContextActionKind::Parenting
                   && competing.parentingTarget==child->id){
                    // Sanitation or bathing does not complete a distinct Feed.
                    // Keep the usual live custody, contact and expiry checks.
                    if((pending.parentingAction==ParentingAction::ToiletAssist
                        || pending.parentingAction==ParentingAction::Bathe)
                       && competing.parentingAction==ParentingAction::Feed)
                        continue;
                    if(Character* otherActor=findContextCharacter(
                            world_,runtimeEntry.first))
                        recordPendingFeedInterruption(*otherActor,
                            runtimeEntry.second,
                            CompletionReceiptReason::SupersededByCompetingCare);
                    cancelOwnedContext(runtimeEntry.second);
                }
            }

            if(consumeFood){
                actor.civilization.inventory.remove(
                    ItemKind::RawMaterial,MaterialKind::PlantFood,1);
            }
            const bool paidWater=consumeWater
                && consumePortableWater(actor.civilization.inventory,1);
            auto& childActivity=childRuntime->second;
            // An independent child may already be walking to water. Actual
            // carried hydration, not another kind of caregiving, can make
            // that still-unpaid Drink obsolete without cancelling other work.
            if(paidWater && !requiresDirectCare(child->lifeStage)
               && child->needs.thirst<=ParentingFeedNeedThreshold
               && childActivity.goal==Goal::Drink
               && !childActivity.pendingContext.active()
               && childActivity.plan.size()==1 && childActivity.actionIndex==0
               && childActivity.plan.front().type==ActionType::EmergencyUse
               && childActivity.plan.front().remainingTicks==emergencyUseDurationTicks(Goal::Drink)
               && childActivity.navigationHasTarget && !childActivity.navigationArrived
               && !childActivity.navigationRouteFailed){
                childActivity.plan.clear();
                childActivity.actionIndex=0;
                childActivity.goal=Goal::Idle;
                childActivity.announced=false;
                clearNavigation(childActivity);
            }
            if(nursing){
                // Nursing resolves the infant's feed without inventing a food
                // or water inventory stack, but it is not physiologically free
                // for the gestational parent.
                actor.needs.apply({0.018,0.024,0.0,0.0,0.0});
            }

            auto& rest=childRuntime->second.dependentRest;
            if(dependentSleep){
                const GridPos position=childRuntime->second.pos;
                const double recovery=sleepRecoveryPerMinuteAt(world_,position,nullptr);
                rest={actor.id,position,world_.minute,
                    sleepDurationMinutesForNeed(*child,recovery,ruleset_.needs)};
            }else if(pending.parentingAction==ParentingAction::Feed
                     || pending.parentingAction==ParentingAction::ToiletAssist){
                rest.clear();
            }
            runtime.pos=resolvedPosition;
            if(pending.parentingAction==ParentingAction::ToiletAssist){
                childRuntime->second.pos=resolvedPosition;

                PrimitiveSanitationSite* sanitationSite=nullptr;
                if(pending.sanitationSiteId!=0){
                    sanitationSite=findPrimitiveSanitationSite(
                        world_.primitiveSanitationSites,
                        pending.sanitationSiteId);
                    if(sanitationSite==nullptr
                       || !sanitationSite->active
                       || !sameGridPosition(
                            sanitationSite->pos,resolvedPosition)){
                        pending.clear();
                        return false;
                    }
                    if(!recordPrimitiveSanitationSiteUse(
                            world_.primitiveSanitationSites,
                            sanitationSite->id,
                            resolvedPosition)){
                        pending.clear();
                        return false;
                    }
                }

                const PrimitiveSanitationSiteKind sanitationKind=
                    sanitationSite!=nullptr
                        ? sanitationSite->kind
                        : PrimitiveSanitationSiteKind::DesignatedArea;
                const double residueIntensity=
                    sanitationSite!=nullptr
                        ? primitiveSanitationResidueIntensity(
                            sanitationKind)
                        : DefaultPhysiologyBalance
                            .outdoorToiletResidueIntensity;
                const int residueRadius=
                    sanitationSite!=nullptr
                        ? primitiveSanitationResidueRadiusTiles(
                            sanitationKind)
                        : DefaultPhysiologyBalance
                            .outdoorToiletResidueRadiusTiles;

                const auto& residue=world_.environmentalResidues.deposit(
                    EnvironmentalResidueKind::HumanWaste,
                    resolvedPosition,
                    child->id,
                    world_.minute,
                    1.0,
                    residueIntensity,
                    residueRadius);
                emit(
                    child->name
                    +" left sanitation residue id="
                    +std::to_string(residue.id)
                    +(sanitationSite!=nullptr
                        ? " during assisted toilet care via sanitation site"
                        : " during assisted toilet care"));
            }
            emitFeedReceipt(CompletionReceiptOutcome::Completed,
                CompletionReceiptReason::None,nursing,consumeFood,paidWater,
                true,consumeFood || paidWater || nursing,
                nursing ? 0.018 : 0.0,nursing ? 0.024 : 0.0);
            emit(actor.name+" cared for "+child->name+" -> "+
                 std::string(contextParentingActionName(pending.parentingAction))
                 +(nursing ? " nursing" : ""));
            emitCoreContextOutcome(
                actor,pending,child->id,
                CoreContextOutcomeCode::ParentingPerformed);
            completed=true;
            break;
        }

        case ContextActionKind::None:
        default:
            pending.clear();
            return false;
    }

    if(!completed) return false;

    const bool sanitationNeedsPhysicalReturn=
        pending.kind==ContextActionKind::Parenting
        && pending.parentingAction==ParentingAction::ToiletAssist
        && pending.sanitationSiteId!=0
        && pending.civilization.hasFacilityTarget
        && pending.civilization.quantity==0;
    if(sanitationNeedsPhysicalReturn){
        pending.civilization.quantity=2;
        if(!runtime.dependentEscort.active())
            runtime.dependentEscort={pending.parentingTarget,
                pending.civilization.facilityTargetPos,pending.sanitationSiteId,
                world_.minute,true};
        runtime.dependentEscort.returning=true;
        pending.hasSpatialTarget=true;
        pending.targetPos=pending.civilization.facilityTargetPos;
        pending.issuedMinute=world_.minute;
        emit(actor.name+" escorting dependent home after sanitation");
    }else{
        pending.clear();
    }
    runtime.goal=Goal::Idle;
    runtime.plan={{ActionType::Idle,0,5}};
    runtime.actionIndex=0;
    runtime.announced=false;
    runtime.consecutiveFailures=0;
    runtime.socialActive=false;
    runtime.socialIntent=SocialIntent::None;
    runtime.socialTarget=0;
    syncDependentEscort(actor.id,runtime);

    // The preceding Gather has fully committed and its token has been
    // cleared. Continue only the same resident, same material and physically
    // observed source under the ORIGINAL goal deadline and attempt limit.
    // A failed reissue falls back to normal Core needs/goal competition.
    if(hasPartialGatherToContinue &&!runtime.pendingContext.active()){
        // Issuing the successor must never erase the just-completed physical
        // action's observer provenance. The activity read model intentionally
        // is NOT part of persisted snapshots, so retain the old per-tick
        // presentation record even while the new Core token becomes pending.
        const bool executedActivity=runtime.civilizationActive;
        const auto executedEvent=runtime.civilizationEvent;
        const auto executedMinute=runtime.civilizationActivityMinute;
        const auto executedResource=runtime.civilizationResourceNode;
        const auto executedStorage=runtime.civilizationStorage;
        const auto executedHasTarget=runtime.civilizationHasSpatialTarget;
        const auto executedTarget=runtime.civilizationTargetPos;
        const auto executedSanitation=runtime.civilizationSanitationSiteId;
        const auto& previous=partialGatherToContinue;
        const int held=actor.civilization.inventory.count(
            ItemKind::RawMaterial,previous.civilization.material);
        if(held<previous.gatherGoal.targetQuantity){
            const bool survivalNeedsAttention=std::max({actor.needs.hunger,actor.needs.thirst,
                actor.needs.sleep,actor.needs.bladder,actor.needs.hygiene})>=ruleset_.utilityAI.urgentThreshold;
            const auto* source=findCivilizationResourceNodeSpatial(world_,previous.civilization.resourceNode);
            if(survivalNeedsAttention ||!source ||source->quantity<=0) {
                if(!runtime.suspendedGather.active()) {
                    runtime.suspendedGather.goal=previous.gatherGoal;
                    runtime.suspendedGather.source=previous.civilization.resourceNode;
                    runtime.suspendedGather.requestedQuantity=previous.civilization.quantity;
                    if(previous.cognitiveGoal.active()
                       &&validAttachedResidentCognitiveActionLink(actor.id,previous,acceptedCognitiveDecisions_,world_.minute))
                        runtime.suspendedGather.cognitiveGoal=previous.cognitiveGoal;
                    if(survivalNeedsAttention &&runtime.productionPlan.open()) {
                        runtime.productionPlan.state=ProductionPlanState::Paused;
                        runtime.productionPlan.reason=ProductionPlanReason::Survival;
                    }
                    emit(actor.name+" AL2_PARTIAL_GOAL_RETAINED actor="+std::to_string(actor.id)
                         +" goal_id="+std::to_string(previous.gatherGoal.goalId)
                         +" original_deadline="+std::to_string(previous.gatherGoal.expiresMinute));
                }
                return true;
            }
            // A successful partial refill may fill the resident's last
            // empty vessel. Keep the real progress receipt, but do not issue
            // a known-impossible follow-up extraction as a new attempt.
            if(previous.civilization.material==MaterialKind::Water
               &&emptySimpleContainerCount(actor.civilization.inventory)<=0)
                return true;

            UnifiedUtilityDecision followup;
            followup.kind=UnifiedDecisionKind::Civilization;
            followup.civilization=previous.civilization;
            followup.civilization.quantity=std::min(
                std::max(1,previous.civilization.quantity),
                previous.gatherGoal.targetQuantity-held);
            followup.utility=previous.civilization.utility;
            if(tryCivilizationDecision(actor,runtime,&followup,nullptr,
                    &previous.gatherGoal)){
                runtime.civilizationActive=executedActivity;
                runtime.civilizationEvent=executedEvent;
                runtime.civilizationActivityMinute=executedMinute;
                runtime.civilizationResourceNode=executedResource;
                runtime.civilizationStorage=executedStorage;
                runtime.civilizationHasSpatialTarget=executedHasTarget;
                runtime.civilizationTargetPos=executedTarget;
                runtime.civilizationSanitationSiteId=executedSanitation;
                emit(actor.name+" AL1_CORE_PARTIAL_GATHER_CONTINUED actor="
                    +std::to_string(actor.id)
                    +" goal_id="+std::to_string(previous.gatherGoal.goalId)
                    +" previous_token="+std::to_string(previous.token)
                    +" pending_token="+std::to_string(runtime.pendingContext.token)
                    +" remaining_quantity="+std::to_string(
                        previous.gatherGoal.targetQuantity-held));
            }
        }
    }
    return true;
}

} // namespace lifelens
