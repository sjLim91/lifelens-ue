#include "lifelens/ResidentProductionPlanCodec.h"
#include "lifelens/ArtifactSnapshotCodec.h"
#include "lifelens/NaturalEcologyValidation.h"
#include "lifelens/DependentEscortSnapshotCodec.h"
#include "lifelens/DependentRestSnapshotCodec.h"
#include "lifelens/AutonomousGoalActionLinkSnapshotCodec.h"
#include "lifelens/ResidentGatherGoalSnapshotCodec.h"
#include "lifelens/ResidentCognitiveActionLinkSnapshotCodec.h"
#include "lifelens/Simulation.h"
#include "lifelens/CoreNavigation.h"
#include "lifelens/CivilizationSnapshotCodec.h"
#include "lifelens/WorldGenerationSnapshotCodec.h"

#include <algorithm>
#include <cmath>
#include <unordered_set>

namespace lifelens {
namespace {

bool validateSnapshot(const SimulationStateSnapshot& snapshot,std::string* error)
{
    const auto fail=[&](const char* message){
        if(error) *error=message;
        return false;
    };

    if(!validProductionPlans(snapshot))return fail("invalid resident production plan");
    if(!validDependentRests(snapshot))return fail("invalid dependent rest state");
    if(!validArtifactWorld(snapshot.world))return fail("invalid artifact state");
    if(!validDependentEscorts(snapshot))return fail("invalid dependent escort state");
    if(snapshot.version!=SimulationSnapshotVersion) return fail("unsupported snapshot version");
    if(!validSimulationRuleset(snapshot.ruleset)) return fail("snapshot contains invalid simulation ruleset");
    if(snapshot.world.seed==0) return fail("snapshot world seed must be nonzero");
    if(!validEarthScenarioState(snapshot.world.earthScenario,snapshot.world.genesisIdentity()))
        return fail("invalid Earth scenario binding");
    if(snapshot.nextContextActionToken==0)
        return fail("snapshot next context action token must be nonzero");
    if(snapshot.world.minute<0) return fail("snapshot minute must be nonnegative");
    if(!validCognitiveDecisionJournal(snapshot.acceptedCognitiveDecisions,snapshot.world))
        return fail("invalid accepted cognition decision journal");

    if(!validCognitiveCausalJournal(snapshot.cognitiveCausalJournal,snapshot.world,snapshot.acceptedCognitiveDecisions))
        return fail("invalid cognitive causal journal");

    std::unordered_set<CharacterId> characterIds;
    for(const auto& character:snapshot.world.characters){
        if(character.id==0) return fail("snapshot contains zero character id");
        if(!characterIds.insert(character.id).second) return fail("snapshot contains duplicate character id");
        if(!validateIndividualCivilizationState(character.civilization,character.id))
            return fail("snapshot contains invalid character civilization state");
        // Per-minute hunger/thirst/bladder derivation is Needs::decay with the
        // character's metabolism multiplier. Reject persisted physiology that
        // escapes [0,1] or makes that basal decay freeze/invert.
        if(!validPhysiologyState(
               character.needs,
               character.baseMetabolism,character.metabolism,
               character.baseSleepTendency,character.sleepTendency))
            return fail("snapshot contains invalid character physiology state");
    }

    std::unordered_set<ResourceNodeId> resourceIds;
    for(const auto& node:snapshot.world.resourceNodes){
        if(node.id==0) return fail("snapshot contains zero resource node id");
        if(!resourceIds.insert(node.id).second) return fail("snapshot contains duplicate resource node id");
        if(!validMaterialKind(node.material) || node.material==MaterialKind::Unknown)
            return fail("snapshot contains invalid resource material");
        if(node.quantity<0 || node.maxQuantity<node.quantity || node.regenerationPerDay<0)
            return fail("snapshot contains invalid resource quantity");
    }

    std::unordered_set<StorageId> storageIds;
    for(const auto& storage:snapshot.world.storageSites){
        if(storage.id==0) return fail("snapshot contains zero storage id");
        if(!storageIds.insert(storage.id).second) return fail("snapshot contains duplicate storage id");
        if(!validateInventoryState(storage.inventory)) return fail("snapshot contains invalid storage inventory");
    }
    if(!validateWorldGenerationSnapshotState(snapshot.world))
        return fail("snapshot contains invalid world generation state");

    EnvironmentalResidueField validatedResidues;
    if(!validatedResidues.restoreState(snapshot.world.environmentalResidues.all()))
        return fail("snapshot contains invalid environmental residue state");
    for(const auto& residue:snapshot.world.environmentalResidues.all()){
        if(characterIds.count(residue.sourceCharacter)==0)
            return fail("environmental residue source character is missing");
        if(residue.createdMinute>snapshot.world.minute || residue.lastUpdatedMinute>snapshot.world.minute)
            return fail("environmental residue minute is in the future");
    }

    std::unordered_set<SanitationSiteId> sanitationSiteIds;
    for(const auto& site:snapshot.world.primitiveSanitationSites){
        if(!validPrimitiveSanitationSite(site))
            return fail("snapshot contains invalid primitive sanitation site");
        if(!sanitationSiteIds.insert(site.id).second)
            return fail("snapshot contains duplicate primitive sanitation site id");
        if(characterIds.count(site.establishedBy)==0)
            return fail("primitive sanitation site establisher is missing");
        if(site.establishedMinute>snapshot.world.minute)
            return fail("primitive sanitation site establishment minute is in the future");
        if(site.improvedBy!=0 && characterIds.count(site.improvedBy)==0)
            return fail("primitive sanitation site improver is missing");
        if(site.improvedMinute>snapshot.world.minute)
            return fail("primitive sanitation site improvement minute is in the future");
    }

    for(const auto& item:snapshot.runtime){
        if(characterIds.count(item.first)==0) return fail("runtime references missing character");
        if(item.second.actionIndex>item.second.plan.size()) return fail("runtime action index exceeds plan size");
        if(item.second.navigationRouteIndex>item.second.navigationRoute.size())
            return fail("runtime navigation route index exceeds route size");
        if(item.second.socialTarget!=0 && characterIds.count(item.second.socialTarget)==0)
            return fail("runtime social target is missing");

        const TradeJourneyState& journey=item.second.tradeJourney;
        if(!validTradeJourneyState(journey))
            return fail("runtime trade journey state is invalid");
        if(journey.active){
            if(journey.partner==item.first
               || characterIds.count(journey.partner)==0)
                return fail("runtime trade journey partner is invalid");
            if(journey.legStartedMinute>snapshot.world.minute)
                return fail("runtime trade journey minute is in the future");
            const Character* actor=nullptr;
            for(const Character& candidate:snapshot.world.characters){
                if(candidate.id==item.first) actor=&candidate;
            }
            if(actor==nullptr || !actor->alive)
                return fail("runtime trade journey actor is not living");
            // The partner may have died after departure but before the
            // traveler's next tick. That is still valid persisted truth:
            // resumeTradeJourney() converts the outbound leg into a return.
        }

        if(!validResidentGatherProspectBinding(item.first,item.second,snapshot.world.minute,
               snapshot.world.externalPhysicalExecution))
            return fail("runtime gather prospect has no valid native route");
        if(item.second.gatherProspect.active()){
            const auto resident=std::find_if(snapshot.world.characters.begin(),snapshot.world.characters.end(),
                [&](const Character& c){return c.id==item.first;});
            if(resident==snapshot.world.characters.end()||!resident->alive) return fail("runtime gather prospect actor is not living");
            const auto isGround=[&](GridPos point){
                return snapshot.world.findGeneratedNaturalChunk(chunkCoordForGrid(point))
                    && coreGroundTraversable(snapshot.world,point);
            };
            if(!isGround(item.second.gatherProspect.origin)
               ||!std::all_of(item.second.navigationRoute.begin(),item.second.navigationRoute.end(),isGround))
                return fail("runtime gather prospect crosses unavailable terrain");
        }

        const PendingContextAction& pending=item.second.pendingContext;
        if(!validAttachedAutonomousGoalLink(
               item.first,pending,snapshot.world.minute))
            return fail("runtime autonomous goal action link mismatches pending Core action");
        if(!validAttachedResidentGatherGoal(item.first,pending,snapshot.world.minute))
            return fail("runtime gather goal mismatches pending Core action");
        if(!validAttachedResidentCognitiveActionLink(
               item.first,pending,snapshot.acceptedCognitiveDecisions,
               snapshot.world.minute))
            return fail("runtime cognitive goal mismatches Core token and accepted thought");
        if(!validAttachedResidentSuspendedCognitiveLink(
               item.first,item.second.suspendedGather,
               snapshot.acceptedCognitiveDecisions,snapshot.world.minute))
            return fail("runtime suspended cognition link mismatches original Core token");
        if(!validResidentSuspendedGatherGoal(
               item.first,item.second.suspendedGather,snapshot.world.minute)
           ||(item.second.suspendedGather.active()
              &&pending.gatherGoal.active()
              &&item.second.suspendedGather.goal.goalId
                  ==pending.gatherGoal.goalId))
            return fail("runtime suspended gather goal is invalid");
        const bool tokenPresent=pending.token!=0;
        const bool kindPresent=pending.kind!=ContextActionKind::None;
        if(tokenPresent!=kindPresent)
            return fail("runtime pending context token/kind mismatch");
        if(pending.active()){
            if(pending.issuedMinute<0 || pending.issuedMinute>snapshot.world.minute)
                return fail("runtime pending context minute is invalid");

            switch(pending.kind){
                case ContextActionKind::Social:
                    if(pending.social.target==0
                       || pending.social.target==item.first
                       || characterIds.count(pending.social.target)==0)
                        return fail("runtime pending social target is invalid");
                    break;
                case ContextActionKind::Parenting:
                    if(pending.parentingTarget==0
                       || characterIds.count(pending.parentingTarget)==0)
                        return fail("runtime pending parenting target is invalid");
                    break;
                case ContextActionKind::KnowledgeTeaching:
                    if(pending.knowledgeTeachingTarget==0
                       || characterIds.count(pending.knowledgeTeachingTarget)==0)
                        return fail("runtime pending teaching target is invalid");
                    break;
                case ContextActionKind::Trade: {
                    const TradeContextPayload trade=
                        tradeContextPayload(pending);
                    if(trade.partner==0
                       || trade.partner==item.first
                       || characterIds.count(trade.partner)==0
                       || trade.originSettlement==0
                       || trade.destinationSettlement==0
                       || trade.originSettlement==trade.destinationSettlement
                       || !pending.civilization.hasFacilityTarget){
                        return fail("runtime pending inter-settlement trade payload is invalid");
                    }
                    break;
                }
                case ContextActionKind::Civilization:
                case ContextActionKind::None:
                default:
                    break;
            }
        }
    }
    for(CharacterId id:characterIds){
        if(snapshot.runtime.find(id)==snapshot.runtime.end()) return fail("character is missing runtime state");
    }

    for(const auto& relationship:snapshot.relationships.all()){
        if(characterIds.count(relationship.from)==0 || characterIds.count(relationship.to)==0)
            return fail("relationship references missing character");
        if(relationship.from==relationship.to) return fail("self relationship is invalid");
    }

    for(const auto& node:snapshot.genealogy.all()){
        if(characterIds.count(node.characterId)==0) return fail("genealogy node references missing character");
        for(CharacterId id:node.parents) if(characterIds.count(id)==0) return fail("genealogy parent is missing");
        for(CharacterId id:node.children) if(characterIds.count(id)==0) return fail("genealogy child is missing");
        for(CharacterId id:node.spouses) if(characterIds.count(id)==0) return fail("genealogy spouse is missing");
    }

    for(const auto& pair:snapshot.romances.all()){
        if(characterIds.count(pair.first)==0 || characterIds.count(pair.second)==0)
            return fail("romance references missing character");
    }

    for(const auto& household:snapshot.households.all()){
        if(household.id==0) return fail("household id must be nonzero");
        for(const auto& member:household.members){
            if(characterIds.count(member.characterId)==0) return fail("household member is missing");
        }
    }

    for(const auto& pregnancy:snapshot.pregnancies.all()){
        if(characterIds.count(pregnancy.gestationalParent)==0 || characterIds.count(pregnancy.geneticPartner)==0)
            return fail("pregnancy references missing character");
    }

    for(const auto& birth:snapshot.births.all()){
        if(characterIds.count(birth.childId)==0 || characterIds.count(birth.parentA)==0 || characterIds.count(birth.parentB)==0)
            return fail("birth record references missing character");
    }

    SocialKnowledgeBook validatedKnowledge;
    if(!validatedKnowledge.restoreState(
        snapshot.socialKnowledge.facts(),snapshot.socialKnowledge.receipts()))
        return fail("snapshot contains invalid social knowledge state");

    for(const SocialFact& fact:snapshot.socialKnowledge.facts()){
        if(characterIds.count(fact.subject)==0) return fail("social fact subject is missing");
        if(fact.eventMinute<0 || fact.eventMinute>snapshot.world.minute)
            return fail("social fact minute is invalid");
    }
    for(const KnowledgeReceipt& receipt:snapshot.socialKnowledge.receipts()){
        if(characterIds.count(receipt.holder)==0 ||
           characterIds.count(receipt.originWitness)==0 ||
           characterIds.count(receipt.immediateSource)==0 ||
           characterIds.count(receipt.subject)==0)
            return fail("knowledge receipt references missing character");
        if(receipt.learnedMinute<0 || receipt.learnedMinute>snapshot.world.minute)
            return fail("knowledge receipt minute is invalid");
        for(CharacterId id:receipt.transmissionPath){
            if(characterIds.count(id)==0) return fail("knowledge path references missing character");
        }
    }

    return true;
}

} // namespace

SimulationStateSnapshot Simulation::captureSnapshot() const
{
    SimulationStateSnapshot snapshot;
    snapshot.version=SimulationSnapshotVersion;
    snapshot.ruleset=ruleset_;
    snapshot.world=world_;
    for(auto& character:snapshot.world.characters){
        if(character.civilization.character==0) character.civilization.character=character.id;
    }
    snapshot.relationships=relationships_;
    snapshot.genealogy=genealogy_;
    snapshot.romances=romances_;
    snapshot.households=households_;
    snapshot.pregnancies=pregnancies_;
    snapshot.births=births_;
    snapshot.socialKnowledge=socialKnowledge_;
    snapshot.acceptedCognitiveDecisions=acceptedCognitiveDecisions_;
    snapshot.cognitiveCausalJournal=cognitiveCausalJournal_;
    snapshot.nextContextActionToken=nextContextActionToken_;

    // Runtime logs are diagnostic/event-stream history, not simulation
    // authority. Persist only a bounded recent tail so long-lived worlds do not
    // make save size grow linearly forever. The live Simulation keeps its full
    // in-memory log for deterministic harness/audit callbacks; only the
    // snapshot payload is bounded.
    const std::size_t persistedLogCount=std::min(
        logs_.size(),MaxPersistedSnapshotLogs);
    snapshot.logs.assign(
        logs_.end()-static_cast<std::ptrdiff_t>(persistedLogCount),
        logs_.end());

    snapshot.runtime.reserve(runtime_.size());
    for(const auto& item:runtime_){
        const Runtime& source=item.second;
        SimulationRuntimeSnapshot target;
        target.goal=source.goal;
        target.plan=source.plan;
        target.actionIndex=source.actionIndex;
        target.pos=source.pos;
        target.announced=source.announced;
        target.lastGoal=source.lastGoal;
        target.repeatCount=source.repeatCount;
        target.consecutiveFailures=source.consecutiveFailures;
        target.penaltyUntilMinute=source.penaltyUntilMinute;
        target.socialCooldownUntilMinute=source.socialCooldownUntilMinute;
        target.socialActive=source.socialActive;
        target.socialIntent=source.socialIntent;
        target.socialTarget=source.socialTarget;
        target.pendingContext=source.pendingContext;
        target.suspendedGather=source.suspendedGather;
        target.gatherProspect=source.gatherProspect;
        target.productionPlan=source.productionPlan;
        target.tradeJourney=source.tradeJourney;
        target.dependentEscort=source.dependentEscort;
        target.dependentRest=source.dependentRest;
        target.navigationRoute=source.navigationRoute;
        target.navigationRouteIndex=source.navigationRouteIndex;
        target.navigationTarget=source.navigationTarget;
        target.navigationArrivalRadius=source.navigationArrivalRadius;
        target.navigationHasTarget=source.navigationHasTarget;
        target.navigationArrived=source.navigationArrived;
        target.navigationRouteFailed=source.navigationRouteFailed;
        snapshot.runtime.emplace(item.first,std::move(target));
    }
    return snapshot;
}

bool Simulation::restoreSnapshot(const SimulationStateSnapshot& snapshot,std::string* error)
{
    if(!validateSnapshot(snapshot,error)) return false;
    if(!validNaturalEcology(snapshot.world)){
        if(error) *error="invalid natural ecology state";
        return false;
    }
    if(!sameSimulationRuleset(snapshot.ruleset,ruleset_)){
        if(error) *error="snapshot ruleset does not match simulation ruleset";
        return false;
    }

    // A legacy token describes a possible pickup, not recorded custody.
    // Evaluate the same physical contact and existing care qualification
    // for both the current candidate and competing unrecorded candidates.
    const auto eligibleLegacyEscort=[&](CharacterId id,const SimulationRuntimeSnapshot& source){
        const auto& pending=source.pendingContext;
        if(source.dependentEscort.active()
           ||pending.kind!=ContextActionKind::Parenting
           ||pending.parentingAction!=ParentingAction::ToiletAssist
           ||pending.sanitationSiteId==0 ||!pending.civilization.hasFacilityTarget)return false;
        const auto child=snapshot.runtime.find(pending.parentingTarget);
        if(child==snapshot.runtime.end()
           ||child->second.pos.x!=source.pos.x ||child->second.pos.y!=source.pos.y)return false;
        // Do not materialize an unrecorded claim which would violate the
        // existing validDependentEscorts / validDependentRests contracts.
        // A known rest remains recorded, and a missing site is not invented.
        if(id==pending.parentingTarget ||child->second.dependentRest.active()
           ||findPrimitiveSanitationSite(snapshot.world.primitiveSanitationSites,
                pending.sanitationSiteId)==nullptr)return false;
        const auto* actor=findObservedCharacter(snapshot.world,id);
        const auto* dependent=findObservedCharacter(snapshot.world,pending.parentingTarget);
        return actor && existingCaregiverRole(snapshot.world,snapshot.households,
            snapshot.genealogy,*actor,dependent)!=CaregiverRole::Ineligible;
    };

    std::unordered_map<CharacterId,Runtime> restoredRuntime;
    restoredRuntime.reserve(snapshot.runtime.size());
    for(const auto& item:snapshot.runtime){
        const SimulationRuntimeSnapshot& source=item.second;
        Runtime target;
        target.goal=source.goal;
        target.plan=source.plan;
        target.actionIndex=source.actionIndex;
        target.pos=source.pos;
        target.announced=source.announced;
        target.lastGoal=source.lastGoal;
        target.repeatCount=source.repeatCount;
        target.consecutiveFailures=source.consecutiveFailures;
        target.penaltyUntilMinute=source.penaltyUntilMinute;
        target.socialCooldownUntilMinute=source.socialCooldownUntilMinute;
        target.socialActive=source.socialActive;
        target.socialIntent=source.socialIntent;
        target.socialTarget=source.socialTarget;
        target.pendingContext=source.pendingContext;
        target.suspendedGather=source.suspendedGather;
        target.gatherProspect=source.gatherProspect;
        target.productionPlan=source.productionPlan;
        target.tradeJourney=source.tradeJourney;
        target.dependentEscort=source.dependentEscort;
        target.dependentRest=source.dependentRest;
        const auto& legacy=source.pendingContext;
        if(eligibleLegacyEscort(item.first,source)){
            // Recorded custody remains authoritative; lower ID wins only
            // between equally eligible unrecorded claims on this child.
            const bool claimed=std::any_of(snapshot.runtime.begin(),snapshot.runtime.end(),
                [&](const auto& other){
                    if(other.first==item.first)return false;
                    return other.second.dependentEscort.child==legacy.parentingTarget
                        ||(other.first<item.first
                           &&other.second.pendingContext.parentingTarget==legacy.parentingTarget
                           &&eligibleLegacyEscort(other.first,other.second));
                });
            if(!claimed)
                target.dependentEscort={legacy.parentingTarget,
                    legacy.civilization.facilityTargetPos,legacy.sanitationSiteId,
                    legacy.issuedMinute,legacy.civilization.quantity==2};
        }
        target.navigationRoute=source.navigationRoute;
        target.navigationRouteIndex=source.navigationRouteIndex;
        target.navigationTarget=source.navigationTarget;
        target.navigationArrivalRadius=source.navigationArrivalRadius;
        target.navigationHasTarget=source.navigationHasTarget;
        target.navigationArrived=source.navigationArrived;
        target.navigationRouteFailed=source.navigationRouteFailed;
        restoredRuntime.emplace(item.first,std::move(target));
    }

    world_=snapshot.world;
    world_.wildlifePlantIndex=WildlifePlantPositionIndex{};
    relationships_=snapshot.relationships;
    genealogy_=snapshot.genealogy;
    romances_=snapshot.romances;
    households_=snapshot.households;
    pregnancies_=snapshot.pregnancies;
    births_=snapshot.births;
    socialKnowledge_=snapshot.socialKnowledge;
    acceptedCognitiveDecisions_=snapshot.acceptedCognitiveDecisions;
    cognitiveCausalJournal_=snapshot.cognitiveCausalJournal;
    issuedCognitiveRequests_.clear();
    nextContextActionToken_=snapshot.nextContextActionToken;
    runtime_=std::move(restoredRuntime);
    logs_=snapshot.logs;

    // Recent social communication is presentation provenance, not persisted
    // simulation truth. Clearing it prevents old speech bubbles / feed entries
    // from replaying after a load.
    clearRecentSocialEvents();

    if(error) error->clear();
    return true;
}

} // namespace lifelens
