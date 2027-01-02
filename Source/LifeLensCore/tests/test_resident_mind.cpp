#include <algorithm>
#include <cassert>
#include <climits>
#include <cstdlib>
#include <iostream>
#include <set>
#include <vector>
#include "lifelens/ResidentMind.h"
#include "lifelens/ResidentCivilizationOutcomeLearning.h"
#include "lifelens/ResidentContextOutcomeLearning.h"
#include "lifelens/ResidentSensedResourceAgency.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/WebClientBridge.h"
#include "lifelens/MemoryAttribution.h"

using namespace lifelens;

// An actual step records only the observed point, not the zero placeholder
// used by an older civilization resource row. Leave an unpaired origin real.
static void verifyGeneratedResourceWitnessPosition()
{
    Simulation start(874213954,0,CurrentWorldGenerationVersion);
    start.setupNewGame();
    const auto initial=start.captureSnapshot();
    constexpr ResourceNodeId generated=4942088878575105140ULL,origin=910382832;
    const GridPos actual{1126,538};
    for(const bool legacy:{false,true}) for(const bool atOrigin:{false,true}){
        auto state=initial;
        auto& nodes=state.world.resourceNodes;
        const auto live=std::find_if(nodes.begin(),nodes.end(),[&](const auto& n){return n.id==generated;});
        assert(live!=nodes.end() &&sameGridPos(live->pos,actual));
        auto unpaired=*live;unpaired.id=origin;unpaired.pos={};
        if(legacy) live->pos={};
        nodes.push_back(unpaired);
        auto& r=state.runtime.at(1);
        r.pos=atOrigin?GridPos{}:actual;
        r.goal=Goal::Idle;r.plan={{ActionType::Idle,0,3}};
        auto& actor=state.world.characters.front();
        assert(actor.id==1 &&state.world.minute==480);
        actor.needs={.01,.01,.01,.01,.01};actor.memory.entries.clear();
        Simulation sim(state.world.seed);assert(sim.restoreSnapshot(state));
        sim.step();
        const auto& entries=sim.world().characters.front().memory.entries;
        const auto witnessed=[&](ResourceNodeId id){
            return std::any_of(entries.begin(),entries.end(),[&](const auto& m){
                return m.tags.size()>=4 &&m.tags[0]=="mind_perception_v1"
                    &&m.tags[1]=="시각" &&m.tags[2]=="resource"
                    &&m.tags[3]=="subject:"+std::to_string(id) &&m.who==1
                    &&m.minute==480 &&m.source==MemorySource::DirectWitness &&m.witnessed
                    &&m.where==(atOrigin?"grid:0,0":"grid:1126,538");
            });
        };
        assert(witnessed(generated)==!atOrigin);
        assert(witnessed(origin)==atOrigin);
    }
}

