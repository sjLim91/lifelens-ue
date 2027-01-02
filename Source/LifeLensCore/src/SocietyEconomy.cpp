#include "lifelens/Simulation.h"
#include "lifelens/ResidentContextOutcomeLearning.h"
#include "lifelens/SocietyEconomy.h"
#include "lifelens/ResidentCognitivePreference.h"

#include <algorithm>
#include <cmath>
#include <iomanip>
#include <optional>
#include <set>
#include <sstream>

namespace lifelens {
namespace {

int residentExchangeParticipationCount(
    const SocialKnowledgeBook& book,
    CharacterId resident)
{
    int count=0;
    for(const SocialFact& fact:book.facts()){
        if(isSocietyExchangeFact(fact)
           && book.hasReceipt(resident,fact.id)){
            ++count;
        }
    }
    return count;
}

bool residentHasSocietyAssociation(
    const SocialKnowledgeBook& book,
    CharacterId resident,
    const std::string& prefix)
{
    for(const SocialFact& fact:book.facts()){
        if(fact.proposition.rfind(prefix,0)==0
           && book.hasReceipt(resident,fact.id)){
            return true;
        }
    }
    return false;
}

bool institutionIsActive(
    const SocietyWorldObservation& observation,
    SocietyInstitutionKind kind)
{
    for(const SocietyInstitutionStatus& institution:observation.institutions){
        if(institution.kind==kind) return institution.active;
    }
    return false;
}

bool residentQualifiesForInstitution(
    const Character& resident,
    const SocialKnowledgeBook& book,
    SocietyInstitutionKind kind)
{
    const ResidentSocietyStatus society=
        observeResidentSocietyStatus(resident);
    switch(kind){
        case SocietyInstitutionKind::LearningCircle:
            return society.role==SocietyRole::Educator
                || society.practicedTechnologyCount>0
                || residentHasSocietyAssociation(
                    book,resident.id,"apprenticeship:");
        case SocietyInstitutionKind::ProductionNetwork:
            return residentEligibleForProductionNetwork(resident,society.role);
        case SocietyInstitutionKind::StorageCommons:
            return society.role==SocietyRole::Storekeeper
                || resident.civilization.knowledge.knowsAtLeast(
                    TechniqueId::PrimitiveStorage,
                    KnowledgeLevel::Reproducible);
        case SocietyInstitutionKind::CareNetwork:
            return society.role==SocietyRole::Caregiver
                || resident.health.careKnowledge01>=0.35;
        case SocietyInstitutionKind::ExchangeNetwork:
            return residentExchangeParticipationCount(
                    book,resident.id)>=2
                || residentHasSocietyAssociation(
                    book,resident.id,"trade-partnership:");
        case SocietyInstitutionKind::InquiryCircle:
            return society.practicedTechnologyCount>0
                && (society.role==SocietyRole::Educator
                    || society.role==SocietyRole::Craftsperson
                    || society.role==SocietyRole::Metallurgist);
    }
    return false;
}

} // namespace

void Simulation::advanceSocietyExchange()
{
    if(world_.minute<=0 || world_.minute%60!=0) return;

    constexpr double ExchangeThreshold=0.66;
    // The winning local plan already carries its partnership and institution
    // adjustments. Selection and immediate settlement use the same score.
    const auto commitExchange=
        [&](Character& first,
            Character& second,
            const SocietyExchangePlan& exchange,
            const char* prefix,bool cognitionRanked=false)->bool
        {
            if(!exchange.valid()) return false;
            const double firstPreference=cognitionRanked ? residentCognitiveIntentPreference(world_,acceptedCognitiveDecisions_,first.id,CognitiveIntentKind::TradeWithResident,second.id):0;
            const double secondPreference=cognitionRanked ? residentCognitiveIntentPreference(world_,acceptedCognitiveDecisions_,second.id,CognitiveIntentKind::TradeWithResident,first.id):0;
            auto firstLearning=observeCognitiveLearning(first,0,actionExperienceProposition("CoreContext:Trade"));
            auto secondLearning=observeCognitiveLearning(second,0,actionExperienceProposition("CoreContext:Trade"));
            if(exchange.score<ExchangeThreshold
               || !executeMutualExchange(first,second,exchange)){
                return false;
            }

            const SocialFact* completedExchange=registerSocietyExchangeFact(
                socialKnowledge_,first,second,exchange,
                world_.minute,world_.seed);
            // This is a separate executed local barter lane, not a pending
            // context token. Both participants physically exchanged goods.
            // Learn only when the durable Core exchange fact is registered.
            if(completedExchange!=nullptr){
                rememberVerifiedLocalExchangeExperience(
                    first,second.id,world_.minute,completedExchange->id);
                rememberVerifiedLocalExchangeExperience(
                    second,first.id,world_.minute,completedExchange->id);
                completeCognitiveLearning(firstLearning,first,world_.minute);
                completeCognitiveLearning(secondLearning,second,world_.minute);
                const double usedPreference=std::max(firstPreference,secondPreference);
                if(firstPreference>0 &&firstPreference==usedPreference)recordCognitiveExchange(first.id,second.id,completedExchange->id,firstLearning);
                if(secondPreference>0 &&secondPreference==usedPreference)recordCognitiveExchange(second.id,first.id,completedExchange->id,secondLearning);
            }
            const bool hadPartnership=
                hasSocietyTradePartnership(
                    socialKnowledge_,first.id,second.id);
            const SocialFact* partnership=
                registerSocietyTradePartnershipIfQualified(
                    socialKnowledge_,first,second,
                    world_.minute,world_.seed);

            relationships_.getOrCreate(first.id,second.id).apply(
                relationshipDeltaFor(
                    RelationshipEvent::SharedPositiveExperience,0.35));
            relationships_.getOrCreate(second.id,first.id).apply(
                relationshipDeltaFor(
                    RelationshipEvent::SharedPositiveExperience,0.35));

            std::ostringstream log;
            log<<prefix<<first.name<<" exchanged "
               <<materialName(exchange.firstGives)
               <<" with "<<second.name<<" for "
               <<materialName(exchange.secondGives);
            if(partnership!=nullptr && !hadPartnership){
                log<<" -> trade partnership";
            }
            emit(log.str());
            return true;
        };

    // Keep C5's immediate exchange path for residents who are already
    // physically together. C6-C adds travel only when no useful local exchange
    // was completed; it never turns inventories into remote RPC endpoints.
    SocietyExchangePlan bestLocal;
    double bestLocalRank=-1.0;
    for(std::size_t i=0;i<world_.characters.size();++i){
        Character& first=world_.characters[i];
        if(!first.alive || requiresDirectCare(first.lifeStage)) continue;
        const auto firstRuntime=runtime_.find(first.id);
        if(firstRuntime==runtime_.end()
           || firstRuntime->second.pendingContext.active()
           || firstRuntime->second.tradeJourney.active
           || firstRuntime->second.socialActive) continue;

        for(std::size_t j=i+1;j<world_.characters.size();++j){
            Character& second=world_.characters[j];
            if(!second.alive || requiresDirectCare(second.lifeStage)) continue;
            const auto secondRuntime=runtime_.find(second.id);
            if(secondRuntime==runtime_.end()
               || secondRuntime->second.pendingContext.active()
               || secondRuntime->second.tradeJourney.active
               || secondRuntime->second.socialActive) continue;

            const int distance=manhattan(
                firstRuntime->second.pos,
                secondRuntime->second.pos);
            if(distance>1) continue;

            SocietyExchangePlan candidate=
                bestMutualExchangePlan(first,second,relationships_);
            if(candidate.valid()){
                if(hasSocietyTradePartnership(
                    socialKnowledge_,first.id,second.id)){
                    candidate.score=societyClamp01(candidate.score+0.08);
                }
                if(residentInstitutionMember(
                       socialKnowledge_,first.id,
                       SocietyInstitutionKind::ExchangeNetwork)
                   && residentInstitutionMember(
                       socialKnowledge_,second.id,
                       SocietyInstitutionKind::ExchangeNetwork)){
                    candidate.score=societyClamp01(candidate.score+0.05);
                }
            }
            // Preserve ordinary ordering exactly without a current preference.
            // Only independently viable barter receives a cognition bonus.
            const double preference=candidate.valid() &&candidate.score>=ExchangeThreshold
                ? residentCognitiveTradePreference(
                    world_,acceptedCognitiveDecisions_,first.id,second.id)
                : 0.0;
            const double rank=candidate.score+preference;
            if(rank>bestLocalRank+1e-12){
                bestLocalRank=rank;
                bestLocal=candidate;
            }
        }
    }

    if(bestLocal.valid()){
        Character* first=nullptr;
        Character* second=nullptr;
        for(auto& resident:world_.characters){
            if(resident.id==bestLocal.first) first=&resident;
            if(resident.id==bestLocal.second) second=&resident;
        }
        if(first!=nullptr && second!=nullptr
           && commitExchange(*first,*second,bestLocal,"",bestLocalRank>bestLocal.score+1e-12)){
            return;
        }
    }

    // Only one long-range trade journey is scheduled at a time for now. This
    // prevents a tiny founding population from all abandoning routine survival
    // simultaneously while still allowing a durable route to emerge through
    // repeated real trips.
    for(const auto& entry:runtime_){
        if(entry.second.tradeJourney.active
           || (entry.second.pendingContext.active()
               && entry.second.pendingContext.kind==ContextActionKind::Trade)){
            return;
        }
    }

    const SettlementPopulation population=settlementPopulation();
    const SettlementNetworkObservation network=
        lifelens::observeSettlementNetwork(world_,&population);
    if(network.activeSettlementCount<2) return;

    std::set<CharacterId> eligible;
    for(const Character& resident:world_.characters){
        if(!resident.alive || requiresDirectCare(resident.lifeStage)) continue;
        const auto runtimeIt=runtime_.find(resident.id);
        if(runtimeIt==runtime_.end()) continue;
        const Runtime& runtime=runtimeIt->second;
        if(runtime.pendingContext.active()
           || runtime.gatherProspect.active()
           || runtime.tradeJourney.active
           || runtime.socialActive
           || !runtime.plan.empty()){
            continue;
        }
        const double urgentNeed=std::max({
            resident.needs.hunger,
            resident.needs.thirst,
            resident.needs.sleep,
            resident.needs.bladder,
            resident.needs.hygiene
        });
        if(urgentNeed>=0.80) continue;
        eligible.insert(resident.id);
    }
    if(eligible.size()<2) return;

    std::optional<SettlementGroupRelationsObservation> groupRelations;
    std::set<std::pair<CharacterId,CharacterId>> unavailablePairs;
    std::vector<GridPos> initialRoute;
    InterSettlementTradeMission mission;
    for(;;){
        mission=bestInterSettlementTradeMission(
            world_,network,population,
            relationships_,socialKnowledge_,&eligible,
            &acceptedCognitiveDecisions_,
            unavailablePairs.empty()?nullptr:&unavailablePairs);
        if(!mission.available) return;

        if(!groupRelations){
            groupRelations=lifelens::observeSettlementGroupRelations(
                world_,relationships_,socialKnowledge_,network,population);
        }
        const SettlementGroupRelationObservation* groupRelation=
            settlementGroupRelationBetween(
                *groupRelations,
                mission.originSettlement,
                mission.destinationSettlement);
        mission.score=societyClamp01(
            mission.score
            +settlementGroupTradeUtilityAdjustment(groupRelation));
        if(mission.score<InterSettlementTradeMissionThreshold) return;

        const auto travelerPosition=population.find(mission.traveler);
        const auto partnerPosition=population.find(mission.partner);
        if(travelerPosition==population.end() || partnerPosition==population.end())
            return;
        // Only observable after proving actual contact is reachable. If the
        // preferred pair cannot reach one another, try the next economic
        // candidate without changing any score or creating a failed trip.
        // A normal successful scheduling pass still checks exactly one route.
        if(buildCoreGroundRoute(
               world_,travelerPosition->second,partnerPosition->second,1,
               initialRoute)) break;
        const auto pair=std::minmax(mission.traveler,mission.partner);
        unavailablePairs.emplace(pair.first,pair.second);
    }

    auto travelerRuntime=runtime_.find(mission.traveler);
    auto partnerRuntime=runtime_.find(mission.partner);
    if(travelerRuntime==runtime_.end()
       || partnerRuntime==runtime_.end()){
        return;
    }
    Character* traveler=nullptr;
    Character* partner=nullptr;
    for(auto& resident:world_.characters){
        if(resident.id==mission.traveler) traveler=&resident;
        if(resident.id==mission.partner) partner=&resident;
    }
    if(traveler==nullptr || partner==nullptr) return;

    Runtime& runtime=travelerRuntime->second;

    clearRuntimeActivity(runtime);

    TradeJourneyState journey;
    journey.active=true;
    journey.partner=mission.partner;
    journey.utility=mission.score;
    journey.originSettlement=mission.originSettlement;
    journey.destinationSettlement=mission.destinationSettlement;
    journey.originPos=runtime.pos;
    journey.firstGives=mission.exchange.firstGives;
    journey.secondGives=mission.exchange.secondGives;
    journey.quantityEach=mission.exchange.quantityEach;
    journey.legStartedMinute=world_.minute;
    journey.returning=false;
    journey.exchanged=false;
    runtime.tradeJourney=journey;

    if(!resumeTradeJourney(*traveler,runtime)){
        runtime.tradeJourney.clear();
        return;
    }

    const double travelerPreference=residentCognitiveIntentPreference(world_,acceptedCognitiveDecisions_,traveler->id,CognitiveIntentKind::TradeWithResident,mission.partner);
    const double partnerPreference=residentCognitiveIntentPreference(world_,acceptedCognitiveDecisions_,mission.partner,CognitiveIntentKind::TradeWithResident,traveler->id);
    if(travelerPreference>0 &&travelerPreference>=partnerPreference)
        recordPreferredCognitiveStep(traveler->id,runtime.pendingContext,CognitiveIntentKind::TradeWithResident,mission.partner);
    std::ostringstream log;
    log<<traveler->name<<" departed settlement "
       <<mission.originSettlement<<" to trade with "
       <<partner->name<<" at settlement "
       <<mission.destinationSettlement
       <<" (distance "<<mission.distanceGrid
       <<", trade "<<std::fixed<<std::setprecision(2)
       <<mission.score<<")";
    emit(log.str());
}

void Simulation::advanceSocietyRecordkeeping()
{
    if(world_.minute<=0 || world_.minute%360!=0) return;
    const SocietyWorldObservation society=
        buildSocietyWorldObservation(
            world_,socialKnowledge_,&households_);
    if(static_cast<int>(society.recordStage)
       <static_cast<int>(CollectiveRecordStage::ProtoRecordkeeping)){
        return;
    }

    struct RecordCandidate {
        Character* resident;
        MaterialKind medium;
    };
    std::vector<RecordCandidate> qualified;
    std::vector<CharacterId> eligibleRecorders;
    for(Character& resident:world_.characters){
        if(!resident.alive || !lifeStageProfile(resident.lifeStage).canWork){
            continue;
        }
        const bool organizationMember=
            residentInstitutionMember(
                socialKnowledge_,resident.id,
                SocietyInstitutionKind::LearningCircle)
            || residentInstitutionMember(
                socialKnowledge_,resident.id,
                SocietyInstitutionKind::InquiryCircle)
            || residentInstitutionMember(
                socialKnowledge_,resident.id,
                SocietyInstitutionKind::StorageCommons);
        if(!organizationMember) continue;

        MaterialKind candidateMedium=MaterialKind::Unknown;
        if(resident.civilization.inventory.count(
                ItemKind::RawMaterial,MaterialKind::Clay)
           >residentExchangeReserve(resident,MaterialKind::Clay)){
            candidateMedium=MaterialKind::Clay;
        }else if(resident.civilization.inventory.count(
                ItemKind::RawMaterial,MaterialKind::Wood)
           >residentExchangeReserve(resident,MaterialKind::Wood)){
            candidateMedium=MaterialKind::Wood;
        }
        if(candidateMedium==MaterialKind::Unknown) continue;
        qualified.push_back({&resident,candidateMedium});
        eligibleRecorders.push_back(resident.id);
    }

    // Membership and spare material establish who can write, not what
    // they know. Rank the same existing unrecorded facts only when a
    // qualifying writer actually holds their knowledge receipt.
    const SocialFact* target=bestSocietyDurableRecordCandidate(
        socialKnowledge_,eligibleRecorders);
    if(target==nullptr) return;

    Character* recorder=nullptr;
    double bestScore=-1.0;
    MaterialKind medium=MaterialKind::Unknown;
    for(const RecordCandidate& candidate:qualified){
        Character& resident=*candidate.resident;
        if(!socialKnowledge_.findReceipt(resident.id,target->id)) continue;
        const ResidentSocietyStatus status=
            observeResidentSocietyStatus(resident);
        const double roleBonus=
            status.role==SocietyRole::Educator ? 0.24
            : status.role==SocietyRole::Storekeeper ? 0.18
            : status.role==SocietyRole::Craftsperson ? 0.14
            : 0.0;
        const double score=
            roleBonus
            +0.34*resident.civilization.learningSkill
            +0.22*resident.personality.conscientiousness
            +0.20*resident.personality.orderliness;
        if(score>bestScore+1e-12
           || (std::abs(score-bestScore)<=1e-12
               && (recorder==nullptr || resident.id<recorder->id))){
            recorder=&resident;
            bestScore=score;
            medium=candidate.medium;
        }
    }
    if(recorder==nullptr || medium==MaterialKind::Unknown) return;

    if(!recorder->civilization.inventory.remove(
            ItemKind::RawMaterial,medium,1)){
        return;
    }
    recorder->civilization.inventory.add(
        {ItemKind::RecordTablet,medium,1,0.72,0.92});

    const SocialFact* record=registerSocietyDurableRecordFact(
        socialKnowledge_,*recorder,*target,medium,
        world_.minute,world_.seed);
    if(record==nullptr){
        recorder->civilization.inventory.remove(
            ItemKind::RecordTablet,medium,1);
        recorder->civilization.inventory.add(
            {ItemKind::RawMaterial,medium,1,0.5,1.0});
        return;
    }

    std::ostringstream log;
    log<<recorder->name<<" preserved social knowledge on "
       <<(medium==MaterialKind::Clay ? "clay" : "wood")
       <<" record media";
    emit(log.str());
}

void Simulation::advanceSocietyInstitutions()
{
    if(world_.minute<=0 || world_.minute%360!=0) return;

    const SocietyWorldObservation observation=
        buildSocietyWorldObservation(
            world_,socialKnowledge_,&households_);
    constexpr std::array<SocietyInstitutionKind,6> kinds={{
        SocietyInstitutionKind::LearningCircle,
        SocietyInstitutionKind::ProductionNetwork,
        SocietyInstitutionKind::StorageCommons,
        SocietyInstitutionKind::CareNetwork,
        SocietyInstitutionKind::ExchangeNetwork,
        SocietyInstitutionKind::InquiryCircle
    }};

    for(const SocietyInstitutionKind kind:kinds){
        if(!institutionIsActive(observation,kind)) continue;
        for(Character& resident:world_.characters){
            if(!resident.alive
               || !residentQualifiesForInstitution(
                    resident,socialKnowledge_,kind)) continue;
            if(residentInstitutionMember(
                socialKnowledge_,resident.id,kind)) continue;

            if(registerSocietyInstitutionMembership(
                socialKnowledge_,resident,kind,
                world_.minute,world_.seed)!=nullptr){
                std::ostringstream log;
                log<<resident.name<<" joined "
                   <<societyInstitutionKindName(kind);
                emit(log.str());
            }
        }
    }
}

} // namespace lifelens
