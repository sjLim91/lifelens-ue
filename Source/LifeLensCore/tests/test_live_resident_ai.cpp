#include <cassert>
#include <algorithm>
#include <string>

#include "lifelens/Simulation.h"
#include "lifelens/ArtifactInvention.h"
#include "lifelens/WebClientBridge.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/ResidentCivilizationOutcomeLearning.h"
#include "lifelens/ResidentContextOutcomeLearning.h"

using namespace lifelens;

static std::string receipt(WebClientBridge& bridge,const std::string& actor,
    const std::string& trigger="Reflection"){
    const auto json=bridge.cognitiveRequestJson(actor,trigger);
    const std::string key="\"contextFingerprint\":\"";
    const auto begin=json.find(key);
    if(begin==std::string::npos)return {};
    const auto value=begin+key.size();
    return json.substr(value,json.find('"',value)-value);
}

static std::string encodedSnapshot(const SimulationStateSnapshot& snapshot)
{
    std::vector<std::uint8_t> bytes;
    std::string error;
    assert(encodeSimulationSnapshot(snapshot,bytes,&error));
    constexpr char digits[]=
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    std::string encoded;
    for(std::size_t i=0;i<bytes.size();i+=3){
        const auto word=(static_cast<std::uint32_t>(bytes[i])<<16)
            |(i+1<bytes.size()?static_cast<std::uint32_t>(bytes[i+1])<<8:0)
            |(i+2<bytes.size()?bytes[i+2]:0);
        encoded.push_back(digits[(word>>18)&63]);
        encoded.push_back(digits[(word>>12)&63]);
        encoded.push_back(i+1<bytes.size()?digits[(word>>6)&63]:'=');
        encoded.push_back(i+2<bytes.size()?digits[word&63]:'=');
    }
    return encoded;
}

static bool submitRepeatedFailure(const SimulationStateSnapshot& snapshot,
    const std::string& receiptTrigger="RepeatedFailure")
{
    WebClientBridge bridge;
    assert(bridge.restoreSnapshotBase64(encodedSnapshot(snapshot)));
    const auto actor=std::to_string(snapshot.world.characters.front().id);
    return bridge.submitLocalCognitiveProposal(actor,snapshot.world.minute,
        std::to_string(snapshot.world.seed),"AcquireMaterials",0.75,"",
        "controlled-bridge-regression","RepeatedFailure",
        receipt(bridge,actor,receiptTrigger));
}