static void verifyPaidCompositionRecall()
{
    auto rules=DefaultSimulationRuleset;
    rules.needs.hungerPerMinute=rules.needs.thirstPerMinute=rules.needs.sleepPerMinute=0;
    rules.needs.bladderPerMinute=rules.needs.hygienePerMinute=0;
    Simulation sim(18,0,CurrentWorldGenerationVersion,rules);
    sim.setupNewGame();
    auto initial=sim.captureSnapshot();
    auto& creator=initial.world.characters.front();
    assert(creator.id==1);
    creator.civilization.inventory=Inventory{};
    creator.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Stone,2,.60,1});
    creator.needs={.02,.02,.02,.02,.02};
    creator.civilization.craftingSkill=.9;creator.personality.curiosity=.95;
    const auto proposal=proposeArtifact(creator);assert(proposal);
    auto& runtime=initial.runtime.at(creator.id);
    runtime.plan.clear();runtime.actionIndex=0;runtime.goal=Goal::Idle;runtime.pendingContext.clear();
    auto& pending=runtime.pendingContext;
    pending.token=initial.nextContextActionToken++;pending.kind=ContextActionKind::Civilization;
    pending.issuedMinute=initial.world.minute;
    pending.civilization.intent=CivilizationIntent::Experiment;
    pending.civilization.experiment=ExperimentKind::ComposeMaterials;
    pending.civilization.resourceNode=artifactDesignId(proposal->design);
    pending.civilization.material=MaterialKind::Stone;
    pending.civilization.quantity=static_cast<int>(std::ceil(measureArtifact(proposal->design).work));
    const auto key=civilizationActionExperienceKey(pending.civilization);
    const auto run=[&](SimulationStateSnapshot input,bool unavailable){
        if(unavailable)
            assert(input.world.characters.front().civilization.inventory.transferTo(
               input.world.characters.back().civilization.inventory,ItemKind::RawMaterial,MaterialKind::Stone,2));
        Simulation replay(1,0,CurrentWorldGenerationVersion,rules);
        std::vector<std::uint8_t> bytes,actual,expected;
        SimulationStateSnapshot restored;
        assert(encodeSimulationSnapshot(input,bytes)&&decodeSimulationSnapshot(bytes,restored));
        assert(sim.restoreSnapshot(restored)&&replay.restoreSnapshot(restored));
        for(int i=0;i<20&&sim.observePendingContextAction(1).token==pending.token;++i){
            sim.step();replay.step();
            assert(encodeSimulationSnapshot(sim.captureSnapshot(),actual));
            assert(encodeSimulationSnapshot(replay.captureSnapshot(),expected)&&actual==expected);
        }
        assert(sim.observePendingContextAction(1).token!=pending.token);
        return sim.world().characters.front(); // Isolated copy of Core truth.
    };
    const auto failureMinute=[&](const Character& c){
        const auto rejected=std::find_if(c.memory.entries.begin(),c.memory.entries.end(),[&](const auto& m){
            return m.tags==std::vector<std::string>{"action_experience",key,"failure"}
                &&m.source==MemorySource::DirectWitness&&m.sourceCharacter==c.id&&m.who==c.id&&m.witnessed;
        });
        assert(rejected!=c.memory.entries.end()); // Retain the genuine refusal memory.
        return rejected->minute;
    };
    const auto paid=run(initial,false);
    const int paidMinute=failureMinute(paid);
    const auto& paidLedger=paid.civilization.invention.ledger;
    assert(paidLedger.size()==1 &&paidLedger.front().kind==ArtifactEventKind::Failed);
    assert(paidLedger.front().rawUnits==1 &&paidLedger.front().minute==paidMinute);
    assert(paid.civilization.invention.sequence==1);
    const double charged=residentOptionalCuriosityMultiplier(paid,paidMinute);
    assert(charged<1.0);

    const auto unpaid=run(initial,true);
    const int unpaidMinute=failureMinute(unpaid);
    assert(unpaid.civilization.invention.ledger.empty() &&unpaid.civilization.invention.sequence==0);
    const double neutral=residentOptionalCuriosityMultiplier(unpaid,unpaidMinute);
    std::cout<<"compose recall: paid m"<<paidMinute<<" factor="<<charged
             <<"; no materials m"<<unpaidMinute<<" factor="<<neutral<<std::endl;
    assert(neutral==1.0);
    assert(observeResidentMind(unpaid,unpaidMinute).curiosity==unpaid.personality.curiosity);

    // Controlled chronology: exercise the ordinary bounded ledger eviction
    // using usage records, not synthetic new paid outcomes.
    auto bounded=paid;
    auto& history=bounded.civilization.invention;
    for(int elapsed=1;elapsed<=129;++elapsed){
        auto use=paidLedger.front();use.kind=ArtifactEventKind::Used;use.rawUnits=0;
        use.minute=paidMinute+elapsed;history.record(use);
    }
    assert(history.sequence==1 &&history.ledger.front().minute>paidMinute);
    assert(residentOptionalCuriosityMultiplier(bounded,history.ledger.back().minute)==charged);

    // After the retained-history boundary, the same stock loss is a new real
    // refusal with no evidence of a paid trial, even when old history was lost.
    auto later=initial;later.world.minute=history.ledger.back().minute+60;
    later.world.characters.front().civilization.invention=history;
    later.runtime.at(1).pendingContext.issuedMinute=later.world.minute;
    const auto afterEviction=run(later,true);
    const int laterMinute=failureMinute(afterEviction);
    assert(afterEviction.civilization.invention.sequence==1);
    assert(residentOptionalCuriosityMultiplier(afterEviction,laterMinute)==1.0);

    // A separately conditioned read control with an unrelated paid design
    // at precisely the same minute cannot corroborate the rejected design.
    auto unrelated=unpaid;
    auto event=paidLedger.front();event.minute=unpaidMinute;
    auto distinct=proposal->design;distinct.parts.front().material=MaterialKind::Flint;
    event.design=artifactDesignId(distinct);assert(event.design!=pending.civilization.resourceNode);
    unrelated.civilization.invention.sequence=1;
    unrelated.civilization.invention.record(event);
    assert(residentOptionalCuriosityMultiplier(unrelated,unpaidMinute)==1.0);
    CivilizationUtilityDecision otherExperiment;
    otherExperiment.intent=CivilizationIntent::Experiment;
    otherExperiment.experiment=ExperimentKind::StrikeStone;
    rememberCivilizationAttemptOutcome(unrelated,otherExperiment,unpaidMinute+1,false);
    assert(residentOptionalCuriosityMultiplier(unrelated,unpaidMinute+1)<1.0);
}

