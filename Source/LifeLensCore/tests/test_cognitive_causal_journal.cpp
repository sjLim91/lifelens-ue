#include <cassert>
#include <iostream>
#include <string>
#include <vector>
#include "lifelens/Simulation.h"
#include "lifelens/CoreNavigation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/WebClientBridge.h"
using namespace lifelens;
struct WoodCandidate { GridPos pos; int route; };
static std::vector<WoodCandidate> woodCandidates(Simulation& sim,CharacterId id,int side){
    GridPos position;assert(sim.runtimePosition(id,position));
    std::vector<WoodCandidate> out;
    for(int dx=-7;dx<=7;++dx)for(int dy=-5;dy<=5;++dy){
        if(side*dx<2)continue;
        if(std::abs(dx)+std::abs(dy)>7)continue;
        GridPos p{position.x+dx,position.y+dy};std::vector<GridPos> route;
        if(coreGroundTraversable(sim.world(),p)&&buildCoreGroundRoute(sim.world(),position,p,1,route))
            out.push_back({p,static_cast<int>(route.size())});
    }
    return out;
}
static std::string reconcileLogStamp(const std::string& line){return line.substr(0,line.find(']'));}
static CharacterId reconcileLogActor(const std::string& line){
    const auto at=line.find("actor=");return std::stoull(line.substr(at+6));
}
static void reconcileClosureLogOrder(){
    Simulation sim(874213954,0,CurrentWorldGenerationVersion);sim.setupNewGame();
    const CharacterId first=sim.world().characters[0].id,second=sim.world().characters[1].id;
    assert(first<second);
    for(int i=0;i<2;++i)sim.world().characters[i].needs={.03,.03,.03,.03,.03};
    for(auto& n:sim.world().resourceNodes){n.quantity=0;for(auto& t:n.trees)t.remainingWood=0;}
    const auto left=woodCandidates(sim,first,-1),right=woodCandidates(sim,second,+1);
    GridPos nodes[2]{};bool found=false;
    for(int route=1;route<=2&&!found;++route)for(const auto& l:left)for(const auto& r:right)
        if(l.route==route&&r.route==route){nodes[0]=l.pos;nodes[1]=r.pos;found=true;break;}
    assert(found);
    for(int i=0;i<2;++i){
        auto& actor=sim.world().characters[i];
        actor.civilization.inventory=Inventory{};
        actor.civilization.knowledge=KnowledgeState{};
        actor.civilization.knowledge.learn(TechniqueId::DiggingStick,KnowledgeLevel::Reproducible,1);
        ResourceNode node;node.id=9000201+i*10;node.material=MaterialKind::Wood;
        node.quantity=node.maxQuantity=20;node.pos=nodes[i];node.renewable=false;
        sim.world().resourceNodes.push_back(node);
        const auto request=sim.observeCognitiveRequest(actor.id,CognitiveTriggerKind::Reflection);
        CognitiveProposal proposal;proposal.actor=actor.id;proposal.intent=CognitiveIntentKind::CraftUsefulTools;proposal.priority=.96;
        assert(sim.acceptCognitiveProposal(request,proposal,"controlled-native-test","reconcile-order"));
    }
    // Both residents receive the same real production command in the same tick.
    sim.step();
    for(int i=0;i<2;++i){
        const auto* plan=sim.residentProductionPlan(sim.world().characters[i].id);
        assert(plan&&plan->open()&&plan->steps.size()==1&&plan->steps.back().result==CognitiveStepResult::Pending);
        // Controlled competing supply after both commands were issued: both
        // arrive to find the linked Gather goal already satisfied.
        sim.world().characters[i].civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Wood,2,.6,1});
    }
    std::vector<std::string> closed;
    for(int i=0;i<20&&closed.size()<2;++i){
        const std::size_t before=sim.logs().size();
        sim.step();
        for(std::size_t k=before;k<sim.logs().size();++k)
            if(sim.logs()[k].find("AL2_PRODUCTION_RESULT")!=std::string::npos
               &&sim.logs()[k].find("result=3")!=std::string::npos)closed.push_back(sim.logs()[k]);
    }
    // Both stale production steps must be closed by the SAME reconcile pass and
    // emitted in CharacterId order, never unordered runtime_ hash order.
    assert(closed.size()==2);
    assert(reconcileLogStamp(closed[0])==reconcileLogStamp(closed[1]));
    assert(reconcileLogActor(closed[0])==first&&reconcileLogActor(closed[1])==second);
    for(CharacterId id:{first,second}){
        const auto* plan=sim.residentProductionPlan(id);
        assert(plan&&plan->steps.back().result==CognitiveStepResult::Cancelled);
        bool traced=false;
        for(const auto& trace:sim.cognitiveCausalJournal())if(trace.accepted&&trace.origin.actor==id)
            for(const auto& step:trace.steps)if(step.token==plan->steps.back().token){
                assert(step.result==CognitiveStepResult::Cancelled
                       &&step.reason=="closed-without-execution-evidence");traced=true;
            }
        assert(traced);
    }
    std::cout<<"reconcile closure log order: "<<closed[0]<<" / "<<closed[1]<<"\n";
}
int main(){
    reconcileClosureLogOrder();
    Simulation sim(874213954);sim.setupNewGame();
    const auto actor=sim.world().characters.front().id;
    const auto request=sim.issueCognitiveRequest(actor,CognitiveTriggerKind::Reflection);
    CognitiveProposal bad;bad.actor=actor;bad.intent=CognitiveIntentKind::CooperateWithResident;bad.targetResident=actor;bad.priority=.9;
    assert(!sim.acceptObservedCognitiveProposal(actor,request.minute,cognitiveRequestFingerprint(request),request.trigger,bad,"test","self-target"));
    assert(sim.cognitiveCausalJournal().size()==1);
    assert(!sim.cognitiveCausalJournal().back().accepted &&sim.cognitiveCausalJournal().back().steps.empty());
    CognitiveProposal good;good.actor=actor;good.intent=CognitiveIntentKind::ImproveWaterSecurity;good.priority=.73;
    assert(sim.acceptCognitiveProposal(request,good,"test","valid"));
    assert(!sim.acceptCognitiveProposal(request,good,"test","valid"));
    assert(sim.cognitiveCausalJournal().size()==3);
    assert(sim.cognitiveCausalJournal().back().rejection==CognitiveTraceRejection::Duplicate);
    auto snapshot=sim.captureSnapshot();
    assert(validCognitiveCausalJournal(snapshot.cognitiveCausalJournal,snapshot.world,snapshot.acceptedCognitiveDecisions));
    std::vector<std::uint8_t> bytes,again;std::string error;
    assert(encodeSimulationSnapshot(snapshot,bytes,&error));
    SimulationStateSnapshot decoded;
    assert(decodeSimulationSnapshot(bytes,decoded,&error));
    assert(encodeSimulationSnapshot(decoded,again,&error) &&bytes==again);
    assert(decoded.cognitiveCausalJournal.size()==3);
    auto corrupted=snapshot;corrupted.cognitiveCausalJournal[1].origin.contextFingerprint^=1;
    assert(!encodeSimulationSnapshot(corrupted,again,&error));
    corrupted=snapshot;corrupted.cognitiveCausalJournal[1].id=corrupted.cognitiveCausalJournal[0].id;
    assert(!encodeSimulationSnapshot(corrupted,again,&error));
    corrupted=snapshot;corrupted.cognitiveCausalJournal[0].steps.push_back(CognitiveCausalStep{});
    assert(!encodeSimulationSnapshot(corrupted,again,&error));
    corrupted=snapshot;corrupted.cognitiveCausalJournal[1].origin.minute=snapshot.world.minute+1;
    assert(!encodeSimulationSnapshot(corrupted,again,&error));
    // Legacy cognition v1/v2 remains readable with no invented historical step.
    auto legacy=snapshot;legacy.cognitiveCausalJournal.clear();
    assert(encodeSimulationSnapshot(legacy,bytes,&error));assert(decodeSimulationSnapshot(bytes,decoded,&error));
    assert(decoded.cognitiveCausalJournal.empty());
    Simulation expired(874213954);expired.setupNewGame();
    const auto old=expired.issueCognitiveRequest(actor,CognitiveTriggerKind::Reflection);
    expired.world().minute+=ObservedCognitiveRequestMaxAgeMinutes+1;
    assert(!expired.acceptObservedCognitiveProposal(actor,old.minute,cognitiveRequestFingerprint(old),old.trigger,good,"test","expired"));
    assert(expired.cognitiveCausalJournal().size()==1 &&expired.cognitiveCausalJournal().back().rejection==CognitiveTraceRejection::Expired);
    WebClientBridge bridge;assert(bridge.newGame("874213954","",CurrentWorldGenerationVersion));
    const auto before=bridge.saveSnapshotBase64();
    assert(bridge.cognitiveCausalJournalJson("1").find("\"records\":[]")!=std::string::npos);
    assert(bridge.cognitiveCausalJournalJson("999999")=="null");
    assert(bridge.cognitiveCausalJournalJson("1e0")=="null");
    assert(before==bridge.saveSnapshotBase64());
    std::cout<<"Core causal journal: exact approval identity, rejected/duplicate separation, codec replay, corrupted ownership/future guards, read-only bridge PASS\n";
}

