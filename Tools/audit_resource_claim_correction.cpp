#include <cassert>
#include <iostream>
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/WebClientBridge.h"
#include "lifelens/ResidentSensedResourceAgency.h"
using namespace lifelens;
using Bytes=std::vector<std::uint8_t>;
constexpr MaterialKind Material=MaterialKind::Stone;
constexpr ResourceNodeId A=98001,B=98002;
constexpr WorldSeed Seed=4;
static Bytes bytes(const SimulationStateSnapshot& s){
    std::string error;Bytes out;assert(encodeSimulationSnapshot(s,out,&error));return out;
}
static std::string base64(const Bytes& data){
    constexpr char table[]="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    std::string out;
    for(std::size_t i=0;i<data.size();i+=3){
        const unsigned n=(static_cast<unsigned>(data[i])<<16)
            |(i+1<data.size()?static_cast<unsigned>(data[i+1])<<8:0)
            |(i+2<data.size()?data[i+2]:0);
        out.push_back(table[(n>>18)&63]);out.push_back(table[(n>>12)&63]);
        out.push_back(i+1<data.size()?table[(n>>6)&63]:'=');
        out.push_back(i+2<data.size()?table[n&63]:'=');
    }
    return out;
}
static ResourceNode& node(World& w,ResourceNodeId id){
    auto loc=std::find_if(w.resourceNodes.begin(),w.resourceNodes.end(),[&](const auto& n){return n.id==id;});
    assert(loc!=w.resourceNodes.end());return *loc;
}
static void restore(Simulation& sim,const SimulationStateSnapshot& s){
    std::string error;
    if(!sim.restoreSnapshot(s,&error)){std::cerr<<error<<'\n';assert(false);}
    sim.setExternalPhysicalExecution(true);
}
static PendingContextAction& command(SimulationStateSnapshot& s,CharacterId owner,ContextActionKind kind){
    auto& to=s.runtime.at(owner).pendingContext;
    to.clear();to.token=s.nextContextActionToken++;to.kind=kind;to.issuedMinute=s.world.minute;
    return to;
}
static void gather(SimulationStateSnapshot& s,CharacterId actor){
    auto& c=command(s,actor,ContextActionKind::Civilization);
    c.civilization.intent=CivilizationIntent::Gather;c.civilization.resourceNode=B;
    c.civilization.material=Material;c.civilization.quantity=1;
}
static ResourceNodeId chooseAndExecute(SimulationStateSnapshot state,GridPos pos){
    Simulation sim(1);restore(sim,state);
    auto& w=sim.world();auto& recipient=w.characters[1];const auto id=recipient.id;
    ResidentAgencyChoice baseline;
    baseline.authority=ResidentAgencyAuthority::EmbodiedFallback;
    baseline.decision.kind=UnifiedDecisionKind::Civilization;
    const std::vector<ResourceNodeId> allowed{A,B};
    baseline.decision.civilization=applySocietyCoordinationBias(w,recipient,
        applySocietyRoleAndDemandUtility(w,recipient,
            applyCivilizationDispositionBias(recipient,
                bestGatherDecisionAtPosition(w,recipient,pos,nullptr,Material,nullptr,nullptr,&allowed))),
        &sim.socialKnowledge(),&sim.households());
    baseline.decision.utility=baseline.decision.civilization.utility;
    assert(baseline.decision.civilization.intent==CivilizationIntent::Gather);
    assert(baseline.decision.civilization.resourceNode==A);
    const auto chosen=chooseResidentSensedResourceGoal(w,recipient,pos,sim.relationships(),baseline,
        nullptr,false,&sim.socialKnowledge(),&sim.households());
    auto ordinaryBook=sim.socialKnowledge();
    auto facts=ordinaryBook.facts();
    auto receipts=ordinaryBook.receipts();
    std::vector<SocialFactId> claims;
    for(const auto& fact:facts)
        if(fact.proposition.rfind(resource_claim_detail::Prefix,0)==0) claims.push_back(fact.id);
    const auto isClaim=[&](auto id){return std::find(claims.begin(),claims.end(),id)!=claims.end();};
    facts.erase(std::remove_if(facts.begin(),facts.end(),[&](const auto& fact){return isClaim(fact.id);}),facts.end());
    receipts.erase(std::remove_if(receipts.begin(),receipts.end(),[&](const auto& receipt){return isClaim(receipt.factId);}),receipts.end());
    assert(ordinaryBook.restoreState(std::move(facts),std::move(receipts)));
    const auto ordinary=chooseResidentSensedResourceGoal(w,recipient,pos,sim.relationships(),baseline,
        nullptr,false,&ordinaryBook,&sim.households());
    assert(chosen.agency.authority==ordinary.agency.authority
        &&chosen.agency.contextFingerprint==ordinary.agency.contextFingerprint
        &&chosen.personalGoal.has_value()==ordinary.personalGoal.has_value());
    if(chosen.personalGoal){
        const auto& one=chosen.personalGoal->desiredState.front();
        const auto& two=ordinary.personalGoal->desiredState.front();
        assert(one.metric==two.metric &&one.material==two.material
            &&one.comparison==two.comparison&&one.threshold==two.threshold);
    }
    const auto selected=chosen.agency.decision.civilization;
    const auto selectedUrgent=chooseResidentSensedResourceGoal(w,recipient,pos,sim.relationships(),baseline,
        nullptr,true,&sim.socialKnowledge(),&sim.households()).agency.decision.civilization;
    assert(selectedUrgent.resourceNode==A);
    auto coordination=baseline;
    coordination.decision.civilization.intent=CivilizationIntent::Store;
    const auto protectedWork=chooseResidentSensedResourceGoal(w,recipient,pos,sim.relationships(),coordination,
        nullptr,false,&sim.socialKnowledge(),&sim.households());
    assert(protectedWork.agency.decision.civilization.intent==CivilizationIntent::Store);
    assert(selected.resourceNode==A||selected.resourceNode==B);
    const auto before=node(w,selected.resourceNode).quantity;
    auto pendingState=sim.captureSnapshot();
    command(pendingState,id,ContextActionKind::Civilization).civilization=selected;
    restore(sim,pendingState);
    const auto pending=sim.observePendingContextAction(id);
    assert(pending.active&&pending.resourceNode==selected.resourceNode);
    assert(sim.completeExternalContextAction(id,pending.token,pos));
    assert(before>node(sim.world(),selected.resourceNode).quantity);
    std::cout<<"source="<<selected.resourceNode<<" token="<<pending.token<<" stock="<<before
        <<"->"<<node(sim.world(),selected.resourceNode).quantity<<" urgent_source="<<selectedUrgent.resourceNode<<" same_goal=1 same_fingerprint=1 coordination_store_preserved=1"<<'\n';
    return selected.resourceNode;
}
// Two different real harvesters report the same node; a third delivers an
// older observation late. Only a physically newer observation may qualify.
static void twoSpeakerBoundary(WorldGenerationVersion generation){
    Simulation origin(Seed,0,generation);origin.setupNewGame();
    auto state=origin.captureSnapshot();
    for(auto& actor:state.world.characters){
        actor.needs={.05,.05,.05,.05,.05};
        actor.civilization.inventory=Inventory{};
        actor.personality.curiosity=0;actor.personality.openness=0;actor.personality.adaptability=0;
    }
    const auto speaker=state.world.characters[0].id;
    const auto recipient=state.world.characters[1].id;
    const auto second=state.world.characters[2].id;
    const auto delayed=state.world.characters[3].id;
    const GridPos pos=state.runtime.at(recipient).pos;
    for(auto& [id,r]:state.runtime){r.pos=pos;r.pendingContext.clear();}
    for(auto& res:state.world.resourceNodes){
        Inventory discarded;res.harvest(res.quantity,discarded);
        res.regenerationPerDay=0;
    }
    state.world.resourceNodes.push_back({A,Material,12,12,false,0,pos});
    state.world.resourceNodes.push_back({B,Material,12,12,false,0,pos});
    for(const auto sender:{speaker,second,delayed}){
        auto& r=state.relationships.getOrCreate(recipient,sender);
        r.trust=r.respect=r.familiarity=r.comfort=1;
    }
    Simulation sim(1);
    const auto harvest=[&](CharacterId sender,int minute,bool success){
        state.world.minute=minute;
        gather(state,sender);
        const auto stock=node(state.world,B).quantity;
        restore(sim,state);
        const auto pending=sim.observePendingContextAction(sender);
        assert(sim.completeExternalContextAction(sender,pending.token,pos)==success);
        if(success) assert(node(sim.world(),B).quantity==stock-1);
        state=sim.captureSnapshot();
        for(auto& [id,r]:state.runtime) r.pendingContext.clear();
    };
    const auto approach=[&](CharacterId sender,int minute){
        state.world.minute=minute;
        auto& social=command(state,sender,ContextActionKind::Social);
        social.social={SocialIntent::Approach,recipient,.8};
        social.hasSpatialTarget=true;social.targetPos=pos;
        restore(sim,state);
        const auto pending=sim.observePendingContextAction(sender);
        assert(sim.completeExternalContextAction(sender,pending.token,pos));
        state=sim.captureSnapshot();
    };
    const auto assertReceipt=[&](CharacterId sender,int gathered,int heard){
        const auto& book=state.socialKnowledge;
        const auto key=resource_claim_detail::proposition(B,Material);
        const auto receipt=std::find_if(book.receipts().begin(),book.receipts().end(),[&](const auto& r){
            const auto* fact=book.findFact(r.factId);
            return fact&&fact->proposition==key&&fact->eventMinute==gathered
                &&r.holder==recipient&&r.immediateSource==sender
                &&r.source==MemorySource::ToldByOther&&r.learnedMinute==heard;
        });
        assert(receipt!=book.receipts().end());
    };
    harvest(speaker,480,true);harvest(second,481,true);harvest(delayed,482,true);
    const auto beforeReports=state;
    approach(speaker,484);approach(second,485);
    assertReceipt(speaker,480,484);assertReceipt(second,481,485);
    const auto hint=[&]{return residentResourceClaimBonus(state.socialKnowledge,
        state.world.characters[1],B,Material,state.world.minute);};
    assert(hint()>0);
    node(state.world,B).quantity=0;harvest(recipient,486,false);
    assertReceipt(speaker,480,484);assertReceipt(second,481,485);
    node(state.world,B).quantity=12;
    auto afterCorrection=state;afterCorrection.world.minute=495;
    std::cout<<"two_old_speakers_after_depletion_bonus="<<hint()<<'\n';
    assert(hint()==0);
    assert(chooseAndExecute(afterCorrection,pos)==A);
    // If short direct-action memory is pruned, the durable own signed
    // contradiction still suppresses older reports from other speakers.
    auto archiveOnly=state;
    auto& archivalActor=archiveOnly.world.characters[1];
    auto& m=archivalActor.memory.entries;
    const auto action=std::string("Civilization:Gather:")+materialName(Material);
    const auto place="resource-node:"+std::to_string(B);
    m.erase(std::remove_if(m.begin(),m.end(),[&](const auto& e){
        return resource_claim_detail::directDepletion(e,recipient,action,place,
            resource_claim_detail::depletionText(action));
    }),m.end());
    assert(residentResourceClaimBonus(
        archiveOnly.socialKnowledge,archivalActor,B,Material,489)==0);
    // Before any report was ever received there is no signed contradiction,
    // but that does not make a subsequently heard obsolete event fresh.
    const auto bothReportsCorrected=state;
    state=beforeReports;
    node(state.world,B).quantity=0;harvest(recipient,486,false);
    approach(delayed,489);
    assertReceipt(delayed,482,489);
    assert(hint()==0);
    state=bothReportsCorrected;
    approach(delayed,489);
    assertReceipt(delayed,482,489);
    assert(hint()==0);

    // First sender now really gathers a new batch, after the depletion.
    harvest(speaker,500,true);
    approach(speaker,501);
    assertReceipt(speaker,480,484);assertReceipt(second,481,485);assertReceipt(delayed,482,489);
    assertReceipt(speaker,500,501);
    assert(hint()>0);
    node(state.world,B).quantity=12;
    auto newReport=state;newReport.world.minute=510;
    assert(chooseAndExecute(newReport,pos)==B);
    SimulationStateSnapshot reloaded;
    assert(decodeSimulationSnapshot(bytes(newReport),reloaded) &&bytes(newReport)==bytes(reloaded));
    assert(chooseAndExecute(reloaded,pos)==B);
    std::cout<<"physical_old=480,481 delayed_old=482/489 recipient_depletion=486 physical_new=500/501 before_and_after_routes=1 raw_only=1 archive_only=1\n";
}