static void repeatedFailureBridgeRegression()
{
    // Controlled execution/bridge regression, NOT an unmodified New Game
    // witness or Qwen inference. A competitor really harvests a natural
    // source; two subsequent Core extraction attempts fail without inventory
    // grants or fabricated success. Their own outcomes authorize reflection.
    Simulation simulation(874213954);
    simulation.setupNewGame();
    auto state=simulation.captureSnapshot();
    assert(!submitRepeatedFailure(state));
    CivilizationUtilityDecision gather;
    gather.intent=CivilizationIntent::Gather;
    gather.material=MaterialKind::Stone;
    GridPos target{};
    for(const auto& node:state.world.resourceNodes){
        if(node.material==gather.material &&node.quantity>0
           &&resolveCivilizationResourceAccessGridPosition(state.world,node.id,target)){
            gather.resourceNode=node.id;
            gather.quantity=node.quantity;
            break;
        }
    }
    assert(gather.resourceNode!=0);
    auto& actor=state.world.characters.front();
    // First, record this same resident actually collecting stone from a
    // different physical source. Subsequent failures are at the depleted one.
    bool foundPriorSuccess=false;
    for(const auto& node:state.world.resourceNodes){
        GridPos priorPosition{};
        if(node.id==gather.resourceNode ||node.material!=gather.material
           ||node.quantity<1
           ||!resolveCivilizationResourceAccessGridPosition(state.world,node.id,priorPosition))
            continue;
        auto prior=gather;
        prior.resourceNode=node.id;
        prior.quantity=1;
        const auto actual=executeCivilizationDecisionAtPosition(
            state.world,actor,prior,priorPosition);
        if(!actual.executed ||!actual.success ||actual.event.quantity!=1) continue;
        rememberCivilizationAttemptOutcome(actor,prior,state.world.minute,true);
        foundPriorSuccess=true;
        break;
    }
    assert(foundPriorSuccess);
    ++state.world.minute;
    const auto depleted=executeCivilizationDecisionAtPosition(
        state.world,state.world.characters.at(1),gather,target);
    assert(depleted.executed &&depleted.success);
    gather.quantity=1;
    for(int attempt=0;attempt<2;++attempt){
        const auto result=executeCivilizationDecisionAtPosition(
            state.world,actor,gather,target);
        assert(!result.success &&result.event.quantity==0);
        rememberCivilizationAttemptOutcome(actor,gather,state.world.minute,
            result.success,diagnoseResidentGatherFailure(state.world,actor,gather,target));
        if(attempt==0){
            assert(!submitRepeatedFailure(state));
            ++state.world.minute;
        }
    }
    assert(submitRepeatedFailure(state));
    assert(!submitRepeatedFailure(state,"Reflection"));

    // Compare the two requests restored from the exact same binary save.
    // The mild neutral memories are a controlled context-window pressure,
    // not fabricated physical results. Both recovery failures and the older
    // success above were produced by the actual Core executor and writer.
    auto crowded=state;
    for(int i=0;i<12;++i){
        MemoryRecord incidental;
        incidental.minute=crowded.world.minute;
        incidental.what="neutral recall pressure "+std::to_string(i);
        incidental.importance=0.52;
        incidental.tags={"test-unrelated"};
        crowded.world.characters.front().memory.add(std::move(incidental));
    }
    WebClientBridge recallBridge;
    assert(recallBridge.restoreSnapshotBase64(encodedSnapshot(crowded)));
    const auto actorId=std::to_string(actor.id);
    const std::string successText="실제 문명 행동 Civilization:Gather:Stone 수행에 성공했다";
    const auto ordinaryRecall=recallBridge.cognitiveRequestJson(actorId,"Reflection");
    const auto recoveryRecall=recallBridge.cognitiveRequestJson(actorId,"RepeatedFailure");
    assert(!ordinaryRecall.empty() &&ordinaryRecall.find(successText)==std::string::npos);
    assert(recoveryRecall.find(successText)!=std::string::npos);
    assert(submitRepeatedFailure(crowded));
    const auto outcome=[](const MemoryRecord& memory){
        return memory.tags.size()==3 &&memory.tags[0]=="action_experience"
            &&memory.tags[1]=="Civilization:Gather:Stone";
    };
    auto invalid=state;
    for(auto& memory:invalid.world.characters.front().memory.entries)
        if(outcome(memory)) memory.source=MemorySource::ToldByOther;
    assert(!submitRepeatedFailure(invalid));
    invalid=state;
    for(auto& memory:invalid.world.characters.front().memory.entries)
        if(outcome(memory)) memory.sourceCharacter=state.world.characters.at(1).id;
    assert(!submitRepeatedFailure(invalid));
    invalid=state;
    for(auto& memory:invalid.world.characters.front().memory.entries)
        if(outcome(memory)) memory.what="모델이 실패했다고 주장했다";
    assert(!submitRepeatedFailure(invalid));
    invalid=state;
    for(auto& memory:invalid.world.characters.front().memory.entries)
        if(outcome(memory)) memory.minute=invalid.world.minute;
    assert(!submitRepeatedFailure(invalid));
    invalid=state;
    invalid.world.minute+=1441;
    assert(!submitRepeatedFailure(invalid));

    // A real later successful extraction ends the action's failure streak.
    ++state.world.minute;
    bool recovered=false;
    for(const auto& node:state.world.resourceNodes){
        if(node.material!=gather.material ||node.quantity<=0
           ||!resolveCivilizationResourceAccessGridPosition(state.world,node.id,target))
            continue;
        gather.resourceNode=node.id;
        const auto result=executeCivilizationDecisionAtPosition(state.world,actor,gather,target);
        if(!result.success) continue;
        rememberCivilizationAttemptOutcome(actor,gather,state.world.minute,result.success);
        recovered=true;
        break;
    }
    assert(recovered &&!submitRepeatedFailure(state));

    // Typed Core context records use distinct tokens AND the same partner.
    // This is an isolated contract fixture, not simulated social success.
    state=simulation.captureSnapshot();
    auto& social=state.world.characters.front();
    CoreContextOutcomeEvent event;
    event.actor=social.id;
    event.target=state.world.characters.at(1).id;
    event.kind=ContextActionKind::KnowledgeTeaching;
    event.code=CoreContextOutcomeCode::TeachingRejected;
    event.minute=state.world.minute;
    event.token=111;
    rememberCoreContextExperience(social,event);
    event.minute=++state.world.minute;
    event.token=112;
    rememberCoreContextExperience(social,event);
    assert(submitRepeatedFailure(state));
    invalid=state;
    for(auto& memory:invalid.world.characters.front().memory.entries)
        if(memory.tags.size()==3 &&memory.tags[1]=="CoreContext:Teaching")
            memory.where="core-context-token:111";
    assert(!submitRepeatedFailure(invalid));
    event.code=CoreContextOutcomeCode::TeachingAdvanced;
    event.minute=++state.world.minute;
    event.token=113;
    rememberCoreContextExperience(social,event);
    assert(!submitRepeatedFailure(state));
}

