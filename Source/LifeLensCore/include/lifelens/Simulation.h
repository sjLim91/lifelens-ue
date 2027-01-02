#pragma once
#include "CognitiveCausalJournal.h"
#include "ResidentProductionPlan.h"
#include "DependentEscort.h"
#include "DependentRest.h"
#include <algorithm>
#include <cstdint>
#include <functional>
#include <deque>
#include <string>
#include <unordered_map>
#include <vector>
#include "Birth.h"
#include "CivilizationActivityReadModel.h"
#include "CivilizationKnowledgeTransmission.h"
#include "CivilizationObserverReadModel.h"
#include "CognitiveAgent.h"
#include "ContextAction.h"
#include "CoreContextOutcomeEvidence.h"
#include "Death.h"
#include "DecisionExecution.h"
#include "EmotionRuntime.h"
#include "EnvironmentalExposure.h"
#include "ResidentLocalPerception.h"
#include "EnvironmentalResidue.h"
#include "MigrationPressure.h"
#include "SettlementNetwork.h"
#include "SettlementMigration.h"
#include "SettlementKnowledge.h"
#include "SettlementProduction.h"
#include "SettlementTrade.h"
#include "SettlementRelations.h"
#include "ObserverReadModelV2.h"
#include "Parenting.h"
#include "Planner.h"
#include "PrimitiveSanitation.h"
#include "PresentationDirective.h"
#include "SimulationSnapshot.h"
#include "SimulationSleepDiagnostics.h"
#include "CompletionReceiptObservation.h"
#include "SettlementProgression.h"
#include "SocialCommunicationReadModel.h"
#include "SocialUtility.h"
#include "SocietyEconomy.h"
namespace lifelens {
struct AutonomousGoalCandidate;
// Read-only audit computed by the SAME production Core settlement-population
// scorer. It is not a new resident decision, authority or issued action.
struct ResidentCoreGatherLearningWindow {
    bool actorHasRuntime=false;
    bool localMaterialPair=false;
    UnifiedUtilityDecision nativeDecision{};
    CivilizationUtilityDecision unlearned{};
    CivilizationUtilityDecision learned{};
};
class Simulation {
public:
    using EventCallback=std::function<void(const std::string&)>;
    using CoreContextOutcomeCallback=
        std::function<void(const CoreContextOutcomeEvent&)>;
    explicit Simulation(
        WorldSeed worldSeed=1,
        PopulationSeed populationSeed=0,
        WorldGenerationVersion generationVersion=CurrentWorldGenerationVersion,
        SimulationRuleset ruleset=DefaultSimulationRuleset);
    void setupDemo();
    void setupSocialDemo();
    void setupNewGame();
    void step();
    void runMinutes(int minutes);
    void enableSleepDiagnostics(bool enabled){
        sleepDiagnosticsEnabled_=enabled;
        sleepDiagnostics_.clear();
    }
    SleepRuntimeDiagnostic observeSleepRuntimeDiagnostic(CharacterId id) const;
    // L03 Tier B isolated receipt observation. Mirrors the SleepDiagnostics
    // precedent: default OFF, never saved/restored, never consulted by the
    // simulation. Calling this clears only the in-memory observation ledger.
    void enableCompletionReceiptObservation(bool enabled){
        completionReceiptObservationEnabled_=enabled;
        completionReceipts_.clear();
    }
    const std::vector<CompletionReceipt>& observeCompletionReceipts() const{
        return completionReceipts_;
    }

