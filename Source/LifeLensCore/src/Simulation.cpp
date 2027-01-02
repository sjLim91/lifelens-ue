#include "lifelens/NaturalEcologyLifecycle.h"
#include "lifelens/Simulation.h"
#include "lifelens/WaterSourceExperience.h"
#include "lifelens/AutonomousSocialGoalRouting.h"
#include "lifelens/ResidentAIExistingAffordance.h"
#include "lifelens/ResidentSensedResourceAgency.h"
#include "lifelens/ResidentNativeGatherLearning.h"
#include "lifelens/ResidentLiveRecoveryEvidence.h"
#include "lifelens/ResidentLiveSuccessLearningEvidence.h"
#include "lifelens/ResidentGatherRouteRecovery.h"
#include "lifelens/ResidentGatherAssessment.h"
#include "lifelens/ResidentAICompletedPlanGuard.h"
#include "lifelens/ResidentCognitiveActionLinkSnapshotCodec.h"
#include "lifelens/ResidentUnifiedAgency.h"
#include "lifelens/ResidentCognitiveCarePreference.h"
#include "lifelens/ResidentContextOutcomeLearning.h"
#include "lifelens/ResidentPredatorResponse.h"
#include "lifelens/ResidentLocalResourceMemory.h"
#include "lifelens/CoreNavigation.h"
#include "lifelens/CultivationProgression.h"
#include "lifelens/FamilyProgression.h"
#include "lifelens/PostpartumRecovery.h"
#include "lifelens/InitialPopulation.h"
#include "lifelens/ResidentGatherProspectGeometry.h"
#include "lifelens/InitialPopulationPlacement.h"
#include "lifelens/EmotionRuntime.h"
#include "lifelens/PrimitiveFireProgression.h"
#include <algorithm>
#include <array>
#include <iomanip>
#include <limits>
#include <sstream>
#include <utility>
namespace lifelens {
namespace {

constexpr int FamilyPlanningLocalRadius=6;

// Retire the expired Comfort token without disturbing a different route.
// Both the last destination and the moving recipient's current cell can
// belong to the original approach rather than another action.
template<typename RuntimeState,typename Runtimes>
bool expiredComfortHasIndependentRoute(const RuntimeState& rt,int minute,const Runtimes& all)
{
    const auto& p=rt.pendingContext;
    if(!rt.navigationHasTarget ||p.kind!=ContextActionKind::Social
       ||p.social.intent!=SocialIntent::Comfort ||!contextActionExpired(p,minute))return false;
    if(!rt.plan.empty() ||rt.dependentEscort.active() ||rt.gatherProspect.active() ||rt.tradeJourney.active)
        return true;
    if(!p.hasSpatialTarget)return false;
    if(rt.navigationArrivalRadius!=1)return true;
    const auto recipient=all.find(p.social.target);
    return recipient!=all.end() && !sameGridPos(rt.navigationTarget,p.targetPos)
        && !sameGridPos(rt.navigationTarget,recipient->second.pos);
}

// A conflicting, already-assigned route must not be replaced or erased by
// an expired construction request. The ordinary same-owner work path remains
// separate; this does not turn waiting, cancellation, or distance into labor.
template<typename RuntimeState>
bool expiredWorkHasIndependentRoute(const RuntimeState& rt,const Character& actor,int minute)
{
    const auto& p=rt.pendingContext;
    if(p.kind!=ContextActionKind::Civilization
       || p.civilization.intent!=CivilizationIntent::Craft
       || p.civilization.facilityAction!=FacilityBuildAction::Work
       || !contextActionExpired(p,minute)) return false;
    if(!rt.navigationHasTarget){
        // A resident can drink carried water in place. An expired Work
        // request must not create a new construction route over that plan.
        if(rt.goal!=Goal::Drink || rt.actionIndex>=rt.plan.size()) return false;
        const auto& current=rt.plan[rt.actionIndex];
        return current.type==ActionType::EmergencyUse && current.objectId==0
            && current.remainingTicks==emergencyUseDurationTicks(Goal::Drink)
            && portableWaterCount(actor.civilization.inventory)>0;
    }
    return !rt.plan.empty() || rt.dependentEscort.active()
        || rt.gatherProspect.active() || rt.tradeJourney.active
        || (p.hasSpatialTarget && (!sameGridPos(rt.navigationTarget,p.targetPos)
                                    || rt.navigationArrivalRadius!=1));
}

template<typename RuntimeState>
void setEscortedDependentPosition(RuntimeState& child,GridPos actualPosition)
{
    const bool displaced=!sameGridPos(child.pos,actualPosition);
    bool staleNextStep=false;
    if(!displaced && child.navigationRouteIndex<child.navigationRoute.size()){
        const GridPos next=child.navigationRoute[child.navigationRouteIndex];
        const auto dx=static_cast<std::int64_t>(next.x)-actualPosition.x;
        const auto dy=static_cast<std::int64_t>(next.y)-actualPosition.y;
        staleNextStep=dx<-1 || dx>1 || dy<-1 || dy>1;
    }
    if(displaced || staleNextStep){
        // The dependent's prior detour was computed from a different
        // position. Retain its goal and target, but derive steps again
        // from where the escort actually leaves it.
        child.navigationRoute.clear();
        child.navigationRouteIndex=0;
        child.navigationArrived=false;
        child.navigationRouteFailed=false;
    }
    child.pos=actualPosition;
}

Character* findFamilyCharacter(World& world,CharacterId id)
{
    for(auto& character:world.characters) if(character.id==id) return &character;
    return nullptr;
}

bool needsCriticalDirectCare(const Character& child,double urgentThreshold,bool includeSleep=true)
{
    return child.alive && requiresDirectCare(child.lifeStage)
        && (std::max({child.needs.hunger,child.needs.thirst,
                     includeSleep ? child.needs.sleep : 0.0,
                     child.needs.bladder,child.needs.hygiene})>=urgentThreshold
            || child.development.health<0.50);
}

bool nearestNaturalWaterAccess(
    const World& world,
    const Character& resident,
    GridPos from,
    GridPos& outAccess)
{
    std::vector<ExperiencedWaterAccess> candidates;
    candidates.reserve(world.resourceNodes.size());
    for(const ResourceNode& node:world.resourceNodes){
        if(node.id==0
           || node.material!=MaterialKind::Water
           || node.quantity<=0) continue;
        GridPos access{};
        if(!resolveCivilizationResourceAccessGridPosition(
                world,node.id,access)) continue;
        candidates.push_back({node.id,access});
    }
    // Only actual existing resource nodes may be selected. Navigation,
    // consumption and contamination remain under the original Core rules.
    return chooseExperiencedWaterAccess(
        resident,from,world.minute,candidates,outAccess);
}


void preferFirsthandSaferNaturalDrinkRoute(
    const World& world,const Character& resident,GridPos from,GridPos target,
    const std::vector<PerceptionFact>& currentPerceptions,
    std::vector<GridPos>& route)
{
    if(currentPerceptions.empty()) return;
    std::vector<ResidentPredatorThreat> observed;
    forEachLocalResidentPredator(world,from,[&](const WildlifeAnimal& animal){
        const auto sample=std::find_if(
            currentPerceptions.begin(),currentPerceptions.end(),
            [&](const PerceptionFact& fact){
                return fact.minute==world.minute && fact.hasPosition
                    && fact.channel==PerceptionChannel::Vision
                    && fact.subject==PerceptionSubject::Animal
                    && fact.subjectId==animal.id
                    && sameGridPos(fact.position,animal.position);
            });
        if(sample==currentPerceptions.end()
           ||!recentResidentPredatorSighting(resident,world.minute,animal.id))
            return;
        observed.push_back({true,animal.species,animal.id,sample->position});
    });
    if(observed.empty()) return;

    const auto clearOfObserved=[&](GridPos position){
        return std::none_of(observed.begin(),observed.end(),[&](const auto& danger){
            return residentPredatorDistance(position,danger.position)
                <=residentPredatorDetectionRadius(danger.species);
        });
    };

    GridPos next{};
    if(!chooseTargetwardCoreGroundStep(world,from,target,0,next)
       ||clearOfObserved(next)) return;

    // Keep the same available bank and allow ordinary approach if neither
    // existing direct axis order avoids the currently observed danger.
    const auto usable=[&](GridPos position){
        return clearOfObserved(position) && coreGroundTraversable(world,position);
    };
    std::vector<GridPos> alternative;
    if(tryBuildDirectCoreGroundRoute(from,target,0,true,usable,alternative)
       ||tryBuildDirectCoreGroundRoute(from,target,0,false,usable,alternative))
        route=std::move(alternative);
}

template<typename Blocked>
bool nearestNaturalProvisionResource(
    const World& world,
    MaterialKind material,
    GridPos from,
    ResourceNodeId& outNode,
    GridPos& outAccess,
    const Blocked& isBlocked)
{
    bool found=false;
    int bestDistance=std::numeric_limits<int>::max();
    ResourceNodeId bestId=0;

    for(const ResourceNode& node:world.resourceNodes){
        if(node.id==0
           || node.material!=material
           || node.quantity<=0){
            continue;
        }

        GridPos access{};
        if(!resolveCivilizationResourceAccessGridPosition(
                world,node.id,access)){
            continue;
        }

        const int distance=manhattan(from,access);
        if(!found
           || distance<bestDistance
           || (distance==bestDistance && node.id<bestId)){
            if(isBlocked(access)) continue;
            found=true;
            bestDistance=distance;
            bestId=node.id;
            outNode=node.id;
            outAccess=access;
        }
    }
    return found;
}

template<typename Blocked>
bool nearestStoredProvision(
    const World& world,
    const Inventory& recipient,
    MaterialKind material,
    GridPos from,
    StorageId& outStorage,
    GridPos& outPosition,
    const Blocked& isBlocked)
{
    bool found=false;
    int bestDistance=std::numeric_limits<int>::max();
    StorageId bestId=0;

    for(const StorageSite& storage:world.storageSites){
        if(storage.id==0) continue;
        // Care retrieves one unit: a personal vessel that can hold water in
        // place is not necessarily a loaded pair this caregiver can receive.
        const bool available=material==MaterialKind::Water
            ? canTransferPortableWater(storage.inventory,recipient,1)
            : storage.inventory.count(ItemKind::RawMaterial,material)>0;
        if(!available) continue;

        GridPos position{};
        if(!resolveCivilizationStorageGridPosition(
                world,storage.id,position)){
            continue;
        }

        const int distance=manhattan(from,position);
        if(!found
           || distance<bestDistance
           || (distance==bestDistance && storage.id<bestId)){
            if(isBlocked(position)) continue;
            found=true;
            bestDistance=distance;
            bestId=storage.id;
            outStorage=storage.id;
            outPosition=position;
        }
    }
    return found;
}

double pastRelationshipPenalty(const RomanceBook& romances,CharacterId id)
{
    int ended=0;
    for(const auto& pair:romances.all()){
        if(pair.contains(id) && !pair.active()) ++ended;
    }
    return clampFamilyProgression(static_cast<double>(ended)*0.12);
}

void recordPairLifeEvent(Character& first,Character& second,LifeEventType type,int minute)
{
    recordLifeEvent(first.lifeHistory,type,minute,{second.id});
    recordLifeEvent(second.lifeHistory,type,minute,{first.id});
}

bool shareHousehold(const HouseholdBook& households,CharacterId first,CharacterId second)
{
    const Household* firstHome=households.householdOf(first);
    const Household* secondHome=households.householdOf(second);
    return firstHome!=nullptr && secondHome!=nullptr && firstHome->id==secondHome->id;
}

int latestCohabitationMinute(const Character& character)
{
    const LifeHistoryEntry* event=latestLifeEvent(character.lifeHistory,LifeEventType::CohabitationStarted);
    return event==nullptr ? -1 : event->minute;
}

const char* parentingActionName(ParentingAction action)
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

bool isRoutineDevelopmentalCare(ParentingAction action)
{
    return action==ParentingAction::Play ||
           action==ParentingAction::Educate ||
           action==ParentingAction::Discipline;
}

void advanceFoodSpoilageOneDay(World& world)
{
    // C1-D v1: PlantFood freshness is carried by the existing serialized
    // ItemStack::quality field. Organized storage slows spoilage but does not
    // stop it; no food is created or destroyed except through explicit spoilage.
    constexpr double CarriedFreshnessLossPerDay=0.085;
    constexpr double StoredFreshnessLossPerDay=0.045;

    for(auto& character:world.characters){
        if(!character.alive) continue;
        character.civilization.inventory.agePlantFoodOneDay(
            CarriedFreshnessLossPerDay);
    }
    for(auto& storage:world.storageSites){
        int grade=0;
        for(const auto& f:world.facilities){
            if(f.kind==FacilityKind::PrimitiveStorage && f.linkedStorage==storage.id
               && facilityOperationalAndActive(f)){ grade=f.buildingGrade; break; }
        }
        storage.inventory.agePlantFoodOneDay(
            StoredFreshnessLossPerDay*(1.0-0.10*grade));
    }
}

} // namespace

Simulation::Simulation(
    WorldSeed worldSeed,
    PopulationSeed populationSeed,
    WorldGenerationVersion generationVersion,
    SimulationRuleset ruleset)
    :ruleset_(ruleset),world_(worldSeed,populationSeed,generationVersion){}

bool Simulation::recordAcceptedCognitiveProposal(
    const CognitiveRequest& current,const CognitiveProposal& proposal,
    const std::string& backendIdentity,const std::string& rationaleDigest,
    int observedMinute,std::uint64_t observedFingerprint,CognitiveTraceRejection forcedRejection)
{
    const bool legal=validateCognitiveProposal(world_,current,proposal).accepted;
    AcceptedCognitiveDecision event;
    event.actor=current.actor;
    event.minute=world_.minute;
    event.trigger=current.trigger;
    event.contextFingerprint=cognitiveRequestFingerprint(current);
    event.backendIdentity=backendIdentity;
    event.intent=proposal.intent;
    event.priority=proposal.priority;
    event.target=proposal.targetResident;
    event.rationaleDigest=rationaleDigest;
    // Synchronous receipts keep the byte-exact original v1 journal encoding.
    if(observedMinute!=current.minute
       ||observedFingerprint!=event.contextFingerprint){
        event.observedMinute=observedMinute;
        event.observedContextFingerprint=observedFingerprint;
    }
    if(!legal ||!validAcceptedCognitiveDecision(event,world_) ||forcedRejection!=CognitiveTraceRejection::None){
        recordCognitiveProposal(event,false,forcedRejection!=CognitiveTraceRejection::None?forcedRejection:CognitiveTraceRejection::CoreValidation);return false;
    }
    const bool accepted=appendAcceptedCognitiveDecision(
        acceptedCognitiveDecisions_,event,world_);
    recordCognitiveProposal(event,accepted,accepted ? CognitiveTraceRejection::None : CognitiveTraceRejection::Duplicate);
    if(accepted){
        issuedCognitiveRequests_.erase(std::remove_if(
            issuedCognitiveRequests_.begin(),issuedCognitiveRequests_.end(),
            [&](const CognitiveRequestReceipt& receipt){
                return receipt.actor==current.actor
                    &&receipt.minute==observedMinute
                    &&receipt.fingerprint==observedFingerprint;
            }),issuedCognitiveRequests_.end());
    }
    return accepted;
}

bool Simulation::acceptCognitiveProposal(
    const CognitiveRequest& request,const CognitiveProposal& proposal,
    const std::string& backendIdentity,const std::string& rationaleDigest)
{
    if(request.actor==0 ||request.minute!=world_.minute
       ||request.trigger==CognitiveTriggerKind::None)return false;
    const auto current=observeCognitiveRequest(request.actor,request.trigger);
    if(current.actor!=request.actor
       ||cognitiveRequestFingerprint(request)!=cognitiveRequestFingerprint(current))
        return false;
    return recordAcceptedCognitiveProposal(current,proposal,backendIdentity,
        rationaleDigest,request.minute,cognitiveRequestFingerprint(request));
}

CognitiveRequest Simulation::issueCognitiveRequest(
    CharacterId actor,CognitiveTriggerKind trigger)
{
    const auto request=observeCognitiveRequest(actor,trigger);
    if(request.actor==0)return request;
    const auto fingerprint=cognitiveRequestFingerprint(request);
    for(const auto& accepted:acceptedCognitiveDecisions_){
        if(accepted.actor!=actor)continue;
        if((accepted.minute==request.minute
                &&accepted.contextFingerprint==fingerprint)
           ||(accepted.observedMinute==request.minute
                &&accepted.observedContextFingerprint==fingerprint))
            return request; // consumed receipts cannot be reissued
    }
    for(const auto& receipt:issuedCognitiveRequests_)
        if(receipt.actor==actor &&receipt.minute==request.minute
           &&receipt.trigger==trigger &&receipt.fingerprint==fingerprint)
            return request;
    issuedCognitiveRequests_.push_back({
        actor,world_.seed,world_.populationSeed,world_.generationVersion,
        request.minute,trigger,fingerprint});
    while(issuedCognitiveRequests_.size()>64)
        issuedCognitiveRequests_.pop_front();
    return request;
}

bool Simulation::acceptObservedCognitiveProposal(
    CharacterId actor,int observedMinute,std::uint64_t observedFingerprint,
    CognitiveTriggerKind trigger,const CognitiveProposal& proposal,
    const std::string& backendIdentity,const std::string& rationaleDigest)
{
    if(actor==0 ||observedMinute<0 ||observedMinute>world_.minute
       ||observedFingerprint==0)return false;
    bool issued=false;
    for(const auto& receipt:issuedCognitiveRequests_)
        if(receipt.actor==actor &&receipt.minute==observedMinute
           &&receipt.fingerprint==observedFingerprint &&receipt.trigger==trigger
           &&receipt.worldSeed==world_.seed
           &&receipt.populationSeed==world_.populationSeed
           &&receipt.generationVersion==world_.generationVersion){
            issued=true;break;
        }
    if(!issued)return false;
    const auto current=observeCognitiveRequest(actor,trigger);
    if(current.actor!=actor)return false;
    return recordAcceptedCognitiveProposal(current,proposal,backendIdentity,
        rationaleDigest,observedMinute,observedFingerprint,
        world_.minute-observedMinute>ObservedCognitiveRequestMaxAgeMinutes
            ?CognitiveTraceRejection::Expired:CognitiveTraceRejection::None);
}

void Simulation::setupDemo(){
    acceptedCognitiveDecisions_.clear();
    cognitiveCausalJournal_.clear();
    issuedCognitiveRequests_.clear();
    nextContextActionToken_=InitialContextActionToken;
    world_.characters.clear(); world_.objects.clear(); world_.environmentalResidues.clear(); relationships_=RelationshipBook{}; genealogy_=GenealogyBook{}; romances_=RomanceBook{}; households_=HouseholdBook{}; pregnancies_=PregnancyBook{}; births_=BirthBook{}; socialKnowledge_.clear(); runtime_.clear(); logs_.clear(); world_.minute=7*60;
    Character c; c.id=1; c.name="DevResident"; c.personality=Personality::generate(world_.rng);
    std::uniform_real_distribution<double> start(0.10,0.42);
    c.needs={start(world_.rng),start(world_.rng),start(world_.rng),start(world_.rng),start(world_.rng)};
    std::normal_distribution<double> trait(1.0,0.08);
    c.metabolism=std::max(0.8,std::min(1.2,trait(world_.rng))); c.sleepTendency=std::max(0.8,std::min(1.2,trait(world_.rng)));
    world_.characters.push_back(c);
    world_.objects.push_back({1,ObjectKind::Bed,{1,1},std::nullopt,{0,0,-0.055,0,0},16});
    world_.objects.push_back({2,ObjectKind::Toilet,{4,1},std::nullopt,{0,0,0,-0.12,0},7});
    world_.objects.push_back({3,ObjectKind::Sink,{4,3},std::nullopt,{0,-0.085,0,0,-0.055},8});
    world_.objects.push_back({4,ObjectKind::Fridge,{1,4},std::nullopt,{-0.075,0,0,0,0},9});
    world_.objects.push_back({5,ObjectKind::Chair,{2,2},std::nullopt,{0,0,0,0,0},5});
    runtime_[c.id]=Runtime{};
    emit("simulation start seed="+std::to_string(world_.seed));
}

void Simulation::setupSocialDemo(){
    acceptedCognitiveDecisions_.clear();
    cognitiveCausalJournal_.clear();
    issuedCognitiveRequests_.clear();
    nextContextActionToken_=InitialContextActionToken;
    world_.characters.clear(); world_.objects.clear(); world_.environmentalResidues.clear(); relationships_=RelationshipBook{}; genealogy_=GenealogyBook{}; romances_=RomanceBook{}; households_=HouseholdBook{}; pregnancies_=PregnancyBook{}; births_=BirthBook{}; socialKnowledge_.clear(); runtime_.clear(); logs_.clear(); world_.minute=7*60;

    Character a;
    a.id=1; a.name="SocialA";
    a.needs={0.10,0.10,0.10,0.10,0.10};
    a.personality.sociability=0.94;
    a.personality.curiosity=0.72;
    a.personality.introversion=0.08;
    a.personality.agreeableness=0.82;
    a.personality.empathy=0.80;
    a.personality.patience=0.76;

    Character b;
    b.id=2; b.name="SocialB";
    b.needs={0.11,0.10,0.10,0.10,0.10};
    b.personality.sociability=0.82;
    b.personality.curiosity=0.60;
    b.personality.introversion=0.18;
    b.personality.agreeableness=0.78;
    b.personality.empathy=0.84;
    b.personality.patience=0.74;

    world_.characters={a,b};
    world_.objects.push_back({1,ObjectKind::Bed,{1,1},std::nullopt,{0,0,-0.055,0,0},16});
    world_.objects.push_back({2,ObjectKind::Toilet,{4,1},std::nullopt,{0,0,0,-0.12,0},7});
    world_.objects.push_back({3,ObjectKind::Sink,{4,3},std::nullopt,{0,-0.085,0,0,-0.055},8});
    world_.objects.push_back({4,ObjectKind::Fridge,{1,4},std::nullopt,{-0.075,0,0,0,0},9});

    Relationship& aToB=relationships_.getOrCreate(1,2);
    aToB.affection=0.84; aToB.trust=0.82; aToB.comfort=0.80; aToB.familiarity=0.88;
    Relationship& bToA=relationships_.getOrCreate(2,1);
    bToA.affection=0.72; bToA.trust=0.74; bToA.comfort=0.70; bToA.familiarity=0.82;

    runtime_[a.id]=Runtime{};
    runtime_[b.id]=Runtime{};
    emit("social simulation start seed="+std::to_string(world_.seed));
}

void Simulation::setupNewGame(){
    acceptedCognitiveDecisions_.clear();
    cognitiveCausalJournal_.clear();
    issuedCognitiveRequests_.clear();
    nextContextActionToken_=InitialContextActionToken;
    world_.characters.clear();
    world_.objects.clear();
    relationships_=RelationshipBook{};
    genealogy_=GenealogyBook{};
    romances_=RomanceBook{};
    households_=HouseholdBook{};
    pregnancies_=PregnancyBook{};
    births_=BirthBook{};
    socialKnowledge_.clear();
    runtime_.clear();
    logs_.clear();
    world_.minute=8*60;
    world_.resetCivilizationEnvironment();
    // Production NEW GAME begins with nature only. The compatibility World
    // constructor still seeds a utility-test storage/resource baseline, but the
    // production path replaces it with the selected natural chunk and no storage.
    world_.resourceNodes.clear();
    world_.storageSites.clear();
    world_.clearGeneratedNaturalWorld();
    // Existing saves/compatibility fixtures retain their original wildlife-free
    // contract. New v4 worlds opt into the independent ecology domain.
    world_.wildlifeEnabled=world_.generationVersion>=4;
    const InitialStartRegionSelection startRegion=world_.establishInitialStartRegion();
    world_.materializeNaturalChunk(startRegion.region.coord);

    // v2+ starts on dry land but materializes its nearby authoritative fresh
    // water source too, so WaterPresentation sees real local hydrology without
    // placing founders inside a centered river/lake/wetland shape.
    if(world_.generationVersion >= 2){
        ChunkCoord freshwaterCoord{};
        if(findNearestFreshSurfaceWaterChunk(
                world_.genesisIdentity(),
                startRegion.region.coord,
                freshwaterCoord,
                FreshSurfaceNeighbourRadiusChunks)){
            world_.materializeNaturalChunk(freshwaterCoord);
        }
    }

    // World randomness and initial-population randomness are separate.
    // Founder generation must not advance the world RNG or affect future chunk
    // baselines merely because names/traits were regenerated.
    world_.rng.seed(world_.seed);
    std::mt19937_64 populationRng(world_.populationSeed);
    const bool publishedV4=world_.generationVersion==4;
    world_.characters=publishedV4
        ? generateInitialFounders<FounderRandomV4>(populationRng,world_.minute)
        : generateInitialFounders(populationRng,world_.minute);

    const auto founderPositions=initialFounderPositions(world_);
    separateInitialLandWildlife(world_,founderPositions);
    std::uniform_real_distribution<double> familiarity(0.0,0.04);
    std::size_t founderIndex=0;
    for(const Character& from:world_.characters){
        Runtime initialRuntime;
        initialRuntime.pos=founderPositions[std::min(founderIndex,founderPositions.size()-1)];
        runtime_[from.id]=initialRuntime;
        ++founderIndex;
        for(const Character& to:world_.characters){
            if(from.id==to.id) continue;
            Relationship& relation=relationships_.getOrCreate(from.id,to.id);
            relation.familiarity=publishedV4
                ? 0.04*FounderRandomV4::unit(populationRng)
                : familiarity(populationRng);
        }
    }

    // Spawn predators and wildlife at an initial refuge distance from the
    // four founders. This runs exactly once at NEW GAME creation: no random
    // repositioning when cameras move or while a saved world is loaded.
    const auto founders=livingResidentPositions();
    for(auto& population:world_.wildlifePopulations){
        for(auto& animal:population.animals)
            wildlifeRetreatFromResidents(population,animal,founders,20);
    }

    emit("new game start seed="+std::to_string(world_.seed)+" populationSeed="+std::to_string(world_.populationSeed)+" founders=4 startChunk=("+std::to_string(startRegion.region.coord.x)+","+std::to_string(startRegion.region.coord.y)+")");
}

ResidentObservation Simulation::observeResident(CharacterId id) const{
    const Character* character=findObservedCharacter(world_,id);
    if(!character) return ResidentObservation{};

    bool hasPhysicalAction=false;
    Goal physicalGoal=Goal::Idle;
    bool socialActive=false;
    SocialIntent socialIntent=SocialIntent::None;
    CharacterId socialTarget=0;

    const auto it=runtime_.find(id);
    if(it!=runtime_.end()){
        const Runtime& r=it->second;
        const bool pendingSocial=character->alive
            && r.pendingContext.active()
            && r.pendingContext.kind==ContextActionKind::Social
            && r.pendingContext.social.intent!=SocialIntent::FamilyPlanning;
        hasPhysicalAction=character->alive
            && !r.pendingContext.active()
            && !r.plan.empty()
            && !r.socialActive;
        physicalGoal=hasPhysicalAction ? r.goal : Goal::Idle;
        socialActive=pendingSocial || (character->alive && r.socialActive);
        socialIntent=pendingSocial ? r.pendingContext.social.intent
            : (socialActive ? r.socialIntent : SocialIntent::None);
        socialTarget=pendingSocial ? r.pendingContext.social.target
            : (socialActive ? r.socialTarget : 0);
    }

    return buildResidentObservation(
        world_,relationships_,*character,
        hasPhysicalAction,physicalGoal,
        socialActive,socialIntent,socialTarget);
}

ResidentPresentationObservation Simulation::observeResidentPresentation(CharacterId id) const{
    ResidentPresentationObservation dto;
    dto.residentId=id;

    const Character* character=findObservedCharacter(world_,id);
    const auto it=runtime_.find(id);
    if(character==nullptr || !character->alive || it==runtime_.end()) return dto;

    const Runtime& r=it->second;

    if(r.dependentRest.active() && requiresDirectCare(character->lifeStage)){
        dto.active=true;
        dto.kind=PresentationActionKind::Physical;
        dto.phase=PresentationActionPhase::Interacting;
        dto.physicalGoal=Goal::Sleep;
        dto.issuedMinute=r.dependentRest.startedMinute;
        dto.durationTicks=r.dependentRest.remainingMinutes;
        dto.hasTargetGrid=true;
        dto.targetGrid=r.dependentRest.position;
        dto.sleepContext=SleepContext::Exposed;
        return dto;
    }

    if(r.pendingContext.active()){
        const PendingContextAction& pending=r.pendingContext;
        // No special motion or dialogue has been authored for this choice.
        if(pending.kind==ContextActionKind::Social
           &&pending.social.intent==SocialIntent::FamilyPlanning) return dto;
        dto.active=true;
        dto.contextActionToken=pending.token;
        dto.issuedMinute=pending.issuedMinute;
        dto.durationTicks=contextActionDurationTicks(pending);
        dto.hasTargetGrid=pending.hasSpatialTarget;
        dto.targetGrid=pending.targetPos;
        dto.sanitationSiteId=pending.sanitationSiteId;

        switch(pending.kind){
            case ContextActionKind::Social:
                dto.kind=PresentationActionKind::Social;
                dto.socialIntent=pending.social.intent;
                dto.targetResidentId=pending.social.target;
                break;
            case ContextActionKind::Civilization:
                dto.kind=PresentationActionKind::Civilization;
                dto.civilizationIntent=pending.civilization.intent;
                if(pending.civilization.intent==CivilizationIntent::Experiment
                   && !contextActionExpired(pending,world_.minute))
                    dto.civilizationExperiment=pending.civilization.experiment;
                dto.civilizationMaterial=pending.civilization.material;
                dto.civilizationItem=pending.civilization.item;
                dto.civilizationTechnique=pending.civilization.technique;
                dto.civilizationQuantity=pending.civilization.quantity;
                dto.gatherHungerAtSelection=pending.civilization.gatherHungerAtSelection;
                dto.civilizationResourceNode=pending.civilization.resourceNode;
                dto.civilizationStorage=pending.civilization.storage;
                dto.facilityAction=pending.civilization.facilityAction;
                dto.facilityId=pending.civilization.facility;
                dto.facilityKind=pending.civilization.facilityKind;
                break;
            case ContextActionKind::Parenting:
                dto.kind=PresentationActionKind::Parenting;
                dto.parentingAction=pending.parentingAction;
                dto.targetResidentId=pending.parentingTarget;
                // The child is carried alongside the caregiver. Only the real
                // return leg targets the pickup point instead of the child.
                if(pending.parentingAction==ParentingAction::ToiletAssist
                   &&pending.civilization.quantity==2
                   &&pending.sanitationSiteId!=0
                   &&r.dependentEscort.active() &&r.dependentEscort.returning
                   &&r.dependentEscort.child==pending.parentingTarget
                   &&r.dependentEscort.site==pending.sanitationSiteId
                   &&pending.hasSpatialTarget
                   &&sameGridPos(pending.targetPos,r.dependentEscort.origin)){
                    const Character* child=findObservedCharacter(world_,pending.parentingTarget);
                    if(child &&child->alive &&runtime_.find(child->id)!=runtime_.end()){
                        dto.dependentEscortReturning=true;
                        dto.targetGrid=r.dependentEscort.origin;
                        dto.phase=PresentationActionPhase::Moving;
                        return dto;
                    }
                }
                break;
            case ContextActionKind::KnowledgeTeaching:
                dto.kind=PresentationActionKind::KnowledgeTeaching;
                dto.targetResidentId=pending.knowledgeTeachingTarget;
                dto.knowledgeTeachingTechnique=pending.knowledgeTeachingTechnique;
                break;
            case ContextActionKind::Trade: {
                dto.kind=PresentationActionKind::Trade;
                const TradeContextPayload trade=
                    tradeContextPayload(pending);
                if(trade.returning){
                    dto.targetResidentId=0;
                    dto.hasTargetGrid=true;
                    dto.targetGrid=trade.originPos;
                }else{
                    dto.targetResidentId=trade.partner;
                }
                break;
            }
            case ContextActionKind::None:
            default:
                dto.active=false;
                return dto;
        }

        if(pending.kind==ContextActionKind::Social
           && pending.social.intent==SocialIntent::Avoid){
            const auto targetRuntime=runtime_.find(dto.targetResidentId);
            if(targetRuntime==runtime_.end()){
                dto.active=false;
                return dto;
            }

            dto.hasTargetGrid=r.navigationHasTarget;
            if(dto.hasTargetGrid) dto.targetGrid=r.navigationTarget;
            dto.phase=sameGridPos(r.pos,targetRuntime->second.pos)
                ? PresentationActionPhase::Moving
                : PresentationActionPhase::Idle;
            return dto;
        }

        bool nearTarget=false;
        if(dto.targetResidentId!=0){
            const auto targetRuntime=runtime_.find(dto.targetResidentId);
            if(targetRuntime!=runtime_.end()){
                dto.hasTargetGrid=true;
                dto.targetGrid=targetRuntime->second.pos;
                nearTarget=contextActionNearTarget(r.pos,targetRuntime->second.pos,1);
            }
        }else if(dto.hasTargetGrid){
            nearTarget=contextActionNearTarget(r.pos,dto.targetGrid,1);
        }else{
            nearTarget=true;
        }

        dto.phase=nearTarget
            ? PresentationActionPhase::Interacting
            : PresentationActionPhase::Moving;
        return dto;
    }

    if(r.goal!=Goal::Idle && !r.plan.empty() && !r.socialActive){
        dto.active=true;
        dto.kind=PresentationActionKind::Physical;
        dto.physicalGoal=r.goal;

        const Action* current=r.actionIndex<r.plan.size()
            ? &r.plan[r.actionIndex]
            : nullptr;
        if(current==nullptr) return dto;

        dto.durationTicks=std::max(0,current->remainingTicks);
        dto.directNaturalWaterSource=
            (r.goal==Goal::Drink || r.goal==Goal::Wash)
            && r.navigationHasTarget
            && portableWaterCount(character->civilization.inventory)<=0;
        if(current->type==ActionType::MoveTo){
            dto.phase=PresentationActionPhase::Moving;
        }else if(current->type==ActionType::Use
              || current->type==ActionType::EmergencyUse){
            dto.phase=PresentationActionPhase::Interacting;
            if(current->type==ActionType::EmergencyUse
               && r.navigationHasTarget){
                dto.hasTargetGrid=true;
                dto.targetGrid=r.navigationTarget;
                if(!r.navigationArrived){
                    dto.phase=PresentationActionPhase::Moving;
                }
            }
        }else if(current->type==ActionType::Idle
              && dto.directNaturalWaterSource
              && r.navigationHasTarget){
            dto.hasTargetGrid=true;
            dto.targetGrid=r.navigationTarget;
            dto.phase=r.navigationArrived
                ? PresentationActionPhase::Interacting
                : PresentationActionPhase::Moving;
        }

        if(current->objectId!=0){
            for(const SmartObject& object:world_.objects){
                if(object.id!=current->objectId) continue;
                dto.hasObjectTarget=true;
                dto.objectId=object.id;
                dto.objectKind=object.kind;
                dto.hasTargetGrid=true;
                dto.targetGrid=object.pos;
                break;
            }
        }

        if(current->type==ActionType::EmergencyUse){
            dto.emergencyFallback=true;
            if(r.goal==Goal::UseToilet){
                SanitationUseTarget target;
                bool hasTarget=r.navigationHasTarget;
                if(hasTarget){
                    target.pos=r.navigationTarget;
                    for(const auto& site:world_.primitiveSanitationSites){
                        if(site.active && validPrimitiveSanitationSiteKind(site.kind)
                           && sameGridPos(site.pos,target.pos)){
                            target.kind=SanitationUseTargetKind::DesignatedArea;
                            target.siteId=site.id;
                            break;
                        }
                    }
                }else{
                    hasTarget=sanitationUseTarget(id,target);
                }
                // The read model describes the frozen plan target; it must not
                // repeat destination selection/pathfinding on each observation.
                if(hasTarget){
                    dto.hasTargetGrid=true;
                    dto.targetGrid=r.navigationHasTarget
                        ? r.navigationTarget
                        : target.pos;
                    dto.designatedSanitationSite=
                        target.kind==SanitationUseTargetKind::DesignatedArea;
                    dto.sanitationSiteId=target.siteId;
                    dto.emergencyFallback=!dto.designatedSanitationSite;
                }
            }
        }
        if(r.goal==Goal::Sleep && dto.phase==PresentationActionPhase::Interacting){
            const auto* occupied=bestOperationalSleepFacility(world_,r.pos,0);
            const bool protectedSleep=occupied!=nullptr
                && facilityProvidesWeatherProtection(occupied->kind);
            const auto weather=deriveDynamicEnvironment(
                world_.genesisIdentity(),chunkCoordForGrid(r.pos),world_.minute);
            const auto environment=evaluateSleepEnvironment(
                weather,deriveEnvironmentalConsequences(weather),protectedSleep);
            dto.sleepContext=protectedSleep ? SleepContext::Protected
                : (environment.exposedEmergencyOnly
                    ? SleepContext::ExposedEmergency : SleepContext::Exposed);
            if(occupied!=nullptr){
                dto.facilityId=occupied->id;
                dto.facilityKind=occupied->kind;
            }
            dto.emergencyFallback=occupied==nullptr || environment.exposedEmergencyOnly;
        }
        return dto;
    }

    if(r.socialActive && r.socialIntent!=SocialIntent::None){
        dto.active=true;
        dto.kind=PresentationActionKind::Social;
        dto.phase=PresentationActionPhase::Interacting;
        dto.socialIntent=r.socialIntent;
        dto.targetResidentId=r.socialTarget;
        const auto targetRuntime=runtime_.find(r.socialTarget);
        if(targetRuntime!=runtime_.end()){
            dto.hasTargetGrid=true;
            dto.targetGrid=targetRuntime->second.pos;
        }
        return dto;
    }

    if(r.civilizationActive){
        dto.active=true;
        dto.kind=PresentationActionKind::Civilization;
        dto.phase=PresentationActionPhase::Interacting;
        dto.issuedMinute=r.civilizationActivityMinute;
        dto.hasTargetGrid=r.civilizationHasSpatialTarget;
        dto.targetGrid=r.civilizationTargetPos;
        dto.civilizationMaterial=r.civilizationEvent.material;
        dto.civilizationItem=r.civilizationEvent.item;
        dto.civilizationTechnique=r.civilizationEvent.technique;
        dto.civilizationQuantity=r.civilizationEvent.quantity;
        dto.gatherHungerAtSelection=r.civilizationGatherHungerAtSelection;
        dto.civilizationResourceNode=r.civilizationResourceNode;
        dto.civilizationStorage=r.civilizationStorage;
        switch(r.civilizationEvent.type){
            case CivilizationEventType::Hunted:
            case CivilizationEventType::HuntFailed:
                dto.civilizationIntent=CivilizationIntent::Hunt;
                break;
            case CivilizationEventType::Gathered:
                dto.civilizationIntent=CivilizationIntent::Gather;
                break;
            case CivilizationEventType::Stored:
                dto.civilizationIntent=CivilizationIntent::Store;
                break;
            case CivilizationEventType::Retrieved:
                dto.civilizationIntent=CivilizationIntent::Retrieve;
                break;
            case CivilizationEventType::Explored:
                dto.civilizationIntent=CivilizationIntent::Explore;
                break;
            case CivilizationEventType::Crafted:
                dto.civilizationIntent=CivilizationIntent::Craft;
                break;
            case CivilizationEventType::Discovered:
            case CivilizationEventType::Rediscovered:
            case CivilizationEventType::ExperimentFailed:
                dto.civilizationIntent=CivilizationIntent::Experiment;
                break;
            default:
                dto.civilizationIntent=CivilizationIntent::None;
                break;
        }
        if(r.civilizationReadRecordCompleted){
            // A reading receipt is not a fresh interaction at a work site.
            dto.hasTargetGrid=false;
            dto.civilizationIntent=CivilizationIntent::Experiment;
            dto.civilizationExperiment=ExperimentKind::ReadArtifactRecord;
        }
        return dto;
    }

    return dto;
}

ResidentCivilizationActivityObservation Simulation::observeResidentCivilizationActivity(CharacterId id) const{
    ResidentCivilizationActivityObservation dto;
    dto.residentId=id;

    const Character* character=findObservedCharacter(world_,id);
    const auto it=runtime_.find(id);
    if(character==nullptr || !character->alive || it==runtime_.end()) return dto;

    const Runtime& r=it->second;
    if(!r.civilizationActive) return dto;

    dto.active=true;
    dto.kind=civilizationActivityKindFromEvent(r.civilizationEvent.type);
    dto.eventType=r.civilizationEvent.type;
    dto.material=r.civilizationEvent.material;
    dto.item=r.civilizationEvent.item;
    dto.technique=r.civilizationEvent.technique;
    dto.quantity=r.civilizationEvent.quantity;
    dto.minute=r.civilizationActivityMinute;
    dto.resourceNode=r.civilizationResourceNode;
    dto.storage=r.civilizationStorage;
    dto.success=r.civilizationEvent.type!=CivilizationEventType::ExperimentFailed
        &&r.civilizationEvent.type!=CivilizationEventType::HuntFailed;
    dto.hasSpatialTarget=r.civilizationHasSpatialTarget;
    dto.targetGridX=r.civilizationTargetPos.x;
    dto.targetGridY=r.civilizationTargetPos.y;
    dto.sanitationSiteId=r.civilizationSanitationSiteId;
    return dto;
}

std::vector<ResidentObservation> Simulation::observeAllResidents() const{
    std::vector<ResidentObservation> result;
    result.reserve(world_.characters.size());
    for(const auto& character:world_.characters){
        result.push_back(observeResident(character.id));
    }
    return result;
}

FamilyObservation Simulation::observeFamily(CharacterId id) const{
    const Character* character=findObservedCharacter(world_,id);
    if(!character) return FamilyObservation{};
    return buildFamilyObservation(
        world_,genealogy_,romances_,households_,pregnancies_,*character);
}

WorldOverviewObservation Simulation::observeWorldOverview() const{
    return buildWorldOverviewObservation(world_,households_,romances_,pregnancies_);
}

std::string Simulation::stamp() const{
    const int absolute=world_.minute; const int day=absolute/(24*60)+1; const int md=absolute%(24*60);
    std::ostringstream s; s<<"[Day "<<day<<" "<<std::setfill('0')<<std::setw(2)<<(md/60)<<":"<<std::setw(2)<<(md%60)<<"] "; return s.str();
}
void Simulation::emit(const std::string& message){ const std::string line=stamp()+message; logs_.push_back(line); for(auto& cb:callbacks_) cb(line); }
void Simulation::onEvent(EventCallback cb){ callbacks_.push_back(std::move(cb)); }
void Simulation::onCoreContextOutcome(CoreContextOutcomeCallback cb){
    contextOutcomeCallbacks_.push_back(std::move(cb));
}
void Simulation::emitCoreContextOutcome(
    Character& actor,
    const PendingContextAction& action,
    CharacterId target,
    CoreContextOutcomeCode code)
{
    if(!action.active()) return;
    const CoreContextOutcomeEvent event{
        actor.id,target,action.token,world_.minute,action.kind,code
    };
    // Lived experience is independent of optional audit/UI subscribers.
    // Only this real Core execution site can author the result.
    const char* key=coreContextExperienceKey(action.kind);
    auto learning=observeCognitiveLearning(actor,0,key?actionExperienceProposition(key):std::string{});
    rememberCoreContextExperience(actor,event);
    completeCognitiveLearning(learning,actor,world_.minute);
    if(coreContextOutcomeActualSuccess(code)||coreContextOutcomeActualFailure(code))
        finishCognitiveStep(actor.id,action.token,coreContextOutcomeActualSuccess(code)?CognitiveStepResult::Succeeded:CognitiveStepResult::Failed,
            coreContextOutcomeCodeName(code),true,learning);
    for(auto& listener:contextOutcomeCallbacks_) listener(event);
}
SmartObject* Simulation::objectById(ObjectId id){ for(auto& o:world_.objects) if(o.id==id) return &o; return nullptr; }
void Simulation::clearNavigation(Runtime& r){
    r.navigationRoute.clear();
    r.navigationRouteIndex=0;
    r.navigationTarget={};
    r.navigationArrivalRadius=0;
    r.navigationHasTarget=false;
    r.navigationArrived=false;
    r.navigationRouteFailed=false;
}

bool Simulation::advanceNavigation(
    CharacterId moverId,
    Runtime& r,
    GridPos target,
    int arrivalRadius)
{
    const int radius=std::max(0,arrivalRadius);
    const bool targetChanged=
        !r.navigationHasTarget
        || !sameGridPos(r.navigationTarget,target)
        || r.navigationArrivalRadius!=radius;

    if(targetChanged){
        clearNavigation(r);
        r.navigationTarget=target;
        r.navigationArrivalRadius=radius;
        r.navigationHasTarget=true;
    }

    if(gridWithinRadius(r.pos,target,radius)){
        r.navigationArrived=true;
        r.navigationRouteFailed=false;
        return true;
    }

    if(r.navigationRouteFailed) return false;

    const Character* movingCharacter=findFamilyCharacter(world_,moverId);
    const HealthState* movingHealth=
        movingCharacter!=nullptr ? &movingCharacter->health : nullptr;
    const int healthMovementPenalty=movingHealth!=nullptr
        ? static_cast<int>(std::lround(
            2.0*(1.0-healthFunctionalCapacity01(*movingHealth))))
        : 0;
    const int stepInterval=std::max(
        1,
        coreGroundStepIntervalMinutes(world_,r.pos)
        +healthMovementPenalty);
    if(stepInterval>1 && world_.minute%stepInterval!=0){
        return false;
    }

    // Older saves may retain a detour from before a resident was carried.
    // Fall back to the ordinary route builder rather than jumping to that
    // old cell. A cardinal step or a same-cell entry keeps its existing timing.
    bool consumeCachedStep=r.navigationRouteIndex<r.navigationRoute.size();
    if(consumeCachedStep){
        const GridPos next=r.navigationRoute[r.navigationRouteIndex];
        const auto dx=static_cast<std::int64_t>(next.x)-r.pos.x;
        const auto dy=static_cast<std::int64_t>(next.y)-r.pos.y;
        consumeCachedStep=std::abs(dx)+std::abs(dy)<=1;
    }
    if(consumeCachedStep){
        r.pos=r.navigationRoute[r.navigationRouteIndex++];
    }else{
        r.navigationRoute.clear();
        r.navigationRouteIndex=0;

        // Ordinary movement is incremental. Check only the next targetward
        // cell(s); do not precompute the entire unobstructed journey.
        GridPos directStep{};
        if(chooseTargetwardCoreGroundStep(
                world_,
                r.pos,
                target,
                radius,
                directStep)){
            r.pos=directStep;
        }else{
            // Only actual local blockage pays the A* detour cost.
            if(!buildCoreGroundRoute(
                    world_,
                    r.pos,
                    target,
                    radius,
                    r.navigationRoute)){
                r.navigationRouteFailed=true;
                return false;
            }

            if(r.navigationRouteIndex<r.navigationRoute.size()){
                r.pos=r.navigationRoute[r.navigationRouteIndex++];
            }
        }
    }

    syncDependentEscort(moverId,r);
    if(gridWithinRadius(r.pos,target,radius)){
        r.navigationArrived=true;
        return true;
    }

    return false;
}

void Simulation::syncDependentEscort(CharacterId actor,Runtime& runtime)
{
    auto& escort=runtime.dependentEscort;
    if(!escort.active())return;
    const auto childRuntime=runtime_.find(escort.child);
    const auto* child=findFamilyCharacter(world_,escort.child);
    const auto* caregiver=findFamilyCharacter(world_,actor);
    if(childRuntime==runtime_.end() ||!child ||!child->alive
       ||!caregiver ||!caregiver->alive){
        escort.clear();
        return;
    }
    childRuntime->second.dependentRest.clear();
    setEscortedDependentPosition(childRuntime->second,runtime.pos);
}

bool Simulation::resumeDependentEscort(Character& actor,Runtime& runtime)
{
    auto& escort=runtime.dependentEscort;
    if(!escort.active() ||runtime.pendingContext.active() ||!runtime.plan.empty())
        return false;
    syncDependentEscort(actor.id,runtime);
    if(!escort.active())return false;
    // Interrupted outbound care becomes a safe return, never invented site use.
    escort.returning=true;
    if(sameGridPos(runtime.pos,escort.origin)){
        escort.clear();
        return true;
    }
    PendingContextAction pending;
    pending.token=issueContextActionToken();
    pending.kind=ContextActionKind::Parenting;
    pending.issuedMinute=world_.minute;
    pending.parentingAction=ParentingAction::ToiletAssist;
    pending.parentingTarget=escort.child;
    pending.sanitationSiteId=escort.site;
    pending.civilization.hasFacilityTarget=true;
    pending.civilization.facilityTargetPos=escort.origin;
    pending.civilization.quantity=2;
    pending.hasSpatialTarget=true;
    pending.targetPos=escort.origin;
    runtime.pendingContext=pending;
    clearNavigation(runtime);
    return true;
}

bool Simulation::resumeTradeJourney(
    Character& actor,
    Runtime& runtime)
{
    TradeJourneyState& journey=runtime.tradeJourney;
    if(!actor.alive
       || !journey.active
       || runtime.pendingContext.active()
       || !runtime.plan.empty()){
        return false;
    }
    if(!validTradeJourneyState(journey)){
        cancelTradeJourney(actor,runtime,"invalid trade journey state");
        return false;
    }

    Character* partner=nullptr;
    if(!journey.returning){
        partner=findFamilyCharacter(world_,journey.partner);
        if(partner==nullptr || !partner->alive || partner->id==actor.id){
            transitionTradeJourneyToReturn(
                actor,runtime,"trade partner unavailable");
            return false;
        }
        if(world_.minute-journey.legStartedMinute
           >=contextActionTimeoutMinutes(ContextActionKind::Trade)){
            transitionTradeJourneyToReturn(
                actor,runtime,"outbound trade leg timed out");
            return false;
        }
    }else if(
        world_.minute-journey.legStartedMinute
        >=contextActionTimeoutMinutes(ContextActionKind::Trade)){
        // Returning home is an obligation, not a disposable context action.
        // Give a delayed return a fresh routing window instead of stranding
        // the resident and accidentally converting trade into migration.
        journey.legStartedMinute=world_.minute;
    }

    PendingContextAction pending;
    pending.token=issueContextActionToken();
    pending.issuedMinute=journey.legStartedMinute;
    setTradeContextPayload(
        pending,
        TradeContextPayload{
            journey.partner,
            journey.utility,
            journey.originSettlement,
            journey.destinationSettlement,
            journey.originPos,
            journey.returning
        });
    pending.hasSpatialTarget=true;

    if(journey.returning){
        pending.targetPos=journey.originPos;
    }else{
        const auto partnerRuntime=runtime_.find(journey.partner);
        if(partnerRuntime==runtime_.end()){
            transitionTradeJourneyToReturn(
                actor,runtime,"trade partner runtime unavailable");
            return false;
        }
        pending.targetPos=partnerRuntime->second.pos;
    }

    runtime.pendingContext=pending;
    clearNavigation(runtime);
    return true;
}

void Simulation::transitionTradeJourneyToReturn(
    Character& actor,
    Runtime& runtime,
    const char* reason)
{
    TradeJourneyState& journey=runtime.tradeJourney;
    if(!journey.active) return;

    runtime.pendingContext.clear();
    clearNavigation(runtime);
    journey.returning=true;
    journey.legStartedMinute=world_.minute;

    std::ostringstream log;
    log<<actor.name<<" ended outbound trade leg";
    if(reason!=nullptr && reason[0]!='\0') log<<" ("<<reason<<")";
    log<<" and is returning to settlement "
       <<journey.originSettlement;
    emit(log.str());
}

void Simulation::cancelTradeJourney(
    Character& actor,
    Runtime& runtime,
    const char* reason)
{
    if(!runtime.tradeJourney.active) return;
    runtime.pendingContext.clear();
    clearNavigation(runtime);
    runtime.tradeJourney.clear();

    std::ostringstream log;
    log<<actor.name<<" cancelled inter-settlement trade journey";
    if(reason!=nullptr && reason[0]!='\0') log<<" ("<<reason<<")";
    emit(log.str());
}

bool Simulation::advancePendingContext(
    Character& actor,
    Runtime& runtime)
{
    PendingContextAction& pending=runtime.pendingContext;
    if(!pending.active()) return false;

    if(expiredComfortHasIndependentRoute(runtime,world_.minute,runtime_)){
        completeContextAction(actor,runtime,pending.token,runtime.pos);
        return false;
    }

    // An expired ordinary lesson cannot keep moving toward a learner.
    // Reuse the existing expiry settlement without touching artifact lessons.
    if(pending.kind==ContextActionKind::KnowledgeTeaching
       &&pending.knowledgeTeachingTechnique!=TechniqueId::None
       &&contextActionExpired(pending,world_.minute)){
        completeContextAction(actor,runtime,pending.token,runtime.pos);
        return false;
    }

    // Artifact teaching stores minutes of native close demonstration in the
    // otherwise unused quantity of this exact teaching payload. A fresh or
    // legacy native lesson starts at zero; issuedMinute still owns expiry.
    const bool nativeArtifactLesson=pending.kind==ContextActionKind::KnowledgeTeaching
        &&pending.knowledgeTeachingTechnique==TechniqueId::None
        &&pending.civilization.intent==CivilizationIntent::None
        &&pending.civilization.experiment==ExperimentKind::ComposeMaterials
        &&pending.civilization.resourceNode;
    const int lessonContactMinutes=nativeArtifactLesson ? contextActionDurationTicks(pending) : 0;
    const GridPos lessonStartPos=runtime.pos;
    if(nativeArtifactLesson){
        const auto learner=runtime_.find(pending.knowledgeTeachingTarget);
        auto& contactMinutes=pending.civilization.quantity;
        if(learner==runtime_.end()
           || !contextActionNearTarget(runtime.pos,learner->second.pos,1)
           || contactMinutes<0 || contactMinutes>lessonContactMinutes){
            contactMinutes=0;
        }
    }

    // Wildlife can flee, be eaten by a predator, or be taken by another
    // resident while this hunter travels. Refresh the SAME individual's
    // position; never complete against a stale point or switch prey silently.
    if(pending.kind==ContextActionKind::Civilization
       &&pending.civilization.intent==CivilizationIntent::Hunt){
        // Retarget and move only for a live token. Settle the existing
        // deadline before following the animal, without paying a hunt.
        if(contextActionExpired(pending,world_.minute)){
            completeContextAction(actor,runtime,pending.token,runtime.pos);
            return false;
        }
        const auto* animal=findSubsistenceAnimal(
            world_,pending.civilization.resourceNode);
        if(!animal ||!residentCanHuntSpecies(actor,animal->species)
           ||!subsistenceHuntSafe(world_,animal->position)
           ||!coreGroundTraversable(world_,animal->position)){
            pending.clear();
            clearNavigation(runtime);
            return false;
        }
        if(!sameGridPos(pending.targetPos,animal->position)){
            pending.targetPos=animal->position;
            clearNavigation(runtime);
        }
    }

    // Native pending actions navigate before their eventual settlement. Stop
    // a stale Feed before it can take another step toward the dependent.
    if(pending.kind==ContextActionKind::Parenting
       &&pending.parentingAction==ParentingAction::Feed
       &&contextActionExpired(pending,world_.minute)){
        completeContextAction(actor,runtime,pending.token,runtime.pos);
        return false;
    }

    // An expired request can no longer pick up or keep travelling out.
    // Physical custody is separate: keep the dependent and resume only the
    // existing safe return. An already-returning leg remains transport-only.
    if(pending.kind==ContextActionKind::Parenting
       &&pending.parentingAction==ParentingAction::ToiletAssist
       &&pending.civilization.quantity!=2
       &&contextActionExpired(pending,world_.minute)){
        const bool holdingTarget=runtime.dependentEscort.active()
            &&runtime.dependentEscort.child==pending.parentingTarget;
        finishCognitiveStep(actor.id,pending.token,CognitiveStepResult::Expired,"action-expired");
        pending.clear();
        clearNavigation(runtime);
        if(holdingTarget){
            runtime.dependentEscort.returning=true;
            resumeDependentEscort(actor,runtime);
        }
        return false;
    }

    const auto rejectCompetingEscort=[&]{
        for(const auto& [id, other]:runtime_){
            if(id!=actor.id && other.dependentEscort.child==pending.parentingTarget){
                pending.clear();
                clearNavigation(runtime);
                return true;
            }
        }
        return false;
    };
    // A legacy save can retain an already promoted token without ownership.
    // Reject it before either outbound or return movement can move the child.
    if(pending.kind==ContextActionKind::Parenting
       && pending.parentingAction==ParentingAction::ToiletAssist
       && pending.sanitationSiteId!=0 && rejectCompetingEscort()) return false;

    const auto beginEscortReturn=[&]{
        runtime.dependentEscort.returning=true;
        pending.civilization.quantity=2;
        pending.targetPos=runtime.dependentEscort.origin;
        clearNavigation(runtime);
    };
    if(pending.kind==ContextActionKind::Parenting
       &&pending.parentingAction==ParentingAction::ToiletAssist
       &&pending.civilization.quantity!=2){
        const Character* child=findFamilyCharacter(world_,pending.parentingTarget);
        if(child && !parentingActionAllowed(pending.parentingAction,child->lifeStage)){
            // Daily aging may cross the toilet-aid boundary after admission.
            // End the outbound leg without a care effect or a new handoff.
            if(runtime.dependentEscort.child==pending.parentingTarget){
                beginEscortReturn();
            }else{
                pending.clear();
                clearNavigation(runtime);
                return false;
            }
        }
    }

    // A dependent returning from sanitation remains under the caregiver's
    // physical escort. It is persisted using parenting-tagged, already-encoded
    // civilization payload slots (no snapshot binary layout change).
    if(pending.kind==ContextActionKind::Parenting
       && pending.parentingAction==ParentingAction::ToiletAssist
       && pending.sanitationSiteId!=0
       && pending.civilization.quantity==2){
        const auto childRuntime=runtime_.find(pending.parentingTarget);
        const Character* child=findFamilyCharacter(world_,pending.parentingTarget);
        if(childRuntime==runtime_.end() || child==nullptr || !child->alive){
            pending.clear();
            clearNavigation(runtime);
            return false;
        }
        // A valid co-located legacy pickup is restored as physical custody.
        // A remaining return token alone cannot pick up an absent dependent.
        if(runtime.dependentEscort.child!=pending.parentingTarget){
            if(pending.hasSpatialTarget &&runtime.navigationHasTarget
               &&sameGridPos(runtime.navigationTarget,pending.targetPos)
               &&runtime.navigationArrivalRadius==0 &&runtime.plan.empty()
               &&!runtime.dependentEscort.active() &&!runtime.gatherProspect.active()
               &&!runtime.tradeJourney.active)
                clearNavigation(runtime);
            pending.clear();
            return false;
        }
        const bool arrived=advanceNavigation(
            actor.id,runtime,pending.targetPos,0);
        // The child is carried through the very same Core movement steps,
        // including detours and persisted in-progress navigation routes.
        setEscortedDependentPosition(childRuntime->second,runtime.pos);
        if(arrived){
            emit(actor.name+" returned "+child->name+
                 " safely from assisted sanitation care");
            runtime.dependentEscort.clear();
            pending.clear();
            clearNavigation(runtime);
        }
        return arrived;
    }

    if(pending.kind==ContextActionKind::Trade
       && runtime.tradeJourney.active
       && contextActionExpired(pending,world_.minute)){
        if(runtime.tradeJourney.returning){
            pending.clear();
            clearNavigation(runtime);
            runtime.tradeJourney.legStartedMinute=world_.minute;
        }else{
            transitionTradeJourneyToReturn(
                actor,runtime,"outbound trade leg timed out");
        }
        return false;
    }

    if(expiredWorkHasIndependentRoute(runtime,actor,world_.minute)){
        completeContextAction(actor,runtime,pending.token,runtime.pos);
        return false;
    }

    const bool ordinaryRetrieve=pending.kind==ContextActionKind::Civilization
        &&pending.civilization.intent==CivilizationIntent::Retrieve;
    const bool linkedGather=pending.kind==ContextActionKind::Civilization
        &&pending.civilization.intent==CivilizationIntent::Gather
        &&pending.gatherGoal.active();
    const bool materialDelivery=pending.kind==ContextActionKind::Civilization
        &&pending.civilization.intent==CivilizationIntent::Craft
        &&pending.civilization.facilityAction==FacilityBuildAction::DeliverMaterial;
    // Expired resource trips cannot keep travelling. Settle the original
    // token before navigation, without delivering or debiting material.
    if((pending.gatherGoal.active() || ordinaryRetrieve || materialDelivery)
       &&contextActionExpired(pending,world_.minute)){
        completeContextAction(actor,runtime,pending.token,runtime.pos);
        // The linked Gather and ordinary Retrieve settle their owned
        // approaches above; material delivery keeps its existing path.
        if(!ordinaryRetrieve && !linkedGather) clearNavigation(runtime);
        return false;
    }

    GridPos target=runtime.pos;
    int arrivalRadius=0;
    bool requiresMovement=false;

    switch(pending.kind){
        case ContextActionKind::Civilization:
            if(pending.hasSpatialTarget){
                target=pending.targetPos;
                // Inside the generic radius, a submerged diagonal is not
                // contact. Take an ordinary paid ground step toward this
                // same prey instead of settling or changing targets.
                const bool blockedHuntContact=pending.civilization.intent==CivilizationIntent::Hunt
                    &&gridWithinRadius(runtime.pos,target,1)
                    &&!subsistenceHuntContact(world_,runtime.pos,target);
                arrivalRadius=blockedHuntContact?0:1;
                requiresMovement=true;
            }
            break;

        case ContextActionKind::Social: {
            const auto targetRuntime=runtime_.find(pending.social.target);
            if(targetRuntime==runtime_.end()) return false;
            if(pending.social.intent==SocialIntent::Avoid){
                const GridPos other=targetRuntime->second.pos;
                if(gridWithinRadius(runtime.pos,other,0)){
                    const GridPos candidates[4]={
                        {runtime.pos.x+1,runtime.pos.y},
                        {runtime.pos.x,runtime.pos.y+1},
                        {runtime.pos.x-1,runtime.pos.y},
                        {runtime.pos.x,runtime.pos.y-1}
                    };
                    bool found=false;
                    for(const GridPos candidate:candidates){
                        if(coreGroundTraversable(world_,candidate)){
                            target=candidate;
                            found=true;
                            break;
                        }
                    }
                    if(!found) return false;
                    requiresMovement=true;
                }
            }else{
                // Comfort can settle when both residents actually meet
                // before the helper reaches the recipient's former position.
                // Do not retarget ordinary travel every minute while apart.
                if(pending.social.intent==SocialIntent::Comfort
                   && pending.hasSpatialTarget
                   && !contextActionNearTarget(runtime.pos,pending.targetPos,1)
                   && contextActionNearTarget(runtime.pos,targetRuntime->second.pos,1)
                   && !contextActionExpired(pending,world_.minute)){
                    const Character* recipient=findObservedCharacter(world_,pending.social.target);
                    if(recipient &&recipient->alive &&recipient->id!=actor.id
                       &&coreGroundTraversable(world_,runtime.pos)
                       &&coreGroundTraversable(world_,targetRuntime->second.pos)){
                        pending.targetPos=targetRuntime->second.pos;
                        clearNavigation(runtime);
                    }
                }
                if(!pending.hasSpatialTarget
                   ||(pending.social.intent==SocialIntent::FamilyPlanning
                      && !sameGridPos(pending.targetPos,targetRuntime->second.pos))){
                    pending.hasSpatialTarget=true;
                    pending.targetPos=targetRuntime->second.pos;
                }
                target=pending.targetPos;
                arrivalRadius=1;
                requiresMovement=true;
            }
            break;
        }

        case ContextActionKind::KnowledgeTeaching: {
            const auto learnerRuntime=
                runtime_.find(pending.knowledgeTeachingTarget);
            if(learnerRuntime==runtime_.end()) return false;
            const GridPos learnerPosition=learnerRuntime->second.pos;
            // Already in contact: arbitrate late custody before navigation
            // can replace an independent route with the lesson's radius.
            if(pending.knowledgeTeachingTechnique!=TechniqueId::None
               &&learnerRuntime->second.dependentEscort.active()
               &&contextActionNearTarget(runtime.pos,learnerPosition,1)
               &&(!pending.hasSpatialTarget
                  ||contextActionNearTarget(runtime.pos,pending.targetPos,1)))
                return completeContextAction(actor,runtime,pending.token,runtime.pos);
            // A technique pupil who has moved into real contact takes
            // precedence over the initial approach point. Outside contact,
            // retain the existing chase and deadline behavior.
            bool liveContactMoved=false;
            if(pending.knowledgeTeachingTechnique!=TechniqueId::None
               && pending.hasSpatialTarget
               && !learnerRuntime->second.pendingContext.active()
               && !learnerRuntime->second.gatherProspect.active()
               && !learnerRuntime->second.dependentEscort.active()
               && !learnerRuntime->second.tradeJourney.active
               && learnerRuntime->second.plan.empty()
               && !sameGridPos(pending.targetPos,learnerPosition)
               && contextActionNearTarget(runtime.pos,learnerPosition,1)
               && !contextActionExpired(pending,world_.minute)){
                const auto* learner=findObservedCharacter(
                    world_,pending.knowledgeTeachingTarget);
                liveContactMoved=learner!=nullptr && learner->alive;
            }
            if(!pending.hasSpatialTarget ||liveContactMoved){
                pending.hasSpatialTarget=true;
                pending.targetPos=learnerPosition;
            }
            target=pending.targetPos;
            arrivalRadius=1;
            requiresMovement=true;
            break;
        }

        case ContextActionKind::Trade: {
            const TradeContextPayload trade=
                tradeContextPayload(pending);
            if(trade.returning){
                pending.hasSpatialTarget=true;
                pending.targetPos=trade.originPos;
                target=trade.originPos;
                arrivalRadius=1;
                requiresMovement=true;
                break;
            }

            const auto partnerRuntime=
                runtime_.find(trade.partner);
            if(partnerRuntime==runtime_.end()) return false;
            pending.hasSpatialTarget=true;
            pending.targetPos=partnerRuntime->second.pos;
            target=pending.targetPos;
            arrivalRadius=1;
            requiresMovement=true;
            break;
        }

        case ContextActionKind::Parenting: {
            const auto childRuntime=runtime_.find(pending.parentingTarget);
            if(childRuntime==runtime_.end()) return false;

            // Dependent ToiletAssist has two physical phases when real
            // sanitation infrastructure is available:
            //   1) reach the child;
            //   2) escort/carry the child to the nearby sanitation site.
            // sanitationSiteId is the phase marker and the authoritative site
            // identity. With no reachable site, the historical outdoor
            // fallback completes at the child's actual location.
            if(pending.parentingAction==ParentingAction::ToiletAssist
               && pending.sanitationSiteId!=0){
                const PrimitiveSanitationSite* site=
                    findPrimitiveSanitationSite(
                        world_.primitiveSanitationSites,
                        pending.sanitationSiteId);
                if(site==nullptr || !site->active){
                    if(runtime.dependentEscort.active()){
                        if(pending.hasSpatialTarget
                           &&runtime.dependentEscort.child==pending.parentingTarget
                           &&runtime.dependentEscort.site==pending.sanitationSiteId
                           &&reachedClosedSanitationSite(site,pending.targetPos,runtime.pos,childRuntime->second.pos)){
                            const Character* child=findFamilyCharacter(world_,pending.parentingTarget);
                            if(child &&child->alive)
                                emitCoreContextOutcome(actor,pending,child->id,CoreContextOutcomeCode::ParentingRejected);
                        }
                        beginEscortReturn();
                        return false;
                    }
                    pending.sanitationSiteId=0;
                    pending.hasSpatialTarget=true;
                    pending.targetPos=childRuntime->second.pos;
                    clearNavigation(runtime);
                    return false;
                }
                // A legacy site token alone is not a physical pickup.
                // Reuse the actual child-approach phase, except where both
                // participants can already lawfully settle at the real site.
                if(!runtime.dependentEscort.active()
                   &&pending.civilization.hasFacilityTarget
                   &&pending.civilization.quantity==0
                   &&!(sameGridPos(runtime.pos,site->pos)
                       &&contextActionNearTarget(runtime.pos,childRuntime->second.pos,1))){
                    pending.sanitationSiteId=0;
                    pending.hasSpatialTarget=true;
                    pending.targetPos=childRuntime->second.pos;
                    // Leave unrelated navigation intact: advanceNavigation
                    // refreshes its own target/radius when it next runs.
                    return false;
                }
                pending.hasSpatialTarget=true;
                pending.targetPos=site->pos;
                target=site->pos;
                arrivalRadius=0;
            }else{
                // An already co-located nursing pair does not need to
                // traverse the obsolete approach waypoint. Only refresh
                // authorized same-cell contact; execution still adjudicates
                // expiry, actual care resources and settlement.
                if(pending.parentingAction==ParentingAction::Feed
                   &&pending.hasSpatialTarget
                   &&sameGridPos(runtime.pos,childRuntime->second.pos)
                   &&!sameGridPos(pending.targetPos,childRuntime->second.pos)){
                    const Character* child=findFamilyCharacter(world_,pending.parentingTarget);
                    const bool competingEscort=std::any_of(runtime_.begin(),runtime_.end(),
                        [&](const auto& other){
                            return other.first!=actor.id
                                &&other.second.dependentEscort.child==pending.parentingTarget;
                        });
                    if(child && nursingCareAvailable(births_,actor,*child,world_.minute)
                       && !competingEscort){
                        pending.targetPos=childRuntime->second.pos;
                    }
                }
                if(!pending.hasSpatialTarget){
                    pending.hasSpatialTarget=true;
                    pending.targetPos=childRuntime->second.pos;
                }
                target=pending.targetPos;
                arrivalRadius=1;
            }
            requiresMovement=true;
            break;
        }

        case ContextActionKind::None:
        default:
            return false;
    }

    if(requiresMovement){
        const bool arrived=
            advanceNavigation(actor.id,runtime,target,arrivalRadius);
        if(nativeArtifactLesson && (!arrived || !sameGridPos(lessonStartPos,runtime.pos))){
            pending.civilization.quantity=0;
        }

        if(pending.kind==ContextActionKind::Parenting
           && pending.parentingAction==ParentingAction::ToiletAssist
           && pending.sanitationSiteId!=0){
            const auto childRuntime=runtime_.find(pending.parentingTarget);
            if(childRuntime==runtime_.end()) return false;
            // Only actual custody allows the caregiver to transport the child.
            if(runtime.dependentEscort.child==pending.parentingTarget)
                setEscortedDependentPosition(childRuntime->second,runtime.pos);
        }

        if(!arrived) return false;
    }

    // Once the caregiver has physically reached the child, prefer an actual
    // nearby sanitation site for ToiletAssist. The route is validated before
    // entering the escort phase. No site means the existing outdoor fallback.
    if(pending.kind==ContextActionKind::Parenting
       && pending.parentingAction==ParentingAction::ToiletAssist
       && pending.sanitationSiteId==0){
        const auto childRuntime=runtime_.find(pending.parentingTarget);
        if(childRuntime==runtime_.end()) return false;
        if(contextActionNearTarget(runtime.pos,childRuntime->second.pos,1)){
            // Two caregivers may already hold queued work for the same child.
            // Recheck ownership at physical pickup, before either the outbound
            // route or the child's position can be changed by this caregiver.
            if(rejectCompetingEscort()) return false;
            // The same physical contact cannot confer a custody role that
            // the existing care settlement would reject. Let that settlement
            // perform its usual rejection; do not invent a separate outcome.
            const auto* child=findFamilyCharacter(world_,pending.parentingTarget);
            if(existingCaregiverRole(world_,households_,genealogy_,actor,child)==CaregiverRole::Ineligible)
                return completeContextAction(actor,runtime,pending.token,runtime.pos);
            std::vector<GridPos> sanitationRoute;
            const PrimitiveSanitationSite* site=
                nearestActivePrimitiveSanitationSite(
                    world_.primitiveSanitationSites,
                    runtime.pos,
                    SettlementServiceRadiusGrid,
                    [&](GridPos candidate){
                        sanitationRoute.clear();
                        return (sameGridPos(runtime.pos,candidate)
                                || coreGroundTraversable(world_,candidate))
                            && buildCoreGroundRoute(
                                world_,runtime.pos,candidate,0,
                                sanitationRoute);
                    });
            if(site!=nullptr && !sameGridPos(runtime.pos,site->pos)){
                pending.sanitationSiteId=site->id;
                pending.civilization.hasFacilityTarget=true;
                pending.civilization.facilityTargetPos=childRuntime->second.pos;
                pending.civilization.quantity=0;
                // Physical pickup ends the in-place rest even before the pair moves.
                childRuntime->second.dependentRest.clear();
                runtime.dependentEscort={pending.parentingTarget,
                    childRuntime->second.pos,site->id,world_.minute,false};
                pending.hasSpatialTarget=true;
                pending.targetPos=site->pos;
                // Start a fresh bounded movement phase after the child pickup.
                pending.issuedMinute=world_.minute;
                setEscortedDependentPosition(childRuntime->second,runtime.pos);
                clearNavigation(runtime);
                return false;
            }
            if(site!=nullptr){
                pending.sanitationSiteId=site->id;
                if(!sameGridPos(childRuntime->second.pos,site->pos)){
                    // Use is immediate here, but it still moves the adjacent
                    // dependent. Preserve their real origin for paid return.
                    pending.civilization.hasFacilityTarget=true;
                    pending.civilization.facilityTargetPos=childRuntime->second.pos;
                    pending.civilization.quantity=0;
                }
            }
        }
    }

    const auto retargetMovingResident=
        [&](CharacterId targetId)->bool
        {
            const auto targetRuntime=runtime_.find(targetId);
            if(targetRuntime==runtime_.end()) return false;
            if(contextActionNearTarget(runtime.pos,targetRuntime->second.pos,1))
                return false;

            pending.hasSpatialTarget=true;
            pending.targetPos=targetRuntime->second.pos;
            clearNavigation(runtime);
            return true;
        };

    if(pending.kind==ContextActionKind::Social
       && pending.social.intent!=SocialIntent::Avoid
       && retargetMovingResident(pending.social.target)){
        return false;
    }
    if(pending.kind==ContextActionKind::KnowledgeTeaching
       && retargetMovingResident(pending.knowledgeTeachingTarget)){
        return false;
    }
    if(pending.kind==ContextActionKind::Trade){
        const TradeContextPayload trade=
            tradeContextPayload(pending);
        if(!trade.returning
           && retargetMovingResident(trade.partner)){
            return false;
        }
    }
    if(pending.kind==ContextActionKind::Parenting
       && !(pending.parentingAction==ParentingAction::ToiletAssist
            && pending.sanitationSiteId!=0)
       && retargetMovingResident(pending.parentingTarget)){
        return false;
    }

    if(nativeArtifactLesson && !contextActionExpired(pending,world_.minute)){
        const auto* learner=findObservedCharacter(world_,pending.knowledgeTeachingTarget);
        // Missing/dead learners are rejected by the existing settlement path.
        if(learner && learner->alive && learner->id!=actor.id){
            if(!sameGridPos(lessonStartPos,runtime.pos)) return false;
            auto& contactMinutes=pending.civilization.quantity;
            if(contactMinutes<lessonContactMinutes) ++contactMinutes;
            if(contactMinutes<lessonContactMinutes) return false;
        }
    }

    const std::uint64_t token=pending.token;
    const bool completed=
        completeContextAction(actor,runtime,token,runtime.pos);
    if(completed) clearNavigation(runtime);
    return completed;
}


bool Simulation::recommendedOutdoorReliefPosition(CharacterId id,GridPos& outPosition) const
{
    const auto runtimeIt=runtime_.find(id);
    const Character* character=findObservedCharacter(world_,id);
    if(runtimeIt==runtime_.end() || character==nullptr || !character->alive) return false;
    const GridPos from=runtimeIt->second.pos;
    std::vector<GridPos> route;
    outPosition=chooseLowExposureOutdoorReliefPosition(
        world_.seed,*character,world_.environmentalResidues,world_.minute,from,
        [&](GridPos target){
            return (sameGridPos(from,target) || coreGroundTraversable(world_,target))
                && buildCoreGroundRoute(world_,from,target,0,route);
        });
    return true;
}

bool Simulation::sanitationUseTarget(CharacterId id,SanitationUseTarget& outTarget) const
{
    const auto runtimeIt=runtime_.find(id);
    const Character* character=findObservedCharacter(world_,id);
    if(runtimeIt==runtime_.end() || character==nullptr || !character->alive) return false;
    const GridPos from=runtimeIt->second.pos;
    std::vector<GridPos> route;
    // A nearby low-contamination point/site is not necessarily connected to
    // the resident's dry ground. Resolve only destinations Core can reach;
    // retain the existing local radius, deterministic ordering and sanitation
    // effects. No failed-route retry loop is needed to discover this fact.
    outTarget=resolveSanitationUseTarget(
        world_.seed,*character,world_.environmentalResidues,
        world_.primitiveSanitationSites,world_.minute,from,SettlementServiceRadiusGrid,
        [&](GridPos target){
            return (sameGridPos(from,target) || coreGroundTraversable(world_,target))
                && buildCoreGroundRoute(world_,from,target,0,route);
        });
    return true;
}

SleepRuntimeDiagnostic Simulation::observeSleepRuntimeDiagnostic(CharacterId id) const
{
    SleepRuntimeDiagnostic out;
    const auto found=runtime_.find(id);
    if(found==runtime_.end()) return out;
    const auto& r=found->second;
    out.goal=r.goal; out.position=r.pos; out.target=r.navigationTarget;
    out.hasTarget=r.navigationHasTarget; out.arrived=r.navigationArrived;
    out.penaltyUntilMinute=r.penaltyUntilMinute; out.consecutiveFailures=r.consecutiveFailures;
    if(r.actionIndex<r.plan.size()){
        out.hasAction=true; out.action=r.plan[r.actionIndex].type;
        out.remainingTicks=r.plan[r.actionIndex].remainingTicks;
    }
    const auto stats=sleepDiagnostics_.find(id);
    if(stats!=sleepDiagnostics_.end()) out.counters=stats->second;
    return out;
}

void Simulation::closeDiagnosticSleepSession(CharacterId id,double need,SleepDiagnosticEnd reason)
{
    if(!sleepDiagnosticsEnabled_) return;
    auto& stats=sleepDiagnostics_[id];
    if(!stats.sessionActive) return;
    ++stats.sessionClosed; stats.endNeedSum+=need;
    ++stats.sessionEnds[static_cast<std::size_t>(reason)];
    stats.lastSessionEnd=static_cast<int>(reason); stats.lastSessionEndMinute=world_.minute;
    stats.sessionActive=false;
}

void Simulation::recordDiagnosticSleepMinute(const Character& c,double recovery,
    const SleepEnvironmentEvaluation& environment,bool protectedSleep)
{
    if(!sleepDiagnosticsEnabled_) return;
    auto& stats=sleepDiagnostics_[c.id];
    if(!stats.sessionActive){
        stats.sessionActive=true; ++stats.sessionStarts; stats.startNeedSum+=c.needs.sleep;
    }
    ++stats.recoveryMinutes[protectedSleep ? 0 : environment.exposedEmergencyOnly ? 2 : 1];
    stats.grossRecoverySum+=recovery; stats.lastGrossRecovery=recovery;
}

void Simulation::appendCompletionReceipt(CompletionReceipt receipt){
    if(!completionReceiptObservationEnabled_) return;
    receipt.sequence=static_cast<std::uint64_t>(completionReceipts_.size());
    completionReceipts_.push_back(receipt);
}

CompletionReceipt Simulation::makeActionCompletionReceipt(
    const Character& c,const Runtime& r,
    CompletionReceiptOutcome outcome,CompletionReceiptReason reason) const
{
    CompletionReceipt receipt;
    receipt.minute=world_.minute;
    receipt.kind=completionReceiptKindForGoal(r.goal);
    receipt.outcome=outcome;
    receipt.reason=reason;
    receipt.actor=c.id;
    receipt.recipient=c.id;
    receipt.goal=r.goal;
    receipt.actorNeedsBefore=c.needs;
    receipt.actorNeedsAfter=c.needs;
    receipt.actorFoodUnitsBefore=c.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood);
    receipt.actorFoodUnitsAfter=receipt.actorFoodUnitsBefore;
    receipt.actorWaterUnitsBefore=portableWaterCount(c.civilization.inventory);
    receipt.actorWaterUnitsAfter=receipt.actorWaterUnitsBefore;
    receipt.targetKind=CompletionReceiptTargetKind::GroundTile;
    receipt.targetPos=r.navigationHasTarget ? r.navigationTarget : r.pos;
    if(r.actionIndex<r.plan.size()){
        const Action& action=r.plan[r.actionIndex];
        receipt.actionType=action.type;
        receipt.actionRemainingBefore=action.remainingTicks;
        receipt.actionRemainingAfter=action.remainingTicks;
        if(action.type==ActionType::Use && action.objectId!=0){
            for(const auto& object:world_.objects){
                if(object.id!=action.objectId) continue;
                receipt.targetKind=CompletionReceiptTargetKind::SmartObject;
                receipt.targetObject=object.id;
                receipt.targetPos=object.pos;
                break;
            }
        }
        int duration=0;
        if(action.type==ActionType::EmergencyUse){
            duration=emergencyUseDurationTicks(r.goal);
        }else if(action.type==ActionType::Use){
            for(const auto& object:world_.objects){
                if(object.id!=action.objectId) continue;
                duration=std::max(1,object.useDurationTicks);
                break;
            }
        }
        receipt.actionDurationTicks=duration;
        if(action.type==ActionType::Use || action.type==ActionType::EmergencyUse){
            if(r.goal==Goal::Eat || r.goal==Goal::Drink){
                receipt.paid=duration>0 && action.remainingTicks<duration;
            }
            receipt.stage=(duration>0 && action.remainingTicks==duration)
                ? CompletionReceiptStage::PaymentTick
                : (action.remainingTicks<=1 ? CompletionReceiptStage::FinalTick
                    : CompletionReceiptStage::InProgress);
        }else{
            receipt.stage=CompletionReceiptStage::Planned;
        }
    }else{
        receipt.actionType=ActionType::Idle;
        receipt.stage=CompletionReceiptStage::Planned;
    }
    return receipt;
}