struct RepeatedCompositionArm {
 SimulationStateSnapshot snapshot;
 int recordedFailures=0;
 int paidFailures=0;
 int totalPaid=0;
};
static RepeatedCompositionArm composeArm(WorldSeed seed,int attempts,int paidMask){
 auto rules=DefaultSimulationRuleset;
 rules.needs.hungerPerMinute=rules.needs.thirstPerMinute=rules.needs.sleepPerMinute=0;
 rules.needs.bladderPerMinute=rules.needs.hygienePerMinute=0;
 Simulation sim(seed,0,CurrentWorldGenerationVersion,rules);
 sim.setupNewGame();
 auto input=sim.captureSnapshot();
 const auto id=input.world.characters.front().id;
 input.world.characters.front().civilization.inventory=Inventory{};
 input.world.characters.front().civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Stone,2,.60,1});
 for(std::size_t i=1;i+1<input.world.characters.size();++i)input.world.characters[i].alive=false;
 std::string key;
 for(int i=0;i<attempts;++i){
    auto& actor=input.world.characters.front();
    auto& holder=input.world.characters.back();
    actor.needs=holder.needs={.02,.02,.02,.02,.02};
    actor.civilization.craftingSkill=.9;actor.personality.curiosity=.95;
    auto& runtime=input.runtime.at(id);
    runtime.plan.clear();runtime.actionIndex=0;runtime.goal=Goal::Idle;runtime.pendingContext.clear();
    const int want=i==0?2:1;
    const int held=actor.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Stone);
    if(held>want) assert(actor.civilization.inventory.transferTo(holder.civilization.inventory,ItemKind::RawMaterial,MaterialKind::Stone,held-want));
    else if(held<want) assert(holder.civilization.inventory.transferTo(actor.civilization.inventory,ItemKind::RawMaterial,MaterialKind::Stone,want-held));
    const auto proposal=proposeArtifact(actor);
    assert(proposal);
    auto& p=runtime.pendingContext;
    p.token=input.nextContextActionToken++;p.kind=ContextActionKind::Civilization;p.issuedMinute=input.world.minute;
    p.civilization.intent=CivilizationIntent::Experiment;p.civilization.experiment=ExperimentKind::ComposeMaterials;
    p.civilization.resourceNode=artifactDesignId(proposal->design);p.civilization.material=MaterialKind::Stone;
    p.civilization.quantity=std::ceil(measureArtifact(proposal->design).work);
    const auto token=p.token;const auto identity=civilizationActionExperienceKey(p.civilization);
    if(!key.empty()) assert(key==identity);
    key=identity;
    if((paidMask&(1<<i))==0)
     assert(actor.civilization.inventory.transferTo(holder.civilization.inventory,ItemKind::RawMaterial,MaterialKind::Stone,want));
    std::string error;
    std::vector<std::uint8_t> old;
    SimulationStateSnapshot decoded;
    assert(encodeSimulationSnapshot(input,old,&error) && decodeSimulationSnapshot(old,decoded,&error)
           &&sim.restoreSnapshot(decoded,&error));
    for(int j=0;j<30 &&sim.observePendingContextAction(id).token==token;++j)sim.step();
    assert(sim.observePendingContextAction(id).token!=token);
    input=sim.captureSnapshot();
    if(i+1<attempts){
      // Let the checked invention cooldown elapse through actual Core time;
      // the fixture is idle so no competing work issues a Compose token.
      auto& rest=input.runtime.at(id);
      rest.plan={{ActionType::Idle,0,60}};rest.actionIndex=0;rest.goal=Goal::Idle;
      assert(sim.restoreSnapshot(input));
      for(int j=0;j<49;++j)sim.step();
      input=sim.captureSnapshot();
    }
 }
 RepeatedCompositionArm out;
 for(const auto& m:input.world.characters.front().memory.entries)
   if(m.tags.size()==3&&m.tags[0]=="action_experience"&&m.tags[1]==key&&m.tags[2]=="failure"
      &&m.source==MemorySource::DirectWitness&&m.witnessed)++out.recordedFailures;
 for(const auto& e:input.world.characters.front().civilization.invention.ledger)
   if(e.rawUnits>0){out.totalPaid+=e.rawUnits;if(e.kind==ArtifactEventKind::Failed)++out.paidFailures;}
 out.snapshot=std::move(input);return out;
}
static void repeatedPaidCompositionBridgeRegression()
{
    // Real same-design outcomes from three saved controlled arms. A
    // refusal is retained but does not represent a paid experiment.
    constexpr WorldSeed seed=4;
    for(const int paidMask:{0,1,3}){
        const auto sample=composeArm(seed,2,paidMask);
        const int expectedPaid=paidMask==0 ? 0 : paidMask==1 ? 1 : 2;
        assert(sample.recordedFailures==2);
        assert(sample.paidFailures==expectedPaid && sample.totalPaid==expectedPaid);
        assert(submitRepeatedFailure(sample.snapshot)==(expectedPaid==2));
    }
}


