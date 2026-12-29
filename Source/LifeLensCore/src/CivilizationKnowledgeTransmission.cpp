#include "lifelens/Simulation.h"
#include "lifelens/CoreNavigation.h"
#include "lifelens/SocietyEconomy.h"
#include "lifelens/ResidentCognitiveTeachingPreference.h"
#include "lifelens/ResidentMind.h"

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <iomanip>
#include <sstream>
#include <unordered_map>
#include <unordered_set>

namespace lifelens {
namespace {
constexpr int CivilizationKnowledgeWitnessRadiusTiles=2;
// Teaching is a slow social/learning opportunity, not a full-time occupation.
// Long-range knowledge diffusion should happen when trade/migration brings
// residents together, rather than launching a two-day teaching expedition.
constexpr int KnowledgeTeachingMaxTravelDistanceGrid=
    SettlementServiceRadiusGrid*2;
}

void Simulation::processCivilizationKnowledgeEvent(
    Character& actor,
    CivilizationEvent& event)
{
    if((event.type!=CivilizationEventType::Discovered &&
        event.type!=CivilizationEventType::Rediscovered &&
        event.type!=CivilizationEventType::Crafted) ||
       event.technique==TechniqueId::None || actor.id==0) return;

    event.type=classifyCivilizationDiscoveryEvent(
        socialKnowledge_,world_,actor.id,event.technique,event.type);

    const KnowledgeReceipt* origin=registerTechniqueOrigin(
        socialKnowledge_,actor,event.technique,world_.minute,event.type,world_.seed);
    if(origin==nullptr) return;

    const SocialFact* fact=socialKnowledge_.findFact(origin->factId);
    if(fact==nullptr) return;

    const auto actorRuntime=runtime_.find(actor.id);
    if(actorRuntime==runtime_.end()) return;
    const GridPos demonstrationPos=actorRuntime->second.pos;

    for(auto& observer:world_.characters){
        if(!observer.alive || observer.id==actor.id) continue;

        const auto observerRuntime=runtime_.find(observer.id);
        if(observerRuntime==runtime_.end()
           || !contextActionNearTarget(
                observerRuntime->second.pos,
                demonstrationPos,
                CivilizationKnowledgeWitnessRadiusTiles)
           || !residentHasLineOfSight(
                world_,observerRuntime->second.pos,demonstrationPos)){
            continue;
        }

        // This receipt is visual, not a report or sound. An already-started
        // stationary sleep action cannot witness the maker. Waiting for sleep,
        // walking to bedding and a wake already settled in this tick can.
        const auto& r=observerRuntime->second;
        if(r.dependentRest.active() &&requiresDirectCare(observer.lifeStage)) continue;
        if(r.goal==Goal::Sleep && r.announced && !r.pendingContext.active()
           && !r.socialActive && r.actionIndex<r.plan.size()){
            const auto type=r.plan[r.actionIndex].type;
            if(type==ActionType::Use || (type==ActionType::EmergencyUse
                    && (!r.navigationHasTarget || r.navigationArrived))) continue;
        }

        const Relationship* relation=relationships_.find(observer.id,actor.id);
        const double familiarity=relation ? relation->familiarity : 0.0;
        const double trust=relation ? relation->trust : 0.0;
        const double witnessChance=std::max(0.0,std::min(0.90,
            0.16
            +0.22*observer.personality.curiosity
            +0.12*observer.personality.sociability
            +0.12*familiarity
            +0.06*trust
            +((event.type==CivilizationEventType::Discovered
               || event.type==CivilizationEventType::Rediscovered)
                ? 0.10 : 0.04)));
        const double witnessRoll=deterministicKnowledgeUnit(
            world_.seed+7919ULL,
            fact->id,actor.id,observer.id,
            static_cast<std::uint64_t>(std::max(0,world_.minute/15)));
        if(witnessRoll>=witnessChance) continue;

        const KnowledgeLevel before=observer.civilization.knowledge.level(event.technique);
        const TechniqueTransmissionOutcome outcome=applyTechniqueWitness(
            socialKnowledge_,*fact,actor,observer,world_.seed,world_.minute);
        if(!outcome.receiptAccepted) continue;

        std::ostringstream s;
        s<<observer.name<<" witnessed "<<actor.name<<" demonstrate "
         <<techniqueName(event.technique);
        if(static_cast<int>(outcome.after)>static_cast<int>(before)){
            s<<" -> knowledge "<<static_cast<int>(before)
             <<"->"<<static_cast<int>(outcome.after);
        }
        emit(s.str());
    }
}

void Simulation::advanceCivilizationKnowledgeTeaching()
{
    if(world_.minute<=0 || world_.minute%15!=0)return;
    const bool schoolWindow=world_.minute%KnowledgeTeachingDecisionIntervalMinutes==0;

    // Custody survives interruption of the current physical action. An
    // empty plan/command does not free the caregiver for optional teaching.
    const auto teacherSlotAvailable=[](const Runtime& runtime){
        return !runtime.dependentEscort.active()
            && !runtime.pendingContext.active()
            && !runtime.gatherProspect.active()
            && runtime.plan.empty();
    };

    // Local encounters use an actual worn-in object and an existing
    // teaching slot. Never let two teachers book the same listener.
    std::unordered_set<CharacterId> listening;
    for(const auto& entry:runtime_){
        const auto& action=entry.second.pendingContext;
        if(action.kind==ContextActionKind::KnowledgeTeaching)
            listening.insert(action.knowledgeTeachingTarget);
    }
    for(auto& teacher:world_.characters){
        if(teacher.civilization.inventory.artifacts.empty() || listening.count(teacher.id))continue;
        auto tr=runtime_.find(teacher.id);
        if(tr==runtime_.end() || !teacherSlotAvailable(tr->second)
           || tr->second.tradeJourney.active || !artifactSafeToWork(teacher))continue;
        CharacterId recipient=0;
        std::uint64_t object=0;
        double bestRank=-1;
        for(const auto& a:teacher.civilization.inventory.artifacts){
            if(a.uses<1 || a.durability<=0.02)continue;
            const auto id=artifactDesignId(a.design);
            const auto* mastery=teacher.civilization.invention.find(id);
            const bool practiced=mastery && mastery->reproducible() && a.uses>=2;
            if(!schoolWindow && !practiced)continue;
            for(auto& learner:world_.characters){
                auto lr=runtime_.find(learner.id);
                if(teacher.id==learner.id ||lr==runtime_.end() || !artifactSafeToLearn(learner)
                   || !teacherSlotAvailable(lr->second) || lr->second.tradeJourney.active
                   || listening.count(learner.id))continue;
                const int distance=manhattan(tr->second.pos,lr->second.pos);
                if(distance>(practiced?6:2))continue;
                const auto* known=learner.civilization.invention.find(id);
                if(known && (known->reproducible() || world_.minute<known->learnedMinute+60))continue;
                if(!known && learner.civilization.invention.techniques.size()>=64)continue;
                const auto trust=learnerTrustInTeacher(relationships_,learner.id,teacher.id);
                const bool willing=trust>=.35 && learner.personality.openness>=.2;
                if(!willing && (!schoolWindow || distance>2))continue;
                const bool child=genealogy_.relationBetween(teacher.id,learner.id)==KinshipType::Parent;
                const double rank=(willing?8:0)+(known && known->demonstrations==1?4:0)
                    +(child?2:0)+trust-.08*distance;
                if(rank<=bestRank)continue;
                if(distance>1){
                    std::vector<GridPos> route;
                    if(!buildCoreGroundRoute(world_,tr->second.pos,lr->second.pos,1,route))continue;
                }
                bestRank=rank;recipient=learner.id;object=a.id;
            }
        }
        if(!recipient)continue;
        PendingContextAction pending;
        pending.token=issueContextActionToken();pending.kind=ContextActionKind::KnowledgeTeaching;
        pending.issuedMinute=world_.minute;pending.knowledgeTeachingTarget=recipient;
        pending.civilization.experiment=ExperimentKind::ComposeMaterials;
        pending.civilization.resourceNode=object;
        pending.civilization.quantity=0;
        pending.hasSpatialTarget=true;pending.targetPos=runtime_.at(recipient).pos;
        tr->second.pendingContext=pending;clearNavigation(tr->second);
        listening.insert(recipient);
    }
    if(!schoolWindow)return;

    struct Candidate {
        CharacterId teacher=0;
        CharacterId learner=0;
        TechniqueId technique=TechniqueId::None;
        double score=0.0;
        double rank=0.0;
    } best;

    const SettlementPopulation population=settlementPopulation();
    const SettlementNetworkObservation settlementNetwork=
        lifelens::observeSettlementNetwork(
            world_,&population);
    const SettlementKnowledgeNetworkObservation knowledgeNetwork=
        lifelens::observeSettlementKnowledgeNetwork(
            world_,population);

    std::vector<GridPos> teachingRoute;
    for(const Character& teacher:world_.characters){
        if(listening.count(teacher.id) || !societyCanTeachTechnique(teacher)) continue;
        const auto teacherRuntime=runtime_.find(teacher.id);
        if(teacherRuntime==runtime_.end()
           || !teacherSlotAvailable(teacherRuntime->second)){
            continue;
        }

        // Contact is checked only for a contender that could win. One route
        // result per pair is enough even if the teacher knows many techniques.
        std::unordered_map<CharacterId,bool> teachingReachability;
        for(const TechniqueKnowledge& record:teacher.civilization.knowledge.all()){
            if(static_cast<int>(record.level)<static_cast<int>(KnowledgeLevel::Reproducible)) continue;
            for(const Character& learner:world_.characters){
                if(listening.count(learner.id) || !societyCanLearnTechnique(learner)
                   || learner.id==teacher.id) continue;
                const auto learnerRuntime=runtime_.find(learner.id);
                if(learnerRuntime==runtime_.end()
                   || learnerRuntime->second.dependentEscort.active()
                   || learnerRuntime->second.pendingContext.active()
                   || learnerRuntime->second.gatherProspect.active()
                   || !learnerRuntime->second.plan.empty()){
                    continue;
                }

                const int teachingDistance=manhattan(
                    teacherRuntime->second.pos,
                    learnerRuntime->second.pos);
                if(teachingDistance>KnowledgeTeachingMaxTravelDistanceGrid){
                    continue;
                }

                const SettlementTeachingConnection teachingConnection=
                    observeSettlementTeachingConnection(
                        settlementNetwork,
                        population,
                        socialKnowledge_,
                        teacher.id,
                        learner.id);
                if(!teachingConnection.allowed) continue;

                const KnowledgeLevel learnerLevel=
                    learner.civilization.knowledge.level(record.technique);
                if(static_cast<int>(learnerLevel)
                   >=static_cast<int>(KnowledgeLevel::Reproducible)){
                    continue;
                }
                if(!techniqueTeachingCanAdvance(
                    teacher,learner,record.technique)){
                    continue;
                }
                if(bestTechniqueFactForTeaching(
                    socialKnowledge_,teacher.id,learner.id,record.technique)==nullptr) continue;

                const double trust=learnerTrustInTeacher(
                    relationships_,learner.id,teacher.id);
                const double gap=std::max(0.0,std::min(1.0,
                    static_cast<double>(
                        static_cast<int>(record.level)-static_cast<int>(learnerLevel))/6.0));
                const Household* teacherHome=households_.householdOf(teacher.id);
                const Household* learnerHome=households_.householdOf(learner.id);
                const bool sameHousehold=
                    teacherHome!=nullptr
                    && learnerHome!=nullptr
                    && teacherHome->id==learnerHome->id;
                const KinshipType kinship=
                    genealogy_.relationBetween(teacher.id,learner.id);
                const bool closeFamily=
                    kinship==KinshipType::Parent
                    || kinship==KinshipType::Child
                    || kinship==KinshipType::Sibling
                    || kinship==KinshipType::HalfSibling
                    || kinship==KinshipType::Grandparent
                    || kinship==KinshipType::Grandchild
                    || kinship==KinshipType::Spouse;
                const ResidentSocietyStatus teacherSociety=
                    observeResidentSocietyStatus(teacher);
                const double educatorBoost=
                    teacherSociety.role==SocietyRole::Educator
                        ? 0.10*teacherSociety.roleStrength01
                        : 0.0;
                const bool establishedApprenticeship=
                    hasSocietyApprenticeship(
                        socialKnowledge_,teacher.id,learner.id);
                const bool learningCircleLink=
                    residentInstitutionMember(
                        socialKnowledge_,teacher.id,
                        SocietyInstitutionKind::LearningCircle)
                    && residentInstitutionMember(
                        socialKnowledge_,learner.id,
                        SocietyInstitutionKind::LearningCircle);
                const double apprenticeshipBoost=
                    (sameHousehold ? 0.05 : 0.0)
                    +(closeFamily ? 0.04 : 0.0)
                    +(establishedApprenticeship ? 0.10 : 0.0)
                    +(learningCircleLink ? 0.05 : 0.0);
                const double regionalConnectionBoost=
                    settlementTeachingConnectionBonus(
                        teachingConnection);
                const double regionalSpecializationBoost=
                    settlementTechniqueTeachingBoost(
                        knowledgeNetwork,
                        teachingConnection.teacherSettlement,
                        record.technique);
                const double score=
                    0.08
                    +0.22*trust
                    +0.18*techniqueMasteryFactor(record.level)
                    +0.16*learner.civilization.learningSkill
                    +0.10*learner.personality.curiosity
                    +0.07*learner.personality.openness
                    +0.10*gap
                    +educatorBoost
                    +apprenticeshipBoost
                    +regionalConnectionBoost
                    +regionalSpecializationBoost;
                if(score<0.36) continue;

                // A validated resident goal may select a different learner
                // among REAL Core-approved teaching opportunities. Do not
                // increase success odds, teach without a fact, interrupt
                // survival, or create a second simultaneous action slot.
                const double rank=score+residentCognitiveTeachingPreference(
                    world_,acceptedCognitiveDecisions_,
                    teacher.id,learner.id);
                const bool better=rank>best.rank+1e-12;
                const bool tied=std::fabs(rank-best.rank)<=1e-12;
                if(better || (tied &&
                   (best.teacher==0 || teacher.id<best.teacher ||
                    (teacher.id==best.teacher && learner.id<best.learner) ||
                    (teacher.id==best.teacher && learner.id==best.learner &&
                     static_cast<int>(record.technique)<static_cast<int>(best.technique))))){
                    if(!contextActionNearTarget(
                        teacherRuntime->second.pos,learnerRuntime->second.pos,1)){
                        const auto inserted=teachingReachability.try_emplace(learner.id,false);
                        if(inserted.second){
                            inserted.first->second=buildCoreGroundRoute(
                                world_,teacherRuntime->second.pos,
                                learnerRuntime->second.pos,1,teachingRoute);
                        }
                        if(!inserted.first->second) continue;
                    }
                    best={teacher.id,learner.id,record.technique,score,rank};
                }
            }
        }
    }

    if(best.teacher==0 || best.learner==0 || best.technique==TechniqueId::None) return;

    Character* teacher=nullptr;
    Character* learner=nullptr;
    for(auto& character:world_.characters){
        if(character.id==best.teacher) teacher=&character;
        if(character.id==best.learner) learner=&character;
    }
    if(teacher==nullptr || learner==nullptr) return;

    auto teacherRuntime=runtime_.find(best.teacher);
    const auto learnerRuntime=runtime_.find(best.learner);
    if(teacherRuntime==runtime_.end() || learnerRuntime==runtime_.end()
       || !teacherSlotAvailable(teacherRuntime->second)
       || learnerRuntime->second.dependentEscort.active()
       || learnerRuntime->second.pendingContext.active()
       || learnerRuntime->second.gatherProspect.active()) return;

    PendingContextAction pending;
    pending.token=issueContextActionToken();
    pending.kind=ContextActionKind::KnowledgeTeaching;
    pending.issuedMinute=world_.minute;
    pending.knowledgeTeachingTarget=best.learner;
    pending.knowledgeTeachingTechnique=best.technique;
    pending.knowledgeTeachingScore=best.score;
    pending.hasSpatialTarget=true;
    pending.targetPos=learnerRuntime->second.pos;

    Runtime& runtime=teacherRuntime->second;
    runtime.pendingContext=pending;
    recordPreferredCognitiveStep(teacher->id,pending,CognitiveIntentKind::TeachKnowledge,learner->id);
    runtime.goal=Goal::Idle;
    runtime.plan.clear();
    runtime.actionIndex=0;
    runtime.announced=false;
    runtime.civilizationActive=false;
    runtime.socialActive=false;
    runtime.socialIntent=SocialIntent::None;
    runtime.socialTarget=0;

    clearNavigation(runtime);
}

} // namespace lifelens