void Simulation::recordPendingFeedInterruption(
    Character& c,Runtime& r,CompletionReceiptReason reason)
{
    if(!completionReceiptObservationEnabled_) return;
    const auto& pending=r.pendingContext;
    if(!pending.active() || pending.kind!=ContextActionKind::Parenting
       || pending.parentingAction!=ParentingAction::Feed) return;
    CompletionReceipt receipt;
    receipt.minute=world_.minute;
    receipt.kind=CompletionReceiptKind::Feed;
    receipt.outcome=CompletionReceiptOutcome::Interrupted;
    receipt.stage=CompletionReceiptStage::CareContact;
    receipt.reason=reason;
    receipt.actor=c.id;
    receipt.recipient=pending.parentingTarget;
    receipt.targetCharacter=pending.parentingTarget;
    receipt.targetKind=CompletionReceiptTargetKind::DependentChild;
    receipt.targetPos=pending.hasSpatialTarget ? pending.targetPos : r.pos;
    if(const Character* child=findFamilyCharacter(world_,pending.parentingTarget))
        receipt.recipientNeedsBefore=receipt.recipientNeedsAfter=child->needs;
    receipt.pendingToken=pending.token;
    receipt.issuedMinute=pending.issuedMinute;
    receipt.elapsedMinutes=pending.issuedMinute>=0
        ? world_.minute-pending.issuedMinute : -1;
    receipt.hasSpatialTarget=pending.hasSpatialTarget;
    receipt.actorNeedsBefore=c.needs;
    receipt.actorNeedsAfter=c.needs;
    receipt.actorFoodUnitsBefore=c.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood);
    receipt.actorFoodUnitsAfter=receipt.actorFoodUnitsBefore;
    receipt.actorWaterUnitsBefore=portableWaterCount(c.civilization.inventory);
    receipt.actorWaterUnitsAfter=receipt.actorWaterUnitsBefore;
    appendCompletionReceipt(receipt);
}