static void verifyArtifactRecordCapacityInLiveCore()
{
    // Controlled later-world inventory; normal Core chooses and executes,
    // rather than the fixture supplying an action or crediting a record.
    auto rules=DefaultSimulationRuleset;
    rules.needs.hungerPerMinute=rules.needs.thirstPerMinute=rules.needs.sleepPerMinute=0;
    rules.needs.bladderPerMinute=rules.needs.hygienePerMinute=0;
    for(const int scenario:{0,1,2}){
        const bool readAtCapacity=scenario==2;
        const int heldRecords=scenario==0?31:32;
        Simulation live(874213954,0,CurrentWorldGenerationVersion,rules);
        live.setupNewGame();
        GridPos start{}; assert(live.runtimePosition(1,start));
        auto state=live.captureSnapshot();
        for(auto& c:state.world.characters){
            c.needs={.01,.01,.01,.01,.01};
            if(c.id!=1)c.alive=false;
        }
        state.world.wildlifeEnabled=false;
        state.world.wildlifePopulations.clear();
        state.world.storageSites.clear();
        state.world.facilities.clear();
        const auto center=chunkCoordForGrid(start);
        for(int y=-ResourceExplorationMaxRadiusChunks;y<=ResourceExplorationMaxRadiusChunks;++y){
            for(int x=-ResourceExplorationMaxRadiusChunks;x<=ResourceExplorationMaxRadiusChunks;++x){
                state.world.materializeNaturalChunk({center.x+x,center.y+y});
            }
        }
        for(auto& n:state.world.resourceNodes){
            n.quantity=0;
            for(auto& t:n.trees)t.remainingWood=0;
        }
        auto& actor=state.world.characters.front();
        assert(actor.id==1);
        actor.civilization.inventory=Inventory{};
        actor.civilization.inventory.add({ItemKind::RecordTablet,MaterialKind::Clay,1,.5,1.0});
        actor.personality.curiosity=.05;
        actor.personality.sociability=.05;
        std::uint64_t readDesign=0;
        std::uint64_t recordDesign=0;
        for(int i=0;i<33;++i){
            const ArtifactDesign d{{{i<18?MaterialKind::Stone:MaterialKind::Wood,
                static_cast<ArtifactShape>((i%18)/3),ArtifactJoint::Integral,i%3+1}}};
            assert(validArtifactDesign(d));
            if(i<heldRecords)
                actor.civilization.inventory.artifactRecords.push_back({d,actor.id,state.world.minute});
            if(i==heldRecords)recordDesign=artifactDesignId(d);
            if(readAtCapacity &&i==0){
                readDesign=artifactDesignId(d);
                continue;
            }
            auto* t=rememberArtifactDesign(actor,d,state.world.minute,actor.id,
                actor.id,ArtifactKnowledgeSource::Experiment);
            assert(t);
            t->trials=t->successes=1;
            t->confidence=.9;
        }
        const auto bytes=[](const Simulation& sim){
            std::vector<std::uint8_t> out;
            assert(encodeSimulationSnapshot(sim.captureSnapshot(),out));
            return out;
        };
        std::vector<std::uint8_t> initial;
        assert(encodeSimulationSnapshot(state,initial));
        SimulationStateSnapshot decoded;
        assert(decodeSimulationSnapshot(initial,decoded));
        assert(live.restoreSnapshot(decoded));
        assert(bytes(live)==initial);
        int recordTokens=0;
        int readTokens=0;
        std::uint64_t lastToken=0;
        Simulation replay(1,0,CurrentWorldGenerationVersion,rules);
        for(int i=0;i<45;++i){
            live.step();
            const auto pending=live.captureSnapshot().runtime.at(1).pendingContext;
            if(pending.kind==ContextActionKind::Civilization &&pending.token!=lastToken){
                lastToken=pending.token;
                if(pending.civilization.experiment==ExperimentKind::RecordArtifact){
                    ++recordTokens;
                    assert(pending.civilization.resourceNode==recordDesign);
                }
                if(pending.civilization.experiment==ExperimentKind::ReadArtifactRecord){
                    ++readTokens;
                    assert(pending.civilization.resourceNode==readDesign);
                }
            }
            if(i==0){
                const auto afterSelection=bytes(live);
                assert(decodeSimulationSnapshot(afterSelection,decoded));
                assert(replay.restoreSnapshot(decoded));
                assert(bytes(replay)==afterSelection);
            }else{
                replay.step();
            }
        }
        assert(bytes(live)==bytes(replay));
        const auto& result=live.world().characters.front().civilization;
        assert(result.inventory.artifactRecords.size()==32);
        assert(result.inventory.count(ItemKind::RecordTablet,MaterialKind::Clay)==(scenario==0?0:1));
        assert(recordTokens==(scenario==0?1:0));
        assert(readTokens==(readAtCapacity?1:0));
        if(scenario==0){
            assert(artifactDesignId(result.inventory.artifactRecords.back().design)==recordDesign);
        }
        if(readAtCapacity){
            const auto learned=std::find_if(result.invention.techniques.begin(),
                result.invention.techniques.end(),[&](const auto& t){
                    return artifactDesignId(t.design)==readDesign;
                });
            assert(learned!=result.invention.techniques.end() &&learned->demonstrations==1);
        }
    }
}