static void verifyLocalExchangeOutcomeEvidence()
{
    // Immediate local barter is a Core-executed exchange without a pending
    // context token. Its registered exchange fact is the only provenance,
    // and both physically present residents genuinely experienced it. The
    // mind must treat that exact Core record as a verified personal action
    // outcome instead of discarding it as an unverified lookalike.
    World world(77);
    world.minute=600;
    Character actor;actor.id=1;actor.civilization.character=1;
    actor.personality.curiosity=0.5;actor.personality.riskTolerance=0.5;
    Character partner;partner.id=2;partner.civilization.character=2;
    world.characters={actor,partner};
    Character& trader=world.characters[0];
    rememberVerifiedLocalExchangeExperience(trader,partner.id,world.minute,77);
    assert(trader.memory.entries.size()==1);
    const MemoryRecord localExchange=trader.memory.entries.front();
    assert(localExchange.where=="core-local-exchange-fact:77");
    assert(localExchange.who==partner.id
           &&localExchange.source==MemorySource::DirectWitness
           &&localExchange.witnessed);

    const auto mind=observeResidentMind(trader,world.minute);
    assert(mind.eligibleEpisodes==1 &&mind.summaries.size()==1);
    assert(mind.summaries.front().domain=="person");
    assert(mind.summaries.front().successes==1
           &&mind.summaries.front().failures==0);
    assert(mind.summaries.front().stance>0.0);
    assert(mind.habit>0.0
           &&mind.curiosity>actor.personality.curiosity
           &&mind.riskTolerance>actor.personality.riskTolerance
           &&mind.trust>0.5);
    assert(residentOptionalCuriosityMultiplier(trader,world.minute)>1.0);

    // A fabricated or mislabeled lookalike is not Core exchange evidence.
    const auto forgedMind=[&](const MemoryRecord& memory){
        Character forged;forged.id=1;forged.civilization.character=1;
        forged.personality=actor.personality;
        forged.memory.add(memory);
        return observeResidentMind(forged,world.minute);
    };
    MemoryRecord wrongText=localExchange;
    wrongText.what="물품 교환 완료";
    assert(forgedMind(wrongText).habit==0.0);
    MemoryRecord zeroFact=localExchange;
    zeroFact.where="core-local-exchange-fact:0";
    assert(forgedMind(zeroFact).habit==0.0);
    MemoryRecord tokenText=localExchange;
    tokenText.where="core-context-token:77";
    assert(forgedMind(tokenText).habit==0.0);
    MemoryRecord failureTag=localExchange;
    failureTag.tags[2]="failure";
    assert(forgedMind(failureTag).habit==0.0);

    // The original pending-token CoreContext trade outcome still counts.
    Character pending;pending.id=1;pending.civilization.character=1;
    pending.personality.curiosity=0.5;pending.personality.riskTolerance=0.5;
    rememberCoreContextExperience(pending,{
        pending.id,partner.id,77,world.minute,
        ContextActionKind::Trade,CoreContextOutcomeCode::TradeExchanged
    });
    assert(pending.memory.entries.size()==1);
    assert(pending.memory.entries.front().where=="core-context-token:77");
    assert(observeResidentMind(pending,world.minute).habit>0.0);
    assert(residentOptionalCuriosityMultiplier(pending,world.minute)>1.0);
}