void Simulation::recordCompletionInterruption(
    Character& c,Runtime& r,CompletionReceiptReason reason)
{
    if(!completionReceiptObservationEnabled_) return;
    if(isCompletionReceiptGoal(r.goal) && !r.plan.empty()
       && r.actionIndex<r.plan.size()){
        CompletionReceipt receipt=makeActionCompletionReceipt(
            c,r,CompletionReceiptOutcome::Interrupted,reason);
        receipt.actionRemainingAfter=0;
        appendCompletionReceipt(receipt);
    }
    recordPendingFeedInterruption(c,r,reason);
}

void Simulation::recordCompletionFailure(Character& c,Runtime& r){
    if(!completionReceiptObservationEnabled_) return;
    if(isCompletionReceiptGoal(r.goal)){
        CompletionReceipt receipt=makeActionCompletionReceipt(
            c,r,CompletionReceiptOutcome::Failed,
            CompletionReceiptReason::PlanFailure);
        receipt.routeFailure=r.navigationRouteFailed;
        receipt.actionRemainingAfter=0;
        if(r.plan.empty() || r.actionIndex>=r.plan.size()){
            receipt.actionType=ActionType::Idle;
            receipt.actionRemainingBefore=0;
            receipt.actionDurationTicks=0;
            receipt.stage=CompletionReceiptStage::Planned;
            receipt.paid=false;
        }
        appendCompletionReceipt(receipt);
    }
    if(r.pendingContext.active()
       && r.pendingContext.kind==ContextActionKind::Parenting
       && r.pendingContext.parentingAction==ParentingAction::Feed){
        CompletionReceipt receipt;
        receipt=CompletionReceipt{};
        receipt.minute=world_.minute;
        receipt.kind=CompletionReceiptKind::Feed;
        receipt.outcome=CompletionReceiptOutcome::Interrupted;
        receipt.stage=CompletionReceiptStage::CareContact;
        receipt.reason=CompletionReceiptReason::PlanFailure;
        receipt.actor=c.id;
        receipt.recipient=r.pendingContext.parentingTarget;
        receipt.targetCharacter=r.pendingContext.parentingTarget;
        receipt.targetKind=CompletionReceiptTargetKind::DependentChild;
        receipt.targetPos=r.pendingContext.hasSpatialTarget
            ? r.pendingContext.targetPos : r.pos;
        receipt.pendingToken=r.pendingContext.token;
        receipt.issuedMinute=r.pendingContext.issuedMinute;
        receipt.elapsedMinutes=r.pendingContext.issuedMinute>=0
            ? world_.minute-r.pendingContext.issuedMinute : -1;
        receipt.hasSpatialTarget=r.pendingContext.hasSpatialTarget;
        receipt.actorNeedsBefore=c.needs;
        receipt.actorNeedsAfter=c.needs;
        receipt.actorFoodUnitsBefore=c.civilization.inventory.count(
            ItemKind::RawMaterial,MaterialKind::PlantFood);
        receipt.actorFoodUnitsAfter=receipt.actorFoodUnitsBefore;
        receipt.actorWaterUnitsBefore=portableWaterCount(c.civilization.inventory);
        receipt.actorWaterUnitsAfter=receipt.actorWaterUnitsBefore;
        if(const Character* child=findFamilyCharacter(world_,receipt.targetCharacter))
            receipt.recipientNeedsBefore=receipt.recipientNeedsAfter=child->needs;
        appendCompletionReceipt(receipt);
    }
}

void Simulation::failPlan(Character& character,Runtime& r){
    recordCompletionFailure(character,r);
    if(sleepDiagnosticsEnabled_){
        auto& stats=sleepDiagnostics_[character.id];
        ++stats.failedPlansByGoal[static_cast<std::size_t>(r.goal)];
        stats.lastFailureMinute=world_.minute; stats.lastFailedGoal=r.goal;
        stats.lastFailureWasRoute=r.navigationRouteFailed;
        if(r.goal==Goal::Sleep) closeDiagnosticSleepSession(character.id,character.needs.sleep,SleepDiagnosticEnd::Failure);
    }
    // A real failed physical attempt becomes a bounded personal memory and
    // influences only later non-urgent choices, never critical survival.
    if(r.goal!=Goal::Idle) rememberActionOutcome(
        character,goalName(r.goal),world_.minute,false);
    clearNavigation(r);
    r.plan.clear(); r.actionIndex=0; r.announced=false; r.pendingContext.clear();
    r.socialActive=false; r.socialIntent=SocialIntent::None; r.socialTarget=0;
    r.civilizationActive=false;
    ++r.consecutiveFailures;
    applyActionFailureEmotion(character,r.consecutiveFailures);
    if(r.consecutiveFailures>=3){
        const bool criticalProvisionPressure=
            character.needs.hunger>=CriticalSurvivalPreemptThreshold
            || character.needs.thirst>=CriticalSurvivalPreemptThreshold;
        r.penaltyUntilMinute=world_.minute+(criticalProvisionPressure ? 5 : 30);
        r.consecutiveFailures=0;
    }
}

void Simulation::cancelRuntimeActivityForCriticalReplan(
    Character& character,
    Runtime& r,
    CompletionReceiptReason reason)
{
    recordCompletionInterruption(character,r,reason);
    endGatherProspect(character,r,"prospect-critical-survival");
    if(r.pendingContext.gatherGoal.active()){
        const auto& old=r.pendingContext;
        const auto& goal=old.gatherGoal;
        const int held=character.civilization.inventory.count(
            ItemKind::RawMaterial,goal.material);
        // Survival releases the old physical action token, not the
        // resident's still-feasible personal resource predicate. Hold only
        // one bounded goal; a later critical interruption must not replace
        // the earlier promise with an unrelated objective.
        if(!r.suspendedGather.active()
           &&validResidentGatherGoal(goal)
           &&goal.actor==character.id
           &&world_.minute<goal.expiresMinute
           &&goal.attempt<ResidentGatherGoalMaxAttempts
           &&held<goal.targetQuantity
           &&old.civilization.resourceNode!=0
           &&old.civilization.quantity>0){
            r.suspendedGather.goal=goal;
            r.suspendedGather.source=old.civilization.resourceNode;
            r.suspendedGather.requestedQuantity=old.civilization.quantity;
            if(old.cognitiveGoal.active()
               &&validAttachedResidentCognitiveActionLink(
                   character.id,old,acceptedCognitiveDecisions_,
                   world_.minute))
                r.suspendedGather.cognitiveGoal=old.cognitiveGoal;
            emit(character.name+" AL1_CORE_GOAL_SUSPENDED actor="
                +std::to_string(character.id)
                +" goal_id="+std::to_string(goal.goalId)
                +" pending_token="+std::to_string(old.token)
                +" source="+std::to_string(old.civilization.resourceNode)
                +" target_quantity="+std::to_string(goal.targetQuantity)
                +" expires_minute="+std::to_string(goal.expiresMinute));
        }
        const auto* node=findCivilizationResourceNodeSpatial(
            world_,r.pendingContext.civilization.resourceNode);
        reportGatherGoalResult(character,r.pendingContext,
            character.civilization.inventory.count(ItemKind::RawMaterial,
                r.pendingContext.civilization.material),
            node ? node->quantity : 0,"interrupted-survival");
    }
    if(r.goal==Goal::Sleep) closeDiagnosticSleepSession(character.id,character.needs.sleep,SleepDiagnosticEnd::UrgentNeed);
    // Intentional survival preemption is not a failure. Release any physical
    // reservation and clear stale social/civilization/navigation authority
    // without adding failure emotion or the ordinary 30-minute backoff.
    for(auto& object:world_.objects){
        if(object.reservedBy && *object.reservedBy==character.id){
            object.reservedBy.reset();
        }
    }
    clearNavigation(r);
    r.goal=Goal::Idle;
    r.plan.clear();
    r.actionIndex=0;
    r.announced=false;
    r.repeatCount=0;
    r.consecutiveFailures=0;
    r.penaltyUntilMinute=std::min(r.penaltyUntilMinute,world_.minute);
    finishCognitiveStep(character.id,r.pendingContext.token,CognitiveStepResult::Interrupted,"survival-preemption");
    r.pendingContext.clear();
    if(r.dependentEscort.active())r.dependentEscort.returning=true;
    r.socialActive=false;
    r.socialIntent=SocialIntent::None;
    r.socialTarget=0;
    r.civilizationActive=false;
}

bool Simulation::preemptForCriticalSurvival(
    Character& character,
    Runtime& r)
{
    const bool hungerCritical=
        character.needs.hunger>=CriticalSurvivalPreemptThreshold;
    const bool thirstCritical=
        character.needs.thirst>=CriticalSurvivalPreemptThreshold;
    if(!hungerCritical && !thirstCritical) return false;

    // Preemption exists to interrupt an active lower-priority action. If the
    // resident is already idle with no pending context, there is nothing to
    // cancel here; the normal planning cadence will evaluate survival next.
    // This avoids performing the same expensive frontier search once in
    // preemption and again immediately in beginPlan().
    if(!r.pendingContext.active() && r.plan.empty()) return false;

    // If this resident is already physically committed to obtaining the
    // provision that currently threatens survival, keep that intent stable
    // instead of recomputing the whole frontier every simulated minute.
    // Re-evaluate only when the competing critical need becomes materially
    // stronger, so thirst can still overtake a long food search (and vice
    // versa) without causing per-minute search churn.
    if(r.pendingContext.active()
       && r.pendingContext.kind==ContextActionKind::Civilization){
        const CivilizationUtilityDecision& active=
            r.pendingContext.civilization;
        const bool activeProvisionIntent=
            active.intent==CivilizationIntent::Explore
            || active.intent==CivilizationIntent::Gather
            || active.intent==CivilizationIntent::Hunt
            || active.intent==CivilizationIntent::Retrieve;
        const bool activeFood=
            activeProvisionIntent
            && active.material==MaterialKind::PlantFood
            && hungerCritical;
        const bool activeWater=
            activeProvisionIntent
            && active.material==MaterialKind::Water
            && thirstCritical;
        if(activeFood || activeWater){
            const double activeNeed=activeFood
                ? character.needs.hunger
                : character.needs.thirst;
            const double competingNeed=activeFood
                ? (thirstCritical ? character.needs.thirst : -1.0)
                : (hungerCritical ? character.needs.hunger : -1.0);
            if(competingNeed<=activeNeed+CriticalSurvivalDominanceMargin){
                return false;
            }
        }
    }

    if(!r.pendingContext.active() && !r.plan.empty()){
        const bool activeEat=
            r.goal==Goal::Eat && hungerCritical;
        const bool activeDrink=
            r.goal==Goal::Drink && thirstCritical;
        if(activeEat || activeDrink){
            const double activeNeed=activeEat
                ? character.needs.hunger
                : character.needs.thirst;
            const double competingNeed=activeEat
                ? (thirstCritical ? character.needs.thirst : -1.0)
                : (hungerCritical ? character.needs.hunger : -1.0);
            if(competingNeed<=activeNeed+CriticalSurvivalDominanceMargin){
                return false;
            }
        }
    }

    // A resident already travelling to relieve a severe bladder need should
    // not automatically throw that trip away the instant Hunger/Thirst crosses
    // the Critical band. Keep the toilet commitment only when the remaining
    // physical trip + interaction can conservatively finish before the
    // competing critical provision reaches hard saturation (1.0). If survival
    // is already saturated, or the toilet cannot finish in time, the existing
    // critical preemption path remains authoritative.
    if(!r.pendingContext.active()
       && !r.plan.empty()
       && r.goal==Goal::UseToilet
       && r.actionIndex<r.plan.size()){
        const Action& activeAction=r.plan[r.actionIndex];

        GridPos toiletTarget{};
        int arrivalRadius=0;
        bool hasTarget=false;
        if(r.navigationHasTarget){
            toiletTarget=r.navigationTarget;
            arrivalRadius=r.navigationArrivalRadius;
            hasTarget=true;
        }else{
            SanitationUseTarget sanitationTarget;
            if(sanitationUseTarget(character.id,sanitationTarget)){
                toiletTarget=sanitationTarget.pos;
                arrivalRadius=0;
                hasTarget=true;
            }else if(activeAction.objectId!=0){
                const SmartObject* object=objectById(activeAction.objectId);
                if(object!=nullptr){
                    toiletTarget=object->pos;
                    arrivalRadius=0;
                    hasTarget=true;
                }
            }
        }

        if(hasTarget){
            const int directRemainingCells=std::max(
                0,
                manhattan(r.pos,toiletTarget)-arrivalRadius);
            // CoreNavigation may advance unobstructed travel incrementally
            // without storing the whole remaining route. Runtime position to
            // the authoritative target is therefore the remaining-distance
            // contract; navigationRoute length is not a distance oracle.
            const int remainingTravelCells=directRemainingCells;
            const int maximumGroundStepIntervalMinutes=std::max(
                1,
                static_cast<int>(std::ceil(
                    1.0+
                    CoreNavigationContract::WeatherFrictionWeight)));
            const int remainingInteractionMinutes=std::max(
                0,
                activeAction.remainingTicks);
            const double conservativeCompletionMinutes=
                static_cast<double>(
                    remainingTravelCells
                    *maximumGroundStepIntervalMinutes
                    +remainingInteractionMinutes);

            const EnvironmentalConsequenceProfile environment=
                deriveEnvironmentalConsequences(
                    deriveDynamicEnvironment(
                        world_.genesisIdentity(),
                        chunkCoordForGrid(r.pos),
                        world_.minute));

            double minutesUntilCriticalSaturation=
                std::numeric_limits<double>::infinity();
            const auto considerCriticalSaturation=
                [&](bool critical,double currentNeed,double baseRate,double environmentalRate)
                {
                    if(!critical) return;
                    if(currentNeed>=1.0-1e-12){
                        minutesUntilCriticalSaturation=0.0;
                        return;
                    }
                    const double rate=
                        baseRate*std::max(0.0,character.metabolism)
                        +std::max(0.0,environmentalRate);
                    if(rate<=1e-12) return;
                    minutesUntilCriticalSaturation=std::min(
                        minutesUntilCriticalSaturation,
                        std::max(0.0,(1.0-currentNeed)/rate));
                };

            considerCriticalSaturation(
                hungerCritical,
                character.needs.hunger,
                ruleset_.needs.hungerPerMinute,
                environment.perMinuteNeedsDelta.hunger);
            considerCriticalSaturation(
                thirstCritical,
                character.needs.thirst,
                ruleset_.needs.thirstPerMinute,
                environment.perMinuteNeedsDelta.thirst);

            if(conservativeCompletionMinutes
               <=minutesUntilCriticalSaturation){
                return false;
            }
        }
    }

    // Once a short physical interaction has actually started, finish the
    // interaction instead of tearing it down and rebuilding it every minute.
    // Movement toward the affordance remains interruptible. Toilet and wash
    // interactions are bounded to only a few minutes, so completing them does
    // not meaningfully endanger an already-critical food/water response.
    if(!r.pendingContext.active()
       && !r.plan.empty()
       && r.actionIndex<r.plan.size()){
        const Action& activeAction=r.plan[r.actionIndex];
        const bool interactionPhase=
            activeAction.type==ActionType::Use
            || (
                activeAction.type==ActionType::EmergencyUse
                && (!r.navigationHasTarget || r.navigationArrived)
            );

        if(interactionPhase){
            if(r.goal==Goal::Eat
               || r.goal==Goal::Drink
               || r.goal==Goal::UseToilet
               || r.goal==Goal::Wash){
                return false;
            }

            // Sleep is not an atomic short action, so it remains interruptible.
            // However, a resident whose fatigue is still at least as serious as
            // the strongest critical provision pressure gets to keep resting
            // until that balance actually reverses.
            if(r.goal==Goal::Sleep){
                const double strongestCriticalProvisionNeed=std::max(
                    hungerCritical ? character.needs.hunger : -1.0,
                    thirstCritical ? character.needs.thirst : -1.0);
                if(strongestCriticalProvisionNeed
                   <=character.needs.sleep+CriticalSurvivalDominanceMargin){
                    return false;
                }
            }
        }
    }

    Goal directGoal=Goal::Idle;
    double directNeed=-1.0;
    for(const Goal candidate:{Goal::Eat,Goal::Drink}){
        const double need=needForGoal(character,candidate);
        if(need<CriticalSurvivalPreemptThreshold
           || !actionAvailableFor(world_,character,candidate)){
            continue;
        }
        if(directGoal==Goal::Idle
           || need>directNeed+1e-12
           || (std::abs(need-directNeed)<=1e-12
               && candidate==Goal::Drink)){
            directGoal=candidate;
            directNeed=need;
        }
    }

    const CivilizationUtilityDecision provision=
        urgentSurvivalProvisionDecisionAtPosition(
            world_,character,r.pos);
    const bool provisionCritical=
        provision.intent!=CivilizationIntent::None
        && (
            (provision.material==MaterialKind::PlantFood
             && hungerCritical)
            || (provision.material==MaterialKind::Water
                && thirstCritical)
        );
    const double provisionNeed=
        provision.material==MaterialKind::PlantFood
            ? character.needs.hunger
            : provision.material==MaterialKind::Water
                ? character.needs.thirst
                : -1.0;
    const bool preferProvision=
        provisionCritical
        && (
            directGoal==Goal::Idle
            || provisionNeed>directNeed+1e-12
            || (
                std::abs(provisionNeed-directNeed)<=1e-12
                && provision.material==MaterialKind::Water
            )
        );

    if(!preferProvision && directGoal==Goal::Idle) return false;

    if(preferProvision){
        if(r.pendingContext.active()
           && r.pendingContext.kind==ContextActionKind::Civilization
           && r.pendingContext.civilization.intent==provision.intent
           && r.pendingContext.civilization.material==provision.material
           && r.pendingContext.civilization.resourceNode==provision.resourceNode
           && r.pendingContext.civilization.storage==provision.storage){
            return false;
        }
    }else if(
        !r.pendingContext.active()
        && !r.plan.empty()
        && r.goal==directGoal){
        return false;
    }

    // Finishing the final minute of an already-started toilet interaction is
    // cheaper and more human than aborting at the last instant. Movement or an
    // earlier interaction phase remains interruptible.
    if(r.goal==Goal::UseToilet
       && !r.plan.empty()
       && r.actionIndex<r.plan.size()){
        const Action& action=r.plan[r.actionIndex];
        if((action.type==ActionType::Use
            || action.type==ActionType::EmergencyUse)
           && action.remainingTicks<=1){
            return false;
        }
    }

    emit(
        character.name
        +" preempted current activity for critical survival need");
    cancelRuntimeActivityForCriticalReplan(character,r);
    return true;
}
void Simulation::setExternalPhysicalExecution(bool enabled)
{
    if(enabled){
        for(auto& c:world_.characters){
            auto r=runtime_.find(c.id);
            if(r!=runtime_.end())endGatherProspect(c,r->second,"prospect-external-mode");
        }
    }
    world_.externalPhysicalExecution=enabled;
}

void Simulation::clearRuntimeActivity(Runtime& r,CompletionReceiptReason reason){
    if(completionReceiptObservationEnabled_){
        for(auto& entry:runtime_){
            if(&entry.second!=&r) continue;
            if(Character* c=findFamilyCharacter(world_,entry.first))
                recordCompletionInterruption(*c,r,reason);
            break;
        }
    }
    r.gatherProspect={};
    clearNavigation(r);
    r.goal=Goal::Idle;
    r.plan.clear();
    r.actionIndex=0;
    r.announced=false;
    r.repeatCount=0;
    r.consecutiveFailures=0;
    r.pendingContext.clear();
    r.suspendedGather={};
    r.tradeJourney.clear();
    r.socialActive=false;
    r.socialIntent=SocialIntent::None;
    r.socialTarget=0;
    r.civilizationActive=false;
    r.civilizationEvent=CivilizationEvent{};
    r.civilizationActivityMinute=-1;
    r.civilizationResourceNode=0;
    r.civilizationStorage=0;
    r.civilizationHasSpatialTarget=false;
    r.civilizationTargetPos={};
    r.civilizationSanitationSiteId=0;
}

SettlementPopulation Simulation::settlementPopulation() const {
    SettlementPopulation population;
    population.reserve(runtime_.size());
    for(const auto& entry:runtime_) population.emplace(entry.first,entry.second.pos);
    return population;
}


void Simulation::advanceHouseholdMigration()
{
    if(world_.minute%HouseholdMigrationDecisionIntervalMinutes!=0) return;

    const SettlementPopulation population=settlementPopulation();
    const HouseholdMigrationPlan migration=
        chooseHouseholdMigrationPlan(
            world_,households_,population,&acceptedCognitiveDecisions_);
    if(!migration.available) return;

    // Coordination must not trample survival or an already committed context
    // action. Ordinary post-action Idle can be replaced; real work waits for
    // the next six-hour coordination boundary.
    for(const CharacterId memberId:migration.members){
        Character* member=nullptr;
        for(Character& candidate:world_.characters){
            if(candidate.id==memberId){
                member=&candidate;
                break;
            }
        }
        const auto runtimeIt=runtime_.find(memberId);
        if(member==nullptr || !member->alive || runtimeIt==runtime_.end()){
            return;
        }
        Runtime& runtime=runtimeIt->second;
        const double urgentNeed=std::max({
            member->needs.hunger,
            member->needs.thirst,
            member->needs.sleep,
            member->needs.bladder,
            member->needs.hygiene
        });
        if(urgentNeed>=ruleset_.utilityAI.urgentThreshold
           || runtime.pendingContext.active()
           || runtime.gatherProspect.active()
           || runtime.tradeJourney.active
           || runtime.dependentEscort.active()
           || (!runtime.plan.empty() && runtime.goal!=Goal::Idle)){
            return;
        }
    }

    double usedMigrationPreference=0;
    for(const auto member:migration.members)usedMigrationPreference=std::max(usedMigrationPreference,
        residentCognitiveIntentPreference(world_,acceptedCognitiveDecisions_,member,CognitiveIntentKind::MigrateHousehold));
    for(const CharacterId memberId:migration.members){
        Character* member=nullptr;
        for(Character& candidate:world_.characters){
            if(candidate.id==memberId){
                member=&candidate;
                break;
            }
        }
        auto runtimeIt=runtime_.find(memberId);
        if(member==nullptr || runtimeIt==runtime_.end()) continue;

        Runtime& runtime=runtimeIt->second;
        clearRuntimeActivity(runtime);

        PendingContextAction pending;
        pending.token=issueContextActionToken();
        pending.kind=ContextActionKind::Civilization;
        pending.issuedMinute=world_.minute;
        pending.civilization.intent=CivilizationIntent::Explore;
        pending.civilization.utility=
            migration.consensusPressure01;
        pending.civilization.material=
            migration.bottleneckMaterial;
        pending.civilization.item=ItemKind::RawMaterial;
        pending.hasSpatialTarget=true;
        pending.targetPos=migration.target;
        runtime.pendingContext=pending;
        const double preference=residentCognitiveIntentPreference(world_,acceptedCognitiveDecisions_,memberId,CognitiveIntentKind::MigrateHousehold);
        if(memberId==migration.leader ||(preference>0 &&preference==usedMigrationPreference))
            recordPreferredCognitiveStep(memberId,pending,CognitiveIntentKind::MigrateHousehold,0);
        clearNavigation(runtime);
    }

    std::ostringstream log;
    log<<"household "<<migration.householdId
       <<" began group migration with "<<migration.members.size()
       <<" residents toward frontier ("
       <<materialName(migration.bottleneckMaterial)
       <<", consensus "<<std::fixed<<std::setprecision(2)
       <<migration.consensusPressure01<<")";
    emit(log.str());
}