    const SimulationRuleset& ruleset() const{return ruleset_;}
    void setExternalPhysicalExecution(bool enabled);
    // Read-only observers never toggle this. Native fixtures may disable
    // prospecting for a paired counterfactual without editing save bytes.
    void setGatherProspectingForValidation(bool enabled){ gatherProspectingEnabled_=enabled; }
    bool externalPhysicalExecutionEnabled() const{return world_.externalPhysicalExecution;}
    bool runtimePosition(CharacterId id,GridPos& outPosition) const {
        const auto it=runtime_.find(id);
        if(it==runtime_.end()) return false;
        outPosition=it->second.pos;
        return true;
    }
    const ResidentProductionPlan* residentProductionPlan(CharacterId id) const {
        const auto it=runtime_.find(id);
        return it==runtime_.end() ||!it->second.productionPlan.id ?nullptr:&it->second.productionPlan;
    }
    // Private read-only proximity observation: MUST use the resident's
    // authoritative Core runtime position, never the browser camera or
    // an arbitrary client-provided coordinate. Does not mutate memory.
    ResidentLocalPerception observeResidentLocalPerception(
        CharacterId id,int radiusCells=6) const {
        GridPos position{};
        if(!runtimePosition(id,position)) return {};
        return observeLocalResourceProximity(
            world_,id,position,radiusCells);
    }
    // Read-only native production-weighted fallback + same local candidates
    // with/without this resident's verified firsthand source outcomes.
    // Never mutates World, RNG, personal memory, pending tokens or plans.
    ResidentCoreGatherLearningWindow observeResidentCoreGatherLearningWindow(
        CharacterId id,MaterialKind material) const;
    // Exact living human positions owned by Core runtime. Wildlife must not
    // infer people from observer camera, buildings or random coordinates.
    std::vector<GridPos> livingResidentPositions() const {
        std::vector<GridPos> positions;
        positions.reserve(world_.characters.size());
        for(const auto& resident:world_.characters){
            if(!resident.alive) continue;
            GridPos position{};
            if(runtimePosition(resident.id,position))
                positions.push_back(position);
        }
        return positions;
    }
    bool recommendedOutdoorReliefPosition(CharacterId id,GridPos& outPosition) const;
    bool sanitationUseTarget(CharacterId id,SanitationUseTarget& outTarget) const;
    bool settlementSleepTarget(
        CharacterId id,
        GridPos& outPosition,
        FacilityId& outFacilityId) const {
        outPosition={};
        outFacilityId=0;
        const auto runtimeIt=runtime_.find(id);
        if(runtimeIt==runtime_.end()) return false;
        const Character* character=nullptr;
        for(const auto& candidate:world_.characters){
            if(candidate.id==id){ character=&candidate; break; }
        }
        if(character==nullptr || !character->alive) return false;
        const ConstructedFacility* facility=
            nearestAvailableOperationalSleepFacility(
                id,runtimeIt->second.pos);
        if(facility==nullptr) return false;
        outPosition=facility->pos;
        outFacilityId=facility->id;
        return true;
    }
    bool completeExternalPhysicalAction(
        CharacterId id,
        bool emergencyFallback,
        GridPos resolvedPosition,
        SanitationSiteId sanitationSiteId=0);
    PendingContextActionObservation observePendingContextAction(CharacterId id) const;
    bool completeExternalContextAction(
        CharacterId id,
        std::uint64_t token,
        GridPos resolvedPosition);
    void onEvent(EventCallback cb);
    // Unsaved, authoritative Core execution evidence. Never a model proposal.
    void onCoreContextOutcome(CoreContextOutcomeCallback cb);
    SimulationStateSnapshot captureSnapshot() const;
    bool restoreSnapshot(const SimulationStateSnapshot& snapshot,std::string* error=nullptr);
    World& world(){return world_;}
    const World& world() const{return world_;}
    RelationshipBook& relationships(){return relationships_;}
    const RelationshipBook& relationships() const{return relationships_;}
    GenealogyBook& genealogy(){return genealogy_;}
    const GenealogyBook& genealogy() const{return genealogy_;}
    RomanceBook& romances(){return romances_;}
    const RomanceBook& romances() const{return romances_;}
    HouseholdBook& households(){return households_;}
    const HouseholdBook& households() const{return households_;}
    PregnancyBook& pregnancies(){return pregnancies_;}
    const PregnancyBook& pregnancies() const{return pregnancies_;}
    BirthBook& births(){return births_;}
    const BirthBook& births() const{return births_;}
    SocialKnowledgeBook& socialKnowledge(){return socialKnowledge_;}
    const SocialKnowledgeBook& socialKnowledge() const{return socialKnowledge_;}
    const std::vector<std::string>& logs() const{return logs_;}
    const std::vector<CognitiveCausalTrace>& cognitiveCausalJournal() const { return cognitiveCausalJournal_; }
    const std::vector<AcceptedCognitiveDecision>& acceptedCognitiveDecisions() const {
        return acceptedCognitiveDecisions_;
    }
    // Validates a typed local-model proposal against the *current* Core view.
    // Acceptance records an input, never an immediate action or outcome.
    // The latest eligible intent can rank existing Core action opportunities.
    bool acceptCognitiveProposal(
        const CognitiveRequest& request,
        const CognitiveProposal& proposal,
        const std::string& backendIdentity,
        const std::string& rationaleDigest);
    std::vector<SocialCommunicationObservation> observeRecentSocialEvents(
        std::size_t maxEvents=32) const {
        return recentSocialCommunicationTail(recentSocialEvents_,maxEvents);
    }
    ResidentObservation observeResident(CharacterId id) const;
    ResidentPresentationObservation observeResidentPresentation(CharacterId id) const;
    std::vector<ResidentObservation> observeAllResidents() const;
    FamilyObservation observeFamily(CharacterId id) const;
    WorldOverviewObservation observeWorldOverview() const;
    ResidentCivilizationActivityObservation observeResidentCivilizationActivity(CharacterId id) const;
    CognitiveRequest observeCognitiveRequest(
        CharacterId id,
        CognitiveTriggerKind trigger) const {
        const Character* character=findObservedCharacter(world_,id);
        if(character==nullptr || !character->alive
           || requiresDirectCare(character->lifeStage)){
            return CognitiveRequest{};
        }
        CognitiveRequest request=buildCognitiveRequest(
            *character,
            relationships_,
            world_.minute,
            trigger,
            cognitiveStrategicIntentCatalog(),
            DefaultCognitiveMemoryContextLimit,
            DefaultCognitiveBeliefContextLimit,
            DefaultCognitiveRelationshipContextLimit);
        // The same resident's current Core runtime position is the ONLY
        // source for local resource hints. If no runtime position exists,
        // report unknown, not a fabricated empty or world-wide scan.
        const auto local=observeResidentLocalPerception(id);
        if(local.actor==id){
            request.localProximityObserved=true;
            request.localObserverPosition=local.observerPosition;
            request.localRadiusCells=local.radiusCells;
            request.localResources=local.nearbyResources;
        }
        request.worldSeed=world_.seed;
        request.populationSeed=world_.populationSeed;
        request.generationVersion=world_.generationVersion;
        if(local.actor==id){
            std::vector<ResidentSensoryPosition> people;
            for(const auto& other:world_.characters){
                GridPos position{};
                if(other.alive &&runtimePosition(other.id,position))
                    people.push_back({other.id,position});
            }
            request.sensoryFacts=perceiveResidentEnvironment(
                world_,id,local.observerPosition,people);
        }
        request.hasMindObservation=true;
        request.mindObservation=observeResidentMind(*character,world_.minute);
        // Qwen shares a bounded input budget with the existing eight episodic
        // memories. The full read-only resident view retains 24 summaries.
        auto& mind=request.mindObservation;
        std::stable_sort(mind.summaries.begin(),mind.summaries.end(),
            [](const auto& a,const auto& b){return a.lastMinute>b.lastMinute;});
        while(mind.summaries.size()>4){
            mind.omittedSummaries+=mind.summaries.back().episodes;
            mind.summaries.pop_back();
        }
        for(auto& summary:mind.summaries)while(summary.evidenceIds.size()>4){
            summary.evidenceIds.pop_back();++summary.omittedEvidence;
        }
        if(mind.places.size()>4)mind.places.resize(4);
        if(request.sensoryFacts.size()>4)request.sensoryFacts.resize(4);
        return request;
    }
    // Model transport receipt; does not mutate simulation/RNG or saved truth.
    CognitiveRequest issueCognitiveRequest(CharacterId id,CognitiveTriggerKind trigger);
    bool acceptObservedCognitiveProposal(
        CharacterId actor,int observedMinute,std::uint64_t observedFingerprint,
        CognitiveTriggerKind trigger,const CognitiveProposal& proposal,
        const std::string& backendIdentity,const std::string& rationaleDigest);
    MigrationPressureObservation observeResidentMigrationPressure(
        CharacterId id) const {
        const auto runtimeIt=runtime_.find(id);
        if(runtimeIt==runtime_.end()) return MigrationPressureObservation{};
        const Character* character=findObservedCharacter(world_,id);
        if(character==nullptr || !character->alive){
            return MigrationPressureObservation{};
        }
        const SettlementPopulation population=settlementPopulation();
        return lifelens::observeMigrationPressure(
            world_,*character,runtimeIt->second.pos,&population);
    }
    EnvironmentObservation observeEnvironment(std::size_t maxResidues=64) const {
        return buildEnvironmentObservation(world_.minute,world_.environmentalResidues,maxResidues);
    }
    double environmentExposureAt(GridPos pos) const {
        return world_.environmentalResidues.exposureAt(pos);
    }
    ResidentCivilizationObservation observeResidentCivilization(CharacterId id) const {
        const Character* character=findObservedCharacter(world_,id);
        return character==nullptr
            ? ResidentCivilizationObservation{}
            : buildResidentCivilizationObservation(world_,socialKnowledge_,*character);
    }
    CivilizationWorldObservation observeCivilizationWorld(std::size_t maxRecentDiscoveries=32) const {
        return buildCivilizationWorldObservation(world_,socialKnowledge_,maxRecentDiscoveries);
    }
    SocietyWorldObservation observeSocietyWorld() const {
        return buildSocietyWorldObservation(
            world_,socialKnowledge_,&households_);
    }
    SettlementNetworkObservation observeSettlementNetwork() const {
        const SettlementPopulation population=settlementPopulation();
        return lifelens::observeSettlementNetwork(world_,&population);
    }
    SettlementLifecycleObservation observeSettlementLifecycle() const {
        const SettlementPopulation population=settlementPopulation();
        return lifelens::observeSettlementLifecycle(world_,population);
    }
    HouseholdMigrationPlan observeHouseholdMigrationPlan() const {
        const SettlementPopulation population=settlementPopulation();
        return lifelens::chooseHouseholdMigrationPlan(
            world_,households_,population,&acceptedCognitiveDecisions_);
    }
    SettlementKnowledgeNetworkObservation observeSettlementKnowledgeNetwork() const {
        const SettlementPopulation population=settlementPopulation();
        return lifelens::observeSettlementKnowledgeNetwork(
            world_,population);
    }
    SettlementProductionNetworkObservation observeSettlementProductionNetwork() const {
        const SettlementPopulation population=settlementPopulation();
        return lifelens::observeSettlementProductionNetwork(
            world_,population);
    }
    SettlementGroupRelationsObservation observeSettlementGroupRelations() const {
        const SettlementPopulation population=settlementPopulation();
        const SettlementNetworkObservation network=
            lifelens::observeSettlementNetwork(
                world_,&population);
        return lifelens::observeSettlementGroupRelations(
            world_,relationships_,socialKnowledge_,
            network,population);
    }
    SettlementTradeNetworkObservation observeSettlementTradeNetwork() const {
        const SettlementPopulation population=settlementPopulation();
        const SettlementNetworkObservation network=
            lifelens::observeSettlementNetwork(world_,&population);
        return lifelens::observeSettlementTradeNetwork(
            world_,socialKnowledge_,network,population);
    }
    CivilizationWorldObservation observeCivilizationWorldWindow(
        ChunkCoord center,
        int radiusChunks,
        std::size_t maxRecentDiscoveries=32) const
    {
        CivilizationResourceObservationWindow window;
        window.center=center;
        window.radiusChunks=std::max(0,radiusChunks);
        return buildCivilizationWorldObservation(
            world_,
            socialKnowledge_,
            maxRecentDiscoveries,
            &window);
    }
private:
    SettlementPopulation settlementPopulation() const;
    bool sleepFacilityHasCapacityFor(
        CharacterId requester,
        const ConstructedFacility& facility) const;
    const ConstructedFacility* nearestAvailableOperationalSleepFacility(
        CharacterId requester,
        GridPos from,
        SleepDiagnosticCounters* diagnostics=nullptr) const;
    struct Runtime {
        Goal goal=Goal::Idle;
        std::vector<Action> plan;
        std::size_t actionIndex=0;
        GridPos pos{};
        bool announced=false;
        Goal lastGoal=Goal::Idle;
        int repeatCount=0;
        int consecutiveFailures=0;
        int penaltyUntilMinute=0;
        int socialCooldownUntilMinute=0;
        bool socialActive=false;
        SocialIntent socialIntent=SocialIntent::None;
        CharacterId socialTarget=0;
        PendingContextAction pendingContext{};
        ResidentSuspendedGatherGoal suspendedGather{};
        ResidentGatherProspect gatherProspect{};
        ResidentProductionPlan productionPlan{};
        TradeJourneyState tradeJourney{};
        DependentEscortState dependentEscort{};
    DependentRestState dependentRest{};