int main(int argc,char** argv)
{
    if(argc>1){
        const int days=std::atoi(argv[1]);
        assert(days>=1 &&days<=1000);
        const auto seed=argc>2?std::strtoull(argv[2],nullptr,10):874213954ULL;
        Simulation sim(seed);sim.setupNewGame();
        for(int elapsed=1;elapsed<=days*1440;++elapsed){
            sim.step();
            if(elapsed%1440 ||(elapsed/1440!=1 &&elapsed/1440!=100
                &&elapsed/1440!=365 &&elapsed/1440!=1000 &&elapsed/1440!=days)) continue;
            std::vector<std::uint8_t> bytes,again;
            assert(encodeSimulationSnapshot(sim.captureSnapshot(),bytes));
            SimulationStateSnapshot saved;assert(decodeSimulationSnapshot(bytes,saved));
            Simulation replay(seed);assert(replay.restoreSnapshot(saved));
            assert(encodeSimulationSnapshot(replay.captureSnapshot(),again) &&bytes==again);
            for(const auto& c:sim.world().characters){
                std::set<std::uint64_t> ids;
                std::size_t sensory=0;
                for(const auto& m:c.memory.entries){
                    ids.insert(memoryRecordFingerprint(m));
                    if(!m.tags.empty() &&m.tags[0]=="mind_perception_v1")++sensory;
                }
                const auto mind=observeResidentMind(c,sim.world().minute);
                assert(mind.summaries.size()<=24 &&mind.places.size()<=12 &&sensory<=48);
                std::size_t summarized=mind.omittedSummaries;
                for(const auto& group:mind.summaries){
                    summarized+=group.episodes;
                    assert(group.evidenceIds.size()+group.omittedEvidence==group.episodes);
                    for(const auto id:group.evidenceIds) assert(ids.count(id));
                }
                assert(summarized==mind.eligibleEpisodes);
                if(c.alive)assert(cognitiveRequestFingerprint(sim.observeCognitiveRequest(c.id,CognitiveTriggerKind::Reflection))
                    ==cognitiveRequestFingerprint(replay.observeCognitiveRequest(c.id,CognitiveTriggerKind::Reflection)));
                std::cout << "{\"seed\":\"" << seed << "\",\"day\":" << elapsed/1440
                    << ",\"actor\":\"" << c.id << "\",\"alive\":" << (c.alive?"true":"false")
                    << ",\"episodes\":" << c.memory.entries.size() << ",\"sensory\":" << sensory
                    << ",\"summaries\":" << mind.summaries.size() << ",\"eligible\":" << mind.eligibleEpisodes
                    << ",\"curiosity\":" << mind.curiosity << ",\"habit\":" << mind.habit
                    << ",\"attachment\":" << mind.attachment << ",\"snapshotBytes\":" << bytes.size()
                    << ",\"binaryRoundtrip\":true,\"evidenceResolved\":true}\n" << std::flush;
            }
        }
        return 0;
    }
    verifyGeneratedResourceWitnessPosition();
    verifyPaidCompositionRecall();
    verifyLocalExchangeOutcomeEvidence();
    World world(77);
    world.minute=480;
    Character actor;actor.id=1;actor.civilization.character=1;
    actor.needs={0.05,0.05,0.05,0.05,0.05};
    actor.personality.curiosity=0.5;
    Character other=actor;other.id=2;other.civilization.character=2;
    world.characters={actor,other};
    world.generatedNaturalChunks.clear();world.resourceNodes.clear();world.facilities.clear();
    world.resourceNodes={{101,MaterialKind::Water,10,10,false,0,{4,0}},
                         {102,MaterialKind::Stone,10,10,false,0,{1,1}},
                         {103,MaterialKind::Wood,10,10,false,0,{20,0}}};
    ConstructedFacility wall;
    wall.id=201;wall.kind=FacilityKind::Shelter;wall.state=FacilityState::Operational;
    wall.active=true;wall.pos={2,0};
    world.facilities.push_back(wall);
    assert(!residentHasLineOfSight(world,{0,0},{4,0}));
    assert(residentHasLineOfSight(world,{0,0},{1,1}));
    const auto local=observeLocalResourceProximity(world,1,{0,0},6);
    assert(local.nearbyResources.size()==1 &&local.nearbyResources[0].nodeId==102);
    ConstructedFacility fire=wall;
    fire.id=202;fire.kind=FacilityKind::FirePit;fire.pos={4,0};fire.lit=true;
    world.facilities.push_back(fire);
    const auto beforeRng=world.rng;
    auto facts=perceiveResidentEnvironment(world,1,{0,0},{{2,{1,0}}});
    assert(facts.size()==3);
    const auto sound=std::find_if(facts.begin(),facts.end(),[](const auto& f){return f.channel==PerceptionChannel::Hearing;});
    assert(sound!=facts.end() &&!sound->hasPosition &&sound->subjectId==0);
    assert(sound->position.x==0 &&sound->position.y==0);
    for(const auto& fact:facts)assert(fact.subjectId!=101 &&fact.subjectId!=103);
    assert(world.rng==beforeRng &&world.minute==480);
    rememberResidentPerceptions(world.characters[0],{0,0},480,facts);
    auto first=observeResidentMind(world.characters[0],480);
    assert(first.eligibleEpisodes==3 &&first.places.size()==2);
    assert(first.curiosity==0.5 &&first.habit==0.0);
    for(const auto& summary:first.summaries)assert(summary.successes==0 &&summary.failures==0);
    assert(world.characters[1].memory.entries.empty());
    rememberResidentPerceptions(world.characters[0],{0,0},480,facts);
    assert(world.characters[0].memory.entries.size()==3);
    world.minute=495;
    facts=perceiveResidentEnvironment(world,1,{0,0},{{2,{1,0}}});
    rememberResidentPerceptions(world.characters[0],{0,0},495,facts);
    assert(observeResidentMind(world.characters[0],495).attachment>first.attachment);
    world.facilities[0].active=false;
    assert(residentHasLineOfSight(world,{0,0},{4,0}));
    assert(observeLocalResourceProximity(world,1,{0,0},6).nearbyResources.size()==2);
    assert(perceiveResidentEnvironment(world,1,{INT_MIN,INT_MAX}).empty());

    // Real Core resource execution produces the learning receipt. No model
    // narrative can reward curiosity, habit or risk tolerance.
    auto& learned=world.characters[0];
    CivilizationUtilityDecision gather;
    gather.intent=CivilizationIntent::Gather;gather.material=MaterialKind::Stone;
    gather.resourceNode=102;gather.quantity=1;gather.item=ItemKind::RawMaterial;
    const auto actual=executeCivilizationDecisionAtPosition(world,learned,gather,{1,1});
    assert(actual.executed &&actual.success);
    rememberCivilizationAttemptOutcome(learned,gather,world.minute,true);
    const auto after=observeResidentMind(learned,world.minute);
    assert(after.curiosity>first.curiosity &&after.habit>0.0 &&after.riskTolerance>first.riskTolerance);
    assert(residentOptionalCuriosityMultiplier(learned,world.minute)>1.0);
    MemoryRecord told=learned.memory.entries.back();
    told.source=MemorySource::ToldByOther;told.sourceCharacter=2;told.witnessed=false;
    Character hearsay=actor;hearsay.memory.add(told);
    assert(observeResidentMind(hearsay,world.minute).curiosity==actor.personality.curiosity);
    MemoryRecord invented=told;
    invented.source=MemorySource::DirectWitness;invented.sourceCharacter=1;invented.witnessed=true;
    invented.what="나는 성공했다고 생각한다";
    Character narrative=actor;narrative.memory.add(invented);
    assert(observeResidentMind(narrative,world.minute).habit==0.0);
    // Distinct origin is never promoted when text, target and date coincide.
    learned.memory.add(told);learned.memory.add(invented);
    const auto beforeReverse=observeResidentMind(learned,world.minute);
    std::reverse(learned.memory.entries.begin(),learned.memory.entries.end());
    const auto reversed=observeResidentMind(learned,world.minute);
    assert(beforeReverse.curiosity==reversed.curiosity &&beforeReverse.habit==reversed.habit);
    assert(beforeReverse.summaries.size()==reversed.summaries.size());
    for(std::size_t i=0;i<reversed.summaries.size();++i)
        assert(beforeReverse.summaries[i].evidenceIds==reversed.summaries[i].evidenceIds);

    // Production tick creates dated observations and keeps one executor.
    // Derived hierarchy survives the EXISTING binary codec without a second
    // saved summary table, private mind or schema migration.
    Simulation sim(874213954);sim.setupNewGame();sim.runMinutes(120);
    const auto id=sim.world().characters.front().id;
    const auto request=sim.observeCognitiveRequest(id,CognitiveTriggerKind::Reflection);
    assert(request.hasMindObservation &&!request.mindObservation.summaries.empty());
    auto forged=request;forged.mindObservation.curiosity=1.0-request.mindObservation.curiosity;
    assert(cognitiveRequestFingerprint(request)!=cognitiveRequestFingerprint(forged));
    CognitiveProposal proposal;proposal.actor=id;proposal.intent=CognitiveIntentKind::AcquireMaterials;proposal.priority=0.8;
    assert(!sim.acceptCognitiveProposal(forged,proposal,"test-local","forged-mind"));
    std::vector<std::uint8_t> bytes,again;
    assert(encodeSimulationSnapshot(sim.captureSnapshot(),bytes));
    SimulationStateSnapshot saved;
    assert(decodeSimulationSnapshot(bytes,saved));
    Simulation replay(874213954);assert(replay.restoreSnapshot(saved));
    assert(cognitiveRequestFingerprint(request)==cognitiveRequestFingerprint(
        replay.observeCognitiveRequest(id,CognitiveTriggerKind::Reflection)));
    assert(encodeSimulationSnapshot(replay.captureSnapshot(),again) &&bytes==again);
    sim.runMinutes(120);replay.runMinutes(120);
    assert(encodeSimulationSnapshot(sim.captureSnapshot(),bytes));
    assert(encodeSimulationSnapshot(replay.captureSnapshot(),again) &&bytes==again);
    std::cout << "M1 sensory provenance, personal hierarchy, adapted disposition, one Core receipt and binary continuation PASS\n";
}