bool Simulation::sleepFacilityHasCapacityFor(
    CharacterId requester,
    const ConstructedFacility& facility) const
{
    if(!facilityProvidesSleep(facility.kind)
       || !facilityOperationalAndActive(facility)){
        return false;
    }

    const int capacity=std::max(
        1,settlementCapacity(facility));
    int reservations=0;

    for(const auto& entry:runtime_){
        if(entry.first==requester) continue;
        const Runtime& other=entry.second;
        if(other.goal!=Goal::Sleep || other.plan.empty()
           || other.actionIndex>=other.plan.size()){
            continue;
        }

        bool targetsFacility=false;
        if(other.navigationHasTarget
           && sameGridPos(other.navigationTarget,facility.pos)){
            targetsFacility=true;
        }else if(
            sameGridPos(other.pos,facility.pos)
            && other.plan[other.actionIndex].type==ActionType::EmergencyUse){
            if(other.navigationHasTarget && !other.navigationArrived
               && !other.navigationRouteFailed){
                // The saved runtime holds a coordinate, not a facility ID.
                // Do not infer an identity from a missing or ambiguous site.
                const ConstructedFacility* destination=nullptr;
                for(const auto& candidate:world_.facilities){
                    if(!facilityProvidesSleep(candidate.kind)
                       || !sameGridPos(other.navigationTarget,candidate.pos)) continue;
                    if(destination!=nullptr){
                        destination=nullptr;
                        break;
                    }
                    destination=&candidate;
                }
                if(destination!=nullptr && destination->id!=facility.id
                   && facilityOperationalAndActive(*destination)
                   && settlementSleepFacilityGroundUsable(world_,*destination)){
                    // An active approach to another recognized bed is not
                    // occupancy of the bed on this step of the route.
                    continue;
                }
            }
            targetsFacility=true;
        }

        if(targetsFacility && ++reservations>=capacity){
            return false;
        }
    }
    return true;
}

const ConstructedFacility*
Simulation::nearestAvailableOperationalSleepFacility(
    CharacterId requester,
    GridPos from,
    SleepDiagnosticCounters* diagnostics) const
{
    if(diagnostics!=nullptr) ++diagnostics->sleepSelections;
    const Character* resident=findObservedCharacter(world_,requester);
    const double fatigue=resident!=nullptr ? resident->needs.sleep : 1.0;
    const auto weather=deriveDynamicEnvironment(
        world_.genesisIdentity(),chunkCoordForGrid(from),world_.minute);
    const auto environment=evaluateSleepEnvironment(
        weather,deriveEnvironmentalConsequences(weather),false);
    const int budget=std::min(SettlementServiceRadiusGrid,sleepTravelBudgetCells(fatigue));
    struct Candidate { const ConstructedFacility* facility; double cost; int travelLimit; };
    std::vector<Candidate> candidates;
    for(const auto& facility:world_.facilities){
        if(!facilityProvidesSleep(facility.kind)
           || !facilityOperationalAndActive(facility)
           || !settlementSleepFacilityGroundUsable(world_,facility)) continue;
        if(!sleepFacilityHasCapacityFor(requester,facility)){
            if(diagnostics!=nullptr && facilityProvidesWeatherProtection(facility.kind)) ++diagnostics->shelterRejectedCapacity;
            continue;
        }
        const int distance=manhattan(facility.pos,from);
        // Preserve the established calm-weather service radius. Bound travel
        // for emergency exposure and protected destinations in harsh weather.
        const int travelLimit=environment.exposedEmergencyOnly
            || (environment.weatherProtectionPreferred && facilityProvidesWeatherProtection(facility.kind))
            ? budget : SettlementServiceRadiusGrid;
        if(distance>travelLimit){
            if(diagnostics!=nullptr && facilityProvidesWeatherProtection(facility.kind)) ++diagnostics->shelterRejectedDistance;
            continue;
        }
        candidates.push_back({&facility,sleepCandidateCost(environment,
            facilityProvidesWeatherProtection(facility.kind),distance,fatigue,
            facilityEffectiveness01(facility)),travelLimit});
    }
    std::sort(candidates.begin(),candidates.end(),[](const Candidate& a,const Candidate& b){
        if(a.cost!=b.cost) return a.cost<b.cost;
        if(a.facility->kind!=b.facility->kind){
            return a.facility->kind==FacilityKind::SleepingPlace;
        }
        return a.facility->id<b.facility->id;
    });
    // Navigation remains authoritative. Reject inaccessible or excessive
    // detours before reserving a destination; no remote sleep or teleport.
    std::vector<GridPos> route;
    for(const Candidate& candidate:candidates){
        if(buildCoreGroundRoute(world_,from,candidate.facility->pos,0,route)
           && route.size()<=static_cast<std::size_t>(candidate.travelLimit)){
            if(diagnostics!=nullptr){
                diagnostics->selectedFacility=candidate.facility->id;
                diagnostics->selectedKind=candidate.facility->kind;
                diagnostics->selectedPosition=candidate.facility->pos;
                diagnostics->selectedDistance=manhattan(candidate.facility->pos,from);
            }
            return candidate.facility;
        }
        if(diagnostics!=nullptr && facilityProvidesWeatherProtection(candidate.facility->kind)) ++diagnostics->shelterRejectedRoute;
    }
    if(diagnostics!=nullptr) diagnostics->selectedFacility=0;
    return nullptr;
}

bool Simulation::tryCivilizationDecision(
    Character& c,
    Runtime& r,
    const UnifiedUtilityDecision* precomputed,
    const AutonomousGoalCandidate* personalGoal,
    const ResidentGatherGoalLink* continuation,
    const GridPos* knownTarget,
    const AcceptedCognitiveDecision* cognitiveOrigin)
{
    if(!c.alive || !lifeStageProfile(c.lifeStage).canWork || r.pendingContext.active()) return false;
    // A child resource predicate cannot spend a seventh command after its
    // owning concrete plan has exhausted six REAL issued commands.
    if(continuation &&r.productionPlan.id &&r.productionPlan.steps.size()>=MaxProductionSteps
       &&std::any_of(r.productionPlan.steps.begin(),r.productionPlan.steps.end(),[&](const auto& step){
           return step.token==continuation->token;
       }))return false;

    CivilizationUtilityDecision urgentProvision;
    bool urgentProvisionRequired=false;
    if(precomputed==nullptr){
        urgentProvision=
            urgentSurvivalProvisionDecisionAtPosition(world_,c,r.pos);
        urgentProvisionRequired=
            urgentProvision.intent!=CivilizationIntent::None;
        if(!urgentProvisionRequired && world_.minute%15!=0) return false;
    }

    SettlementPopulation population;
    bool havePopulation=false;
    UnifiedUtilityDecision decision;
    if(urgentProvisionRequired){
        decision.kind=UnifiedDecisionKind::Civilization;
        decision.civilization=urgentProvision;
        decision.utility=urgentProvision.utility;
    }else if(precomputed!=nullptr){
        decision=*precomputed;
    }else{
        population=settlementPopulation();
        havePopulation=true;
        decision=chooseUnifiedUtilityDecisionAtPosition(
            world_,c,relationships_,r.pos,0.18,0.14,&population,
            &socialKnowledge_,&households_);
    }
    if(decision.kind!=UnifiedDecisionKind::Civilization
       || decision.civilization.intent==CivilizationIntent::None){
        return false;
    }
    if(!havePopulation){
        population=settlementPopulation();
        havePopulation=true;
    }

    // A continuation has already paid the route/deadline assessment. Do not
    // silently substitute another source after that feasibility decision.
    const auto firsthandGather=continuation ? ResidentNativeGatherSourceLearning{}
        : applyFirsthandSuccessToAuthorizedGather(world_,c,r.pos,decision.civilization);

    PendingContextAction pending;
    pending.token=issueContextActionToken();
    pending.kind=ContextActionKind::Civilization;
    pending.issuedMinute=world_.minute;
    pending.civilization=decision.civilization;
    if(pending.civilization.intent==CivilizationIntent::Gather){
        auto& goal=pending.gatherGoal;
        const int held=c.civilization.inventory.count(
            ItemKind::RawMaterial,pending.civilization.material);
        int targetQuantity=decision.civilization.gatherGoalTarget;
        bool composed=false;
        if(personalGoal &&personalGoal->actor==c.id
           &&personalGoal->desiredState.size()==1
           &&personalGoal->createdMinute==world_.minute
           &&personalGoal->expiresMinute>=world_.minute){
            const auto& predicate=personalGoal->desiredState.front();
            if(predicate.metric==AutonomousGoalMetric::ActorRawMaterialCount
               &&predicate.material==pending.civilization.material
               &&predicate.comparison==AutonomousGoalCompare::AtLeast
               &&std::isfinite(predicate.threshold)
               &&predicate.threshold>held &&predicate.threshold<=100000){
                targetQuantity=static_cast<int>(predicate.threshold);
                composed=true;
            }
        }
        if(continuation &&validResidentGatherGoal(*continuation)
           &&continuation->actor==c.id
           &&continuation->material==pending.civilization.material
           &&world_.minute<continuation->expiresMinute
           &&continuation->attempt<ResidentGatherGoalMaxAttempts
           &&continuation->targetQuantity>held){
            goal=*continuation;
            goal.previousToken=continuation->token;
            goal.token=pending.token;
            goal.issuedMinute=world_.minute;
            goal.inventoryAtIssue=held;
            ++goal.attempt;
        }else if(!continuation &&targetQuantity>held){
            goal.goalId=goal.token=pending.token;
            goal.actor=c.id;
            goal.material=pending.civilization.material;
            goal.createdMinute=goal.issuedMinute=world_.minute;
            goal.expiresMinute=world_.minute+ResidentGatherGoalMaxMinutes;
            if(composed) goal.expiresMinute=std::min(
                goal.expiresMinute,personalGoal->expiresMinute);
            goal.inventoryAtIssue=held;
            goal.targetQuantity=targetQuantity;
            goal.attempt=1;
            goal.composed=composed;
        }else if(continuation) return false;
        if(goal.active()){
            if(!validResidentGatherGoal(goal)) return false;
            // Keep the established native batch/tool economics. A composed
            // one-unit curiosity objective and a recovery step need only the
            // remaining predicate gap, not a fresh whole acquisition goal.
            if(goal.composed ||continuation)
                pending.civilization.quantity=std::min(
                    pending.civilization.quantity,goal.targetQuantity-held);
        }
    }
    GridPos target{};
    SanitationSiteId sanitationSiteId=0;
    // A personally remembered destination remains a hypothesis. Let Core
    // travel there and discover loss at arrival instead of querying remote
    // stock to silently discard the resident's stale knowledge.
    const bool rememberedDestination=continuation &&knownTarget
        &&decision.civilization.intent==CivilizationIntent::Gather;
    const bool resolved=rememberedDestination ||resolveCivilizationContextTarget(
        world_,c,decision.civilization,r.pos,target,sanitationSiteId,&population);
    if(rememberedDestination) target=*knownTarget;
    if(civilizationContextRequiresSpatialTarget(decision.civilization) && !resolved) return false;
    if(resolved){
        pending.hasSpatialTarget=true;
        pending.targetPos=target;
        pending.sanitationSiteId=sanitationSiteId;
    }

    // Only the authoritative accepted journal can attach a cognition goal
    // to the exact physical action token that Core has now issued. This is
    // in-flight runtime provenance, not a model-declared or completed action.
    if(cognitiveOrigin!=nullptr
       &&cognitiveOrigin->actor==c.id
       &&cognitiveOrigin->intent==CognitiveIntentKind::CraftUsefulTools
       &&cognitiveOrigin->contextFingerprint!=0
       &&cognitiveOrigin->minute>=0
       &&cognitiveOrigin->minute<=world_.minute
       &&world_.minute-cognitiveOrigin->minute
           <=ResidentAgencyGoalHorizonMinutes
       &&std::any_of(acceptedCognitiveDecisions_.begin(),
           acceptedCognitiveDecisions_.end(),
           [&](const AcceptedCognitiveDecision& accepted){
               return accepted.actor==c.id
                   &&accepted.intent==CognitiveIntentKind::CraftUsefulTools
                   &&accepted.minute==cognitiveOrigin->minute
                   &&accepted.contextFingerprint
                       ==cognitiveOrigin->contextFingerprint;
           })){
        pending.cognitiveGoal={
            pending.token,c.id,cognitiveOrigin->contextFingerprint,
            cognitiveOrigin->minute,pending.issuedMinute};
    }
    recordProductionStep(c,r,pending,cognitiveOrigin);
    r.pendingContext=pending;
    if((!continuation ||!inheritCognitiveStep(c.id,continuation->token,pending,cognitiveOrigin))
       &&cognitiveOrigin)recordCognitiveStep(*cognitiveOrigin,pending);
    // AL-2 evidence: the agent really selected this civilization command
    // and Core issued its unique physical token. Do not credit proposed
    // intentions, fallback decisions, or an unissued step. Stable journal
    // fingerprint is the observed cognitive goal key; the token identifies
    // ONE concrete Core step. Outcome is independently logged by executor.
    if(pending.cognitiveGoal.active()){
        std::ostringstream trace;
        trace<<"AL2_CORE_COGNITION_STEP_ISSUED actor="<<c.id
             <<" goal_fp="<<pending.cognitiveGoal.contextFingerprint
             <<" thought_minute="<<pending.cognitiveGoal.thoughtMinute
             <<" step_token="<<pending.token
             <<" step_minute="<<world_.minute
             <<" intent="<<civilizationIntentName(pending.civilization.intent)
             <<" technique="<<techniqueName(pending.civilization.technique)
             <<" material="<<materialName(pending.civilization.material)
             <<" resource="<<pending.civilization.resourceNode
             <<" facility="<<pending.civilization.facility;
        emit(trace.str());
    }
    if(pending.gatherGoal.active()){
        const auto& goal=pending.gatherGoal;
        const auto physical=bestPhysicalUtility(world_,c);
        std::ostringstream evidence;
        evidence<<c.name<<" AL1_CORE_GOAL_ISSUED actor="<<c.id
            <<" goal_id="<<goal.goalId<<" pending_token="<<pending.token
            <<" source="<<pending.civilization.resourceNode
            <<" material="<<materialName(goal.material)
            <<" target_quantity="<<goal.targetQuantity
            <<" inventory_at_issue="<<goal.inventoryAtIssue
            <<" goal_origin="<<(goal.composed?"composed-local-opportunity":"native-shortage")
            <<" previous_token="<<goal.previousToken<<" attempt="<<goal.attempt
            <<" decision_minute="<<world_.minute
            <<" hunger="<<c.needs.hunger<<" thirst="<<c.needs.thirst
            <<" sleep="<<c.needs.sleep<<" curiosity="<<c.personality.curiosity
            <<" competing_physical_goal="<<goalName(physical.first)
            <<" competing_physical_utility="<<physical.second
            <<" selected_utility="<<decision.utility
            <<" position_x="<<r.pos.x<<" position_y="<<r.pos.y;
        emit(evidence.str());
    }
    if(firsthandGather.changed()
       &&pending.civilization.intent==CivilizationIntent::Gather
       &&pending.civilization.resourceNode
           ==firsthandGather.preferredSource){
        emit(c.name+" AL1_CORE_NATIVE_GATHER_LEARNED_TOKEN actor="
            +std::to_string(c.id)
            +" native_source="
            +std::to_string(firsthandGather.previousSource)
            +" learned_source="
            +std::to_string(pending.civilization.resourceNode)
            +" material="
            +std::string(materialName(pending.civilization.material))
            +" direct_success_minute="
            +std::to_string(firsthandGather.firsthandSuccessMinute)
            +" pending_token="
            +std::to_string(pending.token));
    }
    r.civilizationActive=false;
    r.socialActive=false;
    r.socialIntent=SocialIntent::None;
    r.socialTarget=0;
    r.goal=Goal::Idle;
    r.plan.clear();
    r.actionIndex=0;
    r.announced=false;

    clearNavigation(r);
    return true;
}

void Simulation::reportGatherGoalResult(
    Character& actor,const PendingContextAction& pending,
    int inventoryBefore,int resourceBefore,const char* outcome)
{
    const auto& goal=pending.gatherGoal;
    if(!goal.active()) return;
    const int held=actor.civilization.inventory.count(
        ItemKind::RawMaterial,pending.civilization.material);
    const auto* node=findCivilizationResourceNodeSpatial(
        world_,pending.civilization.resourceNode);
    const std::string verdict=outcome;
    if(node &&held>inventoryBefore &&resourceBefore>node->quantity){
        // Only nearby residents can observe another worker actually remove
        // stock. Private plans and distant competitors reveal no information.
        for(auto& observer:world_.characters){
            const auto other=runtime_.find(observer.id);
            if(observer.id==actor.id ||!observer.alive ||other==runtime_.end()
               ||perceptionGridDistance(other->second.pos,node->pos)>6) continue;
            const auto& watching=other->second.pendingContext;
            if(watching.gatherGoal.active()
               &&watching.civilization.resourceNode==node->id)
                rememberResidentGatherAssessment(observer,watching,world_.minute,
                    GatherAssessmentCause::LocalCompetition,false,
                    world_.minute<watching.gatherGoal.expiresMinute,node->quantity);
        }
    }
    if(verdict=="failed" ||verdict=="route-failed" ||verdict=="expired"
       ||verdict=="interrupted-survival"){
        auto cause=verdict=="route-failed" ? GatherAssessmentCause::RouteBlocked
            : verdict=="expired" ? GatherAssessmentCause::DeadlineInsufficient
            : verdict=="interrupted-survival" ? GatherAssessmentCause::SurvivalPriority
            : !node ? GatherAssessmentCause::SourceRemoved
            : node->quantity<=0 ? GatherAssessmentCause::SourceExhausted
            : GatherAssessmentCause::AccessUnavailable;
        if(verdict=="failed" &&node &&node->quantity>0){
            const auto failure=buildResidentResourceOutcomeIndex(actor,world_.minute).find(
                node->id,"Civilization:Gather:"+std::string(materialName(goal.material)));
            cause=failure.reason==ResidentResourceOutcomeReason::ContainerMissing
                ? GatherAssessmentCause::ContainerMissing
                : failure.reason==ResidentResourceOutcomeReason::AccessUnavailable
                    ? GatherAssessmentCause::AccessUnavailable : GatherAssessmentCause::UnknownFailure;
        }
        rememberResidentGatherAssessment(actor,pending,world_.minute,cause,
            verdict=="failed" ||verdict=="route-failed",
            world_.minute<goal.expiresMinute &&goal.attempt<ResidentGatherGoalMaxAttempts,
            verdict=="failed" &&node ? node->quantity : 0);
    }
    std::ostringstream evidence;
    evidence<<"AL1_CORE_GOAL_RESULT actor="<<actor.id
        <<" goal_id="<<goal.goalId<<" pending_token="<<pending.token
        <<" source="<<pending.civilization.resourceNode
        <<" inventory_before="<<inventoryBefore<<" inventory_after="<<held
        <<" resource_before="<<resourceBefore
        <<" resource_after="<<(node ? node->quantity : 0)
        <<" target_quantity="<<goal.targetQuantity
        <<" outcome="<<outcome<<" result_minute="<<world_.minute;
    emit(evidence.str());
    // The existing strict firsthand action/navigation receipt remains the
    // learning authority. In particular, a successful partial extraction
    // must not be rewritten as a failed action or a completed life goal.
}

bool Simulation::recoverGatherGoal(
    Character& actor,Runtime& runtime,
    const PendingContextAction& previous,bool actualFailure,bool predictive,
    int minimumAlternativeQuantity,bool exhaustedForProspect)
{
    if(previous.kind!=ContextActionKind::Civilization
       ||previous.civilization.intent!=CivilizationIntent::Gather) return false;
    const auto& goal=previous.gatherGoal;
    const int held=actor.civilization.inventory.count(
        ItemKind::RawMaterial,previous.civilization.material);
    const char* disposition="reassess";
    if(goal.active() &&held>=goal.targetQuantity) return false;
    const bool withinBudget=!goal.active()
        ||(world_.minute<goal.expiresMinute
           &&goal.attempt<ResidentGatherGoalMaxAttempts);
    if((actualFailure ||predictive) &&withinBudget){
        const auto evidence=buildResidentResourceOutcomeIndex(actor,world_.minute).find(
            previous.civilization.resourceNode,"Civilization:Gather:"
                +std::string(materialName(previous.civilization.material)));
        if(actualFailure &&(!evidence.hasEvidence ||evidence.succeeded
           ||evidence.minute!=world_.minute
           ||(evidence.reason!=ResidentResourceOutcomeReason::AccessUnavailable
              &&evidence.reason!=ResidentResourceOutcomeReason::SourceUnavailable))) return false;
        const auto population=settlementPopulation();
        std::optional<CivilizationUtilityDecision> alternative;
        std::optional<ResidentGatherAlternative> selected;
        if(goal.active()){
            const auto candidates=assessResidentGatherAlternatives(world_,actor,runtime.pos,
                previous.civilization,goal.expiresMinute,goal.targetQuantity-held,ruleset_);
            for(const auto& candidate:candidates){
                const bool quantityEligible=candidate.quantity>=minimumAlternativeQuantity;
                std::ostringstream detail;
                detail<<"AL1_CORE_REPLAN_CANDIDATE actor="<<actor.id
                    <<" goal_id="<<goal.goalId<<" failed_pending_token="<<previous.token
                    <<" source="<<candidate.source<<" observed_minute="<<candidate.observedMinute
                    <<" remembered="<<candidate.remembered<<" confidence="<<candidate.confidence
                    <<" observed_quantity="<<candidate.quantity<<" route_steps="<<candidate.route.size()
                    <<" travel_minutes="<<candidate.travelMinutes
                    <<" remaining_minutes="<<goal.expiresMinute-world_.minute
                    <<" reachable="<<candidate.reachable<<" feasible="<<candidate.feasible
                    <<" quantity_eligible="<<quantityEligible
                    <<" minimum_quantity="<<minimumAlternativeQuantity
                    <<" reason="<<(candidate.feasible &&!quantityEligible
                        ? "insufficient-stock-for-replan" : candidate.reason);
                emit(detail.str());
                if(candidate.feasible &&quantityEligible
                   &&(!selected ||candidate.score>selected->score+1e-12))
                    selected=candidate;
            }
            if(selected){
                alternative=previous.civilization;
                alternative->resourceNode=selected->source;
                alternative->quantity=std::min({std::max(1,previous.civilization.quantity),
                    selected->quantity,goal.targetQuantity-held});
            }
        }else alternative=chooseResidentGatherRecoveryAfterCoreRouteFailure(
            world_,actor,runtime.pos,previous.civilization,&population);
        if(alternative){
            UnifiedUtilityDecision decision;
            decision.kind=UnifiedDecisionKind::Civilization;
            decision.civilization=*alternative;
            decision.utility=alternative->utility;
            // The failed command itself carries a Core-journal-validated
            // provenance link through save/restore. Audit logs are presentation
            // history, never an authorization oracle. A legacy pending token
            // without this link simply recovers physically without claiming
            // cognition provenance.
            const AcceptedCognitiveDecision* cognitiveRecovery=nullptr;
            const auto& originalLink=previous.cognitiveGoal;
            if(validAttachedResidentCognitiveActionLink(
                   actor.id,previous,acceptedCognitiveDecisions_,world_.minute)){
                for(auto it=acceptedCognitiveDecisions_.rbegin();
                    it!=acceptedCognitiveDecisions_.rend();++it){
                    if(it->actor!=actor.id) continue;
                    // A newer accepted strategy must not inherit the former
                    // goal's physical action just because it has the same
                    // generic CraftUsefulTools intent.
                    if(!originalLink.active()
                       ||it->intent!=CognitiveIntentKind::CraftUsefulTools
                       ||it->minute!=originalLink.thoughtMinute
                       ||it->contextFingerprint!=originalLink.contextFingerprint
                       ||world_.minute-it->minute
                           >ResidentAgencyGoalHorizonMinutes)
                        break;
                    const bool survivalUrgent=std::max({
                        actor.needs.hunger,actor.needs.thirst,
                        actor.needs.sleep,actor.needs.bladder,
                        actor.needs.hygiene
                    })>=ruleset_.utilityAI.urgentThreshold;
                    const auto agency=chooseSingleResidentAgencyDecision(
                        world_,actor,runtime.pos,relationships_,decision,
                        &*it,&population,std::nullopt,survivalUrgent);
                    if(agency.authority==ResidentAgencyAuthority::ResidentCognition
                       &&agency.contextFingerprint==originalLink.contextFingerprint
                       &&agency.decision.kind==UnifiedDecisionKind::Civilization
                       &&agency.decision.civilization.intent==CivilizationIntent::Gather
                       &&agency.decision.civilization.material==alternative->material
                       &&agency.decision.civilization.resourceNode==alternative->resourceNode)
                        cognitiveRecovery=&*it;
                    break;
                }
            }
            if(tryCivilizationDecision(actor,runtime,&decision,nullptr,
                    goal.active() ? &goal : nullptr,
                    selected ? &selected->position : nullptr,
                    cognitiveRecovery)){
                if(selected &&sameGridPos(runtime.pendingContext.targetPos,selected->position)){
                    runtime.navigationTarget=selected->position;
                    runtime.navigationHasTarget=true;
                    runtime.navigationArrivalRadius=1;
                    runtime.navigationRoute=selected->route;
                    runtime.navigationRouteIndex=0;
                }
                emit(actor.name+(predictive ? " AL1_CORE_RESOURCE_FORECAST_REPLAN actor="
                    : " AL1_CORE_RESOURCE_REPLAN actor=")
                    +std::to_string(actor.id)
                    +" failed_source="+std::to_string(previous.civilization.resourceNode)
                    +" selected_source="+std::to_string(runtime.pendingContext.civilization.resourceNode)
                    +" failure_minute="+std::to_string(world_.minute)
                    +" decision_minute="+std::to_string(world_.minute)
                    +" failed_pending_token="+std::to_string(previous.token)
                    +" pending_token="+std::to_string(runtime.pendingContext.token)
                    +" firsthand_navigation_failure="
                    +std::to_string(evidence.reason==ResidentResourceOutcomeReason::AccessUnavailable));
                return true;
            }
        }
        disposition="no-safe-alternative";
    }else if(!withinBudget) disposition="abandoned-budget";
    if(exhaustedForProspect&&actualFailure&&!predictive
       &&disposition==std::string_view("no-safe-alternative")
       &&beginGatherProspect(actor,runtime,previous))return true;
    if(goal.active()) emit(actor.name+" AL1_CORE_GOAL_UNMET actor="
        +std::to_string(actor.id)+" goal_id="+std::to_string(goal.goalId)
        +" pending_token="+std::to_string(previous.token)
        +" disposition="+disposition);
    return false;
}

bool Simulation::beginGatherProspect(
    Character& actor,Runtime& runtime,const PendingContextAction& failed)
{
    const auto& goal=failed.gatherGoal;
    if(!gatherProspectingEnabled_||world_.externalPhysicalExecution
       ||!validResidentGatherGoal(goal)||goal.actor!=actor.id
       ||goal.attempt!=1||!failed.hasSpatialTarget
       ||failed.cognitiveGoal.active()||runtime.productionPlan.open()
       ||runtime.gatherProspect.active()||runtime.suspendedGather.active()
       ||runtime.pendingContext.active()||!runtime.plan.empty()||runtime.socialActive
       ||runtime.tradeJourney.active||runtime.dependentEscort.active())return false;
    const auto material=goal.material;
    if(actor.civilization.inventory.count(ItemKind::RawMaterial,material)>=goal.targetQuantity)return false;

    const auto origin=runtime.pos;
    const auto terrainPresent=[&](GridPos pos){
        return world_.findGeneratedNaturalChunk(chunkCoordForGrid(pos))!=nullptr;
    };
    auto selected=chooseProspectGeometry(origin,failed.targetPos,world_.minute,goal.expiresMinute,
        [&](GridPos from,GridPos to,int budget)->std::optional<ProspectGeometryPath>{
            // Even at the fastest possible existing rate of one cell per tick,
            // a longer lower-bound route cannot fit this exploration budget.
            if(residentProspectDistance(from,to)>budget)return std::nullopt;
            std::vector<GridPos> path;
            if(!buildCoreGroundRoute(world_,from,to,0,path)||path.empty()||
               path.size()>ResidentProspectMaxWalkSteps)return std::nullopt;
            for(const auto p:path){
                if(residentProspectDistance(origin,p)>ResidentProspectMaxRadius||!terrainPresent(p))
                    return std::nullopt;
            }
            NeedsDelta travelEnvironment{};
            const auto time=residentGatherTravelMinutes(
                world_,actor,from,path,1,&travelEnvironment);
            if(time<=0||time>budget
               ||!residentGatherSurvivalAllows(actor,material,time,ruleset_,travelEnvironment))
                return std::nullopt;
            return ProspectGeometryPath{std::move(path),time};
        },terrainPresent);
    if(!selected)return false;
    const auto waypoint=&selected->waypoint;
    auto selectedRoute=std::move(selected->path.route);
    clearNavigation(runtime);
    runtime.navigationTarget=*waypoint;
    runtime.navigationHasTarget=true;
    runtime.navigationRoute=std::move(selectedRoute);
    runtime.gatherProspect={goal,failed.civilization.resourceNode,
        failed.civilization.quantity,world_.minute,origin,*waypoint};
    emit(actor.name+" AL1_CORE_PROSPECT_STARTED actor="+std::to_string(actor.id)
        +" goal_id="+std::to_string(goal.goalId)+" failed_pending_token="+std::to_string(goal.token)
        +" x="+std::to_string(waypoint->x)+" y="+std::to_string(waypoint->y)
        +" expires_minute="+std::to_string(goal.expiresMinute));
    return true;
}

void Simulation::endGatherProspect(Character& actor,Runtime& r,const char* reason)
{
    if(!r.gatherProspect.active())return;
    const auto& goal=r.gatherProspect.goal;
    emit(actor.name+" AL1_CORE_GOAL_UNMET actor="+std::to_string(actor.id)
        +" goal_id="+std::to_string(goal.goalId)+" pending_token="+std::to_string(goal.token)
        +" disposition="+reason);
    r.gatherProspect={};
    clearNavigation(r);
}

bool Simulation::advanceGatherProspect(Character& actor,Runtime& r)
{
    if(!r.gatherProspect.active())return false;
    const auto current=r.gatherProspect;
    const auto& goal=current.goal;
    const auto urgent=std::max({actor.needs.hunger,actor.needs.thirst,
        actor.needs.sleep,actor.needs.bladder,actor.needs.hygiene});
    if(world_.externalPhysicalExecution||urgent>=ruleset_.utilityAI.urgentThreshold){
        endGatherProspect(actor,r,"prospect-interrupted");
        return false;
    }
    if(world_.minute>=goal.expiresMinute||world_.minute-current.startedMinute>=ResidentProspectMaxMinutes){
        endGatherProspect(actor,r,"prospect-expired");
        return false;
    }
    // Another authoritative action (e.g. adult provision sharing) may
    // have satisfied this inventory predicate before the scout acts.
    const int held=actor.civilization.inventory.count(ItemKind::RawMaterial,goal.material);
    if(held>=goal.targetQuantity){
        endGatherProspect(actor,r,"prospect-no-longer-needed");
        return true;
    }
    const auto before=r.pos;
    if(r.navigationRouteIndex<r.navigationRoute.size()){
        const auto next=r.navigationRoute[r.navigationRouteIndex];
        if(!world_.findGeneratedNaturalChunk(chunkCoordForGrid(next))
           ||!coreGroundTraversable(world_,next)){
            endGatherProspect(actor,r,"prospect-route-blocked");
            return true;
        }
    }
    const bool arrived=advanceNavigation(actor.id,r,current.waypoint,0);
    if(r.navigationRouteFailed){
        endGatherProspect(actor,r,"prospect-route-blocked");
        return true;
    }
    if(sameGridPos(before,r.pos)){
        if(arrived)endGatherProspect(actor,r,"prospect-no-observation");
        return true;
    }
    // After a real native step, use the same 6/4 firsthand learning.
    const auto seen=observeLocalResourceProximity(world_,actor.id,r.pos,6,4);
    rememberResidentKnownLocalResources(world_,actor,r.pos);
    CivilizationUtilityDecision original;
    original.intent=CivilizationIntent::Gather;
    original.resourceNode=current.failedSource;
    original.material=goal.material;
    original.quantity=current.requestedQuantity;
    const auto known=assessResidentGatherAlternatives(world_,actor,r.pos,original,
        goal.expiresMinute,goal.targetQuantity-held,ruleset_);
    const ResidentGatherAlternative* selected=nullptr;
    for(const auto& candidate:known){
        const bool physicallySeen=std::any_of(seen.nearbyResources.begin(),seen.nearbyResources.end(),
            [&](const auto& o){return o.nodeId==candidate.source&&o.material==goal.material;});
        if(physicallySeen&&candidate.feasible&&
           (!selected||candidate.score>selected->score+1e-12))selected=&candidate;
    }
    if(selected){
        UnifiedUtilityDecision decision;
        decision.kind=UnifiedDecisionKind::Civilization;
        decision.civilization=original;
        decision.civilization.resourceNode=selected->source;
        decision.civilization.quantity=std::min({current.requestedQuantity,
            selected->quantity,goal.targetQuantity-held});
        r.gatherProspect={};
        clearNavigation(r);
        if(tryCivilizationDecision(actor,r,&decision,nullptr,&goal,&selected->position)){
            if(sameGridPos(r.pendingContext.targetPos,selected->position)){
                r.navigationTarget=selected->position;
                r.navigationHasTarget=true;
                r.navigationArrivalRadius=1;
                r.navigationRoute=selected->route;
                r.navigationRouteIndex=0;
            }
            // No attempt is recorded until the regular Gather execution.
            emit(actor.name+" AL1_CORE_PROSPECT_FOUND actor="+std::to_string(actor.id)
                +" goal_id="+std::to_string(goal.goalId)
                +" failed_pending_token="+std::to_string(goal.token)
                +" pending_token="+std::to_string(r.pendingContext.token)
                +" source="+std::to_string(selected->source));
            return true;
        }
        r.gatherProspect=current;
        endGatherProspect(actor,r,"prospect-gather-not-issued");
        return true;
    }
    if(arrived)endGatherProspect(actor,r,"prospect-no-observation");
    return true;
}

