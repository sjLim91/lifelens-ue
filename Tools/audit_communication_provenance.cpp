#include <algorithm>
#include <cassert>
#include <iomanip>
#include <iostream>
#include <string>
#include <vector>

#include "lifelens/CivilizationKnowledgeTransmission.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

namespace {
using Bytes=std::vector<std::uint8_t>;
constexpr TechniqueId Technique=TechniqueId::SharpFlake;

Bytes encode(const SimulationStateSnapshot& state)
{
    Bytes bytes;
    std::string error;
    assert(encodeSimulationSnapshot(state,bytes,&error));
    assert(!bytes.empty() &&error.empty());
    return bytes;
}

const Character& resident(const Simulation& sim,CharacterId id)
{
    auto it=std::find_if(sim.world().characters.begin(),sim.world().characters.end(),
        [&](const Character& c){return c.id==id;});
    assert(it!=sim.world().characters.end());
    return *it;
}

void trust(RelationshipBook& book,CharacterId receiver,CharacterId sender,double value)
{
    auto& r=book.getOrCreate(receiver,sender);
    r.trust=r.respect=r.familiarity=r.comfort=value;
}

void clearAction(SimulationRuntimeSnapshot& r)
{
    r.goal=Goal::Idle;
    r.plan.clear();
    r.pendingContext.clear();
    r.penaltyUntilMinute=0;
    r.navigationRoute.clear();
    r.navigationRouteIndex=0;
    r.navigationHasTarget=false;
    r.navigationArrived=false;
    r.navigationRouteFailed=false;
}

const CognitiveMemoryEvidence* memoryFor(const CognitiveRequest& request,const std::string& proposition)
{
    auto it=std::find_if(request.memories.begin(),request.memories.end(),
        [&](const auto& evidence){return evidence.what==proposition;});
    return it==request.memories.end()?nullptr:&*it;
}

struct Scenario {
    Bytes issued;
    CharacterId sender{};
    CharacterId receiver{};
    CharacterId unobserved{};
    SocialFactId fact{};
    PendingContextActionObservation pending{};
};

Scenario setup()
{
    constexpr WorldSeed seed=90901;
    Simulation init(seed,0,4);
    init.setupNewGame();
    auto fixture=init.captureSnapshot();
    auto& people=fixture.world.characters;
    assert(people.size()==4);
    const CharacterId sender=people[0].id,receiver=people[1].id,unobserved=people[2].id;
    for(auto& c:people){
        c.needs={.05,.05,.05,.05,.05};
        c.emotion={};
        c.personality.curiosity=c.personality.patience=c.personality.openness=.95;
        c.civilization.learningSkill=.95;
        c.civilization.inventory=Inventory{};
        clearAction(fixture.runtime.at(c.id));
    }
    fixture.runtime.at(sender).pos={0,0};
    for(std::size_t i=1;i<people.size();++i)
        fixture.runtime.at(people[i].id).pos={int(i)*8,0};
    people[0].civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Flint,16,.6,1.0});
    Simulation sim(1);
    std::string error;
    SocialFactId factId=0;
    for(int attempt=1;attempt<=8 &&!factId;++attempt){
        auto& command=fixture.runtime.at(sender).pendingContext;
        command.clear();
        // This fixture dispatches a legal experiment, not a fabricated message.
        // Real Core execution consumes a material and authors the event and fact.
        command.token=fixture.nextContextActionToken++;
        command.kind=ContextActionKind::Civilization;
        command.issuedMinute=fixture.world.minute;
        command.civilization.intent=CivilizationIntent::Experiment;
        command.civilization.experiment=ExperimentKind::StrikeStone;
        command.civilization.material=MaterialKind::Flint;
        assert(sim.restoreSnapshot(fixture,&error));
        sim.setExternalPhysicalExecution(true);
        const auto pending=sim.observePendingContextAction(sender);
        assert(pending.active&&pending.token==command.token);
        const int before=resident(sim,sender).civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Flint);
        sim.completeExternalContextAction(sender,pending.token,{0,0});
        const auto& after=resident(sim,sender);
        assert(before-after.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Flint)==2);
        for(const auto& fact:sim.socialKnowledge().facts())
            if(fact.subject==sender &&factRepresentsTechnique(fact,Technique)) factId=fact.id;
        fixture=sim.captureSnapshot();
        if(factId){
            assert(after.civilization.knowledge.knowsAtLeast(Technique,KnowledgeLevel::Reproducible));
            std::cout<<"physical_discovery seed="<<seed<<" actor="<<sender
                <<" minute="<<sim.world().minute<<" paid_flint="<<2*attempt<<" fact="<<factId<<'\n';
        }else ++fixture.world.minute;
    }
    assert(factId!=0);
    const auto* origin=sim.socialKnowledge().findReceipt(sender,factId);
    assert(origin &&origin->source==MemorySource::DirectWitness &&origin->immediateSource==sender
        &&origin->originWitness==sender &&origin->transmissionPath==std::vector<CharacterId>{sender});
    for(const auto id:{receiver,unobserved}){
        assert(!sim.socialKnowledge().hasReceipt(id,factId));
        assert(!resident(sim,id).beliefs.find(sender,techniqueFactProposition(Technique)));
    }

    for(auto& [id,r]:fixture.runtime){
        clearAction(r);
        r.socialCooldownUntilMinute=fixture.world.minute+900;
        if(id!=sender &&id!=receiver) r.plan.push_back({ActionType::Idle,0,120});
    }
    fixture.runtime.at(receiver).pos={1,0};
    const auto cadence=KnowledgeTeachingDecisionIntervalMinutes;
    fixture.world.minute=(fixture.world.minute/cadence+1)*cadence-1;
    trust(fixture.relationships,receiver,sender,1.0);
    assert(sim.restoreSnapshot(fixture,&error));
    sim.step(); // Production Core scheduler, not a prefilled teaching action.
    const auto pending=sim.observePendingContextAction(sender);
    assert(pending.active&&pending.kind==ContextActionKind::KnowledgeTeaching
        &&pending.targetResident==receiver&&pending.technique==Technique);
    assert(!sim.socialKnowledge().hasReceipt(receiver,factId));
    return {encode(sim.captureSnapshot()),sender,receiver,unobserved,factId,pending};
}

