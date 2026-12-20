#pragma once

#include <charconv>
#include <optional>
#include <string_view>

#include "CivilizationDecision.h"
#include "CivilizationOutcomeEvidence.h"
#include "ResidentCivilizationOutcomeLearning.h"
#include "WitnessRumor.h"

namespace lifelens {
namespace resource_claim_detail {

inline constexpr int Horizon=360;
inline constexpr std::size_t WorldLimit=96;
inline constexpr std::string_view Prefix="자원 가용성 [v1] ";

inline std::string proposition(ResourceNodeId source,MaterialKind material)
{
    const char* label=nullptr;
    switch(material){
        case MaterialKind::Wood: label="목재";break;
        case MaterialKind::Stone: label="돌";break;
        case MaterialKind::Flint: label="부싯돌";break;
        case MaterialKind::Fiber: label="섬유";break;
        case MaterialKind::Clay: label="점토";break;
        default:return {};
    }
    return std::string(Prefix)+std::to_string(source)+" / "+label;
}

inline SocialFactId memoryFactId(const MemoryRecord& memory)
{
    if(memory.tags.empty()||memory.tags[0].rfind("fact:",0)!=0) return 0;
    SocialFactId id=0;
    const auto& tag=memory.tags[0];
    const auto parsed=std::from_chars(tag.data()+5,tag.data()+tag.size(),id);
    return parsed.ec==std::errc{}&&parsed.ptr==tag.data()+tag.size()?id:0;
}

inline const KnowledgeReceipt* receivedClaim(
    const SocialKnowledgeBook& book,const Character& actor,const MemoryRecord& memory,
    const std::string& key,int minute)
{
    if(memory.what!=key||memory.minute>minute||memory.minute<0||minute-memory.minute>Horizon
       ||memory.source!=MemorySource::ToldByOther||memory.witnessed
       ||memory.tags.size()!=3||memory.tags[1]!="rumor")
        return nullptr;
    const auto id=memoryFactId(memory);
    const auto* receipt=book.findReceipt(actor.id,id);
    const auto* fact=book.findFact(id);
    if(!receipt||!fact||!receipt->supports||!fact->supports||fact->proposition!=key
       ||fact->eventMinute<0||fact->eventMinute>receipt->learnedMinute
       ||minute-fact->eventMinute>Horizon||receipt->learnedMinute!=memory.minute
       ||receipt->source!=MemorySource::ToldByOther||receipt->transmissionPath.size()!=2
       ||receipt->originWitness!=receipt->immediateSource||receipt->immediateSource!=memory.sourceCharacter
       ||receipt->subject!=memory.who||receipt->subject!=receipt->immediateSource)
        return nullptr;
    return receipt;
}

inline std::string depletionText(const std::string& action)
{
    return "실제 문명 행동 "+action+" 수행을 시도했지만 실패했다 (직접 확인한 원인: source-exhausted)";
}

inline bool directDepletion(const MemoryRecord& memory,CharacterId actor,
    const std::string& action,const std::string& place,const std::string& text)
{
    return memory.source==MemorySource::DirectWitness &&memory.witnessed
        &&memory.who==actor &&memory.sourceCharacter==actor &&memory.where==place
        &&memory.tags.size()==3 &&memory.tags[0]=="action_experience"
        &&memory.tags[1]==action &&memory.tags[2]=="failure" &&memory.what==text;
}
inline SocialFactId contradictionId(SocialFactId original,CharacterId observer,std::uint64_t seed)
{
    return mixKnowledge64(seed ^ 0x4130395f434f5252ULL ^mixKnowledge64(original)^mixKnowledge64(observer));
}

inline std::size_t factCount(const SocialKnowledgeBook& book)
{
    return static_cast<std::size_t>(std::count_if(book.facts().begin(),book.facts().end(),
        [](const auto& fact){return fact.proposition.rfind(Prefix,0)==0;}));
}

inline bool capacity(const SocialKnowledgeBook& book)
{
    return factCount(book)<WorldLimit;
}

// Reserve one bounded fact slot for each live, accepted and not yet corrected
// report. Expiring a reservation does NOT delete archived facts or receipts.
inline bool canOffer(const SocialKnowledgeBook& book,SocialFactId candidate,
                     std::uint64_t seed,int minute)
{
    std::size_t used=factCount(book)+(book.findFact(candidate)?1:2);
    if(used>WorldLimit) return false;
    for(const auto& receipt:book.receipts()){
        if(receipt.source!=MemorySource::ToldByOther||!receipt.supports
           ||receipt.learnedMinute<0||receipt.learnedMinute>minute
           ||minute-receipt.learnedMinute>Horizon)
            continue;
        const auto* fact=book.findFact(receipt.factId);
        if(!fact||fact->eventMinute<0||fact->eventMinute>minute
           ||minute-fact->eventMinute>Horizon||fact->proposition.rfind(Prefix,0)!=0)
            continue;
        if(!book.hasReceipt(receipt.holder,contradictionId(receipt.factId,receipt.holder,seed))
           &&++used>WorldLimit)
            return false;
    }
    return true;
}
} // namespace resource_claim_detail

// Only a physically completed social Approach may call this. It cannot
// turn a sensor inference or another resident's report into a firsthand fact.
inline bool shareRecentHarvestReport(
    SocialKnowledgeBook& book,Character& speaker,Character& receiver,
    std::uint64_t seed,int minute,double trust)
{
    using namespace resource_claim_detail;
    const MemoryRecord* selected=nullptr;
    ResourceNodeId node=0;
    MaterialKind kind=MaterialKind::Unknown;
    for(const auto& memory:speaker.memory.entries){
        ResourceNodeId source=0;
        if(memory.minute<0||memory.minute>minute||minute-memory.minute>Horizon
           ||memory.source!=MemorySource::DirectWitness||!memory.witnessed
           ||memory.who!=speaker.id||memory.sourceCharacter!=speaker.id
           ||memory.gatheredQuantity<=0||memory.tags.size()!=3
           ||memory.tags[0]!="action_experience"||memory.tags[2]!="success"
           ||!resident_resource_outcome_detail::parseSourceNode(memory.where,source))
            continue;
        for(const auto material:{MaterialKind::Wood,MaterialKind::Stone,
            MaterialKind::Flint,MaterialKind::Fiber,MaterialKind::Clay}){
            const std::string expected=std::string("Civilization:Gather:")+materialName(material);
            if(memory.tags[1]!=expected
               ||!matchesCoreCivilizationOutcomeText(memory.what,expected,true)) continue;
            if(!selected||memory.minute>selected->minute
               ||(memory.minute==selected->minute &&source<node)){
                selected=&memory;node=source;kind=material;
            }
            break;
        }
    }
    if(!selected) return false;
    const auto prior=buildResidentResourceOutcomeIndex(speaker,minute).find(
        node,std::string("Civilization:Gather:")+materialName(kind));
    if(prior.hasEvidence&&!prior.succeeded) return false;
    SocialFact fact;
    fact.id=mixKnowledge64(seed^0x4130395f52455054ULL^mixKnowledge64(node)
        ^mixKnowledge64(speaker.id)^mixKnowledge64(static_cast<std::uint64_t>(selected->minute))
        ^mixKnowledge64(static_cast<std::uint64_t>(kind)));
    fact.subject=speaker.id;
    fact.proposition=proposition(node,kind);
    fact.where=selected->where;
    fact.eventMinute=selected->minute;
    fact.confidence=0.90;
    fact.importance=0.35;
    if(book.hasReceipt(receiver.id,fact.id) || !canOffer(book,fact.id,seed,minute)
       ||!book.registerFact(fact)
       ||!book.recordDirectWitness(fact.id,speaker.id,speaker.memory,speaker.beliefs,minute))
        return false;
    const auto statement=book.makeStatement(fact.id,speaker.id,minute,seed);
    return statement &&book.receiveStatement(*statement,receiver.id,trust,
        receiver.memory,receiver.beliefs,minute,seed).result==StatementReceptionResult::Accepted;
}

// Only after execution diagnosed a reached site as physically exhausted.
// The original historical statement is not mutated or reattributed.
inline bool recordResourceClaimDepletion(
    SocialKnowledgeBook& book,Character& actor,const CivilizationUtilityDecision& decision,
    std::uint64_t seed,int minute)
{
    using namespace resource_claim_detail;
    if(!decision.resourceNode||decision.intent!=CivilizationIntent::Gather) return false;
    const auto action=std::string("Civilization:Gather:")+materialName(decision.material);
    const auto place="resource-node:"+std::to_string(decision.resourceNode);
    const auto text=depletionText(action);
    const auto matching=std::find_if(actor.memory.entries.begin(),actor.memory.entries.end(),[&](const auto& memory){
        return memory.minute==minute &&directDepletion(memory,actor.id,action,place,text);
    });
    if(matching==actor.memory.entries.end()) return false;
    const std::string key=proposition(decision.resourceNode,decision.material);
    if(key.empty()) return false;
    for(auto it=actor.memory.entries.rbegin();it!=actor.memory.entries.rend();++it){
        const auto* receipt=receivedClaim(book,actor,*it,key,minute);
        // Same-minute actions still settle in order. A delivered report
        // must already precede this firsthand outcome in local memory.
        if(!receipt ||receipt->learnedMinute>minute
           ||(receipt->learnedMinute==minute && it.base()>matching)) continue;
        const auto id=contradictionId(receipt->factId,actor.id,seed);
        if(book.hasReceipt(actor.id,id)) continue;
        SocialFact fact;
        fact.id=id;
        fact.subject=receipt->subject;
        fact.proposition=key;
        fact.where="resource-node:"+std::to_string(decision.resourceNode);
        fact.eventMinute=minute;
        fact.supports=false;
        fact.confidence=1.0;
        fact.importance=0.65;
        if(capacity(book) &&book.registerFact(fact)
           &&book.recordDirectWitness(id,actor.id,actor.memory,actor.beliefs,minute))
            return true; // One explicit contradiction per actual attempt.
        break;
    }
    return false;
}

inline bool hasResidentResourceClaims(const Character& actor)
{
    return std::any_of(actor.beliefs.beliefs.begin(),actor.beliefs.beliefs.end(),[](const auto& belief){
        return belief.stance>0.0 &&belief.proposition.rfind(resource_claim_detail::Prefix,0)==0;
    });
}

namespace resource_claim_detail {
// Suppress stale reports by the time of the underlying physical event, not
// by when the report arrived. One own observation suffices across speakers;
// no past statement or speaker-specific belief is rewritten. A formal signed
// contradiction can cover eviction of the ordinary action receipt.
inline int latestDepletionObservation(const SocialKnowledgeBook& book,const Character& actor,
    ResourceNodeId node,MaterialKind material,const std::string& key,int minute)
{
    const auto action=std::string("Civilization:Gather:")+materialName(material);
    const auto place="resource-node:"+std::to_string(node);
    const auto text=depletionText(action);
    int latest=-1;
    for(const auto& memory:actor.memory.entries){
        if(memory.minute<0||memory.minute<=latest||memory.minute>minute
           ||minute-memory.minute>Horizon||memory.source!=MemorySource::DirectWitness
           ||!memory.witnessed||memory.sourceCharacter!=actor.id||memory.where!=place)
            continue;
        if(directDepletion(memory,actor.id,action,place,text)){
            latest=memory.minute;
            continue;
        }
        if(memory.what!=key||memory.tags.size()!=2||memory.tags[1]!="direct-witness")
            continue;
        const auto id=memoryFactId(memory);
        const auto* receipt=book.findReceipt(actor.id,id);
        const auto* fact=book.findFact(id);
        if(fact&&receipt&&!fact->supports&&!receipt->supports&&fact->eventMinute==memory.minute
           &&fact->proposition==key&&fact->where==place&&fact->subject==memory.who
           &&receipt->source==MemorySource::DirectWitness&&receipt->learnedMinute==memory.minute
           &&receipt->originWitness==actor.id&&receipt->immediateSource==actor.id
           &&receipt->transmissionPath.size()==1&&receipt->transmissionPath.front()==actor.id)
            latest=memory.minute;
    }
    return latest;
}

inline double bonusWhileCapacityAvailable(
    const SocialKnowledgeBook& book,const Character& actor,
    ResourceNodeId node,MaterialKind material,int minute)
{
    const auto key=proposition(node,material);
    if(key.empty()) return 0.0;
    double bonus=0.0;
    // Reports are rare: calculate the timestamp only when an otherwise
    // eligible owned claim would contribute, at most once for this node.
    std::optional<int> depletionCutoff;
    for(auto it=actor.memory.entries.rbegin();it!=actor.memory.entries.rend();++it){
        const auto* receipt=receivedClaim(book,actor,*it,key,minute);
        if(!receipt) continue;
        const auto* belief=actor.beliefs.find(receipt->subject,key);
        if(!belief ||belief->stance<=0.0) continue;
        if(!depletionCutoff)
            depletionCutoff=latestDepletionObservation(book,actor,node,material,key,minute);
        const auto* reported=book.findFact(receipt->factId);
        if(!reported ||reported->eventMinute<=*depletionCutoff) continue;
        bonus=std::max(bonus,0.018*receipt->confidence);
    }
    return bonus;
}
} // namespace resource_claim_detail

inline double residentResourceClaimBonus(
    const SocialKnowledgeBook& book,const Character& actor,
    ResourceNodeId node,MaterialKind material,int minute)
{
    // Also fail closed on an old/imported book that has no reserved room.
    return resource_claim_detail::capacity(book)
        ?resource_claim_detail::bonusWhileCapacityAvailable(book,actor,node,material,minute):0.0;
}
} // namespace lifelens