bool Simulation::resumeSuspendedGatherGoal(Character& actor,Runtime& runtime)
{
    if(!runtime.suspendedGather.active()) return false;
    const ResidentSuspendedGatherGoal saved=runtime.suspendedGather;
    const auto& goal=saved.goal;
    const int held=actor.civilization.inventory.count(
        ItemKind::RawMaterial,goal.material);
    const char* abandoned=nullptr;
    const char* marker=" AL1_CORE_GOAL_UNMET actor=";
    if(!validResidentSuspendedGatherGoal(actor.id,saved,world_.minute))
        abandoned="invalid";
    else if(held>=goal.targetQuantity){
        abandoned="already-achieved";
        marker=" AL1_CORE_GOAL_SATISFIED_WITHOUT_RESUME actor=";
    }
    else if(world_.minute>=goal.expiresMinute) abandoned="expired";
    else if(goal.attempt>=ResidentGatherGoalMaxAttempts) abandoned="attempt-budget";
    if(abandoned){
        emit(actor.name+marker
            +std::to_string(actor.id)
            +" goal_id="+std::to_string(goal.goalId)
            +" pending_token="+std::to_string(goal.token)
            +" disposition="+abandoned);
        runtime.suspendedGather={};
        return false;
    }

    // The survival task must actually finish before this former goal
    // competes for attention again. Never preempt critical provisions, care,
    // a currently running physical plan or another active Core token.
    if(runtime.pendingContext.active() ||!runtime.plan.empty()
       ||actor.needs.hunger>=ruleset_.utilityAI.urgentThreshold
       ||actor.needs.thirst>=ruleset_.utilityAI.urgentThreshold
       ||actor.needs.sleep>=ruleset_.utilityAI.urgentThreshold
       ||actor.needs.bladder>=ruleset_.utilityAI.urgentThreshold
       ||actor.needs.hygiene>=ruleset_.utilityAI.urgentThreshold)
        return false;

    CivilizationUtilityDecision prior;
    prior.intent=CivilizationIntent::Gather;
    prior.material=goal.material;
    prior.resourceNode=saved.source;
    prior.quantity=std::min(saved.requestedQuantity,goal.targetQuantity-held);
    prior.gatherGoalTarget=goal.targetQuantity;
    prior.utility=0.5;

    // Core's bounded, physically reachable candidate assessment is the
    // source of truth. Do not resurrect the old token or teleport to a
    // remembered source; issue a brand-new continuation through the normal
    // resolver and navigation/extraction pipeline.
    // Alternative recovery excludes its failed source by design. Survival
    // interruption is not source failure: include the original site in the
    // same local-perception/memory feasibility assessment, without reading
    // remote stock or assuming it still exists.
    CivilizationUtilityDecision assessment=prior;
    assessment.resourceNode=0;
    const auto candidates=assessResidentGatherAlternatives(
        world_,actor,runtime.pos,assessment,goal.expiresMinute,
        goal.targetQuantity-held,ruleset_);
    const ResidentGatherAlternative* best=nullptr;
    for(const auto& candidate:candidates){
        if(!candidate.feasible ||candidate.quantity<=0) continue;
        if(best==nullptr
           ||(candidate.source==saved.source &&best->source!=saved.source)
           ||(candidate.source!=saved.source)==(best->source!=saved.source)
             &&candidate.score>best->score+1e-12)
            best=&candidate;
    }
    if(best==nullptr) return false;
    CivilizationUtilityDecision next=prior;
    next.resourceNode=best->source;
    next.quantity=std::min({prior.quantity,best->quantity,
        goal.targetQuantity-held});
    if(next.quantity<=0) return false;
    UnifiedUtilityDecision decision;
    decision.kind=UnifiedDecisionKind::Civilization;
    decision.civilization=next;
    decision.utility=next.utility;
    // Only a Core-verified PREEMPTED token may carry an optional thought
    // across completed survival care. Re-run the resident's ONE live agent
    // decision against the actual chosen accessible material and source.
    // A superseding thought, missing journal, urgent need, or different
    // source leaves the physical native Gather continuation unchanged but
    // never attributes it to a stale strategy.
    const AcceptedCognitiveDecision* cognitiveResume=nullptr;
    if(saved.cognitiveGoal.active()
       &&validAttachedResidentSuspendedCognitiveLink(
           actor.id,saved,acceptedCognitiveDecisions_,world_.minute)){
        for(auto it=acceptedCognitiveDecisions_.rbegin();
            it!=acceptedCognitiveDecisions_.rend();++it){
            if(it->actor!=actor.id) continue;
            if(it->intent!=CognitiveIntentKind::CraftUsefulTools
               ||it->minute!=saved.cognitiveGoal.thoughtMinute
               ||it->contextFingerprint
                   !=saved.cognitiveGoal.contextFingerprint
               ||world_.minute-it->minute>ResidentAgencyGoalHorizonMinutes)
                break;
            const auto population=settlementPopulation();
            const auto agency=chooseSingleResidentAgencyDecision(
                world_,actor,runtime.pos,relationships_,decision,
                &*it,&population,std::nullopt,false);
            if(agency.authority==ResidentAgencyAuthority::ResidentCognition
               &&agency.contextFingerprint
                   ==saved.cognitiveGoal.contextFingerprint
               &&agency.decision.kind==UnifiedDecisionKind::Civilization
               &&agency.decision.civilization.intent==CivilizationIntent::Gather
               &&agency.decision.civilization.material==next.material
               &&agency.decision.civilization.resourceNode==next.resourceNode)
                cognitiveResume=&*it;
            break;
        }
    }
    if(!tryCivilizationDecision(actor,runtime,&decision,nullptr,&goal,
            &best->position,cognitiveResume)) return false;
    if(sameGridPos(runtime.pendingContext.targetPos,best->position)){
        runtime.navigationTarget=best->position;
        runtime.navigationHasTarget=true;
        runtime.navigationArrivalRadius=1;
        runtime.navigationRoute=best->route;
        runtime.navigationRouteIndex=0;
    }
    runtime.suspendedGather={};
    emit(actor.name+" AL1_CORE_GOAL_RESUMED actor="
        +std::to_string(actor.id)
        +" goal_id="+std::to_string(goal.goalId)
        +" previous_token="+std::to_string(goal.token)
        +" pending_token="+std::to_string(runtime.pendingContext.token)
        +" source="+std::to_string(next.resourceNode)
        +" target_quantity="+std::to_string(goal.targetQuantity)
        +" attempt="+std::to_string(runtime.pendingContext.gatherGoal.attempt)
        +" resumed_minute="+std::to_string(world_.minute));
    return true;
}

bool Simulation::reassessGatherGoal(Character& actor,Runtime& runtime)
{
    const auto previous=runtime.pendingContext;
    if(!previous.gatherGoal.active() ||world_.minute%5!=0
       ||world_.minute-previous.issuedMinute<5
       ||contextActionExpired(previous,world_.minute)) return false;
    // Reconsider time already spent, using the same physical destination and
    // weather/health movement rules. This is a forecast, never a failed harvest.
    std::vector<GridPos> route;
    if(!buildCoreGroundRoute(world_,runtime.pos,previous.targetPos,1,route))
        return false; // the actual navigator owns and records route failure
    const int remaining=previous.gatherGoal.expiresMinute-world_.minute;
    const int held=actor.civilization.inventory.count(ItemKind::RawMaterial,
        previous.civilization.material);
    const bool timeImpossible=residentGatherTravelMinutes(world_,actor,runtime.pos,route,0)>=remaining;
    bool observedCompetition=false;
    for(const auto& memory:actor.memory.entries){
        ResidentGatherAssessment assessment;
        if(readResidentGatherAssessment(memory,actor.id,world_.minute,assessment)
           &&assessment.token==previous.token
           &&assessment.cause==GatherAssessmentCause::LocalCompetition
           &&assessment.quantity<previous.gatherGoal.targetQuantity-held)
            observedCompetition=true;
    }
    if(!timeImpossible &&!observedCompetition) return false;
    if(previous.gatherGoal.attempt>=ResidentGatherGoalMaxAttempts) return false;
    // Competition alone must not abandon useful stock for a smaller partial
    // harvest merely because some other full-goal source passed the precheck.
    // An impossible deadline or an actual failed harvest may still recover
    // partial progress, which remains explicitly short of goal completion.
    const int minimumAlternativeQuantity=timeImpossible ? 1
        : previous.gatherGoal.targetQuantity-held;
    // A witnessed competitor is evidence to seek a better option, not a
    // command to abandon still-useful stock when no alternative is feasible.
    {
        const auto alternatives=assessResidentGatherAlternatives(world_,actor,runtime.pos,
            previous.civilization,previous.gatherGoal.expiresMinute,
            previous.gatherGoal.targetQuantity-held,ruleset_);
        if(std::none_of(alternatives.begin(),alternatives.end(),[&](const auto& candidate){
            return candidate.feasible &&candidate.quantity>=minimumAlternativeQuantity;
        })) return false;
    }
    if(timeImpossible)
        rememberResidentGatherAssessment(actor,previous,world_.minute,
            GatherAssessmentCause::DeadlineInsufficient,false,false,0);
    runtime.pendingContext.clear();
    clearNavigation(runtime);
    const bool replaced=recoverGatherGoal(actor,runtime,previous,false,true,
        minimumAlternativeQuantity);
    if(!replaced){
        // Weather-based travel is an estimate. Without a valid replacement,
        // preserve the paid-for commitment until its authoritative deadline.
        runtime.pendingContext=previous;
    }
    return replaced;
}

bool Simulation::trySocialDecision(
    Character& c,
    Runtime& r,
    const UnifiedUtilityDecision* precomputed,
    const AcceptedCognitiveDecision* cognitiveOrigin)
{
    if(!c.alive || lifeStageProfile(c.lifeStage).autonomy<0.35 || r.pendingContext.active()) return false;
    if(world_.minute<r.socialCooldownUntilMinute) return false;

    UnifiedUtilityDecision decision;
    if(precomputed!=nullptr){
        decision=*precomputed;
    }else if(world_.minute%15==0){
        const auto population=settlementPopulation();
        decision=chooseUnifiedUtilityDecisionAtPosition(
            world_,c,relationships_,r.pos,0.18,0.14,&population,
            &socialKnowledge_,&households_);
    }else{
        // The off-cadence social probe deliberately cannot start ordinary
        // civilization work. The old minCivilizationUtility=2.0 call still
        // evaluated every resource/facility candidate even though a clamped
        // [0,1] civilization utility could never win. Preserve the one
        // exception first: an urgent missing provision suppresses social work.
        if(urgentSurvivalProvisionDecisionAtPosition(
               world_,c,r.pos).intent!=CivilizationIntent::None){
            return false;
        }
        decision=choosePhysicalSocialUtilityDecision(
            world_,c,relationships_,0.18);
    }
    if(decision.kind!=UnifiedDecisionKind::Social || decision.social.intent==SocialIntent::None) return false;

    // The existing unified Core utility has ALREADY selected social activity.
    // Only the destination/method of that same social slot can be influenced
    // by a validated personal objective. Physical/civilization/survival slots
    // are never displaced by cognition; normal Core pending actions still own
    // spatial routing, timeout and observed relationship consequences.
    std::optional<AutonomousPreferredSocialGoal> selectedPersonalGoal;
    bool modelPreferredSocialTarget=false;
    std::uint64_t modelSocialContextFingerprint=0;
    for(auto it=acceptedCognitiveDecisions_.rbegin();
        it!=acceptedCognitiveDecisions_.rend();++it){
        if(it->actor!=c.id) continue;
        modelPreferredSocialTarget=it->minute<=world_.minute
            &&world_.minute-it->minute<=ResidentAgencyGoalHorizonMinutes
            &&it->priority>=0.50
            &&it->target==decision.social.target
            &&((it->intent==CognitiveIntentKind::CooperateWithResident
                 &&decision.social.intent==SocialIntent::Approach)
               ||(it->intent==CognitiveIntentKind::ResolveConflict
                   &&decision.social.intent==SocialIntent::Repair));
        if(modelPreferredSocialTarget)
            modelSocialContextFingerprint=it->contextFingerprint;
        break;
    }
    if(!modelPreferredSocialTarget){
    if(const auto preferred=preferAutonomousSocialGoalTargetWithGoal(
           world_,relationships_,c,decision.social)){
        const auto candidateRuntime=runtime_.find(preferred->decision.target);
        // A distant or currently unlocated resident must not pull this
        // ordinary local social slot into a new unsafe long-range journey.
        if(candidateRuntime!=runtime_.end()
           &&manhattan(r.pos,candidateRuntime->second.pos)
               <=SettlementServiceRadiusGrid){
            decision.social=preferred->decision;
            selectedPersonalGoal=*preferred;
        }
    }
    }

    const Character* target=findCharacter(world_,decision.social.target);
    if(target==nullptr || !target->alive) return false;

    PendingContextAction pending;
    pending.token=issueContextActionToken();
    pending.kind=ContextActionKind::Social;
    pending.issuedMinute=world_.minute;
    pending.social=decision.social;
    if(selectedPersonalGoal
       &&selectedPersonalGoal->goal.desiredState.size()==1){
        const auto& predicate=
            selectedPersonalGoal->goal.desiredState.front();
        const Relationship* myRelationship=relationships_.find(
            c.id,pending.social.target);
        // Preserve exactly the validated goal and its threshold at issue
        // time. The matching pending token is persisted in an optional
        // snapshot extension; no replanning at the execution site.
        if(predicate.metric==AutonomousGoalMetric::RelationshipTrust
           &&predicate.comparison==AutonomousGoalCompare::AtLeast
           &&predicate.targetResident==pending.social.target
           &&myRelationship!=nullptr){
            AutonomousGoalActionLink link;
            link.token=pending.token;
            link.actor=c.id;
            link.target=pending.social.target;
            link.intent=pending.social.intent;
            link.issuedMinute=pending.issuedMinute;
            link.contextFingerprint=selectedPersonalGoal->contextFingerprint;
            link.trustThreshold=predicate.threshold;
            link.trustAtIssue=myRelationship->trust;
            if(validAutonomousGoalActionLink(link))
                pending.autonomousGoal=link;
        }
    }
    // A model-selected partner receives the same snapshot-backed execution
    // token/progress observer as existing Core-authored relationship goals.
    // The target threshold is a Core-owned measurement proxy, NOT a promise
    // made by the model or a fabricated change in private trust.
    if(modelPreferredSocialTarget && !pending.autonomousGoal.active()
       &&modelSocialContextFingerprint!=0){
        const Relationship* own=relationships_.find(
            c.id,decision.social.target);
        if(own!=nullptr &&std::isfinite(own->trust)
           &&own->trust>=0.0 &&own->trust<1.0){
            AutonomousGoalActionLink link;
            link.token=pending.token;
            link.actor=c.id;
            link.target=decision.social.target;
            link.intent=decision.social.intent;
            link.issuedMinute=pending.issuedMinute;
            link.contextFingerprint=modelSocialContextFingerprint;
            link.trustAtIssue=own->trust;
            link.trustThreshold=std::min(1.0,own->trust+0.12);
            if(validAutonomousGoalActionLink(link))
                pending.autonomousGoal=link;
        }
    }
    const auto targetRuntime=runtime_.find(decision.social.target);
    if(targetRuntime!=runtime_.end() && decision.social.intent!=SocialIntent::Avoid){
        pending.hasSpatialTarget=true;
        pending.targetPos=targetRuntime->second.pos;
    }
    r.pendingContext=pending;
    if(cognitiveOrigin &&modelPreferredSocialTarget
       &&cognitiveOrigin->contextFingerprint==modelSocialContextFingerprint)
        recordCognitiveStep(*cognitiveOrigin,pending);
    r.civilizationActive=false;
    r.socialActive=false;
    r.socialIntent=SocialIntent::None;
    r.socialTarget=0;
    r.goal=Goal::Idle;
    r.plan.clear();
    r.actionIndex=0;
    r.announced=false;

    clearNavigation(r);
    return true;
}

ResidentCoreGatherLearningWindow
Simulation::observeResidentCoreGatherLearningWindow(
    CharacterId id,MaterialKind material) const
{
    ResidentCoreGatherLearningWindow out;
    if(id==0 ||material==MaterialKind::Unknown) return out;
    const auto runtimeIt=runtime_.find(id);
    if(runtimeIt==runtime_.end()) return out;
    const auto residentIt=std::find_if(
        world_.characters.begin(),world_.characters.end(),
        [id](const Character& candidate){return candidate.id==id;});
    if(residentIt==world_.characters.end() ||!residentIt->alive) return out;
    const Character& actor=*residentIt;
    const GridPos position=runtimeIt->second.pos;
    const SettlementPopulation population=settlementPopulation();
    out.actorHasRuntime=true;
    out.nativeDecision=chooseUnifiedUtilityDecisionAtPosition(
        world_,actor,relationships_,position,0.18,0.14,&population,
        &socialKnowledge_,&households_);

    const auto perception=observeLocalResourceProximity(
        world_,actor.id,position);
    std::vector<ResourceNodeId> allowed;
    for(const auto& fact:perception.nearbyResources)
        if(fact.nodeId!=0 &&fact.material==material)
            allowed.push_back(fact.nodeId);
    if(allowed.size()<2) return out;
    out.localMaterialPair=true;
    const auto witnessed=buildResidentResourceOutcomeIndex(
        actor,world_.minute);
    out.unlearned=bestGatherDecisionAtPosition(
        world_,actor,position,&population,material,nullptr,nullptr,&allowed);
    out.learned=bestGatherDecisionAtPosition(
        world_,actor,position,&population,material,nullptr,&witnessed,&allowed);
    return out;
}

void Simulation::beginPlan(Character& c,Runtime& r){
    if(!c.alive || requiresDirectCare(c.lifeStage)){
        clearRuntimeActivity(r);
        return;
    }
    if(r.pendingContext.active()) return;

    Goal urgentPhysicalGoal=Goal::Idle;
    double urgentPhysicalNeed=-1.0;
    const bool criticalSurvivalPressure=
        c.needs.hunger>=CriticalSurvivalPreemptThreshold
        || c.needs.thirst>=CriticalSurvivalPreemptThreshold;
    const bool planningAllowed=
        world_.minute>=r.penaltyUntilMinute
        || criticalSurvivalPressure;
    const double urgentThreshold=ruleset_.utilityAI.urgentThreshold;
    const bool hasUrgentPhysicalNeed=
        c.needs.hunger>=urgentThreshold
        || c.needs.thirst>=urgentThreshold
        || c.needs.sleep>=urgentThreshold
        || c.needs.bladder>=urgentThreshold
        || c.needs.hygiene>=urgentThreshold;

    if(planningAllowed){
        // Critical Hunger/Thirst preemption and replanning must agree on the
        // next action. If a directly satisfiable life-maintenance need is in
        // the critical band, do not immediately re-select a numerically larger
        // bladder need and restart the exact toilet plan we just preempted.
        // Once Hunger/Thirst leaves the critical band, ordinary urgent utility
        // can select UseToilet again.
        for(const Goal candidate:{
            Goal::Eat,
            Goal::Drink,
            Goal::UseToilet
        }){
            if(criticalSurvivalPressure
               && candidate==Goal::UseToilet){
                continue;
            }

            const double need=needForGoal(c,candidate);
            const double requiredThreshold=
                criticalSurvivalPressure
                    ? CriticalSurvivalPreemptThreshold
                    : urgentThreshold;
            if(need<requiredThreshold
               || !actionAvailableFor(world_,c,candidate)){
                continue;
            }
            if(urgentPhysicalGoal==Goal::Idle || need>urgentPhysicalNeed){
                urgentPhysicalGoal=candidate;
                urgentPhysicalNeed=need;
            }
        }
    }

    // Missing food/water that is required by an already-urgent body need is
    // life maintenance, not optional civilization progress. Water also serves
    // hygiene, so a very dirty resident with no usable water should start a
    // real Retrieve/Explore action at the normal five-minute planning boundary
    // instead of waiting for the 15-minute civilization cadence.
    const CivilizationUtilityDecision urgentProvision=
        urgentSurvivalProvisionDecisionAtPosition(world_,c,r.pos);
    const bool urgentProvisionRequired=
        urgentProvision.intent!=CivilizationIntent::None;
    const double urgentProvisionNeed=
        urgentProvision.material==MaterialKind::PlantFood
            ? c.needs.hunger
            : urgentProvision.material==MaterialKind::Water
                ? provisionNeedForMaterial(c,MaterialKind::Water)
                : -1.0;

    // A missing provision is survival work, but it must not monopolize every
    // planning boundary while an immediately actionable self-care Need is even
    // more severe. This is the long-run case where a resident repeatedly
    // searches for food/water while Sleep/Bladder/Hygiene stays pinned near 1.
    // Exact ties still favor provision acquisition; once that pressure falls,
    // the stronger self-care Need gets a bounded opportunity and remains
    // interruptible by the existing critical-survival preemption rules.
    Goal urgentSelfCareGoal=Goal::Idle;
    double urgentSelfCareNeed=-1.0;
    if(planningAllowed && urgentProvisionRequired){
        for(const Goal candidate:{
            Goal::UseToilet,
            Goal::Sleep,
            Goal::Wash
        }){
            const double need=needForGoal(c,candidate);
            if(need<urgentThreshold
               || !actionAvailableFor(world_,c,candidate)){
                continue;
            }
            if(urgentSelfCareGoal==Goal::Idle
               || need>urgentSelfCareNeed+1e-12){
                urgentSelfCareGoal=candidate;
                urgentSelfCareNeed=need;
            }
        }
    }
    const bool urgentSelfCareDominatesProvision=
        urgentSelfCareGoal!=Goal::Idle
        && urgentSelfCareNeed>urgentProvisionNeed+1e-12
        // A critical, available Eat/Drink was already selected above.
        // Comparing self-care only with the OTHER missing provision can
        // repeatedly reselect the toilet that survival just preempted.
        && !(criticalSurvivalPressure &&urgentPhysicalGoal!=Goal::Idle
             &&urgentPhysicalNeed>=urgentSelfCareNeed-1e-12);
    if(urgentSelfCareDominatesProvision){
        urgentPhysicalGoal=urgentSelfCareGoal;
        urgentPhysicalNeed=urgentSelfCareNeed;
    }

    if(planningAllowed && urgentProvisionRequired
       && !urgentSelfCareDominatesProvision
       && !(criticalSurvivalPressure &&urgentPhysicalGoal!=Goal::Idle
            &&urgentPhysicalNeed>=urgentProvisionNeed-1e-12)){
        UnifiedUtilityDecision urgentProvisionDecision;
        urgentProvisionDecision.kind=UnifiedDecisionKind::Civilization;
        urgentProvisionDecision.civilization=urgentProvision;
        urgentProvisionDecision.utility=urgentProvision.utility;
        if(tryCivilizationDecision(
               c,r,&urgentProvisionDecision)){
            // Log only AFTER the real Core issued the exact Gather pending
            // token. A memory score change or hypothetical fallback is NOT
            // AL-1 action evidence. The counterfactual uses the identical
            // living World with the personal source preference disabled.
            if(urgentProvision.intent==CivilizationIntent::Gather
               &&urgentProvision.material==MaterialKind::PlantFood
               &&r.pendingContext.active()
               &&r.pendingContext.kind==ContextActionKind::Civilization
               &&r.pendingContext.civilization.intent==CivilizationIntent::Gather
               &&r.pendingContext.civilization.resourceNode
                   ==urgentProvision.resourceNode){
                const auto ordinary=urgentSurvivalProvisionDecisionAtPosition(
                    world_,c,r.pos,false);
                if(ordinary.intent==CivilizationIntent::Gather
                   &&ordinary.material==urgentProvision.material
                   &&ordinary.resourceNode!=urgentProvision.resourceNode){
                    const auto personal=buildResidentResourceOutcomeIndex(
                        c,world_.minute);
                    const auto experienced=personal.find(
                        urgentProvision.resourceNode,
                        "Civilization:Gather:PlantFood");
                    if(experienced.hasEvidence &&experienced.succeeded
                       &&experienced.reason
                           ==ResidentResourceOutcomeReason::Success){
                        emit(c.name+" AL1_CORE_URGENT_FOOD_LEARNED_TOKEN actor="
                            +std::to_string(c.id)
                            +" baseline_source="
                            +std::to_string(ordinary.resourceNode)
                            +" learned_source="
                            +std::to_string(urgentProvision.resourceNode)
                            +" direct_success_minute="
                            +std::to_string(experienced.minute)
                            +" pending_token="
                            +std::to_string(r.pendingContext.token));
                    }
                }
            }
            return;
        }
    }

    // A paused sanitation return is already committed physical care. Let
    // actionable self-care and survival provisioning above take precedence,
    // but resume the return rather than issuing unrelated new work merely
    // because an ordinary Need has crossed the general urgency threshold.
    if(r.dependentEscort.active() &&r.dependentEscort.returning
       &&urgentPhysicalGoal==Goal::Idle &&resumeDependentEscort(c,r)){
        return;
    }

    // An idle listener can stay for the demonstration without a second
    // command or saved reservation. Never wait for a travelling teacher,
    // interrupt a commitment, or make the lesson itself grant knowledge.
    if(planningAllowed && !hasUrgentPhysicalNeed && artifactSafeToLearn(c)
       && c.personality.openness>=.2 && !r.dependentEscort.active()
       && !r.tradeJourney.active && !r.gatherProspect.active() && !r.productionPlan.id){
        for(const auto& entry:runtime_){
            const auto& lesson=entry.second.pendingContext;
            if(lesson.kind==ContextActionKind::KnowledgeTeaching
               && lesson.knowledgeTeachingTechnique==TechniqueId::None
               && lesson.civilization.experiment==ExperimentKind::ComposeMaterials
               && lesson.civilization.resourceNode && lesson.knowledgeTeachingTarget==c.id
               && world_.minute-lesson.issuedMinute<12
               && contextActionNearTarget(r.pos,entry.second.pos,1)
               && learnerTrustInTeacher(relationships_,c.id,entry.first)>=.35)return;
        }
    }

    // At the regular 15-minute context cadence, Civilization and Social used
    // to evaluate the exact same unified utility graph independently when the
    // first probe did not choose Civilization. Cache that pure result once.
    UnifiedUtilityDecision cadenceDecision;
    const UnifiedUtilityDecision* sharedCadenceDecision=nullptr;
    std::optional<ResidentLiveRecoveryEvidence> liveRecovery;
    std::optional<ResidentLiveSuccessLearningEvidence> liveSuccessLearning;
    std::optional<AutonomousGoalCandidate> selectedResourceGoal;
    const AcceptedCognitiveDecision* selectedCognitiveOrigin=nullptr;
    if(planningAllowed
       && !urgentProvisionRequired
       && !criticalSurvivalPressure
       && urgentPhysicalGoal==Goal::Idle
       && (world_.minute%15==0
           ||(r.productionPlan.open() &&r.productionPlan.cognitiveFingerprint))){
        const auto population=settlementPopulation();
        cadenceDecision=chooseUnifiedUtilityDecisionAtPosition(
            world_,c,relationships_,r.pos,0.18,0.14,&population,
            &socialKnowledge_,&households_);
        sharedCadenceDecision=&cadenceDecision;
    }

    // One resident, one optional cognition choice. The offline embodied
    // planner provides survival continuity and a legal fallback; it is NOT
    // a second agent racing the model on the civilization/social lanes.
    // Preserve the existing urgent-Need and physical preemption gates.
    if(sharedCadenceDecision!=nullptr && !hasUrgentPhysicalNeed){
        const AcceptedCognitiveDecision* newest=nullptr;
        for(auto it=acceptedCognitiveDecisions_.rbegin();
            it!=acceptedCognitiveDecisions_.rend();++it){
            if(it->actor==c.id){ newest=&*it; break; }
        }
        // Retire a spent tool strategy using its actual issued-command
        // journal, even after a later native goal replaces the latest plan.
        // Historical approval remains intact; a fresh thought gets a fresh
        // budget. Ordinary embodied life still runs without this approval.
        if(newest &&newest->intent==CognitiveIntentKind::CraftUsefulTools){
            for(const auto& trace:cognitiveCausalJournal_)if(trace.accepted
                &&sameCognitiveOrigin(trace.origin,*newest) &&!trace.steps.empty()){
                const auto issued=trace.omittedSteps+std::count_if(trace.steps.begin(),trace.steps.end(),
                    [](const auto& step){return step.token!=0;});
                if(issued>=MaxProductionSteps
                   ||world_.minute-trace.steps.front().issuedMinute>=ProductionPlanMinutes)newest=nullptr;
                break;
            }
        }
        std::optional<GridPos> targetPosition;
        if(newest!=nullptr &&newest->target!=0){
            const auto targetRuntime=runtime_.find(newest->target);
            if(targetRuntime!=runtime_.end())
                targetPosition=targetRuntime->second.pos;
        }
        const SettlementPopulation residentPopulation=settlementPopulation();
        const auto agency=chooseSingleResidentAgencyDecision(
            world_,c,r.pos,relationships_,cadenceDecision,newest,
            &residentPopulation,targetPosition,hasUrgentPhysicalNeed);
        const auto embodiedGoal=chooseResidentSensedResourceGoal(
            world_,c,r.pos,relationships_,agency,&residentPopulation,
            hasUrgentPhysicalNeed,&socialKnowledge_,&households_);
        liveRecovery=observeResidentLiveRecoveryEvidence(
            world_,c,r.pos,agency,embodiedGoal);
        liveSuccessLearning=observeResidentLiveSuccessLearningEvidence(
            world_,c,r.pos,agency,embodiedGoal,&residentPopulation);
        cadenceDecision=embodiedGoal.agency.decision;
        if(newest!=nullptr
           &&embodiedGoal.agency.authority
               ==ResidentAgencyAuthority::ResidentCognition
           &&embodiedGoal.agency.contextFingerprint
               ==newest->contextFingerprint
           &&(cadenceDecision.kind==UnifiedDecisionKind::Civilization
                  ||cadenceDecision.kind==UnifiedDecisionKind::Social)){
            selectedCognitiveOrigin=newest;
        }
        selectedResourceGoal=embodiedGoal.personalGoal;
        if(chooseProductionContinuation(c,r,cadenceDecision,selectedCognitiveOrigin))
            selectedResourceGoal.reset();
    }

    // Survival needs that can be satisfied immediately pre-empt settlement
    // projects and social activity. If an urgent need cannot yet be satisfied,
    // ordinary civilization remains available for acquisition/progression.
    if(planningAllowed
       && !criticalSurvivalPressure
       && urgentPhysicalGoal==Goal::Idle
       && tryCivilizationDecision(c,r,sharedCadenceDecision,
            selectedResourceGoal ? &*selectedResourceGoal : nullptr,
            nullptr,nullptr,selectedCognitiveOrigin)){
        // A memorized SUCCESS only becomes evidence of learned real-world
        // action when the SAME production Core issues the exact Gather token
        // for the alternate source. Future execution is independently
        // accounted for in AL1_CORE_GATHER_RESULT with that token.
        if(liveSuccessLearning &&r.pendingContext.active()
           &&r.pendingContext.kind==ContextActionKind::Civilization
           &&r.pendingContext.civilization.intent==CivilizationIntent::Gather
           &&r.pendingContext.civilization.resourceNode
               ==liveSuccessLearning->learnedSource
           &&r.pendingContext.civilization.material
               ==liveSuccessLearning->material){
            emit(c.name+" AL1_CORE_SUCCESS_MEMORY_CHOICE actor="
                +std::to_string(liveSuccessLearning->actor)
                +" prior_source="
                +std::to_string(liveSuccessLearning->originalSource)
                +" selected_source="
                +std::to_string(liveSuccessLearning->learnedSource)
                +" firsthand_success_minute="
                +std::to_string(liveSuccessLearning->firsthandSuccessMinute)
                +" decision_minute="
                +std::to_string(liveSuccessLearning->choiceMinute)
                +" pending_token="
                +std::to_string(r.pendingContext.token));
        }

        // Never log an unexecuted cognition proposal or a hypothetical
        // recovery. Evidence becomes an observable production decision only
        // after Core actually issues the matching pending Gather token.
        if(liveRecovery &&r.pendingContext.active()
           &&r.pendingContext.kind==ContextActionKind::Civilization
           &&r.pendingContext.civilization.intent==CivilizationIntent::Gather
           &&r.pendingContext.civilization.resourceNode
               ==liveRecovery->selectedSource){
            emit(c.name+" AL1_CORE_RESOURCE_REPLAN actor="
                +std::to_string(liveRecovery->actor)
                +" failed_source="
                +std::to_string(liveRecovery->failedSource)
                +" selected_source="
                +std::to_string(liveRecovery->selectedSource)
                +" failure_minute="
                +std::to_string(liveRecovery->firsthandFailureMinute)
                +" decision_minute="
                +std::to_string(liveRecovery->selectionMinute)
                +" failed_pending_token="
                +std::to_string(liveRecovery->failedPendingToken)
                +" pending_token="
                +std::to_string(r.pendingContext.token)
                +" firsthand_navigation_failure="
                +(liveRecovery->directNavigationFailure ? "1" : "0"));
        }
        return;
    }
    if(planningAllowed && !hasUrgentPhysicalNeed
       && trySocialDecision(c,r,sharedCadenceDecision,selectedCognitiveOrigin)) return;

    r.civilizationActive=false;
    r.socialActive=false;
    r.socialIntent=SocialIntent::None;
    r.socialTarget=0;

    // A failed affordance's retry cooldown must not forbid physical rest.
    // Exhausted residents may sleep at their actual position during backoff;
    // this neither retries that destination nor changes urgent provision order.
    const bool emergencyRestDuringBackoff=!planningAllowed
        && c.needs.sleep>=SleepEnvironmentContract::ExhaustedBackoffRestNeed;
    Goal chosen=emergencyRestDuringBackoff
        ? Goal::Sleep
        : world_.minute<r.penaltyUntilMinute
        ? Goal::Idle
        : urgentPhysicalGoal!=Goal::Idle
            ? urgentPhysicalGoal
            : chooseGoal(world_,c,ruleset_.utilityAI);
    if(chosen==r.lastGoal){ ++r.repeatCount; } else { r.lastGoal=chosen; r.repeatCount=1; }
    const bool urgentChosen=
        chosen!=Goal::Idle
        && needForGoal(c,chosen)>=ruleset_.utilityAI.urgentThreshold;
    if(r.repeatCount>=5 && !urgentChosen){
        chosen=Goal::Idle;
        r.repeatCount=0;
    }else if(r.repeatCount>=5){
        // Never inject artificial Idle while a survival Need is still urgent.
        r.repeatCount=1;
    }
    clearNavigation(r);
    r.goal=chosen;
    r.plan=emergencyRestDuringBackoff
        ? std::vector<Action>{{ActionType::EmergencyUse,0,emergencyUseDurationTicks(Goal::Sleep)}}
        : buildPlan(world_,c,chosen,r.pos);
    r.actionIndex=0; r.announced=false;
    if(r.plan.empty()){ failPlan(c,r); return; }

    if((chosen==Goal::Drink || chosen==Goal::Wash)
       && portableWaterCount(c.civilization.inventory)<=0){
        GridPos waterAccess{};
        if(!nearestNaturalWaterAccess(world_,c,r.pos,waterAccess)){
            failPlan(c,r);
            return;
        }
        r.navigationTarget=waterAccess;
        r.navigationArrivalRadius=0;
        r.navigationHasTarget=true;
        r.navigationArrived=sameGridPos(r.pos,waterAccess);
    }

    // Freeze the toilet destination when the plan begins. Emergency outdoor
    // relief is selected from the resident's current local position once; it
    // must not move every simulated minute while the resident walks toward it.
    if(chosen==Goal::UseToilet
       && r.plan.size()==1
       && r.plan.front().type==ActionType::EmergencyUse){
        SanitationUseTarget sanitationTarget;
        if(!sanitationUseTarget(c.id,sanitationTarget)){
            failPlan(c,r);
            return;
        }
        r.navigationTarget=sanitationTarget.pos;
        r.navigationArrivalRadius=0;
        r.navigationHasTarget=true;
        r.navigationArrived=sameGridPos(r.pos,sanitationTarget.pos);
    }

    // Settlement bedding is a real destination in the autonomous/headless
    // runtime too. Walking to it is not sleep time; only minutes after arrival
    // reduce fatigue. If no viable bedding exists, outdoor sleep remains a
    // slower fallback at the resident's current physical position.
    if(chosen==Goal::Sleep
       && r.plan.size()==1
       && r.plan.front().type==ActionType::EmergencyUse){
        auto* diagnostic=sleepDiagnosticsEnabled_ ? &sleepDiagnostics_[c.id] : nullptr;
        if(diagnostic!=nullptr && emergencyRestDuringBackoff){
            ++diagnostic->backoffRestStarts; diagnostic->selectedFacility=0;
        }
        const ConstructedFacility* sleepFacility=emergencyRestDuringBackoff
            ? nullptr : nearestAvailableOperationalSleepFacility(c.id,r.pos,diagnostic);
        if(sleepFacility!=nullptr
           && manhattan(sleepFacility->pos,r.pos)<=SettlementServiceRadiusGrid){
            r.navigationTarget=sleepFacility->pos;
            r.navigationArrivalRadius=0;
            r.navigationHasTarget=true;
            r.navigationArrived=sameGridPos(r.pos,sleepFacility->pos);
            r.plan.front().remainingTicks=sleepDurationMinutesForNeed(
                c,
                sleepRecoveryPerMinuteAt(
                    world_,sleepFacility->pos,sleepFacility),
                ruleset_.needs);
        }else{
            r.navigationTarget=r.pos;
            r.navigationArrivalRadius=0;
            r.navigationHasTarget=true;
            r.navigationArrived=true;
            r.plan.front().remainingTicks=sleepDurationMinutesForNeed(
                c,
                sleepRecoveryPerMinuteAt(world_,r.pos,nullptr),
                ruleset_.needs);
        }
    }
    std::ostringstream s; s<<c.name<<" -> "<<goalName(chosen)<<" (need "<<std::fixed<<std::setprecision(2)<<needForGoal(c,chosen)<<")"; emit(s.str());
}