Bytes run(const Scenario& scenario,bool received,bool quiet=false)
{
    const auto& [initial,sender,receiver,unobserved,factId,pending]=scenario;
    SimulationStateSnapshot decoded;
    std::string error;
    assert(decodeSimulationSnapshot(initial,decoded,&error));
    const int actualMinute=decoded.world.minute;
    if(!received){
        trust(decoded.relationships,receiver,sender,0);
        const auto reset=decoded;
        trust(decoded.relationships,receiver,sender,1);
        assert(encode(decoded)==initial);
        decoded=reset;
    }
    Simulation sim(1);
    assert(sim.restoreSnapshot(decoded,&error));
    sim.setExternalPhysicalExecution(true);
    std::vector<CoreContextOutcomeEvent> outcomes;
    sim.onCoreContextOutcome([&](const auto& e){outcomes.push_back(e);});
    assert(!sim.completeExternalContextAction(sender,pending.token,{10,0}));
    assert(outcomes.empty()&&!sim.socialKnowledge().hasReceipt(receiver,factId));
    assert(sim.completeExternalContextAction(sender,pending.token,{0,0}));
    assert(outcomes.size()==1);
    assert(sim.observeRecentSocialEvents().empty()); // Do not fabricate a general dialogue event.
    const auto& event=outcomes.front();
    assert(event.token==pending.token &&event.actor==sender &&event.target==receiver
        &&event.minute==actualMinute &&event.kind==ContextActionKind::KnowledgeTeaching);
    const auto proposition=techniqueFactProposition(Technique);
    const auto request=[&](CharacterId id){return sim.observeCognitiveRequest(id,CognitiveTriggerKind::Reflection);};
    const auto direct=request(sender),heard=request(receiver),privateView=request(unobserved);
    const auto* senderEvidence=memoryFor(direct,proposition);
    assert(senderEvidence &&senderEvidence->source==MemorySource::DirectWitness
        &&senderEvidence->sourceCharacter==sender&&senderEvidence->witnessed);
    const auto* receiverEvidence=memoryFor(heard,proposition);
    const auto* learned=sim.socialKnowledge().findReceipt(receiver,factId);
    const auto* receiverBelief=resident(sim,receiver).beliefs.find(sender,proposition);
    assert(!sim.socialKnowledge().hasReceipt(unobserved,factId)
        &&!resident(sim,unobserved).beliefs.find(sender,proposition)
        &&!memoryFor(privateView,proposition));
    const auto resultingLevel=resident(sim,receiver).civilization.knowledge.level(Technique);
    if(received){
        assert(event.code==CoreContextOutcomeCode::TeachingAdvanced
            ||event.code==CoreContextOutcomeCode::TeachingComprehensionFailed);
        assert(learned&&learned->source==MemorySource::ToldByOther&&learned->originWitness==sender
            &&learned->immediateSource==sender&&learned->learnedMinute==actualMinute);
        const std::vector<CharacterId> path{sender,receiver};
        assert(learned->transmissionPath==path);
        assert(receiverEvidence &&receiverEvidence->source==MemorySource::ToldByOther
            &&receiverEvidence->sourceCharacter==sender&&!receiverEvidence->witnessed
            &&receiverEvidence->minute==actualMinute);
        assert(receiverBelief&&receiverBelief->confidence>0
            &&receiverBelief->supportCount==1&&receiverBelief->contradictionCount==0);
        assert(resultingLevel==KnowledgeLevel::Observed||resultingLevel==KnowledgeLevel::Hypothesized);
        assert(learned->confidence<sim.socialKnowledge().findReceipt(sender,factId)->confidence);
    }else{
        assert(event.code==CoreContextOutcomeCode::TeachingClarityFailed);
        assert(!learned&&!receiverEvidence&&!receiverBelief&&resultingLevel==KnowledgeLevel::Unknown);
    }
    // Detect global tech unlocks with a separate physical-execution control.
    // Equal material is made available to both copies. A heard statement is
    // not a manufactured item nor reproducible working knowledge.
    auto proofWorld=sim.captureSnapshot().world;
    auto senderCopy=resident(sim,sender);
    auto receiverCopy=resident(sim,receiver);
    const auto prepare=[](Character& c){
        c.civilization.inventory=Inventory{};
        c.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Flint,2,.6,1.0});
    };
    prepare(senderCopy);
    prepare(receiverCopy);
    CivilizationUtilityDecision craft;
    craft.intent=CivilizationIntent::Craft;
    craft.technique=Technique;
    const auto qualified=executeCivilizationDecisionAtPosition(proofWorld,senderCopy,craft,{0,0});
    assert(qualified.executed&&qualified.success&&qualified.event.quantity==1);
    assert(senderCopy.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Flint)==0);
    const auto unauthorized=executeCivilizationDecisionAtPosition(proofWorld,receiverCopy,craft,{1,0});
    assert(!unauthorized.executed&&!unauthorized.success);
    assert(receiverCopy.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Flint)==2);

    const auto output=encode(sim.captureSnapshot());
    SimulationStateSnapshot replay;
    assert(decodeSimulationSnapshot(output,replay,&error));
    Simulation restored(1);
    assert(restored.restoreSnapshot(replay,&error));
    assert(encode(restored.captureSnapshot())==output);
    if(!quiet)
        std::cout<<"meeting sender="<<sender<<" receiver="<<receiver<<" outside="<<unobserved
            <<" token="<<pending.token<<" minute="<<actualMinute
            <<" outcome="<<coreContextOutcomeCodeName(event.code)
            <<" receipt="<<(learned?1:0)<<" confidence="<<(learned?learned->confidence:0)
            <<" belief_confidence="<<(receiverBelief?receiverBelief->confidence:0)
            <<" learner_level="<<static_cast<int>(resultingLevel)
            <<" distance_rejected=1 outside_uninformed=1 craft_unlock=0 replay_bytes="<<output.size()<<'\n';
    return output;
}
}

int main()
{
    std::cout<<std::fixed<<std::setprecision(6);
    const auto scenario=setup();
    const auto received=run(scenario,true);
    assert(run(scenario,true,true)==received);
    const auto denied=run(scenario,false);
    assert(run(scenario,false,true)==denied);
    assert(received!=denied);
}