int main(int argc,char** argv){
    const auto generation=static_cast<WorldGenerationVersion>(argc==2?std::stoi(argv[1]):4);
    assert(generation==2||generation==4);
    std::cout<<"generation="<<generation<<'\n';
    twoSpeakerBoundary(generation);
    Simulation initial(Seed,0,generation);initial.setupNewGame();
    auto state=initial.captureSnapshot();
    auto& w=state.world;
    for(auto& actor:w.characters){
        actor.needs={.05,.05,.05,.05,.05};
        actor.civilization.inventory=Inventory{};
    }
    const auto sender=w.characters[0].id,receiver=w.characters[1].id,outsider=w.characters[2].id;
    w.characters[1].personality.curiosity=0;
    w.characters[1].personality.openness=0;
    w.characters[1].personality.adaptability=0;
    const GridPos pos=state.runtime.at(receiver).pos;
    state.runtime.at(sender).pos=pos;
    for(auto& runtime:state.runtime) runtime.second.pendingContext.clear();
    for(auto& resource:w.resourceNodes){
        Inventory depleted;resource.harvest(resource.quantity,depleted);
        resource.regenerationPerDay=0;
    }
    w.resourceNodes.push_back({A,Material,12,12,false,0,pos});
    w.resourceNodes.push_back({B,Material,12,12,false,0,pos});
    gather(state,sender);
    auto& trust=state.relationships.getOrCreate(receiver,sender);
    trust.trust=trust.respect=trust.familiarity=trust.comfort=1.0;
    Simulation sim(1);restore(sim,state);
    auto pending=sim.observePendingContextAction(sender);
    assert(sim.completeExternalContextAction(sender,pending.token,pos));
    assert(node(sim.world(),B).quantity==11);
    state=sim.captureSnapshot();state.world.minute=481;node(state.world,B).quantity=12;
    auto& social=command(state,sender,ContextActionKind::Social);
    social.social={SocialIntent::Approach,receiver,.8};
    social.hasSpatialTarget=true;social.targetPos=pos;
    auto denied=state;
    auto& deniedTrust=denied.relationships.getOrCreate(receiver,sender);
    deniedTrust.trust=deniedTrust.respect=deniedTrust.familiarity=deniedTrust.comfort=0.0;
    restore(sim,denied);
    pending=sim.observePendingContextAction(sender);
    assert(sim.completeExternalContextAction(sender,pending.token,pos));
    assert(residentResourceClaimBonus(sim.socialKnowledge(),sim.world().characters[1],B,Material,481)==0);
    assert(std::none_of(sim.socialKnowledge().receipts().begin(),sim.socialKnowledge().receipts().end(),
        [&](const auto& receipt){return receipt.holder==receiver &&receipt.source==MemorySource::ToldByOther;}));
    std::cout<<"low_trust_meeting=1 no_report_received=1\n";
    restore(sim,state);
    pending=sim.observePendingContextAction(sender);
    assert(sim.completeExternalContextAction(sender,pending.token,pos));
    assert(residentResourceClaimBonus(sim.socialKnowledge(),sim.world().characters[1],B,Material,481)>0);
    assert(residentResourceClaimBonus(sim.socialKnowledge(),sim.world().characters[2],B,Material,481)==0);
    const auto heard=sim.captureSnapshot();
    // Synthetic archival entries stress capacity only; they are never made
    // into statements or credited as actual witness/transfer outcomes.
    const auto fill=[&](SimulationStateSnapshot s,std::size_t count){
        const auto add=[&](SocialFactId id,const std::string& title){
            SocialFact fact;
            fact.id=id;fact.subject=sender;fact.proposition=title;fact.eventMinute=480;
            assert(s.socialKnowledge.registerFact(fact));
        };
        add(123456,"일반 장부의 기존 근거");
        for(std::size_t i=1;resource_claim_detail::factCount(s.socialKnowledge)<count;++i)
            add(100000+i,resource_claim_detail::proposition(200000+i,Material));
        return s;
    };
    constexpr auto Limit=resource_claim_detail::WorldLimit;
    auto capped=fill(heard,Limit);
    capped.world.minute=495;
    assert(residentResourceClaimBonus(capped.socialKnowledge,capped.world.characters[1],B,Material,495)==0);
    assert(capped.socialKnowledge.findFact(123456));
    assert(chooseAndExecute(capped,pos)==A); // Imported/full cannot exploit an old live hint.
    auto reserved=fill(heard,Limit-1);
    assert(!shareRecentHarvestReport(reserved.socialKnowledge,reserved.world.characters[0],
        reserved.world.characters[2],Seed,reserved.world.minute,1)); // Last slot reserved.
    reserved.world.minute=482;node(reserved.world,B).quantity=0;
    gather(reserved,receiver);restore(sim,reserved);
    auto reserveToken=sim.observePendingContextAction(receiver);
    assert(!sim.completeExternalContextAction(receiver,reserveToken.token,pos));
    assert(resource_claim_detail::factCount(sim.socialKnowledge())==Limit);
    const auto* reserveBelief=sim.world().characters[1].beliefs.find(sender,
        resource_claim_detail::proposition(B,Material));
    assert(reserveBelief &&reserveBelief->supportCount==1 &&reserveBelief->contradictionCount==1);
    assert(sim.socialKnowledge().findFact(123456));
    const auto reservedBytes=bytes(sim.captureSnapshot());
    SimulationStateSnapshot verifiedCap;
    assert(decodeSimulationSnapshot(reservedBytes,verifiedCap));
    assert(bytes(verifiedCap)==reservedBytes);
    std::cout<<"reserved_correction=1 saturated_hint=0 unrelated_fact_preserved=1\n";

    auto heardAtDecision=heard;heardAtDecision.world.minute=495;
    assert(chooseAndExecute(heardAtDecision,pos)==B);
    state=heard;state.world.minute=482;node(state.world,B).quantity=0;
    gather(state,receiver);
    restore(sim,state);
    pending=sim.observePendingContextAction(receiver);
    assert(!sim.completeExternalContextAction(receiver,pending.token,pos));
    state=sim.captureSnapshot();
    const auto key=resource_claim_detail::proposition(B,Material);
    const auto* belief=state.world.characters[1].beliefs.find(sender,key);
    assert(belief&&belief->supportCount==1&&belief->contradictionCount==1&&belief->stance<0);
    const auto* oldBelief=heard.world.characters[1].beliefs.find(sender,key);
    assert(oldBelief&&oldBelief->stance>0);
    state.world.minute=495;node(state.world,B).quantity=12;
    for(auto& runtime:state.runtime) runtime.second.pendingContext.clear();
    auto corrected=state;
    const auto difference=std::find_if(state.socialKnowledge.facts().begin(),state.socialKnowledge.facts().end(),
        [&](const auto& f){return f.proposition==key&&!f.supports;});
    assert(difference!=state.socialKnowledge.facts().end());
    const auto contradiction=difference->id;
    assert(corrected.socialKnowledge.findReceipt(outsider,contradiction)==nullptr);
    const auto outcome=buildResidentResourceOutcomeIndex(state.world.characters[1],495).find(B,"Civilization:Gather:Stone");
    assert(outcome.reason==ResidentResourceOutcomeReason::SourceUnavailable);
    auto facts=state.socialKnowledge.facts();
    auto receipts=state.socialKnowledge.receipts();
    facts.erase(std::remove_if(facts.begin(),facts.end(),[&](const auto& f){return f.id==contradiction;}),facts.end());
    receipts.erase(std::remove_if(receipts.begin(),receipts.end(),[&](const auto& f){return f.factId==contradiction;}),receipts.end());
    assert(state.socialKnowledge.restoreState(facts,receipts));
    auto& actor=state.world.characters[1];
    auto& memories=actor.memory.entries;
    const auto tag="fact:"+std::to_string(contradiction);
    memories.erase(std::remove_if(memories.begin(),memories.end(),[&](const auto& memory){
        return !memory.tags.empty()&&memory.tags.front()==tag;
    }),memories.end());
    *actor.beliefs.find(sender,key)=*oldBelief;
    const auto controlOutcome=buildResidentResourceOutcomeIndex(state.world.characters[1],495).find(B,"Civilization:Gather:Stone");
    assert(controlOutcome.reason==outcome.reason&&controlOutcome.minute==outcome.minute);
    // Evicting formal correction records cannot revive an older rumor:
    // the unchanged actual Core depletion receipt is sufficient by itself.
    assert(chooseAndExecute(state,pos)==A);
    assert(chooseAndExecute(corrected,pos)==A);
    assert(bytes(corrected)!=bytes(state));
    // Reapply precisely the three archived correction records (fact+receipt,
    // memory, keyed belief) to prove nothing else changed between branches.
    auto rebuilt=state;
    facts.push_back(*corrected.socialKnowledge.findFact(contradiction));
    receipts.push_back(*corrected.socialKnowledge.findReceipt(receiver,contradiction));
    assert(rebuilt.socialKnowledge.restoreState(std::move(facts),std::move(receipts)));
    const auto& correctedActor=corrected.world.characters[1];
    const auto archived=std::find_if(correctedActor.memory.entries.begin(),correctedActor.memory.entries.end(),
        [&](const auto& memory){return !memory.tags.empty()&&memory.tags.front()==tag;});
    assert(archived!=correctedActor.memory.entries.end());
    auto& rebuiltActor=rebuilt.world.characters[1];
    rebuiltActor.memory.entries.insert(rebuiltActor.memory.entries.begin()
        +(archived-correctedActor.memory.entries.begin()),*archived);
    *rebuiltActor.beliefs.find(sender,key)=*correctedActor.beliefs.find(sender,key);
    assert(bytes(rebuilt)==bytes(corrected));
    SimulationStateSnapshot reloaded;
    assert(decodeSimulationSnapshot(bytes(corrected),reloaded));
    assert(bytes(corrected)==bytes(reloaded));
    assert(chooseAndExecute(reloaded,pos)==A);

    WebClientBridge observer;
    assert(observer.restoreSnapshotBase64(base64(bytes(corrected))));
    const auto visible=observer.cognitiveRequestJson(std::to_string(receiver),"Reflection");
    const auto unobserved=observer.cognitiveRequestJson(std::to_string(outsider),"Reflection");
    assert(!visible.empty() &&!unobserved.empty() &&unobserved.find(key)==std::string::npos);
    const auto visibleAs=[&](const std::string& source){
        for(std::size_t p=visible.find(key);p!=std::string::npos;p=visible.find(key,p+key.size())){
            const auto entry=visible.rfind('{',p);
            if(entry!=std::string::npos
               &&visible.substr(entry,p-entry).find("\"source\":\""+source+"\"")!=std::string::npos)
                return true;
        }
        return false;
    };
    assert(visibleAs("DirectWitness")&&visibleAs("ToldByOther"));
    std::cout<<"observer_json_key_korean=1 private_sources_preserved=1\n";
    std::cout<<"matched_restored_sources=1 own_failure_in_both=1 depletion_blocks_after_formal_ablation=1\n";
}