void Simulation::advanceAction(Character& c,Runtime& r,bool& appliedSleepRecovery){
    if(!c.alive){ clearRuntimeActivity(r); return; }
    if(r.actionIndex>=r.plan.size()) return;
    Action& a=r.plan[r.actionIndex]; SmartObject* obj=a.objectId?objectById(a.objectId):nullptr;
    const bool receiptGoal=completionReceiptObservationEnabled_
        && isCompletionReceiptGoal(r.goal);
    const Needs receiptNeedsBefore=c.needs;
    const int receiptFoodBefore=receiptGoal
        ? c.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::PlantFood) : 0;
    const int receiptWaterBefore=receiptGoal
        ? portableWaterCount(c.civilization.inventory) : 0;
    if(!r.announced){
        if(a.type==ActionType::MoveTo) emit(c.name+" moving to "+goalName(r.goal));
        else if(a.type==ActionType::Use) emit(c.name+" using "+std::string(goalName(r.goal)));
        else if(a.type==ActionType::EmergencyUse) emit(c.name+" using emergency "+std::string(goalName(r.goal))+" fallback");
        r.announced=true;
    }
    switch(a.type){
        case ActionType::FindObject: ++r.actionIndex; r.announced=false; break;
        case ActionType::Reserve:
            if(!obj || (obj->reservedBy && *obj->reservedBy!=c.id)){ failPlan(c,r); return; }
            obj->reservedBy=c.id; ++r.actionIndex; r.announced=false; break;
        case ActionType::MoveTo:
            if(!obj){ failPlan(c,r); return; }
            if(r.goal==Goal::Sleep && obj->kind==ObjectKind::Bed
               && obj->reservedBy && *obj->reservedBy!=c.id && !sameGridPos(r.pos,obj->pos)){
                // A different resident owns this single-user bed. Do not walk there
                // on the stale reservation or release the actual owner's lock.
                failPlan(c,r);
                return;
            }
            if(advanceNavigation(c.id,r,obj->pos,0)){
                clearNavigation(r);
                a.remainingTicks=0;
                ++r.actionIndex;
                r.announced=false;
            }else if(r.navigationRouteFailed){
                // The failed route skips Release; keep another actor's lock.
                if(obj->reservedBy==c.id)
                    obj->reservedBy.reset();
                failPlan(c,r);
                return;
            }else{
                a.remainingTicks=std::max(
                    1,
                    static_cast<int>(
                        r.navigationRoute.size()-r.navigationRouteIndex));
            }
            break;
        case ActionType::Use:
            if(!obj){ failPlan(c,r); return; }
            if(r.goal==Goal::Sleep && sleepInterruptedByUrgentNeed(c)){
                if(completionReceiptObservationEnabled_){
                    CompletionReceipt receipt=makeActionCompletionReceipt(
                        c,r,CompletionReceiptOutcome::Interrupted,
                        CompletionReceiptReason::UrgentNeed);
                    receipt.stage=CompletionReceiptStage::SessionEnd;
                    receipt.actionRemainingBefore=a.remainingTicks;
                    receipt.actionRemainingAfter=a.remainingTicks;
                    receipt.actorNeedsBefore=receiptNeedsBefore;
                    receipt.actorNeedsAfter=c.needs;
                    appendCompletionReceipt(receipt);
                }
                closeDiagnosticSleepSession(c.id,c.needs.sleep,SleepDiagnosticEnd::UrgentNeed);
                emit(c.name+" woke from Sleep for urgent physical need");
                clearNavigation(r);
                // Advance past the interrupted Use without erasing its unspent minutes.
                ++r.actionIndex;
                r.announced=false;
                r.consecutiveFailures=0;
                break;
            }
            if((r.goal==Goal::Eat || r.goal==Goal::Drink || r.goal==Goal::Wash
                || r.goal==Goal::UseToilet || r.goal==Goal::Sleep)
               && (obj->kind!=objectKindFor(r.goal) || obj->reservedBy!=c.id
                   || !sameGridPos(r.pos,obj->pos))){
                // Only legacy single-user SmartObjects use this reservation.
                // Settlement sleeping capacity and outdoor actions use EmergencyUse.
                if(obj->reservedBy==c.id) obj->reservedBy.reset();
                failPlan(c,r);
                return;
            }
            if((r.goal==Goal::Eat || r.goal==Goal::Drink || r.goal==Goal::Wash)
               && a.remainingTicks==std::max(1,obj->useDurationTicks)){
                if(r.goal==Goal::Eat){
                    if(!c.civilization.inventory.remove(
                            ItemKind::RawMaterial,
                            MaterialKind::PlantFood,
                            1)){
                        // A failed Use skips the planned Release. Clear only
                        // the meal object still reserved by this resident.
                        if(obj->reservedBy && *obj->reservedBy==c.id)
                            obj->reservedBy.reset();
                        failPlan(c,r);
                        return;
                    }
                }else if(!consumePortableWater(
                    c.civilization.inventory,1)){
                    // A dry compatibility Drink or Wash skips Release.
                    // Clear only the reservation owned by this actor.
                    if(obj->reservedBy==c.id)
                        obj->reservedBy.reset();
                    failPlan(c,r);
                    return;
                }
            }
            {
            const Needs before=c.needs;
            if(r.goal==Goal::Sleep){
                SleepEnvironmentEvaluation evaluation;
                const double recovery=sleepRecoveryPerMinuteAt(world_,r.pos,nullptr,
                    (sleepDiagnosticsEnabled_ || completionReceiptObservationEnabled_) ? &evaluation : nullptr);
                recordDiagnosticSleepMinute(c,recovery,evaluation,false);
                c.needs.apply({0,0,-recovery,0,0});
                if(completionReceiptObservationEnabled_){
                    CompletionReceipt receipt=makeActionCompletionReceipt(
                        c,r,CompletionReceiptOutcome::SleepMinuteCredit,
                        CompletionReceiptReason::None);
                    receipt.stage=CompletionReceiptStage::SessionMinute;
                    receipt.actionRemainingBefore=a.remainingTicks;
                    receipt.actionRemainingAfter=a.remainingTicks-1;
                    receipt.actorNeedsBefore=before;
                    receipt.actorNeedsAfter=c.needs;
                    receipt.actorFoodUnitsBefore=receiptFoodBefore;
                    receipt.actorFoodUnitsAfter=receiptFoodBefore;
                    receipt.actorWaterUnitsBefore=receiptWaterBefore;
                    receipt.actorWaterUnitsAfter=receiptWaterBefore;
                    receipt.sleepRecoveryGross=recovery;
                    receipt.sleepRecoveryApplied=before.sleep-c.needs.sleep;
                    receipt.protectedSleep=false;
                    receipt.exposedEmergencyOnly=evaluation.exposedEmergencyOnly;
                    appendCompletionReceipt(receipt);
                }
                appliedSleepRecovery=true;
            }else{
                auto effect=obj->effectPerTick;
                if(obj->kind==ObjectKind::Sink){
                    // The legacy Sink stores both supported uses. Only the
                    // one actually performed delivers its recovery; preserve
                    // the selected rate and any adverse physical effects.
                    if(r.goal==Goal::Drink) effect.hygiene=std::max(0.0,effect.hygiene);
                    if(r.goal==Goal::Wash) effect.thirst=std::max(0.0,effect.thirst);
                }
                c.needs.apply(effect);
            }
            applyNeedResolutionEmotion(c,before,r.goal);
            }
            if(a.remainingTicks<=1 && completionReceiptObservationEnabled_
               && (r.goal==Goal::Eat || r.goal==Goal::Drink || r.goal==Goal::Sleep)){
                CompletionReceipt receipt=makeActionCompletionReceipt(
                    c,r,CompletionReceiptOutcome::Completed,
                    r.goal==Goal::Sleep
                        ? (c.needs.sleep<=RestedSleepNeedTarget
                            ? CompletionReceiptReason::Rested
                            : CompletionReceiptReason::Budget)
                        : CompletionReceiptReason::None);
                receipt.stage=CompletionReceiptStage::FinalTick;
                receipt.actionRemainingBefore=a.remainingTicks;
                receipt.actionRemainingAfter=0;
                receipt.actorNeedsBefore=receiptNeedsBefore;
                receipt.actorNeedsAfter=c.needs;
                receipt.actorFoodUnitsBefore=receiptFoodBefore;
                receipt.actorFoodUnitsAfter=c.civilization.inventory.count(
                    ItemKind::RawMaterial,MaterialKind::PlantFood);
                receipt.actorWaterUnitsBefore=receiptWaterBefore;
                receipt.actorWaterUnitsAfter=portableWaterCount(c.civilization.inventory);
                if(r.goal==Goal::Eat){
                    receipt.paid=receipt.actionRemainingBefore<=receipt.actionDurationTicks
                        || receiptFoodBefore>receipt.actorFoodUnitsAfter;
                    receipt.consumedFood=true;
                    receipt.paid=true;
                }else if(r.goal==Goal::Drink){
                    receipt.consumedWater=true;
                    receipt.paid=true;
                }
                appendCompletionReceipt(receipt);
            }
            if(--a.remainingTicks<=0){
                if(r.goal==Goal::Sleep) closeDiagnosticSleepSession(c.id,c.needs.sleep,
                    c.needs.sleep<=RestedSleepNeedTarget ? SleepDiagnosticEnd::Rested : SleepDiagnosticEnd::Budget);
                ++r.actionIndex; r.announced=false;
            } break;
        case ActionType::EmergencyUse: {
            if(r.goal==Goal::Sleep && sleepInterruptedByUrgentNeed(c)){
                if(completionReceiptObservationEnabled_){
                    CompletionReceipt receipt=makeActionCompletionReceipt(
                        c,r,CompletionReceiptOutcome::Interrupted,
                        CompletionReceiptReason::UrgentNeed);
                    receipt.stage=CompletionReceiptStage::SessionEnd;
                    receipt.actionRemainingBefore=a.remainingTicks;
                    receipt.actionRemainingAfter=0;
                    receipt.actorNeedsBefore=receiptNeedsBefore;
                    receipt.actorNeedsAfter=c.needs;
                    appendCompletionReceipt(receipt);
                }
                closeDiagnosticSleepSession(c.id,c.needs.sleep,SleepDiagnosticEnd::UrgentNeed);
                emit(c.name+" woke from Sleep for urgent physical need");
                clearNavigation(r);
                a.remainingTicks=0;
                ++r.actionIndex;
                r.announced=false;
                r.consecutiveFailures=0;
                break;
            }

            SanitationUseTarget sanitationTarget;
            PrimitiveSanitationSite* sanitationSite=nullptr;
            if(r.goal==Goal::UseToilet){
                if(!r.navigationHasTarget){
                    if(!sanitationUseTarget(c.id,sanitationTarget)){
                        failPlan(c,r);
                        return;
                    }
                    r.navigationTarget=sanitationTarget.pos;
                    r.navigationArrivalRadius=0;
                    r.navigationHasTarget=true;
                    r.navigationArrived=
                        sameGridPos(r.pos,sanitationTarget.pos);
                }else{
                    sanitationTarget.kind=
                        SanitationUseTargetKind::EmergencyOutdoor;
                    sanitationTarget.pos=r.navigationTarget;
                    sanitationTarget.siteId=0;

                    // A designated site is identified only when the frozen
                    // destination still exactly matches an active Core site.
                    // If it was retired while the resident was travelling, the
                    // same physical position safely degrades to outdoor relief
                    // instead of changing destinations mid-plan.
                    for(auto& site:world_.primitiveSanitationSites){
                        if(!site.active
                           || !validPrimitiveSanitationSiteKind(site.kind)
                           || !sameGridPos(site.pos,r.navigationTarget)){
                            continue;
                        }
                        sanitationTarget.kind=
                            SanitationUseTargetKind::DesignatedArea;
                        sanitationTarget.siteId=site.id;
                        sanitationSite=&site;
                        break;
                    }
                }

                if(sanitationTarget.kind==SanitationUseTargetKind::DesignatedArea
                   && sanitationSite==nullptr){
                    sanitationSite=findPrimitiveSanitationSite(
                        world_.primitiveSanitationSites,
                        sanitationTarget.siteId);
                    if(sanitationSite==nullptr
                       || !sanitationSite->active
                       || !sameGridPos(
                           sanitationSite->pos,sanitationTarget.pos)){
                        failPlan(c,r);
                        return;
                    }
                }
            }

            bool receiptDebitThisTick=false;
            bool receiptDebitSucceeded=false;
            bool receiptNaturalWater=false;
            const bool firstProvisionTick=
                (r.goal==Goal::Eat || r.goal==Goal::Drink || r.goal==Goal::Wash)
                && a.remainingTicks==emergencyUseDurationTicks(r.goal);
            // Choose and debit the water source only on the first use tick.
            // A paid multi-minute wash can leave the container empty; that
            // must not turn the remaining interaction into a new water trip.
            const bool directNaturalWater=
                firstProvisionTick && r.goal!=Goal::Eat
                && portableWaterCount(c.civilization.inventory)<=0;

            if(directNaturalWater){
                if(!r.navigationHasTarget){
                    failPlan(c,r);
                    return;
                }
                if(!advanceNavigation(c.id,r,r.navigationTarget,0)){
                    if(r.navigationRouteFailed){
                        failPlan(c,r);
                    }
                    return;
                }
            }

            if(firstProvisionTick){
                receiptDebitThisTick=true;
                if(r.goal==Goal::Eat){
                    if(!c.civilization.inventory.remove(
                            ItemKind::RawMaterial,
                            MaterialKind::PlantFood,
                            1)){
                        failPlan(c,r);
                        return;
                    }
                    receiptDebitSucceeded=true;
                }else if(directNaturalWater){
                    ResourceNode* water=naturalWaterNodeAtAccess(
                        world_,r.navigationTarget);
                    if(water==nullptr || water->quantity<=0){
                        failPlan(c,r);
                        return;
                    }
                    --water->quantity;
                    receiptDebitSucceeded=true;
                    receiptNaturalWater=(r.goal==Goal::Drink);
                    if(r.goal==Goal::Drink){
                        const double exposure=world_.environmentalResidues.exposureAt(r.navigationTarget);
                        recordContaminatedWaterExposure(c.health,exposure,world_.minute);
                        // Custody excludes deliveries by other caregivers. At a
                        // real bank only, spend a second unit on the same tick
                        // as the carrier's drink. Never repeat during recovery.
                        if(r.dependentEscort.active() && water->quantity>0){
                            const auto id=r.dependentEscort.child;
                            auto* child=findFamilyCharacter(world_,id);
                            const auto held=runtime_.find(id);
                            if(child && child->alive && requiresDirectCare(child->lifeStage)
                               && child->needs.thirst>ParentingFeedNeedThreshold
                               && child->needs.thirst>=ruleset_.utilityAI.urgentThreshold
                               && held!=runtime_.end() && sameGridPos(held->second.pos,r.pos)){
                                const Needs childNeedsBefore=child->needs;
                                --water->quantity;
                                child->needs.apply({0,-ParentingWaterRelief,0,0,0});
                                if(completionReceiptObservationEnabled_){
                                    CompletionReceipt receipt;
                                    receipt.minute=world_.minute;
                                    receipt.kind=CompletionReceiptKind::Drink;
                                    receipt.outcome=CompletionReceiptOutcome::AtSourceWaterGrant;
                                    receipt.stage=CompletionReceiptStage::CareContact;
                                    receipt.reason=CompletionReceiptReason::AtSourceWater;
                                    receipt.actor=c.id;
                                    receipt.recipient=child->id;
                                    receipt.targetCharacter=child->id;
                                    receipt.targetKind=CompletionReceiptTargetKind::NaturalWaterAccess;
                                    receipt.targetPos=r.navigationTarget;
                                    receipt.goal=r.goal;
                                    receipt.actionType=a.type;
                                    receipt.actionRemainingBefore=a.remainingTicks;
                                    receipt.actionRemainingAfter=a.remainingTicks;
                                    receipt.actionDurationTicks=emergencyUseDurationTicks(r.goal);
                                    receipt.hasSpatialTarget=true;
                                    receipt.consumedNaturalWater=true;
                                    receipt.additionalRecipientUnitConsumed=true;
                                    receipt.recipientReceivedCare=true;
                                    receipt.paid=true;
                                    receipt.actorNeedsBefore=receiptNeedsBefore;
                                    receipt.actorNeedsAfter=c.needs;
                                    receipt.recipientNeedsBefore=childNeedsBefore;
                                    receipt.recipientNeedsAfter=child->needs;
                                    receipt.recipientHungerDelta=child->needs.hunger-childNeedsBefore.hunger;
                                    receipt.recipientThirstDelta=child->needs.thirst-childNeedsBefore.thirst;
                                    receipt.actorFoodUnitsBefore=receiptFoodBefore;
                                    receipt.actorFoodUnitsAfter=receiptFoodBefore;
                                    receipt.actorWaterUnitsBefore=receiptWaterBefore;
                                    receipt.actorWaterUnitsAfter=receiptWaterBefore;
                                    appendCompletionReceipt(receipt);
                                }
                                recordContaminatedWaterExposure(child->health,exposure,world_.minute);
                                emit(c.name+" gave "+child->name+" water at the source");
                            }
                        }
                    }
                }else if(!consumePortableWater(
                    c.civilization.inventory,1)){
                    failPlan(c,r);
                    return;
                }else{
                    receiptDebitSucceeded=true;
                }
            }
            if(r.goal==Goal::UseToilet){
                const GridPos reliefTarget=r.navigationHasTarget
                    ? r.navigationTarget
                    : sanitationTarget.pos;
                if(!advanceNavigation(c.id,r,reliefTarget,0)){
                    if(r.navigationRouteFailed){
                        failPlan(c,r);
                    }
                    return;
                }
            }
            if(r.goal==Goal::Sleep){
                if(r.navigationArrived
                   && world_.minute%SleepEnvironmentContract::ReplanIntervalMinutes==0){
                    const auto weather=deriveDynamicEnvironment(
                        world_.genesisIdentity(),chunkCoordForGrid(r.pos),world_.minute);
                    const auto* occupied=bestOperationalSleepFacility(world_,r.pos,0);
                    const bool protectedSleep=occupied!=nullptr
                        && facilityProvidesWeatherProtection(occupied->kind);
                    const auto environment=evaluateSleepEnvironment(
                        weather,deriveEnvironmentalConsequences(weather),protectedSleep);
                    if(environment.exposedEmergencyOnly){
                        const auto* safer=nearestAvailableOperationalSleepFacility(c.id,r.pos,
                            sleepDiagnosticsEnabled_ ? &sleepDiagnostics_[c.id] : nullptr);
                        if(safer!=nullptr && facilityProvidesWeatherProtection(safer->kind)
                           && sleepCandidateCost(environment,true,manhattan(r.pos,safer->pos),
                               c.needs.sleep,facilityEffectiveness01(*safer))
                              +SleepEnvironmentContract::ReplanCostImprovement
                              <sleepCandidateCost(environment,false,0,c.needs.sleep,1.0)){
                            if(completionReceiptObservationEnabled_){
                                CompletionReceipt receipt=makeActionCompletionReceipt(
                                    c,r,CompletionReceiptOutcome::Interrupted,
                                    CompletionReceiptReason::Replan);
                                receipt.stage=CompletionReceiptStage::SessionEnd;
                                receipt.actionRemainingBefore=a.remainingTicks;
                                receipt.actionRemainingAfter=0;
                                receipt.actorNeedsBefore=receiptNeedsBefore;
                                receipt.actorNeedsAfter=c.needs;
                                appendCompletionReceipt(receipt);
                            }
                            closeDiagnosticSleepSession(c.id,c.needs.sleep,SleepDiagnosticEnd::Replan);
                            if(sleepDiagnosticsEnabled_){
                                ++sleepDiagnostics_[c.id].replans;
                                sleepDiagnostics_[c.id].lastReplanMinute=world_.minute;
                            }
                            clearNavigation(r);
                            r.navigationTarget=safer->pos;
                            r.navigationArrivalRadius=0;
                            r.navigationHasTarget=true;
                            r.navigationArrived=sameGridPos(r.pos,safer->pos);
                            a.remainingTicks=sleepDurationMinutesForNeed(c,
                                sleepRecoveryPerMinuteAt(world_,safer->pos,safer),ruleset_.needs);
                            emit(c.name+" left exposed sleep for Shelter");
                        }
                    }
                }
                GridPos sleepTarget=r.navigationTarget;
                bool hasSleepTarget=r.navigationHasTarget;
                if(!hasSleepTarget){
                    const ConstructedFacility* facility=
                        nearestAvailableOperationalSleepFacility(c.id,r.pos);
                    if(facility!=nullptr
                       && manhattan(facility->pos,r.pos)<=SettlementServiceRadiusGrid){
                        sleepTarget=facility->pos;
                        hasSleepTarget=true;
                    }
                }
                if(hasSleepTarget && !advanceNavigation(c.id,r,sleepTarget,0)){
                    if(r.navigationRouteFailed){
                        failPlan(c,r);
                    }
                    return;
                }
            }
            FacilityId receiptSleepFacilityId=0;
            GridPos receiptSleepFacilityPos=r.pos;
            bool receiptSleepProtected=false;
            {
            ConstructedFacility* settlementSleepFacility=
                r.goal==Goal::Sleep
                    ? bestOperationalSleepFacility(world_,r.pos,0)
                    : nullptr;
            receiptSleepFacilityId=
                settlementSleepFacility!=nullptr ? settlementSleepFacility->id : 0;
            receiptSleepFacilityPos=
                settlementSleepFacility!=nullptr ? settlementSleepFacility->pos : r.pos;
            receiptSleepProtected=
                settlementSleepFacility!=nullptr
                && facilityProvidesWeatherProtection(settlementSleepFacility->kind);
            if(settlementSleepFacility!=nullptr
               && !sleepFacilityHasCapacityFor(c.id,*settlementSleepFacility)){
                failPlan(c,r);
                return;
            }
            const Needs before=c.needs;
            if(r.goal==Goal::Sleep){
                SleepEnvironmentEvaluation evaluation;
                const double recovery=sleepRecoveryPerMinuteAt(world_,r.pos,settlementSleepFacility,
                    (sleepDiagnosticsEnabled_ || completionReceiptObservationEnabled_) ? &evaluation : nullptr);
                recordDiagnosticSleepMinute(c,recovery,evaluation,settlementSleepFacility!=nullptr
                    && facilityProvidesWeatherProtection(settlementSleepFacility->kind));
                c.needs.apply({0,0,-recovery,0,0});
                if(completionReceiptObservationEnabled_){
                    CompletionReceipt receipt=makeActionCompletionReceipt(
                        c,r,CompletionReceiptOutcome::SleepMinuteCredit,
                        CompletionReceiptReason::None);
                    receipt.stage=CompletionReceiptStage::SessionMinute;
                    receipt.actionRemainingBefore=a.remainingTicks;
                    receipt.actionRemainingAfter=a.remainingTicks-1;
                    receipt.targetKind=receiptSleepFacilityId!=0
                        ? CompletionReceiptTargetKind::SettlementFacility
                        : CompletionReceiptTargetKind::GroundTile;
                    receipt.targetFacility=receiptSleepFacilityId;
                    receipt.targetPos=receiptSleepFacilityId!=0
                        ? receiptSleepFacilityPos
                        : (r.navigationHasTarget ? r.navigationTarget : r.pos);
                    receipt.actorNeedsBefore=before;
                    receipt.actorNeedsAfter=c.needs;
                    receipt.actorFoodUnitsBefore=receiptFoodBefore;
                    receipt.actorFoodUnitsAfter=receiptFoodBefore;
                    receipt.actorWaterUnitsBefore=receiptWaterBefore;
                    receipt.actorWaterUnitsAfter=receiptWaterBefore;
                    receipt.sleepRecoveryGross=recovery;
                    receipt.sleepRecoveryApplied=before.sleep-c.needs.sleep;
                    receipt.protectedSleep=receiptSleepProtected;
                    receipt.exposedEmergencyOnly=evaluation.exposedEmergencyOnly;
                    appendCompletionReceipt(receipt);
                }
                appliedSleepRecovery=true;
            }else if(r.goal==Goal::UseToilet && sanitationSite!=nullptr){
                c.needs.apply(
                    primitiveSanitationUseEffectPerTick(sanitationSite->kind));
            }else{
                c.needs.apply(emergencyUseEffectPerTick(r.goal));
            }
            applyNeedResolutionEmotion(c,before,r.goal);

            // Waking is an outcome of accumulated rest. A resident who reaches
            // the rested threshold ends the session early; interrupted sessions
            // retain only the recovery from minutes actually slept.
            if(r.goal==Goal::Sleep
               && c.needs.sleep<=RestedSleepNeedTarget){
                a.remainingTicks=1;
            }

            if(a.remainingTicks==1 && settlementSleepFacility!=nullptr){
                recordFacilityUse(
                    *settlementSleepFacility,
                    c.id,
                    world_.minute);
                applyFacilityWear(
                    *settlementSleepFacility,
                    facilityWearPerUse(settlementSleepFacility->kind));
            }
            }
            if(a.remainingTicks<=1 && completionReceiptObservationEnabled_
               && (r.goal==Goal::Eat || r.goal==Goal::Drink || r.goal==Goal::Sleep)){
                CompletionReceipt receipt=makeActionCompletionReceipt(
                    c,r,CompletionReceiptOutcome::Completed,
                    r.goal==Goal::Sleep
                        ? (c.needs.sleep<=RestedSleepNeedTarget
                            ? CompletionReceiptReason::Rested
                            : CompletionReceiptReason::Budget)
                        : CompletionReceiptReason::None);
                receipt.stage=CompletionReceiptStage::FinalTick;
                receipt.actionRemainingBefore=a.remainingTicks;
                receipt.actionRemainingAfter=0;
                receipt.actorNeedsBefore=receiptNeedsBefore;
                receipt.actorNeedsAfter=c.needs;
                receipt.actorFoodUnitsBefore=receiptFoodBefore;
                receipt.actorFoodUnitsAfter=c.civilization.inventory.count(
                    ItemKind::RawMaterial,MaterialKind::PlantFood);
                receipt.actorWaterUnitsBefore=receiptWaterBefore;
                receipt.actorWaterUnitsAfter=portableWaterCount(c.civilization.inventory);
                if(r.goal==Goal::Eat){
                    receipt.consumedFood=true;
                    receipt.paid=receiptDebitSucceeded
                        || a.remainingTicks<emergencyUseDurationTicks(r.goal);
                    if(receiptDebitThisTick && receiptDebitSucceeded) receipt.paid=true;
                }else if(r.goal==Goal::Drink){
                    receipt.consumedWater=!receiptNaturalWater;
                    receipt.consumedNaturalWater=receiptNaturalWater;
                    receipt.paid=receiptDebitSucceeded
                        || a.remainingTicks<emergencyUseDurationTicks(r.goal);
                    if(receiptNaturalWater){
                        receipt.targetKind=CompletionReceiptTargetKind::NaturalWaterAccess;
                        receipt.targetPos=r.navigationTarget;
                    }
                }else if(r.goal==Goal::Sleep){
                    receipt.targetKind=receiptSleepFacilityId!=0
                        ? CompletionReceiptTargetKind::SettlementFacility
                        : CompletionReceiptTargetKind::GroundTile;
                    receipt.targetFacility=receiptSleepFacilityId;
                    receipt.targetPos=receiptSleepFacilityId!=0
                        ? receiptSleepFacilityPos
                        : (r.navigationHasTarget ? r.navigationTarget : r.pos);
                    receipt.protectedSleep=receiptSleepProtected;
                }
                appendCompletionReceipt(receipt);
            }
            if(--a.remainingTicks<=0){
                if(r.goal==Goal::Sleep) closeDiagnosticSleepSession(c.id,c.needs.sleep,
                    c.needs.sleep<=RestedSleepNeedTarget ? SleepDiagnosticEnd::Rested : SleepDiagnosticEnd::Budget);
                if(r.goal==Goal::UseToilet){
                    const PrimitiveSanitationSiteKind sanitationKind=
                        sanitationSite!=nullptr
                            ? sanitationSite->kind
                            : PrimitiveSanitationSiteKind::DesignatedArea;
                    const double residueIntensity=
                        sanitationSite!=nullptr
                            ? primitiveSanitationResidueIntensity(sanitationKind)
                            : DefaultPhysiologyBalance.outdoorToiletResidueIntensity;
                    const int residueRadius=
                        sanitationSite!=nullptr
                            ? primitiveSanitationResidueRadiusTiles(sanitationKind)
                            : DefaultPhysiologyBalance.outdoorToiletResidueRadiusTiles;
                    const double hygieneBurden=
                        sanitationSite!=nullptr
                            ? primitiveSanitationHygieneBurden(sanitationKind)
                            : DefaultPhysiologyBalance.outdoorToiletCompletionHygieneBurden;

                    if(sanitationSite!=nullptr
                       && !recordPrimitiveSanitationSiteUse(
                           world_.primitiveSanitationSites,
                           sanitationSite->id,
                           r.pos)){
                        failPlan(c,r);
                        return;
                    }

                    const auto& residue=world_.environmentalResidues.deposit(
                        EnvironmentalResidueKind::HumanWaste,
                        r.pos,
                        c.id,
                        world_.minute,
                        1.0,
                        residueIntensity,
                        residueRadius);
                    c.needs.hygiene=Needs::clamp01(
                        c.needs.hygiene+hygieneBurden);
                    // A school-age resident has physically settled their own
                    // relief. Close a queued, unclaimed aid for that same need
                    // only if the remaining pressure is below ordinary
                    // autonomous action utility. This creates no care result.
                    if(c.lifeStage==LifeStage::Child
                       && utilityCurve(c.needs.bladder,ruleset_.utilityAI)
                          <=ruleset_.utilityAI.idleScore){
                        for(auto& [caregiverId,caregiver]:runtime_){
                            if(caregiverId==c.id || caregiver.dependentEscort.active()) continue;
                            auto& care=caregiver.pendingContext;
                            if(care.active() && care.kind==ContextActionKind::Parenting
                               && care.parentingAction==ParentingAction::ToiletAssist
                               && care.parentingTarget==c.id && care.sanitationSiteId==0){
                                finishCognitiveStep(caregiverId,care.token,
                                    CognitiveStepResult::Cancelled,"dependent-already-relieved");
                                // Unclaimed ToiletAssist approaches the child at radius 1.
                                // Removing its token cannot cancel another physical owner.
                                if(care.hasSpatialTarget &&caregiver.navigationHasTarget
                                   &&sameGridPos(caregiver.navigationTarget,care.targetPos)
                                   &&caregiver.navigationArrivalRadius==1 &&caregiver.plan.empty()
                                   &&!caregiver.gatherProspect.active() &&!caregiver.tradeJourney.active)
                                    clearNavigation(caregiver);
                                care.clear();
                            }
                        }
                    }
                    std::ostringstream consequence;
                    consequence<<c.name<<" left sanitation residue id="<<residue.id
                               <<" at ("<<r.pos.x<<","<<r.pos.y<<") amount="
                               <<std::fixed<<std::setprecision(2)<<residue.amount;
                    emit(consequence.str());
                }
                emit(
                    c.name+" completed "+std::string(goalName(r.goal))
                    +(
                        r.goal==Goal::UseToilet && sanitationSite!=nullptr
                            ? " via sanitation site"
                            : " via emergency fallback"
                    ));
                clearNavigation(r);
                ++r.actionIndex; r.announced=false; r.consecutiveFailures=0;
            }
            break;
        }
        case ActionType::Release: {
            if(obj && obj->reservedBy && *obj->reservedBy==c.id) obj->reservedBy.reset();
            const Action* previous=r.actionIndex>0 ? &r.plan[r.actionIndex-1] : nullptr;
            // The ordinary Release still runs next minute. A paid Sleep Use
            // exhausts its budget; a skipped remainder is not a completed rest.
            // Legacy already-at-Release records with zero remain indistinguishable.
            const bool interruptedSleep=r.goal==Goal::Sleep && previous
                && previous->type==ActionType::Use && previous->objectId==a.objectId
                && previous->remainingTicks>0;
            if(!interruptedSleep) emit(c.name+" completed "+std::string(goalName(r.goal)));
            ++r.actionIndex; r.announced=false; r.consecutiveFailures=0; break;
        }
        case ActionType::Idle:
            if(--a.remainingTicks<=0){
                if(r.goal==Goal::Sleep) closeDiagnosticSleepSession(c.id,c.needs.sleep,
                    c.needs.sleep<=RestedSleepNeedTarget ? SleepDiagnosticEnd::Rested : SleepDiagnosticEnd::Budget);
                ++r.actionIndex; r.announced=false;
            } break;
    }
    if(r.actionIndex>=r.plan.size()){
        // A completed physical plan is direct personal evidence; an
        // interrupted sleep session only counts once actually rested.
        if(r.goal!=Goal::Idle
           && (r.goal!=Goal::Sleep
               || c.needs.sleep<=RestedSleepNeedTarget)){
            rememberActionOutcome(c,goalName(r.goal),world_.minute,true);
        }
        r.plan.clear(); r.actionIndex=0;
        if(r.civilizationActive){
            r.civilizationActive=false;
        }
        if(r.socialActive){
            r.socialActive=false;
            r.socialIntent=SocialIntent::None;
            r.socialTarget=0;
        }
    }
}

CharacterId Simulation::nextCharacterId() const
{
    CharacterId result=1;
    for(const auto& character:world_.characters) result=std::max(result,character.id+1);
    return result;
}

HouseholdId Simulation::nextHouseholdId() const
{
    HouseholdId result=1;
    for(const auto& household:households_.all()) result=std::max(result,household.id+1);
    return result;
}

std::string Simulation::makeChildName(Sex sex,CharacterId childId) const
{
    static const std::array<const char*,12> maleNames={
        "Yejun","Eunwoo","Juwon","Hajun","Sunwoo","Yunho",
        "Jinwoo","Minho","Woojin","Seungmin","Jisung","Jaeyun"
    };
    static const std::array<const char*,12> femaleNames={
        "Seoa","Arin","Dayeon","Jiyu","Eunseo","Sena",
        "Yeji","Nari","Haeun","Bomin","Somin","Chaeyeon"
    };
    const auto& names=sex==Sex::Female ? femaleNames : maleNames;
    const double roll=deterministicFamilyRoll(world_.seed,childId,static_cast<CharacterId>(sex==Sex::Female ? 2 : 1),0);
    std::size_t index=static_cast<std::size_t>(roll*static_cast<double>(names.size()));
    if(index>=names.size()) index=names.size()-1;
    std::string candidate=names[index];
    bool used=false;
    for(const auto& character:world_.characters) if(character.name==candidate){ used=true; break; }
    if(used) candidate+=std::to_string(childId);
    return candidate;
}

void Simulation::advanceDependentRest(Character& child,Runtime& runtime)
{
    auto& rest=runtime.dependentRest;
    if(!rest.active()) return;
    if(!child.alive || !requiresDirectCare(child.lifeStage)
       || !sameGridPos(rest.position,runtime.pos)
       || child.needs.sleep<=RestedSleepNeedTarget
       || sleepInterruptedByUrgentNeed(child)
       || observeResidentPredatorThreat(world_,runtime.pos).detected){
        rest.clear();
        return;
    }
    // Contact starts the activity; recovery first accrues the following minute.
    if(world_.minute<=rest.startedMinute) return;
    const double recovery=sleepRecoveryPerMinuteAt(world_,runtime.pos,nullptr);
    child.needs.apply({0.0,0.0,-recovery,0.0,0.0});
    if(--rest.remainingMinutes<=0 || child.needs.sleep<=RestedSleepNeedTarget)
        rest.clear();
}