int main()
{
    verifyArtifactRecordCapacityInLiveCore();
    repeatedFailureBridgeRegression();
    repeatedPaidCompositionBridgeRegression();
    // Browser-to-Core submission never accepts invented actors, intents,
    // world identity, oversized delays, illegal targets or duplicate minutes.
    WebClientBridge bridge;
    assert(bridge.newGame("874213954","",CurrentWorldGenerationVersion));
    const std::string actor="1";
    const std::string worldSeed="874213954";
    assert(!bridge.submitLocalCognitiveProposal(
        actor,480,"another-world","ImproveFoodSecurity",0.75,"","hash","Reflection",receipt(bridge,actor)));
    assert(!bridge.submitLocalCognitiveProposal(
        actor,480,worldSeed,"InventFood",0.75,"","hash","Reflection",receipt(bridge,actor)));
    assert(!bridge.submitLocalCognitiveProposal(
        actor,480,worldSeed,"CooperateWithResident",0.75,"999999","hash","Reflection",receipt(bridge,actor)));
    assert(!bridge.submitLocalCognitiveProposal(
        actor,480,worldSeed,"ImproveFoodSecurity",2.0,"","hash","Reflection",receipt(bridge,actor)));
    assert(bridge.submitLocalCognitiveProposal(
        actor,480,worldSeed,"ImproveFoodSecurity",0.75,"","hash","Reflection",receipt(bridge,actor)));
    assert(!bridge.submitLocalCognitiveProposal(
        actor,480,worldSeed,"ImproveFoodSecurity",0.75,"","hash","Reflection",receipt(bridge,actor)));

    bridge.runMinutes(97);
    assert(!bridge.submitLocalCognitiveProposal(
        actor,480,worldSeed,"ImproveWaterSecurity",0.75,"","hash","Reflection",receipt(bridge,actor)));
    WebClientBridge empty;
    assert(!empty.submitLocalCognitiveProposal(
        actor,480,worldSeed,"ImproveFoodSecurity",0.75,"","hash","Reflection",receipt(bridge,actor)));

    // AI can choose WHOM to approach in real Core planning, despite stronger
    // optional competitors. The two simulations differ by one accepted,
    // serialized proposal; no resources, Needs or position are directly edited.
    Simulation withAI(417123);
    withAI.setupNewGame();
    SimulationStateSnapshot initial=withAI.captureSnapshot();
    assert(initial.world.minute==480);
    assert(initial.world.characters.size()==4);
    const CharacterId self=initial.world.characters[0].id;
    const CharacterId nearby=initial.world.characters[1].id;
    const CharacterId preferred=initial.world.characters[2].id;
    for(auto& c:initial.world.characters)
        c.needs={0.01,0.01,0.01,0.01,0.01};

    Relationship& strongest=initial.relationships.getOrCreate(self,nearby);
    strongest.affection=0.96;
    strongest.trust=0.96;
    strongest.comfort=0.96;
    strongest.familiarity=0.96;
    Relationship& desired=initial.relationships.getOrCreate(self,preferred);
    desired.affection=0.55;
    desired.trust=0.55;
    desired.comfort=0.55;
    desired.familiarity=0.55;

    Simulation baseline(417123);
    std::string error;
    assert(baseline.restoreSnapshot(initial,&error));
    assert(withAI.restoreSnapshot(initial,&error));

    const CognitiveRequest request=withAI.observeCognitiveRequest(
        self,CognitiveTriggerKind::Reflection);
    CognitiveProposal proposal;
    proposal.actor=self;
    proposal.intent=CognitiveIntentKind::CooperateWithResident;
    proposal.targetResident=preferred;
    proposal.priority=0.90;
    assert(withAI.acceptCognitiveProposal(
        request,proposal,"local-shared-model","local-001"));

    // Accepted intent is persisted as Core input and changes actual planning.
    Simulation restored(417123);
    assert(restored.restoreSnapshot(withAI.captureSnapshot(),&error));
    withAI.step();
    restored.step();
    baseline.step();

    const auto selected=withAI.observePendingContextAction(self);
    const auto replayed=restored.observePendingContextAction(self);
    assert(selected.active);
    assert(selected.kind==ContextActionKind::Social);
    assert(selected.targetResident==preferred);
    assert(replayed.active);
    assert(replayed.targetResident==selected.targetResident);
    assert(replayed.token==selected.token);

    const auto ordinary=baseline.observePendingContextAction(self);
    assert(!ordinary.active
           ||ordinary.kind!=ContextActionKind::Social
           ||ordinary.targetResident!=preferred);
    assert(withAI.world().characters[0].needs.hunger
           ==baseline.world().characters[0].needs.hunger);

    // Only a real completed action may become personal firsthand evidence.
    // The model's target and Core-validated context fingerprint are linked
    // to the same pending token; no model text can forge a trust result.
    const auto beforeExecution=withAI.captureSnapshot();
    const auto pendingIt=beforeExecution.runtime.find(self);
    assert(pendingIt!=beforeExecution.runtime.end());
    const auto& link=pendingIt->second.pendingContext.autonomousGoal;
    assert(link.active());
    assert(link.token==selected.token);
    assert(link.actor==self &&link.target==preferred);
    assert(link.contextFingerprint==cognitiveRequestFingerprint(request));
    assert(link.intent==SocialIntent::Approach);
    const auto& traces=withAI.cognitiveCausalJournal();
    assert(!traces.empty() &&traces.back().accepted &&traces.back().origin.actor==self);
    assert(!traces.back().steps.empty() &&traces.back().steps.back().token==selected.token);
    assert(traces.back().steps.back().source==CognitiveTraceSource::Planner);
    for(const auto& m:withAI.world().characters[0].memory.entries){
        assert(m.tags.empty() ||m.tags[0]!="goal_action_feedback");
    }

    // Persistence before execution retains the exact observation token.
    std::vector<std::uint8_t> bytes;
    assert(encodeSimulationSnapshot(beforeExecution,bytes,&error));
    SimulationStateSnapshot loaded;
    assert(decodeSimulationSnapshot(bytes,loaded,&error));
    Simulation persisted(417123);
    assert(persisted.restoreSnapshot(loaded,&error));
    const auto persistedLink=
        persisted.captureSnapshot().runtime.at(self).pendingContext.autonomousGoal;
    assert(persistedLink.token==link.token);
    assert(persistedLink.contextFingerprint==link.contextFingerprint);

    withAI.setExternalPhysicalExecution(true);
    persisted.setExternalPhysicalExecution(true);
    assert(withAI.completeExternalContextAction(
        self,selected.token,selected.targetPos));
    assert(persisted.completeExternalContextAction(
        self,selected.token,selected.targetPos));

    const Character& experienced=withAI.world().characters[0];
    const Character& replayExperience=persisted.world().characters[0];
    bool observed=false;
    for(const auto& m:experienced.memory.entries){
        if(m.tags.size()==3 &&m.tags[0]=="goal_action_feedback"
           &&m.tags[1]=="self_trust" &&m.tags[2]=="Approach"
           &&m.who==preferred &&m.source==MemorySource::DirectWitness){
            observed=true;
            assert(m.witnessed);
            bool same=false;
            for(const auto& rm:replayExperience.memory.entries)
                if(rm.tags==m.tags &&rm.who==m.who &&rm.what==m.what)
                    same=true;
            assert(same);
        }
    }
    assert(observed);
    const auto nextThought=withAI.observeCognitiveRequest(
        self,CognitiveTriggerKind::Reflection);
    bool personallyLearned=false;
    for(const auto& memory:nextThought.memories)
        if(memory.source==MemorySource::DirectWitness
           && memory.who==preferred
           &&std::find(memory.tags.begin(),memory.tags.end(),
                         "goal_action_feedback")!=memory.tags.end())
            personallyLearned=true;
    assert(personallyLearned);
    return 0;
}