        // Headless/Core-owned locomotion continuation state. Save/restore
        // persists this because route choice/index affects deterministic future
        // simulation truth; presentation transforms remain separate.
        std::vector<GridPos> navigationRoute;
        std::size_t navigationRouteIndex=0;
        GridPos navigationTarget{};
        int navigationArrivalRadius=0;
        bool navigationHasTarget=false;
        bool navigationArrived=false;
        bool navigationRouteFailed=false;

        // Presentation provenance for the civilization action that actually
        // executed. Intentionally omitted from SimulationRuntimeSnapshot so
        // save/restore never replays stale work animations.
        bool civilizationActive=false;
        bool civilizationReadRecordCompleted=false;
        CivilizationEvent civilizationEvent{};
        double civilizationGatherHungerAtSelection=-1.0;
        int civilizationActivityMinute=-1;
        ResourceNodeId civilizationResourceNode=0;
        StorageId civilizationStorage=0;
        bool civilizationHasSpatialTarget=false;
        GridPos civilizationTargetPos{};
        std::uint64_t civilizationSanitationSiteId=0;
    };
    bool sleepDiagnosticsEnabled_=false;
    std::unordered_map<CharacterId,SleepDiagnosticCounters> sleepDiagnostics_;
    void closeDiagnosticSleepSession(CharacterId id,double need,SleepDiagnosticEnd reason);
    void recordDiagnosticSleepMinute(const Character& c,double recovery,const SleepEnvironmentEvaluation& environment,bool protectedSleep);
    bool completionReceiptObservationEnabled_=false;
    std::vector<CompletionReceipt> completionReceipts_;
    void appendCompletionReceipt(CompletionReceipt receipt);
    CompletionReceipt makeActionCompletionReceipt(
        const Character& c,const Runtime& r,
        CompletionReceiptOutcome outcome,CompletionReceiptReason reason) const;
    void recordCompletionInterruption(
        Character& c,Runtime& r,CompletionReceiptReason reason);
    void recordPendingFeedInterruption(
        Character& c,Runtime& r,CompletionReceiptReason reason);
    void recordCompletionFailure(Character& c,Runtime& r);
    const SimulationRuleset ruleset_;
    World world_;
    RelationshipBook relationships_;
    GenealogyBook genealogy_;
    RomanceBook romances_;
    HouseholdBook households_;
    PregnancyBook pregnancies_;
    BirthBook births_;
    SocialKnowledgeBook socialKnowledge_;
    std::vector<AcceptedCognitiveDecision> acceptedCognitiveDecisions_;
    std::vector<CognitiveCausalTrace> cognitiveCausalJournal_;
    void recordCognitiveProposal(const AcceptedCognitiveDecision&,bool,CognitiveTraceRejection);
    void recordCognitiveStep(const AcceptedCognitiveDecision&,const PendingContextAction&,CognitiveTraceSource=CognitiveTraceSource::Planner);
    bool inheritCognitiveStep(CharacterId,std::uint64_t,const PendingContextAction&,const AcceptedCognitiveDecision* selectedOrigin=nullptr);
    void recordPreferredCognitiveStep(CharacterId,const PendingContextAction&,CognitiveIntentKind,CharacterId);
    void finishCognitiveStep(CharacterId,std::uint64_t,CognitiveStepResult,const std::string&,bool=false,const CognitiveLearningEvidence& = {});
    void reconcileCognitiveSteps();
    void recordCognitiveExchange(CharacterId,CharacterId,std::uint64_t,const CognitiveLearningEvidence&);
    struct CognitiveRequestReceipt {
        CharacterId actor=0;
        WorldSeed worldSeed=0;
        PopulationSeed populationSeed=0;
        WorldGenerationVersion generationVersion=0;
        int minute=0;
        CognitiveTriggerKind trigger=CognitiveTriggerKind::None;
        std::uint64_t fingerprint=0;
    };
    std::deque<CognitiveRequestReceipt> issuedCognitiveRequests_;
    bool recordAcceptedCognitiveProposal(
        const CognitiveRequest& current,const CognitiveProposal& proposal,
        const std::string& backendIdentity,const std::string& rationaleDigest,
        int observedMinute,std::uint64_t observedFingerprint,
        CognitiveTraceRejection forcedRejection=CognitiveTraceRejection::None);
    std::unordered_map<CharacterId,Runtime> runtime_;
    // Health fatalities are computed and consumed inside the same daily Core
    // transition. They are runtime transition state, never a second save truth.
    std::unordered_map<CharacterId,HealthFatalCause> pendingHealthFatality_;
    std::vector<EventCallback> callbacks_;
    std::vector<CoreContextOutcomeCallback> contextOutcomeCallbacks_;
    std::vector<std::string> logs_;
    std::vector<SocialCommunicationObservation> recentSocialEvents_;
    std::uint64_t nextContextActionToken_=InitialContextActionToken;
    std::uint64_t nextSocialEventSequence_=1;
    static constexpr std::size_t MaxRecentSocialEvents=64;
    void emit(const std::string& message);
    void emitCoreContextOutcome(
        Character& actor,
        const PendingContextAction& action,
        CharacterId target,
        CoreContextOutcomeCode code);
    void recordSocialEvent(const SocialEvent& event){
        if(event.actor==0 || event.recipient==0) return;
        recentSocialEvents_.push_back(
            makeSocialCommunicationObservation(event,nextSocialEventSequence_++));
        if(recentSocialEvents_.size()>MaxRecentSocialEvents){
            recentSocialEvents_.erase(
                recentSocialEvents_.begin(),
                recentSocialEvents_.begin()+static_cast<std::ptrdiff_t>(
                    recentSocialEvents_.size()-MaxRecentSocialEvents));
        }
    }
    std::uint64_t issueContextActionToken(){
        return consumeContextActionToken(nextContextActionToken_);
    }
    void clearRecentSocialEvents(){
        recentSocialEvents_.clear();
        nextSocialEventSequence_=1;
    }
    std::string stamp() const;
    SmartObject* objectById(ObjectId id);
    void beginPlan(Character& c,Runtime& r);
    void advanceAction(Character& c,Runtime& r,bool& appliedSleepRecovery);
    void failPlan(Character& character,Runtime& r);
    void cancelRuntimeActivityForCriticalReplan(
        Character& character,Runtime& r,
        CompletionReceiptReason reason=CompletionReceiptReason::CriticalSurvivalPreemption);
    bool preemptForCriticalSurvival(Character& character,Runtime& r);
    void clearRuntimeActivity(Runtime& r,
        CompletionReceiptReason reason=CompletionReceiptReason::RuntimeActivityCleared);
    void clearNavigation(Runtime& r);
    bool advanceNavigation(CharacterId moverId,Runtime& r,GridPos target,int arrivalRadius);
    bool advancePendingContext(Character& actor,Runtime& runtime);
    enum class CaregiverRole { Ineligible, BiologicalParent, ExistingFallback };
    static CaregiverRole existingCaregiverRole(
        const World& world,const HouseholdBook& households,
        const GenealogyBook& genealogy,const Character& actor,
        const Character* child);
    void syncDependentEscort(CharacterId actor,Runtime& runtime);
    bool resumeDependentEscort(Character& actor,Runtime& runtime);
    bool resumeTradeJourney(Character& actor,Runtime& runtime);
    void transitionTradeJourneyToReturn(
        Character& actor,
        Runtime& runtime,
        const char* reason);
    void cancelTradeJourney(
        Character& actor,
        Runtime& runtime,
        const char* reason);
    bool completeContextAction(Character& actor,Runtime& runtime,std::uint64_t token,GridPos resolvedPosition);
    void maintainProductionPlan(Character&,Runtime&);
    bool chooseProductionContinuation(Character&,Runtime&,UnifiedUtilityDecision&,const AcceptedCognitiveDecision*&);
    void recordProductionStep(Character&,Runtime&,PendingContextAction&,const AcceptedCognitiveDecision*);
    void finishProductionStep(CharacterId,std::uint64_t,CognitiveStepResult,const std::string&,bool);
    bool tryCivilizationDecision(
        Character& c,
        Runtime& r,
        const UnifiedUtilityDecision* precomputed=nullptr,
        const AutonomousGoalCandidate* personalGoal=nullptr,
        const ResidentGatherGoalLink* continuation=nullptr,
        const GridPos* knownTarget=nullptr,
        const AcceptedCognitiveDecision* cognitiveOrigin=nullptr);
    bool recoverGatherGoal(Character& actor,Runtime& runtime,
        const PendingContextAction& previous,bool actualFailure,bool predictive=false,
        int minimumAlternativeQuantity=1,bool exhaustedForProspect=false);
    bool beginGatherProspect(Character& actor,Runtime& runtime,const PendingContextAction& failed);
    bool advanceGatherProspect(Character& actor,Runtime& runtime);
    void endGatherProspect(Character& actor,Runtime& runtime,const char* reason);
    bool gatherProspectingEnabled_=true;
    bool resumeSuspendedGatherGoal(Character& actor,Runtime& runtime);
    bool reassessGatherGoal(Character& actor,Runtime& runtime);
    void reportGatherGoalResult(Character& actor,const PendingContextAction& pending,
        int inventoryBefore,int resourceBefore,const char* outcome);
    bool trySocialDecision(
        Character& c,
        Runtime& r,
        const UnifiedUtilityDecision* precomputed=nullptr,
        const AcceptedCognitiveDecision* cognitiveOrigin=nullptr);
    void processCivilizationKnowledgeEvent(Character& actor,CivilizationEvent& event);
    void advanceCivilizationKnowledgeTeaching();
    void advanceSocietyExchange();
    void advanceSocietyInstitutions();
    void advanceSocietyRecordkeeping();
    void advanceHouseholdMigration();
    void advanceDependentCare();
    void advanceDependentRest(Character& child,Runtime& runtime);
    void advanceAutonomousFamilyProgression();
    void updatePregnanciesAndBirths();
    void advanceDailyPopulationHealth();
    void evaluateDailyMortality();
    void evaluateDailyFamilyTransitions();
    void resolveFamilyPlanningInteraction(Character& proposer,Character& recipient,
        const PendingContextAction& pending);
    CharacterId nextCharacterId() const;
    HouseholdId nextHouseholdId() const;
    std::string makeChildName(Sex sex,CharacterId childId) const;
};

inline bool Simulation::completeExternalPhysicalAction(
    CharacterId id,
    bool emergencyFallback,
    GridPos resolvedPosition,
    SanitationSiteId sanitationSiteId)
{
    if(!world_.externalPhysicalExecution) return false;

    auto runtimeIt=runtime_.find(id);
    if(runtimeIt==runtime_.end()) return false;

    Character* character=nullptr;
    for(auto& candidate:world_.characters){
        if(candidate.id==id){ character=&candidate; break; }
    }
    if(character==nullptr || !character->alive) return false;

    Runtime& runtime=runtimeIt->second;
    if(runtime.socialActive || runtime.goal==Goal::Idle || runtime.plan.empty()) return false;

    const bool primitiveSanitation=sanitationSiteId!=0;
    const PrimitiveSanitationSite* sanitationSite=nullptr;
    if(primitiveSanitation){
        if(runtime.goal!=Goal::UseToilet || emergencyFallback) return false;
        sanitationSite=findPrimitiveSanitationSite(
            world_.primitiveSanitationSites,sanitationSiteId);
        if(sanitationSite==nullptr || !sanitationSite->active
           || !validPrimitiveSanitationSiteKind(sanitationSite->kind)
           || sanitationSite->pos.x!=resolvedPosition.x
           || sanitationSite->pos.y!=resolvedPosition.y) return false;
    }

    // Food/water/hygiene provisions are never synthesized by presentation.
    // Core must own the consumable before it can acknowledge the outcome.
    if(runtime.goal==Goal::Eat && !character->civilization.inventory.remove(
        ItemKind::RawMaterial,MaterialKind::PlantFood,1)) return false;
    if(runtime.goal==Goal::Drink || runtime.goal==Goal::Wash){
        if(portableWaterCount(character->civilization.inventory)>0){
            if(!consumePortableWater(
                    character->civilization.inventory,1)){
                return false;
            }
        }else{
            ResourceNode* directWater=naturalWaterNodeAtAccess(world_,resolvedPosition);
            if(directWater==nullptr) return false;
            --directWater->quantity;
            if(runtime.goal==Goal::Drink){
                const double waterExposure=world_.environmentalResidues.exposureAt(resolvedPosition);
                recordContaminatedWaterExposure(
                    character->health,waterExposure,world_.minute);
                // External Planner uses one non-settling Idle sentinel at
                // INT_MAX, distinct from ordinary Goal::Idle five-tick plans.
                // Its exhausted/ambiguous short tail cannot establish this
                // additional payment. Existing physical ACK clears the live
                // plan after settlement; never use post-ACK escort syncing
                // as evidence that a child was already at the water source.
                if(emergencyFallback && !runtime.pendingContext.active()
                   && runtime.plan.size()==1 && runtime.actionIndex==0
                   && runtime.plan.front().type==ActionType::Idle
                   && runtime.plan.front().objectId==0
                   && runtime.plan.front().remainingTicks>5
                   && runtime.navigationHasTarget && runtime.navigationArrived
                   && runtime.navigationTarget.x==resolvedPosition.x
                   && runtime.navigationTarget.y==resolvedPosition.y
                   && runtime.pos.x==resolvedPosition.x && runtime.pos.y==resolvedPosition.y
                   && runtime.dependentEscort.active()
                   && runtime.dependentEscort.child!=id && directWater->quantity>0){
                    const auto childId=runtime.dependentEscort.child;
                    const auto held=runtime_.find(childId);
                    if(held!=runtime_.end() && held->second.pos.x==resolvedPosition.x
                       && held->second.pos.y==resolvedPosition.y){
                        auto child=std::find_if(world_.characters.begin(),world_.characters.end(),
                            [childId](const Character& candidate){return candidate.id==childId;});
                        if(child!=world_.characters.end() && child->alive
                           && requiresDirectCare(child->lifeStage)
                           && child->needs.thirst>ParentingFeedNeedThreshold
                           && child->needs.thirst>=ruleset_.utilityAI.urgentThreshold){
                            --directWater->quantity;
                            child->needs.apply({0,-ParentingWaterRelief,0,0,0});
                            recordContaminatedWaterExposure(child->health,waterExposure,world_.minute);
                            emit(character->name+" gave "+child->name+" water at the source");
                        }
                    }
                }
            }
        }
    }

    const Needs beforeNeeds=character->needs;
    const PrimitiveSanitationSiteKind sanitationKind=sanitationSite!=nullptr
        ? sanitationSite->kind
        : PrimitiveSanitationSiteKind::DesignatedArea;
    ConstructedFacility* settlementSleepFacility=nullptr;
    if(runtime.goal==Goal::Sleep && emergencyFallback){
        settlementSleepFacility=
            bestOperationalSleepFacility(world_,resolvedPosition,0);
        if(settlementSleepFacility!=nullptr
           && !sleepFacilityHasCapacityFor(
               id,*settlementSleepFacility)){
            return false;
        }
    }

    const double sleepRecoveryPerMinute=runtime.goal==Goal::Sleep
        ? sleepRecoveryPerMinuteAt(
            world_,resolvedPosition,settlementSleepFacility)
        : 0.0;
    const int duration=primitiveSanitation
        ? primitiveSanitationUseDurationTicks(sanitationKind)
        : (runtime.goal==Goal::Sleep
            ? sleepDurationWithoutConcurrentHealthPressure(
                *character,sleepRecoveryPerMinute,ruleset_.needs)
            : (emergencyFallback
                ? emergencyUseDurationTicks(runtime.goal)
                : facilityUseDurationTicks(runtime.goal)));
    const NeedsDelta effect=primitiveSanitation
        ? primitiveSanitationUseEffectPerTick(sanitationKind)
        : (runtime.goal==Goal::Sleep
            ? NeedsDelta{0,0,-sleepRecoveryPerMinute,0,0}
            : (emergencyFallback
                ? emergencyUseEffectPerTick(runtime.goal)
                : facilityUseEffectPerTick(runtime.goal)));
    for(int tick=0;tick<std::max(1,duration);++tick){
        character->needs.apply(effect);
    }
    if(settlementSleepFacility!=nullptr){
        recordFacilityUse(
            *settlementSleepFacility,
            character->id,
            world_.minute);
        applyFacilityWear(
            *settlementSleepFacility,
            facilityWearPerUse(settlementSleepFacility->kind));
    }

    // World is the physical resolver, so Core records environmental consequence
    // at the actual acknowledged world-grid position rather than independently
    // choosing a second position that could disagree with what the player saw.
    runtime.pos=resolvedPosition;
    syncDependentEscort(id,runtime);
    if(runtime.goal==Goal::UseToilet && (emergencyFallback || primitiveSanitation)){
        // #79 compatibility contract: recordDesignatedSanitationSiteUse remains
        // the designated-area wrapper; the generalized path below accepts both
        // DesignatedArea and DugPit without changing site identity/GridPos.
        if(primitiveSanitation && !recordPrimitiveSanitationSiteUse(
            world_.primitiveSanitationSites,sanitationSiteId,resolvedPosition)) return false;
        const double residueIntensity=primitiveSanitation
            ? primitiveSanitationResidueIntensity(sanitationKind)
            : 0.42;
        const int residueRadius=primitiveSanitation
            ? primitiveSanitationResidueRadiusTiles(sanitationKind)
            : 3;
        const auto& residue=world_.environmentalResidues.deposit(
            EnvironmentalResidueKind::HumanWaste,resolvedPosition,character->id,
            world_.minute,1.0,residueIntensity,residueRadius);
        const double hygieneBurden=primitiveSanitation
            ? primitiveSanitationHygieneBurden(sanitationKind)
            : 0.025;
        character->needs.hygiene=Needs::clamp01(character->needs.hygiene+hygieneBurden);
        emit(character->name+" left sanitation residue id="+std::to_string(residue.id));
    }

    applyNeedResolutionEmotion(*character,beforeNeeds,runtime.goal);

    const EnvironmentalExposureResult exposure=perceiveEnvironmentalContamination(
        *character,world_.environmentalResidues,resolvedPosition,world_.minute);
    if(exposure.memoryRecorded){
        emit(character->name+" noticed unsanitary surroundings at ("+
             std::to_string(resolvedPosition.x)+","+std::to_string(resolvedPosition.y)+")");
    }
    if(exposure.sanitationProblemNewlyRecognized){
        emit(character->name+" recognized recurring human-waste contamination as a sanitation problem");
    }

    if(primitiveSanitation){
        emit(character->name+" completed "+std::string(goalName(runtime.goal))+
             " at primitive sanitation site="+std::to_string(sanitationSiteId));
    }else if(settlementSleepFacility!=nullptr){
        emit(character->name+" completed Sleep at settlement facility="+
             std::to_string(settlementSleepFacility->id));
    }else{
        emit(character->name+" completed "+std::string(goalName(runtime.goal))+
             (emergencyFallback ? " via emergency fallback" : " via world affordance"));
    }

    runtime.plan.clear();
    runtime.actionIndex=0;
    runtime.announced=false;
    runtime.consecutiveFailures=0;
    return true;
}

}