void Simulation::advanceDependentCare()
{
    const bool dailyDevelopmentWindow=
        world_.minute%FamilyProgressionDayMinutes
            ==FamilyProgressionDecisionMinuteOfDay;
    const bool regularCareWindow=world_.minute%30==0;
    if(!regularCareWindow
       && !dailyDevelopmentWindow
       && world_.minute%5!=0){
        return;
    }

    // Runtime context movement uses cardinal ground and radius 1. Only
    // certify a fully enclosed approach; neither a route budget nor elapsed
    // travel is evidence of disconnection. One short cache for this scan.
    std::unordered_map<std::uint64_t,bool> sealedProvisionChunks;
    const auto provisionProvenBlocked=[&](const Runtime& r,GridPos target){
        const auto chunk=chunkCoordForGrid(target);
        if(chunkCoordForGrid(r.pos)==chunk) return false;
        const auto local=chunkLocalGrid(target);
        if(local.x<1 || local.y<1 || local.x>=WorldChunkSpanGridCells-1
           || local.y>=WorldChunkSpanGridCells-1) return false;
        if(r.pendingContext.active() && r.pendingContext.kind==ContextActionKind::Civilization
           && r.pendingContext.hasSpatialTarget && sameGridPos(r.pendingContext.targetPos,target)
           &&r.navigationHasTarget && sameGridPos(r.navigationTarget,target)
           &&r.navigationArrivalRadius==1 && !r.navigationRouteFailed
           &&(r.navigationArrived || r.navigationRouteIndex<r.navigationRoute.size())){
            return false;
        }
        const auto key=gridRouteKey({chunk.x,chunk.y});
        const auto known=sealedProvisionChunks.find(key);
        if(known!=sealedProvisionChunks.end()) return known->second;
        const ChunkCoord cardinal[]={
            {chunk.x+1,chunk.y},{chunk.x-1,chunk.y},
            {chunk.x,chunk.y+1},{chunk.x,chunk.y-1}};
        // GroundWaterAdmission::allows rejects every cell of an ocean
        // chunk; this is a physical approach proof, not a display label.
        const bool sealed=std::all_of(std::begin(cardinal),std::end(cardinal),
            [&](ChunkCoord neighbour){
                return GroundWaterAdmission(world_.genesisIdentity(),neighbour).ocean;
            });
        sealedProvisionChunks.emplace(key,sealed);
        return sealed;
    };

    for(auto& child:world_.characters){
        if(!child.alive || !isDependentStage(child.lifeStage)) continue;
        bool escorted=false;
        for(const auto& item:runtime_)
            if(item.second.dependentEscort.child==child.id){escorted=true;break;}
        if(escorted)continue;

        const auto childPosition=runtime_.find(child.id);
        const bool sleepAlreadyServed=childPosition!=runtime_.end()
            && childPosition->second.dependentRest.active();
        // A dimension that already has an executing action neither opens an
        // extra urgent-care window nor masks independently critical intake.
        const double sleepForCare=sleepAlreadyServed ? 0.0 : child.needs.sleep;
        const double maxPhysicalNeed=std::max({
            child.needs.hunger,child.needs.thirst,sleepForCare,
            child.needs.bladder,child.needs.hygiene});
        const double distress=std::max({
            child.development.stress,child.emotion.sadness,
            child.emotion.anxiety,child.emotion.fear});
        const bool urgentPhysical=
            maxPhysicalNeed>=0.35 || child.development.health<0.65;
        const bool urgentDistress=distress>=0.40;
        // A child may fail to find food even after independent movement
        // starts. Escalate care for school-age children only in the existing
        // health danger band, independent of the time of the daily roll.
        // Sleep/hygiene may both be saturated while intake is already lethal.
        DailyHealthInputs intake;
        intake.thirst01=child.needs.thirst;
        const double thirstRisk=deprivationFatalChance(intake);
        intake.thirst01=0;
        intake.hunger01=child.needs.hunger;
        const double hungerRisk=deprivationFatalChance(intake);
        const bool deprivationRisk=(requiresDirectCare(child.lifeStage) || child.lifeStage==LifeStage::Child)
            && (thirstRisk>0 || hungerRisk>0);
        const bool criticalDirectCare=deprivationRisk ||
            needsCriticalDirectCare(child,ruleset_.utilityAI.urgentThreshold,!sleepAlreadyServed);

        // Ordinary care remains on the 30-minute cadence. A Baby/Toddler with
        // an urgent physical Need is checked every five minutes so a caregiver
        // who just fetched a provision does not wait another half hour before
        // returning to the child.
        if(!regularCareWindow
           && !dailyDevelopmentWindow
           && !criticalDirectCare){
            continue;
        }
        if(!urgentPhysical && !urgentDistress && !dailyDevelopmentWindow){
            continue;
        }

        const double otherPhysicalNeed=std::max({
            sleepForCare,child.needs.bladder,child.needs.hygiene});
        const bool waterFirst=deprivationRisk ? thirstRisk>=hungerRisk
            : child.needs.thirst>=child.needs.hunger;
        const double criticalIntakeNeed=waterFirst ? child.needs.thirst : child.needs.hunger;
        // Toddlers cannot nurse. Leave time for a physical round trip to
        // a food/water source once intake crosses the survival threshold.
        const bool urgentDelivery=deprivationRisk || (criticalDirectCare
            && child.lifeStage==LifeStage::Toddler
            && criticalIntakeNeed>=CriticalSurvivalPreemptThreshold);
        const bool dominantIntake=urgentDelivery
            || (criticalIntakeNeed>=ruleset_.utilityAI.urgentThreshold
                && criticalIntakeNeed>=otherPhysicalNeed);
        const bool thirstDominant=waterFirst && dominantIntake;
        const bool hungerDominant=!waterFirst && dominantIntake;
        const bool hygieneMasksCriticalIntake=criticalDirectCare
            &&criticalIntakeNeed>=CriticalSurvivalPreemptThreshold
            &&child.needs.hygiene>criticalIntakeNeed
            &&criticalIntakeNeed>=std::max(sleepForCare,child.needs.bladder);

        Character* chosenCaregiver=nullptr;
        bool chosenCriticalIntake=false;
        int chosenIntakeDistance=0;
        ParentingDecision chosenDecision;
        ParentingContext chosenContext;
        chosenDecision.utility=-1.0;
        double chosenCareRank=-1.0;

        Character* provisionCaregiver=nullptr;
        MaterialKind provisionMaterial=MaterialKind::Unknown;
        double provisionScore=-1.0;

        const auto caregiverCanInterruptCurrentWork=
            [&](Character& caregiver,Runtime& runtime)
            {
                if(runtime.dependentEscort.active())return false;
                const bool busy=
                    runtime.pendingContext.active()
                    || runtime.gatherProspect.active()
                    || !runtime.plan.empty();
                if(!busy) return true;
                if(!criticalDirectCare) return false;

                // Do not replace one dependent emergency with another by
                // blindly clearing an already-authorized parenting action.
                if(runtime.pendingContext.active()
                   && runtime.pendingContext.kind
                        ==ContextActionKind::Parenting){
                    return false;
                }

                // A caregiver who is personally at a hard physiological limit
                // must first remain functional. Lower-priority social,
                // teaching, work and ordinary sleep activity may be preempted.
                const bool caregiverSelfCritical=
                    caregiver.needs.hunger>=0.90
                    || caregiver.needs.thirst>=0.90
                    || caregiver.needs.sleep>=0.97
                    || caregiver.needs.bladder>=0.97;
                return !caregiverSelfCritical;
            };

        const auto provisionAcquisitionDistance=
            [&](const Character& caregiver,MaterialKind material)->int
            {
                const auto runtimeIt=runtime_.find(caregiver.id);
                if(runtimeIt==runtime_.end()) return -1;
                const auto& runtime=runtimeIt->second;
                const GridPos from=runtime.pos;
                const auto isBlocked=[&](GridPos target){return provisionProvenBlocked(runtime,target);};

                StorageId storage=0;
                GridPos storagePos{};
                if(nearestStoredProvision(
                    world_,caregiver.civilization.inventory,material,
                    from,storage,storagePos,isBlocked)){
                    return manhattan(from,storagePos);
                }

                if(material==MaterialKind::Water
                   && emptySimpleContainerCount(
                        caregiver.civilization.inventory)<=0){
                    return -1;
                }

                ResourceNodeId node=0;
                GridPos access{};
                if(!nearestNaturalProvisionResource(
                    world_,material,from,node,access,isBlocked)){
                    return -1;
                }
                return manhattan(from,access);
            };

        const auto considerCaregiver=
            [&](Character* caregiver)
            {
                if(caregiver==nullptr
                   || caregiver->id==child.id
                   || !caregiver->alive
                   || !lifeStageProfile(caregiver->lifeStage).canParent){
                    return;
                }

                auto caregiverRuntime=runtime_.find(caregiver->id);
                if(caregiverRuntime==runtime_.end()
                   || !caregiverCanInterruptCurrentWork(
                        *caregiver,caregiverRuntime->second)){
                    return;
                }

                // Scoring a prospective carer is not a social encounter.
                // Actual care settlement commits the relationship at contact.
                const auto* existing=relationships_.find(caregiver->id,child.id);
                const Relationship neutral{caregiver->id,child.id};
                const Relationship& caregiverToChild=existing ? *existing : neutral;
                ParentingContext context;
                const double caregiverNeed=std::max({
                    caregiver->needs.hunger,caregiver->needs.thirst,
                    caregiver->needs.sleep,caregiver->needs.bladder,
                    caregiver->needs.hygiene});
                context.timeAvailable=
                    clampDevelopment(1.0-0.65*caregiverNeed);
                context.caregiverStress=
                    clampDevelopment(caregiver->development.stress);
                context.warmth=clampDevelopment(
                    0.35+0.35*caregiver->personality.empathy+
                    0.30*caregiver->personality.patience);
                context.consistency=clampDevelopment(
                    0.35+0.40*caregiver->personality.conscientiousness+
                    0.25*caregiver->personality.patience);
                context.harshness=clampDevelopment(
                    0.08+0.28*caregiver->personality.impulsiveness-
                    0.18*caregiver->personality.patience);

                const bool nursing=
                    nursingCareAvailable(births_,*caregiver,child,world_.minute);
                context.foodAvailable=
                    nursing
                    || caregiver->civilization.inventory.count(
                        ItemKind::RawMaterial,
                        MaterialKind::PlantFood)>0;
                context.waterAvailable=
                    nursing
                    || portableWaterCount(
                        caregiver->civilization.inventory)>0;

                const MaterialKind missingDominantProvision=
                    thirstDominant && !context.waterAvailable
                        ? MaterialKind::Water
                        : (
                            hungerDominant && !context.foodAvailable
                                ? MaterialKind::PlantFood
                                : MaterialKind::Unknown
                        );
                if(missingDominantProvision!=MaterialKind::Unknown){
                    const int acquisitionDistance=
                        provisionAcquisitionDistance(
                            *caregiver,missingDominantProvision);
                    if(acquisitionDistance>=0){
                        const double score=
                            1.0
                            -0.002*static_cast<double>(
                                std::min(acquisitionDistance,150))
                            +0.08*caregiver->personality.empathy
                            +0.05*caregiver->personality.conscientiousness;
                        const double rank=score+residentCognitiveCarePreference(
                            world_,acceptedCognitiveDecisions_,
                            *caregiver,child);
                        if(rank>provisionScore){
                            provisionCaregiver=caregiver;
                            provisionMaterial=missingDominantProvision;
                            provisionScore=rank;
                        }
                        // Do not substitute comfort/sleep/toilet care for an
                        // addressable dehydration/starvation emergency.
                        return;
                    }
                }

                const int distance=childPosition==runtime_.end() ? -1
                    : manhattan(caregiverRuntime->second.pos,childPosition->second.pos);
                const bool physicalCriticalIntake=distance>=0
                    && (urgentDelivery || (hygieneMasksCriticalIntake && contextActionNearTarget(
                        caregiverRuntime->second.pos,childPosition->second.pos,1)))
                    && (waterFirst ? context.waterAvailable : context.foodAvailable);
                ParentingDecision decision;
                if(physicalCriticalIntake){
                    decision.action=ParentingAction::Feed;
                    decision.utility=parentingUtility(decision.action,
                        *caregiver,child,caregiverToChild,context,
                        ruleset_.utilityAI.urgentThreshold,sleepAlreadyServed);
                    decision.valid=decision.utility>=0.0;
                }else{
                    decision=chooseParentingAction(
                        *caregiver,child,caregiverToChild,context,
                        dailyDevelopmentWindow,
                        urgentDistress ||dailyDevelopmentWindow,
                        ruleset_.utilityAI.urgentThreshold,
                        !sleepAlreadyServed);
                }
                if(!decision.valid) return;
                if(!dailyDevelopmentWindow
                   && isRoutineDevelopmentalCare(decision.action)){
                    return;
                }
                if(!urgentDistress && !dailyDevelopmentWindow
                   && (decision.action==ParentingAction::Hold
                       || decision.action==ParentingAction::Comfort)){
                    return;
                }

                const double rank=decision.utility
                    +residentCognitiveCarePreference(
                        world_,acceptedCognitiveDecisions_,
                        *caregiver,child);
                // Prefer the shortest real handoff for emergency provision.
                // The existing parenting command still travels and pays at contact.
                const bool preferCloser=urgentDelivery && physicalCriticalIntake
                    && chosenCriticalIntake && distance!=chosenIntakeDistance;
                if((physicalCriticalIntake && !chosenCriticalIntake)
                   ||(physicalCriticalIntake==chosenCriticalIntake
                      && (preferCloser ? distance<chosenIntakeDistance : rank>chosenCareRank))){
                    chosenIntakeDistance=distance;
                    chosenCareRank=rank;
                    chosenCriticalIntake=physicalCriticalIntake;
                    chosenCaregiver=caregiver;
                    chosenDecision=decision;
                    chosenContext=context;
                }
            };

        // Biological parents remain the first-choice caregivers.
        bool hasLivingBiologicalParent=false;
        for(CharacterId parentId:child.parentIds){
            Character* parent=findFamilyCharacter(world_,parentId);
            if(parent!=nullptr && parent->alive){
                hasLivingBiologicalParent=true;
            }
            considerCaregiver(parent);
        }

        // During a direct-care emergency, another co-resident adult may compete
        // with a busy/far parent instead of waiting for the next ordinary care
        // window. Genealogy remains unchanged.
        if(chosenCaregiver==nullptr || criticalDirectCare){
            const Household* childHome=households_.householdOf(child.id);
            if(childHome!=nullptr){
                for(const HouseholdMember& member:childHome->members){
                    if(member.characterId==child.id) continue;
                    if(std::find(
                            child.parentIds.begin(),
                            child.parentIds.end(),
                            member.characterId)!=child.parentIds.end()){
                        continue;
                    }
                    considerCaregiver(
                        findFamilyCharacter(world_,member.characterId));
                }
            }
        }

        if(chosenCaregiver==nullptr || criticalDirectCare){
            for(auto& candidate:world_.characters){
                const KinshipType kinship=
                    genealogy_.relationBetween(candidate.id,child.id);
                if(kinship!=KinshipType::Grandparent
                   && kinship!=KinshipType::Sibling
                   && kinship!=KinshipType::HalfSibling){
                    continue;
                }
                considerCaregiver(&candidate);
            }
        }

        if((chosenCaregiver==nullptr || criticalDirectCare)
           && !hasLivingBiologicalParent){
            for(auto& candidate:world_.characters){
                considerCaregiver(&candidate);
            }
        }

        // If the dominant emergency is food/water and no caregiver currently
        // carries it, fetch the real provision first. Water gathering requires
        // a real empty SimpleContainer; no invisible "cup of water" is created.
        // Feed can consume just food or just water; only relief of the
        // dominant need can supersede an available matching acquisition.
        const bool feedAddressesDominantProvision=
            chosenCaregiver!=nullptr && chosenDecision.action==ParentingAction::Feed
            && ((provisionMaterial==MaterialKind::Water && chosenContext.waterAvailable)
                || (provisionMaterial==MaterialKind::PlantFood && chosenContext.foodAvailable));
        if(provisionCaregiver!=nullptr && !feedAddressesDominantProvision){
            auto caregiverRuntime=runtime_.find(provisionCaregiver->id);
            if(caregiverRuntime==runtime_.end()) continue;
            Runtime& runtime=caregiverRuntime->second;

            StorageId storage=0;
            GridPos target{};
            ResourceNodeId resource=0;
            CivilizationUtilityDecision decision;
            decision.utility=1.0;
            decision.item=ItemKind::RawMaterial;
            decision.material=provisionMaterial;
            decision.quantity=1;
            const auto isBlocked=[&](GridPos source){return provisionProvenBlocked(runtime,source);};

            if(nearestStoredProvision(
                world_,provisionCaregiver->civilization.inventory,provisionMaterial,
                runtime.pos,storage,target,isBlocked)){
                decision.intent=CivilizationIntent::Retrieve;
                decision.storage=storage;
            }else{
                if(provisionMaterial==MaterialKind::Water
                   && emptySimpleContainerCount(
                        provisionCaregiver->civilization.inventory)<=0){
                    continue;
                }
                if(!nearestNaturalProvisionResource(
                    world_,provisionMaterial,runtime.pos,resource,target,isBlocked)){
                    continue;
                }
                decision.intent=CivilizationIntent::Gather;
                decision.resourceNode=resource;
            }

            // The newly evaluated emergency resolved to exactly the same
            // physically available provision. Keep its original token,
            // route and timeout instead of restarting it every five minutes.
            // A different source/target, failed route or expiry can replan.
            const auto& inFlight=runtime.pendingContext;
            if(inFlight.active()
               &&inFlight.kind==ContextActionKind::Civilization
               &&inFlight.hasSpatialTarget &&sameGridPos(inFlight.targetPos,target)
               &&!runtime.navigationRouteFailed
               &&!contextActionExpired(inFlight,world_.minute)
               &&inFlight.civilization.intent==decision.intent
               &&inFlight.civilization.material==decision.material
               &&inFlight.civilization.item==decision.item
               &&inFlight.civilization.quantity==decision.quantity
               &&inFlight.civilization.resourceNode==decision.resourceNode
               &&inFlight.civilization.storage==decision.storage){
                continue;
            }

            if(runtime.gatherProspect.active()){
                if(!criticalDirectCare)continue;
                endGatherProspect(*provisionCaregiver,runtime,"prospect-dependent-care");
            }
            if(runtime.pendingContext.active() || !runtime.plan.empty()){
                cancelRuntimeActivityForCriticalReplan(
                    *provisionCaregiver,runtime,
                    CompletionReceiptReason::DependentCarePreemption);
                emit(
                    provisionCaregiver->name
                    +" preempted lower-priority activity to secure "
                    +materialName(provisionMaterial)
                    +" for "+child.name);
            }

            PendingContextAction pending;
            pending.token=issueContextActionToken();
            pending.kind=ContextActionKind::Civilization;
            pending.issuedMinute=world_.minute;
            pending.civilization=decision;
            pending.hasSpatialTarget=true;
            pending.targetPos=target;
            runtime.pendingContext=pending;
            recordPreferredCognitiveStep(provisionCaregiver->id,pending,CognitiveIntentKind::CareForDependent,child.id);
            runtime.civilizationActive=false;
            runtime.socialActive=false;
            runtime.socialIntent=SocialIntent::None;
            runtime.socialTarget=0;
            clearNavigation(runtime);
            continue;
        }

        if(chosenCaregiver==nullptr || !chosenDecision.valid) continue;
        auto caregiverRuntime=runtime_.find(chosenCaregiver->id);
        if(caregiverRuntime==runtime_.end()) continue;

        Runtime& runtime=caregiverRuntime->second;
        if(runtime.gatherProspect.active()){
            if(!criticalDirectCare)continue;
            endGatherProspect(*chosenCaregiver,runtime,"prospect-dependent-care");
        }
        if(runtime.pendingContext.active() || !runtime.plan.empty()){
            if(!criticalDirectCare) continue;
            cancelRuntimeActivityForCriticalReplan(
                *chosenCaregiver,runtime,
                CompletionReceiptReason::DependentCarePreemption);
            emit(
                chosenCaregiver->name
                +" preempted lower-priority activity for urgent dependent care of "
                +child.name);
        }

        PendingContextAction pending;
        pending.token=issueContextActionToken();
        pending.kind=ContextActionKind::Parenting;
        pending.issuedMinute=world_.minute;
        pending.parentingTarget=child.id;
        pending.parentingAction=chosenDecision.action;
        pending.parentingContext=chosenContext;
        const auto childRuntime=runtime_.find(child.id);
        if(childRuntime!=runtime_.end()){
            pending.hasSpatialTarget=true;
            pending.targetPos=childRuntime->second.pos;
        }
        runtime.pendingContext=pending;
        recordPreferredCognitiveStep(chosenCaregiver->id,pending,CognitiveIntentKind::CareForDependent,child.id);
        runtime.civilizationActive=false;
        runtime.socialActive=false;
        runtime.socialIntent=SocialIntent::None;
        runtime.socialTarget=0;

        clearNavigation(runtime);
    }
}

void Simulation::updatePregnanciesAndBirths()
{
    std::vector<CharacterId> dueParents;
    for(auto& character:world_.characters){
        PregnancyState* pregnancy=pregnancies_.activeFor(character.id);
        if(pregnancy==nullptr) continue;
        if(!character.alive){
            pregnancies_.terminate(character.id,world_.minute);
            continue;
        }
        advancePregnancy(*pregnancy,character,world_.minute);
        if(pregnancy->active() && world_.minute>=pregnancy->dueMinute){
            dueParents.push_back(character.id);
        }
    }

    for(CharacterId gestationalId:dueParents){
        PregnancyState* pregnancy=pregnancies_.activeFor(gestationalId);
        if(pregnancy==nullptr || world_.minute<pregnancy->dueMinute) continue;
        const CharacterId partnerId=pregnancy->geneticPartner;
        Character* gestationalParent=findFamilyCharacter(world_,gestationalId);
        Character* partner=findFamilyCharacter(world_,partnerId);
        if(gestationalParent==nullptr || !gestationalParent->alive || partner==nullptr) continue;

        const std::string gestationalName=gestationalParent->name;
        const std::string partnerName=partner->name;
        const CharacterId childId=nextCharacterId();
        const Sex childSex=deterministicFamilyRoll(world_.seed,gestationalId,partnerId,childId)<0.5
            ? Sex::Male : Sex::Female;
        const std::string childName=makeChildName(childSex,childId);
        BirthOutcome outcome=performBirth(
            *gestationalParent,*partner,childId,childName,
            pregnancies_,households_,births_,world_.rng,world_.minute,0.08,&genealogy_,
            world_.generationVersion==4);
        if(outcome.result!=BirthResult::Success) continue;

        outcome.child.sex=childSex;
        outcome.child.baseMetabolism=1.0;
        outcome.child.baseSleepTendency=1.0;
        applyLifeStageProfile(outcome.child,LifeStage::Baby);
        outcome.child.lifeCondition=lifeConditionForAge(
            0,outcome.child.genetics.healthPotential,outcome.child.childrenIds.size());

        recordLifeEvent(gestationalParent->lifeHistory,LifeEventType::ChildBorn,world_.minute,{childId,partnerId});
        recordLifeEvent(partner->lifeHistory,LifeEventType::ChildBorn,world_.minute,{childId,gestationalId});

        for(const auto& existing:world_.characters){
            // Biological parentage was recorded above; a deceased resident cannot meet this child.
            if(!existing.alive) continue;
            Relationship& childToExisting=relationships_.getOrCreate(childId,existing.id);
            Relationship& existingToChild=relationships_.getOrCreate(existing.id,childId);
            const bool isParent=existing.id==gestationalId || existing.id==partnerId;
            if(isParent){
                childToExisting.affection=0.72;
                childToExisting.trust=0.62;
                childToExisting.comfort=0.68;
                childToExisting.familiarity=0.82;
                existingToChild.affection=0.86;
                existingToChild.trust=0.72;
                existingToChild.comfort=0.78;
                existingToChild.familiarity=0.88;
                existingToChild.commitment=0.82;
            }else{
                childToExisting.familiarity=0.08;
                existingToChild.familiarity=0.08;
            }
        }

        GridPos childPosition=world_.hasInitialStartRegionSelection
            ? world_.initialStartRegionCenterGrid()
            : GridPos{};
        const auto gestationalRuntime=runtime_.find(gestationalId);
        const auto partnerRuntime=runtime_.find(partnerId);
        if(gestationalRuntime!=runtime_.end()) childPosition=gestationalRuntime->second.pos;
        else if(partnerRuntime!=runtime_.end()) childPosition=partnerRuntime->second.pos;

        emit("birth: "+childName+" child of "+gestationalName+" and "+partnerName);
        world_.characters.push_back(std::move(outcome.child));
        Runtime childRuntime;
        childRuntime.pos=childPosition;
        runtime_[childId]=childRuntime;
    }
}

void Simulation::advanceDailyPopulationHealth()
{
    pendingHealthFatality_.clear();

    for(auto& character:world_.characters){
        if(!character.alive) continue;

        const auto runtimeIt=runtime_.find(character.id);
        const GridPos position=runtimeIt!=runtime_.end()
            ? runtimeIt->second.pos
            : world_.initialStartRegionCenterGrid();
        const ChunkCoord chunk=chunkCoordForGrid(position);
        const DynamicEnvironmentObservation dynamicEnvironment=
            deriveDynamicEnvironment(
                world_.genesisIdentity(),
                chunk,
                world_.minute);
        const EnvironmentalConsequenceProfile environment=
            deriveEnvironmentalConsequences(dynamicEnvironment);
        const MacroRegionFacts region=world_.macroRegionFacts(chunk);

        DailyHealthInputs input;
        input.localContamination01=
            world_.environmentalResidues.exposureAt(position);
        input.heatStress01=environment.heatStress01;
        input.coldStress01=environment.coldStress01;
        input.wetStress01=environment.wetStress01;
        // Daily health samples actual activity/location, never shelter ownership.
        if(observeResidentPresentation(character.id).sleepContext==SleepContext::Protected){
            input.heatStress01*=SleepEnvironmentContract::ProtectedResidualExposure;
            input.coldStress01*=SleepEnvironmentContract::ProtectedResidualExposure;
            input.wetStress01*=SleepEnvironmentContract::ProtectedResidualExposure;
        }
        input.hazardPotential01=region.hazardPotential;
        input.hunger01=character.needs.hunger;
        input.thirst01=character.needs.thirst;
        input.sleep01=character.needs.sleep;
        input.hygiene01=character.needs.hygiene;
        input.geneticHealthPotential01=character.genetics.healthPotential;
        input.baselinePhysicalHealth01=character.lifeCondition.physicalHealth;
        input.directCareDependency01=
            requiresDirectCare(character.lifeStage) ? 1.0 : 0.0;
        input.sanitationKnowledge=
            character.civilization.knowledge.knowsAtLeast(
                TechniqueId::DesignatedSanitationArea,
                KnowledgeLevel::Understood);

        const DailyHealthOutcome outcome=advanceHealthOneDay(
            character.health,
            input,
            world_.seed,
            character.id,
            world_.minute);

        if(outcome.becameIll){
            emit(character.name+" became ill after accumulated pathogen exposure");
        }
        if(outcome.recovered){
            emit(character.name+" recovered from illness and gained resilience");
        }
        if(outcome.accidentOccurred){
            emit(character.name+" was injured by an environmental accident");
        }
        if(outcome.fatalCause!=HealthFatalCause::None){
            pendingHealthFatality_[character.id]=outcome.fatalCause;
        }
    }
}

void Simulation::evaluateDailyMortality()
{
    struct DueDeath {
        CharacterId id=0;
        DeathCause cause=DeathCause::Other;
    };
    std::vector<DueDeath> dueDeaths;

    for(const auto& character:world_.characters){
        if(!character.alive) continue;

        const auto healthFatal=pendingHealthFatality_.find(character.id);
        if(healthFatal!=pendingHealthFatality_.end()){
            DeathCause cause=DeathCause::Other;
            switch(healthFatal->second){
                case HealthFatalCause::Illness:
                    cause=DeathCause::Illness;
                    break;
                case HealthFatalCause::Accident:
                    cause=DeathCause::Accident;
                    break;
                case HealthFatalCause::EnvironmentalExposure:
                    cause=DeathCause::EnvironmentalExposure;
                    break;
                case HealthFatalCause::Deprivation:
                    cause=DeathCause::Deprivation;
                    break;
                case HealthFatalCause::None:
                default:
                    break;
            }
            dueDeaths.push_back({character.id,cause});
            continue;
        }

        if(shouldDieToday(character,world_.seed,world_.minute)){
            dueDeaths.push_back({
                character.id,
                inferNaturalDeathCause(character,world_.minute)});
        }
    }

    for(const DueDeath& due:dueDeaths){
        Character* deceased=findFamilyCharacter(world_,due.id);
        if(deceased==nullptr || !deceased->alive) continue;

        std::vector<Character*> residents;
        residents.reserve(world_.characters.size());
        for(auto& character:world_.characters) residents.push_back(&character);

        std::vector<CharacterId> formerHouseholdMembers;
        if(const Household* household=households_.householdOf(due.id)){
            for(const auto& member:household->members){
                if(member.characterId!=due.id) formerHouseholdMembers.push_back(member.characterId);
            }
        }
        const bool pregnancyEnded=pregnancies_.activeFor(due.id)!=nullptr;
        const std::string deceasedName=deceased->name;
        const DeathOutcome outcome=applyDeath(
            *deceased,world_.minute,due.cause,residents,relationships_,romances_);
        if(!outcome.died) continue;
        const auto expiredRest=runtime_.find(due.id);
        if(expiredRest!=runtime_.end()) expiredRest->second.dependentRest.clear();

        if(pregnancyEnded) pregnancies_.terminate(due.id,world_.minute);
        households_.removeMember(due.id);
        households_.pruneEmpty();
        for(CharacterId survivorId:formerHouseholdMembers){
            Character* survivor=findFamilyCharacter(world_,survivorId);
            if(survivor!=nullptr && survivor->alive){
                recordLifeEvent(survivor->lifeHistory,LifeEventType::HouseholdChanged,world_.minute,{due.id});
            }
        }
        if(outcome.spouseWidowed){
            Character* survivor=findFamilyCharacter(world_,outcome.survivingPartner);
            if(survivor!=nullptr && survivor->alive){
                recordLifeEvent(survivor->lifeHistory,LifeEventType::PartnerWidowed,world_.minute,{due.id});
            }
        }

        auto runtimeIt=runtime_.find(due.id);
        if(runtimeIt!=runtime_.end()){
            // A terminal carrier cannot own the next tick's care window.
            // Release at the death boundary, before observation or save.
            runtimeIt->second.dependentEscort.clear();
            clearRuntimeActivity(runtimeIt->second,CompletionReceiptReason::Death);
        }
        // The receiver can also die after a living holder already moved it
        // this tick. Cancel only the matching custody and escort leg here;
        // an interrupted holder may still be travelling for its own survival.
        for(auto& [holderId,holder]:runtime_){
            const bool holdingDependent=holder.dependentEscort.child==due.id;
            auto& pending=holder.pendingContext;
            const bool awaitingCare=!holder.dependentEscort.active() && pending.active()
                && pending.kind==ContextActionKind::Parenting
                && pending.parentingTarget==due.id;
            if(!holdingDependent && !awaitingCare) continue;
            auto* carrier=findFamilyCharacter(world_,holderId);
            if(!carrier || !carrier->alive) continue;
            if(awaitingCare){
                // Nothing can settle for this recipient. Free only the
                // unclaimed approach and never record a care attempt or cost.
                recordPendingFeedInterruption(
                    *carrier,holder,CompletionReceiptReason::DependentDied);
                finishCognitiveStep(holderId,pending.token,
                    CognitiveStepResult::Cancelled,"dependent-died");
                pending.clear();
                if(holder.plan.empty()) clearNavigation(holder);
                continue;
            }
            if(pending.kind==ContextActionKind::Parenting
               &&pending.parentingAction==ParentingAction::ToiletAssist
               &&pending.parentingTarget==due.id
               &&pending.sanitationSiteId==holder.dependentEscort.site){
                pending.clear();
                if(holder.plan.empty()) clearNavigation(holder);
            }
            holder.dependentEscort.clear();
        }
        for(auto& object:world_.objects){
            if(object.reservedBy && *object.reservedBy==due.id) object.reservedBy.reset();
        }

        switch(due.cause){
            case DeathCause::Illness:
                emit(deceasedName+" died from illness");
                break;
            case DeathCause::Accident:
                emit(deceasedName+" died from an accident");
                break;
            case DeathCause::EnvironmentalExposure:
                emit(deceasedName+" died from environmental exposure");
                break;
            case DeathCause::Deprivation:
                emit(deceasedName+" died from severe deprivation");
                break;
            case DeathCause::AgeRelated:
            case DeathCause::Other:
            default:
                emit(deceasedName+" died");
                break;
        }
        if(pregnancyEnded){
            emit("pregnancy ended because gestational parent "+deceasedName+" died");
        }
    }

    // Settle only after all deaths in this batch. A tablet changes custody
    // once, never through another dying resident. Reading remains paid work.
    for(const auto& due:dueDeaths){
        auto* owner=findFamilyCharacter(world_,due.id);
        if(!owner || owner->alive || owner->deathMinute!=world_.minute)continue;
        auto& records=owner->civilization.inventory.artifactRecords;
        const auto origin=runtime_.find(owner->id);
        if(records.empty() || origin==runtime_.end())continue;
        for(auto it=records.begin();it!=records.end();){
            const auto design=artifactDesignId(it->design);
            Character* heir=nullptr;
            int bestDistance=0;
            for(auto& child:world_.characters){
                if(!artifactSafeToLearn(child))continue;
                const auto here=runtime_.find(child.id);
                if(here==runtime_.end())continue;
                const int distance=manhattan(origin->second.pos,here->second.pos);
                if(distance>2 || genealogy_.relationBetween(owner->id,child.id)!=KinshipType::Parent)continue;
                auto& inv=child.civilization.inventory;
                const auto* known=child.civilization.invention.find(design);
                if(!known && child.civilization.invention.techniques.size()>=64)continue;
                if((known && known->reproducible()) || !artifactRecordSlotAvailable(inv)
                   || std::any_of(inv.artifactRecords.begin(),inv.artifactRecords.end(),
                        [design](const ArtifactRecord& r){return artifactDesignId(r.design)==design;}))continue;
                if(!heir || distance<bestDistance || (distance==bestDistance && child.id<heir->id)){
                    heir=&child;
                    bestDistance=distance;
                }
            }
            if(!heir){++it;continue;}
            heir->civilization.inventory.artifactRecords.push_back(std::move(*it));
            it=records.erase(it);
        }
    }

    pendingHealthFatality_.clear();
}

void Simulation::evaluateDailyFamilyTransitions()
{
    for(auto& character:world_.characters){
        if(!character.alive) continue;
        const bool wasDirectCare=requiresDirectCare(character.lifeStage);
        advanceAging(character,world_.minute);
        if(wasDirectCare && !requiresDirectCare(character.lifeStage)){
            // Finish this direct-care-only rest at the aging boundary, before
            // observation or serialization. Independent sleep is unaffected.
            const auto it=runtime_.find(character.id);
            if(it!=runtime_.end()) it->second.dependentRest.clear();
        }
    }
    advanceDailyPopulationHealth();
    evaluateDailyMortality();

    const auto evolveChemistry=[&](const auto& genealogy){
        for(std::size_t i=0;i<world_.characters.size();++i){
            for(std::size_t j=i+1;j<world_.characters.size();++j){
                Character& first=world_.characters[i];
                Character& second=world_.characters[j];
                // Never create an empty relationship with a deceased resident.
                if(!first.alive || !second.alive) continue;
                if(isRomanceProhibitedKinship(genealogy.relationBetween(first.id,second.id))) continue;
                Relationship& firstToSecond=relationships_.getOrCreate(first.id,second.id);
                Relationship& secondToFirst=relationships_.getOrCreate(second.id,first.id);
                evolveRomanticChemistry(first,second,firstToSecond,secondToFirst);
            }
        }
    };
    // Only this phase reads genealogy without changing it. Keep small
    // worlds on the direct lookup, and discard the index before later
    // family decisions can link or unlink relatives.
    constexpr std::size_t minimumIndexedFamilySize=32;
    if(world_.characters.size()>=minimumIndexedFamilySize
       &&genealogy_.all().size()>=minimumIndexedFamilySize){
        const auto view=genealogy_.readView();
        evolveChemistry(view);
    }else{
        evolveChemistry(genealogy_);
    }

    struct DatingCandidate {
        CharacterId first=0;
        CharacterId second=0;
        double firstScore=0.0;
        double secondScore=0.0;
        double mutualScore=0.0;
    };
    std::vector<DatingCandidate> candidates;

    for(std::size_t i=0;i<world_.characters.size();++i){
        for(std::size_t j=i+1;j<world_.characters.size();++j){
            Character& first=world_.characters[i];
            Character& second=world_.characters[j];
            if(!first.alive || !second.alive) continue;
            if(isRomanceProhibitedKinship(genealogy_.relationBetween(first.id,second.id))) continue;
            if(!romances_.isAvailable(first.id) || !romances_.isAvailable(second.id)) continue;

            Relationship& firstToSecond=relationships_.getOrCreate(first.id,second.id);
            Relationship& secondToFirst=relationships_.getOrCreate(second.id,first.id);
            const RomanceContext firstContext=autonomousRomanceContext(
                first,second,firstToSecond,pastRelationshipPenalty(romances_,first.id));
            const RomanceContext secondContext=autonomousRomanceContext(
                second,first,secondToFirst,pastRelationshipPenalty(romances_,second.id));
            const RomanceEvaluation firstEval=evaluateRomanceInterest(first,firstToSecond,firstContext,0.60);
            const RomanceEvaluation secondEval=evaluateRomanceInterest(second,secondToFirst,secondContext,0.60);
            if(firstEval.ready && secondEval.ready){
                candidates.push_back({first.id,second.id,firstEval.score,secondEval.score,std::min(firstEval.score,secondEval.score)});
            }
        }
    }

    std::sort(candidates.begin(),candidates.end(),[](const DatingCandidate& a,const DatingCandidate& b){
        if(a.mutualScore!=b.mutualScore) return a.mutualScore>b.mutualScore;
        if(a.first!=b.first) return a.first<b.first;
        return a.second<b.second;
    });

    for(const DatingCandidate& candidate:candidates){
        if(!romances_.isAvailable(candidate.first) || !romances_.isAvailable(candidate.second)) continue;
        if(isRomanceProhibitedKinship(genealogy_.relationBetween(candidate.first,candidate.second))) continue;
        Character* first=findFamilyCharacter(world_,candidate.first);
        Character* second=findFamilyCharacter(world_,candidate.second);
        if(first==nullptr || second==nullptr || !first->alive || !second->alive) continue;
        Relationship& firstToSecond=relationships_.getOrCreate(first->id,second->id);
        Relationship& secondToFirst=relationships_.getOrCreate(second->id,first->id);
        const RomanceContext firstContext=autonomousRomanceContext(
            *first,*second,firstToSecond,pastRelationshipPenalty(romances_,first->id));
        const RomanceContext secondContext=autonomousRomanceContext(
            *second,*first,secondToFirst,pastRelationshipPenalty(romances_,second->id));

        Character* proposer=candidate.firstScore>=candidate.secondScore ? first : second;
        Character* recipient=proposer==first ? second : first;
        Relationship& proposerToRecipient=proposer==first ? firstToSecond : secondToFirst;
        Relationship& recipientToProposer=proposer==first ? secondToFirst : firstToSecond;
        const RomanceContext& proposerContext=proposer==first ? firstContext : secondContext;
        const RomanceContext& recipientContext=proposer==first ? secondContext : firstContext;
        const DatingProposalOutcome outcome=applyDatingProposal(
            *proposer,*recipient,proposerToRecipient,recipientToProposer,
            proposerContext,recipientContext,romances_,world_.minute,0.60,0.60);
        if(outcome.result==DatingProposalResult::Accepted){
            recordPairLifeEvent(*first,*second,LifeEventType::DatingStarted,world_.minute);
            emit(first->name+" and "+second->name+" started dating");
        }
    }

    const std::vector<RomancePair> stagePairs=romances_.all();
    for(const RomancePair& snapshot:stagePairs){
        if(!snapshot.active()) continue;
        Character* first=findFamilyCharacter(world_,snapshot.first);
        Character* second=findFamilyCharacter(world_,snapshot.second);
        if(first==nullptr || second==nullptr || !first->alive || !second->alive) continue;
        if(isRomanceProhibitedKinship(genealogy_.relationBetween(first->id,second->id))) continue;
        Relationship& firstToSecond=relationships_.getOrCreate(first->id,second->id);
        Relationship& secondToFirst=relationships_.getOrCreate(second->id,first->id);

        if(snapshot.stage==RomanceStage::Dating){
            const int datingDuration=world_.minute-snapshot.startedMinute;
            if(datingDuration>=FamilyDatingToCohabitationMinutes && !shareHousehold(households_,first->id,second->id)){
                const CohabitationContext firstContext=autonomousCohabitationContext(*first,*second,firstToSecond);
                const CohabitationContext secondContext=autonomousCohabitationContext(*second,*first,secondToFirst);
                const CohabitationProposalOutcome outcome=applyCohabitationProposal(
                    *first,*second,firstToSecond,secondToFirst,
                    firstContext,secondContext,households_,nextHouseholdId(),true);
                if(outcome.result==CohabitationProposalResult::Accepted){
                    recordPairLifeEvent(*first,*second,LifeEventType::CohabitationStarted,world_.minute);
                    recordPairLifeEvent(*first,*second,LifeEventType::HouseholdChanged,world_.minute);
                    emit(first->name+" and "+second->name+" started cohabiting");
                }
            }

            const int firstCohab=latestCohabitationMinute(*first);
            const int secondCohab=latestCohabitationMinute(*second);
            const int cohabStart=std::max(firstCohab,secondCohab);
            const bool cohabMature=shareHousehold(households_,first->id,second->id) &&
                cohabStart>=0 && world_.minute-cohabStart>=FamilyCohabitationToEngagementMinutes;
            if(datingDuration>=FamilyDatingToEngagementMinutes && cohabMature){
                const double duration=clampFamilyProgression(
                    static_cast<double>(datingDuration)/static_cast<double>(180*FamilyProgressionDayMinutes));
                const MarriageContext firstContext=autonomousMarriageContext(*first,*second,firstToSecond,duration);
                const MarriageContext secondContext=autonomousMarriageContext(*second,*first,secondToFirst,duration);
                const EngagementProposalOutcome outcome=applyEngagementProposal(
                    *first,*second,firstToSecond,secondToFirst,
                    firstContext,secondContext,romances_,world_.minute);
                if(outcome.result==EngagementProposalResult::Accepted){
                    recordPairLifeEvent(*first,*second,LifeEventType::Engaged,world_.minute);
                    emit(first->name+" and "+second->name+" became engaged");
                }
            }
        }else if(snapshot.stage==RomanceStage::Engaged){
            if(snapshot.engagedMinute>=0 && world_.minute-snapshot.engagedMinute>=FamilyEngagementToMarriageMinutes){
                const double duration=clampFamilyProgression(
                    static_cast<double>(world_.minute-snapshot.startedMinute)/static_cast<double>(240*FamilyProgressionDayMinutes));
                const MarriageContext firstContext=autonomousMarriageContext(*first,*second,firstToSecond,duration);
                const MarriageContext secondContext=autonomousMarriageContext(*second,*first,secondToFirst,duration);
                const HouseholdId householdId=shareHousehold(households_,first->id,second->id) ? 0 : nextHouseholdId();
                const MarriageDecisionOutcome outcome=applyMarriageDecision(
                    *first,*second,firstToSecond,secondToFirst,
                    firstContext,secondContext,romances_,households_,world_.minute,householdId);
                if(outcome.result==MarriageDecisionResult::Married){
                    genealogy_.linkSpouses(first->id,second->id);
                    recordPairLifeEvent(*first,*second,LifeEventType::Married,world_.minute);
                    emit(first->name+" and "+second->name+" got married");
                }
            }
        }else if(snapshot.stage==RomanceStage::Married){
            const int marriedDuration=snapshot.marriedMinute>=0
                ? world_.minute-snapshot.marriedMinute
                : 0;
            const double breakdownPressure=
                familyMutualRelationshipBreakdownPressure(
                    firstToSecond,secondToFirst);
            if(marriedDuration>=FamilyMarriageBreakdownGraceMinutes &&
               breakdownPressure>=FamilySeparationPressureThreshold &&
               romances_.separate(first->id,second->id,world_.minute)){
                recordPairLifeEvent(
                    *first,*second,LifeEventType::Separated,world_.minute);
                emit(first->name+" and "+second->name+" separated");
            }
        }else if(snapshot.stage==RomanceStage::Separated){
            const LifeHistoryEntry* firstSeparated=
                latestLifeEvent(first->lifeHistory,LifeEventType::Separated);
            const LifeHistoryEntry* secondSeparated=
                latestLifeEvent(second->lifeHistory,LifeEventType::Separated);
            int separatedMinute=-1;
            if(firstSeparated!=nullptr) separatedMinute=firstSeparated->minute;
            if(secondSeparated!=nullptr){
                separatedMinute=separatedMinute<0
                    ? secondSeparated->minute
                    : std::max(separatedMinute,secondSeparated->minute);
            }

            const double breakdownPressure=
                familyMutualRelationshipBreakdownPressure(
                    firstToSecond,secondToFirst);
            if(separatedMinute>=0 &&
               world_.minute-separatedMinute>=FamilySeparationToDivorceMinutes &&
               breakdownPressure>=FamilyDivorcePressureThreshold &&
               romances_.divorce(first->id,second->id,world_.minute)){
                genealogy_.unlinkSpouses(first->id,second->id);
                recordPairLifeEvent(
                    *first,*second,LifeEventType::Divorced,world_.minute);

                if(shareHousehold(households_,first->id,second->id)){
                    Household* shared=households_.householdOf(first->id);
                    if(shared!=nullptr){
                        const HouseholdId sharedId=shared->id;
                        const double originalMoney=shared->sharedMoney;
                        const double movingMoney=0.5*originalMoney;
                        const std::uint64_t dayEpoch=
                            static_cast<std::uint64_t>(
                                world_.minute/FamilyProgressionDayMinutes);
                        const bool firstLeaves=deterministicFamilyRoll(
                            world_.seed,
                            first->id,
                            second->id,
                            dayEpoch+0xD1A0CEull)<0.5;
                        const CharacterId leavingId=
                            firstLeaves ? first->id : second->id;
                        const HouseholdId newHouseholdId=nextHouseholdId();

                        if(households_.removeMember(leavingId)){
                            Household* remaining=households_.find(sharedId);
                            if(remaining!=nullptr){
                                remaining->sharedMoney=
                                    std::max(0.0,originalMoney-movingMoney);
                            }

                            if(households_.create(
                                    newHouseholdId,
                                    {leavingId},
                                    0,
                                    movingMoney)){
                                households_.pruneEmpty();
                                recordPairLifeEvent(
                                    *first,*second,
                                    LifeEventType::HouseholdChanged,
                                    world_.minute);
                            }else{
                                households_.addMember(sharedId,leavingId);
                                remaining=households_.find(sharedId);
                                if(remaining!=nullptr){
                                    remaining->sharedMoney=originalMoney;
                                }
                            }
                        }
                    }
                }

                emit(first->name+" and "+second->name+" divorced");
            }
        }
    }

    for(const RomancePair& pair:romances_.all()){
        if(world_.externalPhysicalExecution ||!familyPregnancySlot(pair,world_.minute)
           ||isRomanceProhibitedKinship(genealogy_.relationBetween(pair.first,pair.second))) continue;
        Character* first=findFamilyCharacter(world_,pair.first);
        Character* second=findFamilyCharacter(world_,pair.second);
        if(first==nullptr ||second==nullptr ||!first->alive ||!second->alive
           ||first->lifeStage<LifeStage::YoungAdult ||second->lifeStage<LifeStage::YoungAdult
           ||first->sex==second->sex) continue;
        Character& initiator=first->sex==Sex::Female ? *first : *second;
        Character& recipient=&initiator==first ? *second : *first;
        if(pregnancies_.activeFor(initiator.id)!=nullptr) continue;
        const auto recovery=observePostpartumRecovery(births_,initiator,world_.minute,
            PostpartumRecoveryRules{ruleset_.utilityAI.urgentThreshold});
        if(recovery.blocksConception()){
            emit("CORE_FAMILY_PLANNING_POSTPARTUM actor="+std::to_string(initiator.id)
                +" target="+std::to_string(recipient.id)
                +" child="+std::to_string(recovery.sourceChildId)
                +" birth="+std::to_string(recovery.birthMinute)
                +" phase=before-issue");
            continue;
        }
        auto actorRuntime=runtime_.find(initiator.id);
        auto receiverRuntime=runtime_.find(recipient.id);
        if(actorRuntime==runtime_.end() ||receiverRuntime==runtime_.end()) continue;
        auto& r=actorRuntime->second;
        if(r.pendingContext.active() ||!r.plan.empty() ||r.gatherProspect.active()
           ||r.tradeJourney.active ||r.dependentEscort.active() ||r.productionPlan.open()
           ||r.socialActive ||world_.minute<r.penaltyUntilMinute
           ||!contextActionNearTarget(r.pos,receiverRuntime->second.pos,FamilyPlanningLocalRadius)) continue;
        const Relationship* directed=relationships_.find(initiator.id,recipient.id);
        if(directed==nullptr) continue;
        const auto choice=evaluateFamilyPlanningChoice(
            initiator,*directed,true,ruleset_.utilityAI.urgentThreshold);
        if(choice!=FamilyPlanningChoice::Accept){
            emit("CORE_FAMILY_PLANNING_INITIATOR actor="+std::to_string(initiator.id)
                +" target="+std::to_string(recipient.id)
                +" decision="+familyPlanningChoiceName(choice));
            continue;
        }
        UnifiedUtilityDecision decision;
        decision.kind=UnifiedDecisionKind::Social;
        decision.social={SocialIntent::FamilyPlanning,recipient.id,autonomousPregnancyIntent(initiator)};
        if(trySocialDecision(initiator,r,&decision))
            emit("CORE_FAMILY_PLANNING_ISSUED actor="+std::to_string(initiator.id)
                +" target="+std::to_string(recipient.id)+" token="+std::to_string(r.pendingContext.token)
                +" slot="+std::to_string(world_.minute));
    }
}

void Simulation::resolveFamilyPlanningInteraction(
    Character& proposer,Character& recipient,const PendingContextAction& pending)
{
    const auto trace=[&](const char* event,const char* result){
        emit(std::string(event)+" actor="+std::to_string(proposer.id)
            +" target="+std::to_string(recipient.id)
            +" token="+std::to_string(pending.token)
            +" slot="+std::to_string(pending.issuedMinute)+" result="+result);
    };
    const auto* pair=romances_.findActivePair(proposer.id,recipient.id);
    if(!pair ||!familyPregnancySlot(*pair,pending.issuedMinute)
       ||!proposer.alive ||!recipient.alive
       ||proposer.lifeStage<LifeStage::YoungAdult ||recipient.lifeStage<LifeStage::YoungAdult
       ||proposer.sex!=Sex::Female ||recipient.sex!=Sex::Male
       ||isRomanceProhibitedKinship(genealogy_.relationBetween(proposer.id,recipient.id))
       ||pregnancies_.activeFor(proposer.id)!=nullptr){
        trace("CORE_FAMILY_PLANNING_RESULT","ineligible");
        return;
    }
    if(observePostpartumRecovery(births_,proposer,world_.minute,
           PostpartumRecoveryRules{ruleset_.utilityAI.urgentThreshold}).blocksConception()){
        trace("CORE_FAMILY_PLANNING_RESULT","postpartum-recovery");
        return;
    }
    // A proposal can arrive between the urgent care scans. Recheck at
    // completion so a directly dependent child's crisis can defer this
    // attempt. Care remains a separate action and must earn its own receipt.
    GridPos proposerPos{};
    GridPos recipientPos{};
    if(runtimePosition(proposer.id,proposerPos) && runtimePosition(recipient.id,recipientPos)){
        for(const auto& child:world_.characters){
            if(!(isParentOf(proposer,child) || isParentOf(recipient,child))
               || !needsCriticalDirectCare(child,ruleset_.utilityAI.urgentThreshold)) continue;
            GridPos childPos{};
            if(runtimePosition(child.id,childPos)
               && (contextActionNearTarget(proposerPos,childPos,FamilyPlanningLocalRadius)
                   || contextActionNearTarget(recipientPos,childPos,FamilyPlanningLocalRadius))){
                trace("CORE_FAMILY_PLANNING_RESULT","dependent-care-deferred");
                return;
            }
        }
    }
    const auto receiverRuntime=runtime_.find(recipient.id);
    const auto* proposerView=relationships_.find(proposer.id,recipient.id);
    const auto* receiverView=relationships_.find(recipient.id,proposer.id);
    if(receiverRuntime==runtime_.end() ||!proposerView ||!receiverView){
        trace("CORE_FAMILY_PLANNING_RESULT","unavailable");
        return;
    }
    const auto& r=receiverRuntime->second;
    const bool receiverAvailable=!r.pendingContext.active()
        && (r.plan.empty() ||r.goal==Goal::Idle) &&!r.gatherProspect.active()
        && !r.tradeJourney.active &&!r.dependentEscort.active() &&!r.socialActive;
    const auto response=evaluateFamilyPlanningChoice(
        recipient,*receiverView,receiverAvailable,ruleset_.utilityAI.urgentThreshold);
    trace("CORE_FAMILY_PLANNING_RECEIVER",familyPlanningChoiceName(response));
    if(response!=FamilyPlanningChoice::Accept) return;

    // The request is not irrevocable while traveling. Reassess its owner
    // from the current state after the other resident has made a choice.
    const auto renewed=evaluateFamilyPlanningChoice(
        proposer,*proposerView,true,ruleset_.utilityAI.urgentThreshold);
    trace("CORE_FAMILY_PLANNING_RECHECK",familyPlanningChoiceName(renewed));
    if(renewed!=FamilyPlanningChoice::Accept) return;

    const auto gestationalProfile=autonomousReproductiveProfile(proposer,world_.minute);
    const auto partnerProfile=autonomousReproductiveProfile(recipient,world_.minute);
    const auto context=autonomousPregnancyContext(proposer,recipient,*proposerView,*receiverView);
    const auto epoch=static_cast<std::uint64_t>((pending.issuedMinute-pair->startedMinute)
        /FamilyProgressionDayMinutes/FamilyPregnancyAttemptIntervalDays);
    const double roll=deterministicFamilyRoll(world_.seed,proposer.id,recipient.id,epoch);
    const auto outcome=applyPregnancyAttempt(proposer,recipient,gestationalProfile,partnerProfile,
        *proposerView,*receiverView,context,pregnancies_,world_.minute,roll);
    switch(outcome.result){
        case PregnancyAttemptResult::Conceived:
            trace("CORE_FAMILY_PLANNING_RESULT","conceived");
            recordLifeEvent(proposer.lifeHistory,LifeEventType::PregnancyStarted,world_.minute,{recipient.id});
            recordLifeEvent(recipient.lifeHistory,LifeEventType::PregnancyStarted,world_.minute,{proposer.id});
            emit(proposer.name+" and "+recipient.name+" are expecting a child");
            break;
        case PregnancyAttemptResult::NotReady: trace("CORE_FAMILY_PLANNING_RESULT","not-ready"); break;
        case PregnancyAttemptResult::NoConception: trace("CORE_FAMILY_PLANNING_RESULT","no-conception"); break;
        default: trace("CORE_FAMILY_PLANNING_RESULT","ineligible"); break;
    }
}

void Simulation::advanceAutonomousFamilyProgression()
{
    updatePregnanciesAndBirths();
    if(world_.minute%FamilyProgressionDayMinutes==FamilyProgressionDecisionMinuteOfDay){
        evaluateDailyFamilyTransitions();
    }
}

void Simulation::step(){
    advanceHouseholdMigration();
    advanceDependentCare();
    bool hasDependentRest=false;
    for(auto& c:world_.characters){
        Runtime& r=runtime_[c.id];
        maintainProductionPlan(c,r);
        if(!c.alive){
            r.dependentRest.clear();
            r.dependentEscort.clear();
            clearRuntimeActivity(r,CompletionReceiptReason::Death);
            continue;
        }

        // A resident already at their sleep action can still wake or leave
        // this minute. Hold only that sample's visual evidence until native
        // recovery has (or has not) actually run. Preserve the original sample
        // position and other channels, including across early wake/escape exits.
        struct DeferredSleepVision {
            Character& actor;
            GridPos position;
            int minute;
            bool recovered=false;
            std::vector<PerceptionFact> vision{};
            std::function<void()> predatorSighting{};
            ~DeferredSleepVision() noexcept(false){
                if(!recovered){
                    if(predatorSighting) predatorSighting();
                    if(!vision.empty())
                        rememberResidentPerceptions(actor,position,minute,vision);
                }
            }
        } deferredVision{c,r.pos,world_.minute};

        std::vector<PerceptionFact> currentPerceptions;
        if(!requiresDirectCare(c.lifeStage) &&world_.minute%15==0){
            std::vector<ResidentSensoryPosition> people;
            people.reserve(world_.characters.size());
            for(const auto& other:world_.characters){
                GridPos actual{};
                if(other.alive &&runtimePosition(other.id,actual))
                    people.push_back({other.id,actual});
            }
            auto facts=perceiveResidentEnvironment(world_,c.id,r.pos,people);
            if(r.goal==Goal::Sleep && r.actionIndex<r.plan.size()
               && (r.plan[r.actionIndex].type==ActionType::Use
                   || (r.plan[r.actionIndex].type==ActionType::EmergencyUse
                       && (!r.navigationHasTarget || r.navigationArrived)))){
                auto keep=facts.begin();
                for(auto it=facts.begin();it!=facts.end();++it){
                    if(it->channel==PerceptionChannel::Vision)
                        deferredVision.vision.push_back(*it);
                    else *keep++=*it;
                }
                facts.erase(keep,facts.end());
            }
            rememberResidentPerceptions(c,r.pos,world_.minute,facts);
            currentPerceptions=std::move(facts);
        }
        // Every 12 in-world hours the ONE resident mind may retain a
        // bounded INFERRED local resource hint from its physical position.
        // Proximity is not line-of-sight or future resource certainty.
        // Do not scan for hidden resources every simulation minute.
        if(!requiresDirectCare(c.lifeStage)
           &&world_.minute%ResidentSensedResourceMemoryCadenceMinutes==0){
            const auto nearby=observeLocalResourceProximity(
                world_,c.id,r.pos,6,4);
            rememberResidentSensedLocalResources(c,nearby);
        }
        // Retain observations while actually travelling and at ordinary
        // decision cadence. Range and fact limits remain the existing 6/4
        // sensor; frequent observation grants no distant resource knowledge.
        if(!requiresDirectCare(c.lifeStage) &&world_.minute%15==0)
            rememberResidentKnownLocalResources(world_,c,r.pos);
        syncDependentEscort(c.id,r);
        c.needs.decay(ruleset_.needs,c.metabolism,c.sleepTendency);
        c.needs.apply(healthNeedsPressurePerMinute(c.health));
        advanceEmotionOneMinute(c);
        // Contact injuries use the SAME authoritative wildlife coordinates
        // as avoidance. A hungry adjacent predator can strike once on a
        // Core hour boundary before anyone retreats. The health subsystem
        // owns severity, mobility cost, daily healing and accident mortality.
        if(applyResidentPredatorContactInjury(world_,c,r.pos)){
            emit(c.name+" 야생 포식자와 실제 근접 접촉 중 공격을 받아 부상");
        }
        if(requiresDirectCare(c.lifeStage)){
            hasDependentRest|=r.dependentRest.active();
            clearRuntimeActivity(r);
            continue;
        }
        r.dependentRest.clear();

        // A school-age dependent can act independently, but not while a
        // living caregiver owns their physical escort. The carrier advances
        // the pair's coordinates (including escape and return); a second
        // navigation in this same minute would break that custody and make
        // the checkpoint invalid. Leave the dependent's own work untouched
        // so it can resume when the escort releases them.
        if(isDependentStage(c.lifeStage)
           &&std::any_of(runtime_.begin(),runtime_.end(),[&](const auto& entry){
               if(entry.second.dependentEscort.child!=c.id)return false;
               const auto* holder=findFamilyCharacter(world_,entry.first);
               return holder && holder->alive;
           })){
            setEscortedDependentPosition(r,r.pos);
            continue;
        }

        // Real encounters interrupt ordinary goals before the resident can
        // casually eat, sleep, gather, or socialize next to a wild tiger.
        // This is physical navigation, not an invented attack or animation.
        const auto predator=observeResidentPredatorThreat(world_,r.pos);
        if(predator.detected){
            const auto rememberSighting=[this,&c,predator](){
                const bool newSighting=!recentResidentPredatorSighting(
                    c,world_.minute,predator.animalId);
                rememberResidentPredatorSighting(c,world_.minute,predator);
                if(newSighting){
                    emit(c.name+(predator.species==WildlifeSpecies::Tiger
                        ? " 야생 호랑이의 접근을 직접 목격하고 대피를 시도함"
                        : " 야생 늑대의 접근을 직접 목격하고 대피를 시도함"));
                }
            };
            GridPos escapeStep{};
            const bool escaping=chooseResidentPredatorEscapeStep(world_,r.pos,escapeStep);
            const bool sleepMayContinue=r.goal==Goal::Sleep && r.actionIndex<r.plan.size()
                && (r.plan[r.actionIndex].type==ActionType::Use
                    || (r.plan[r.actionIndex].type==ActionType::EmergencyUse
                        && (!r.navigationHasTarget || r.navigationArrived)));
            // The same actual sleep decision that suppresses firsthand
            // visual perceptions also governs this direct sighting. Threat
            // detection and a feasible escape still run immediately.
            // Preserve the original order when the existing urgent-need
            // rule already requires this sleep action to end this minute.
            if(!escaping && sleepMayContinue && !sleepInterruptedByUrgentNeed(c))
                deferredVision.predatorSighting=rememberSighting;
            else rememberSighting();
            if(escaping){
                endGatherProspect(c,r,"prospect-predator");
                if(r.pendingContext.active() ||!r.plan.empty()
                   ||r.socialActive){
                    // A real threat supersedes lower-priority tasks; do not
                    // count this voluntary interruption as a failed action.
                    cancelRuntimeActivityForCriticalReplan(
                        c,r,CompletionReceiptReason::PredatorEscape);
                }
                clearNavigation(r);
                // Honours terrain obstacles, climate and health movement
                // speed. The new position changes ONLY after a valid step.
                advanceNavigation(c.id,r,escapeStep,0);
                continue;
            }
        }

        if(r.gatherProspect.active()&&advanceGatherProspect(c,r))continue;
        const bool criticalPreempted=
            preemptForCriticalSurvival(c,r);
        if(criticalPreempted){
            beginPlan(c,r);
        }

        const double journeyUrgentNeed=std::max({
            c.needs.hunger,
            c.needs.thirst,
            c.needs.sleep,
            c.needs.bladder,
            c.needs.hygiene
        });
        // A promise must expire on its ORIGINAL deadline even if the
        // resident remains hungry, ill or otherwise unable to resume. Do
        // not retain an expired state forever in a long-lived save.
        if(r.suspendedGather.active()){
            const auto& goal=r.suspendedGather.goal;
            const int held=c.civilization.inventory.count(
                ItemKind::RawMaterial,goal.material);
            if(world_.minute>=goal.expiresMinute
               ||goal.attempt>=ResidentGatherGoalMaxAttempts
               ||held>=goal.targetQuantity)
                resumeSuspendedGatherGoal(c,r);
        }
        if(!criticalPreempted &&r.dependentEscort.active()
           &&!r.pendingContext.active() &&r.plan.empty()
           &&journeyUrgentNeed<ruleset_.utilityAI.urgentThreshold){
            resumeDependentEscort(c,r);
        }
        const bool tradeJourneyReadyToResume=
            !criticalPreempted
            && r.tradeJourney.active
            && !r.pendingContext.active()
            && r.plan.empty()
            && journeyUrgentNeed<ruleset_.utilityAI.urgentThreshold;
        if(tradeJourneyReadyToResume){
            resumeTradeJourney(c,r);
        }

        // Continue a genuine pre-survival Gather only after the resident has
        // completed all urgent Needs. This is before normal idle planning, but
        // never overrides an active escort, trade leg or survival plan.
        if(!criticalPreempted &&!r.pendingContext.active() &&r.plan.empty()
           &&!r.dependentEscort.active() &&!r.tradeJourney.active
           &&r.suspendedGather.active() &&world_.minute%5==0
           &&journeyUrgentNeed<ruleset_.utilityAI.urgentThreshold){
            resumeSuspendedGatherGoal(c,r);
        }

        if(r.pendingContext.active()){
            if(!world_.externalPhysicalExecution){
                if(reassessGatherGoal(c,r)) continue;
                advancePendingContext(c,r);
                if(r.pendingContext.active() && r.navigationRouteFailed){
                    if(r.pendingContext.kind==ContextActionKind::Trade
                       && r.tradeJourney.active){
                        if(r.tradeJourney.returning){
                            emit(c.name+" trade return route failed; retrying from current position");
                            r.pendingContext.clear();
                            clearNavigation(r);
                            r.tradeJourney.legStartedMinute=world_.minute;
                        }else{
                            transitionTradeJourneyToReturn(
                                c,r,"outbound trade route failed");
                        }
                    }else{
                        // Only a TRUE failed Core navigation attempt may
                        // produce this resident's firsthand route memory.
                        // Keep it separate from Gather extraction receipts.
                        const PendingContextAction failedAction=r.pendingContext;
                        ResourceNodeId failedSource=0;
                        std::uint64_t failedToken=0;
                        if(r.pendingContext.kind==ContextActionKind::Civilization
                           &&r.pendingContext.civilization.intent
                               ==CivilizationIntent::Gather){
                            const auto gather=r.pendingContext.civilization;
                            failedSource=gather.resourceNode;
                            failedToken=r.pendingContext.token;
                            rememberResidentGatherRouteFailure(
                                c,civilizationActionExperienceKey(gather),
                                failedSource,failedToken,world_.minute);
                            const auto* node=findCivilizationResourceNodeSpatial(
                                world_,failedSource);
                            reportGatherGoalResult(c,failedAction,
                                c.civilization.inventory.count(ItemKind::RawMaterial,gather.material),
                                node ? node->quantity : 0,"route-failed");
                        }
                        finishCognitiveStep(c.id,r.pendingContext.token,CognitiveStepResult::RouteFailed,"route-failed");
                        emit(c.name+" context action route failed");
                        r.pendingContext.clear();
                        clearNavigation(r);

                        // A physically safe, SAME-material local alternative
                        // may continue the already authorized Gather now.
                        // Waiting for a future 15-minute optional cognition
                        // tick used to strand real route failures. This calls
                        // the exact same Core token issuer, routing and
                        // extraction boundary as an ordinary chosen Gather.
                        // If no valid alternative exists, retain the existing
                        // failed-action backoff and normal future planning.
                        if(recoverGatherGoal(c,r,failedAction,true)) continue;
                        r.penaltyUntilMinute=std::max(
                            r.penaltyUntilMinute,
                            world_.minute+5);
                    }
                }
                continue;
            }

            if(contextActionExpired(r.pendingContext,world_.minute)){
                if(r.pendingContext.kind==ContextActionKind::Trade
                   && r.tradeJourney.active){
                    if(r.tradeJourney.returning){
                        emit(c.name+" trade return timed out; retrying");
                        r.pendingContext.clear();
                        clearNavigation(r);
                        r.tradeJourney.legStartedMinute=world_.minute;
                    }else{
                        transitionTradeJourneyToReturn(
                            c,r,"outbound trade leg timed out");
                    }
                }else{
                    if(expiredWorkHasIndependentRoute(r,c,world_.minute)
                       ||expiredComfortHasIndependentRoute(r,world_.minute,runtime_)
                       ||(r.pendingContext.kind==ContextActionKind::Parenting
                          &&r.pendingContext.parentingAction==ParentingAction::Feed)){
                        completeContextAction(c,r,r.pendingContext.token,r.pos);
                        emit(c.name+" context action timed out");
                    }else if(r.pendingContext.kind==ContextActionKind::KnowledgeTeaching
                       &&r.pendingContext.knowledgeTeachingTechnique!=TechniqueId::None){
                        completeContextAction(c,r,r.pendingContext.token,r.pos);
                        emit(c.name+" context action timed out");
                    }else if(r.pendingContext.kind==ContextActionKind::Civilization
                             &&(r.pendingContext.civilization.intent==CivilizationIntent::Hunt
                                ||r.pendingContext.civilization.intent==CivilizationIntent::Retrieve)){
                        completeContextAction(c,r,r.pendingContext.token,r.pos);
                        emit(c.name+" context action timed out");
                    }else{
                        finishCognitiveStep(c.id,r.pendingContext.token,CognitiveStepResult::Expired,"action-expired");
                        emit(c.name+" context action timed out");
                        const bool linkedGather=r.pendingContext.kind==ContextActionKind::Civilization
                            &&r.pendingContext.civilization.intent==CivilizationIntent::Gather
                            &&r.pendingContext.gatherGoal.active();
                        if(r.pendingContext.gatherGoal.active())
                            completeContextAction(c,r,r.pendingContext.token,r.pos);
                        if(!linkedGather){
                            r.pendingContext.clear();
                            clearNavigation(r);
                        }
                    }
                    r.penaltyUntilMinute=std::max(
                        r.penaltyUntilMinute,
                        world_.minute+5);
                }
            }else if(r.pendingContext.kind==ContextActionKind::Civilization
                     &&r.pendingContext.civilization.intent==CivilizationIntent::Hunt){
                // The delegated physical executor moves the hunter, so Core
                // refreshes the SAME individual's target and retires an
                // unavailable hunt here exactly like the native tick. A stale
                // issued point can neither keep the executor at old prey nor
                // block a real approach to the animal's current position.
                const auto* animal=findSubsistenceAnimal(
                    world_,r.pendingContext.civilization.resourceNode);
                if(!animal ||!residentCanHuntSpecies(c,animal->species)
                   ||!subsistenceHuntSafe(world_,animal->position)
                   ||!coreGroundTraversable(world_,animal->position)){
                    r.pendingContext.clear();
                    clearNavigation(r);
                }else if(!sameGridPos(
                       r.pendingContext.targetPos,animal->position)){
                    r.pendingContext.targetPos=animal->position;
                    clearNavigation(r);
                }
            }
            continue;
        }
        if(r.plan.empty()
           && !r.pendingContext.active()
           && (!r.tradeJourney.active
               || journeyUrgentNeed>=ruleset_.utilityAI.urgentThreshold)
           && world_.minute%5==0){
            beginPlan(c,r);
            if(r.goal==Goal::Drink && r.navigationHasTarget
               && !r.navigationArrived && r.navigationRoute.empty()
               && r.plan.size()==1
               && r.plan.front().type==ActionType::EmergencyUse
               && portableWaterCount(c.civilization.inventory)<=0){
                preferFirsthandSaferNaturalDrinkRoute(
                    world_,c,r.pos,r.navigationTarget,currentPerceptions,
                    r.navigationRoute);
            }
        }
        if(!r.plan.empty()){
            bool appliedSleepRecovery=false;
            advanceAction(c,r,appliedSleepRecovery);
            deferredVision.recovered=appliedSleepRecovery
                && sameGridPos(deferredVision.position,r.pos);
        }
    }
    // Actual care may resolve after its child in resident order.
    if(hasDependentRest){
        for(auto& child:world_.characters)
            advanceDependentRest(child,runtime_.at(child.id));
    }
    ++world_.minute;
    advanceNaturalEcology(world_);

    // Environmental pressure follows each resident's authoritative Core runtime
    // position. Do not apply one start-region climate to residents who have
    // moved into a different chunk.
    for(auto& character:world_.characters){
        if(!character.alive) continue;
        const auto runtimeIt=runtime_.find(character.id);
        const GridPos position=runtimeIt!=runtime_.end()
            ? runtimeIt->second.pos
            : world_.initialStartRegionCenterGrid();
        applyResidentEnvironmentalNeedPressure(world_,character,position);
    }

    advanceSettlementFacilityWearOneMinute(world_);
    const SettlementPopulation settlementPopulationAfterMovement=
        settlementPopulation();
    advanceAbandonedSettlementDecayOneHour(
        world_,settlementPopulationAfterMovement);
    advancePrimitiveFireOneMinute(world_);
    world_.environmentalResidues.advanceToMinute(world_.minute);
    if(world_.minute%60==0){
        const auto humans=livingResidentPositions();
        // Only a positionless browsable node triggers the legacy search.
        // One transient lookup serves all populations at this boundary.
        GeneratedResourceCompatibilityPositions positions;
        const WildlifePlantPosition compatibilityPosition=[this,&positions](const ResourceNode& node){
            if(positions.empty()) findGeneratedResourceCompatibilityPositions(world_,positions,
                [](const ResourceNode& candidate){
                    return candidate.material==MaterialKind::PlantFood
                        || candidate.material==MaterialKind::Fiber
                        || candidate.material==MaterialKind::Wood;
                });
            return generatedResourceCompatibilityPosition(node,positions);
        };
        if(world_.minute%(24*60)!=0){
            for(auto& population:world_.wildlifePopulations)
                stepWildlifeHour(population,world_.minute/60,humans,&world_.resourceNodes,
                    &compatibilityPosition);
        }else{
            for(auto& population:world_.wildlifePopulations)
                stepWildlifeDay(population,world_.minute/(24*60),humans,&world_.resourceNodes,
                    &compatibilityPosition);
        }
    }
    if(world_.minute%(24*60)==0){
        regenerateCivilizationEnvironment(world_);
        advanceCultivationOneDay(world_);
        advanceFoodSpoilageOneDay(world_);
    }
    advanceCivilizationKnowledgeTeaching();
    advanceSocietyExchange();
    advanceSocietyInstitutions();
    advanceSocietyRecordkeeping();
    advanceAutonomousFamilyProgression();
    reconcileCognitiveSteps();
}
void Simulation::runMinutes(int minutes){ for(int i=0;i<minutes;++i) step(); }
}



