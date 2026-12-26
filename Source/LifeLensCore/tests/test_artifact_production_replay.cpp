#include <algorithm>
#include <cassert>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <iostream>
#include "lifelens/ArtifactInvention.h"
#include "lifelens/CoreNavigation.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "fixtures/cognitive_causal_export.h"
using namespace lifelens;
static std::vector<std::uint8_t> encode(const Simulation& s){
    std::vector<std::uint8_t> b;std::string error;
    if(!encodeSimulationSnapshot(s.captureSnapshot(),b,&error))std::cerr<<error<<'\n';
    assert(!b.empty());return b;
}
static Character& actor(SimulationStateSnapshot& s,CharacterId id){
    for(auto& c:s.world.characters)if(c.id==id)return c;
    std::abort();
}
static const Character& actor(const Simulation& s,CharacterId id){
    for(const auto& c:s.world().characters)if(c.id==id)return c;
    std::abort();
}
static void arm(SimulationStateSnapshot& state,CharacterId id,PendingContextAction pending){
    auto& r=state.runtime.at(id);
    r.plan.clear();r.actionIndex=0;r.goal=Goal::Idle;r.gatherProspect={};
    r.navigationRoute.clear();r.navigationRouteIndex=0;
    r.navigationHasTarget=false;r.navigationArrived=false;r.navigationRouteFailed=false;
    pending.token=state.nextContextActionToken++;
    pending.issuedMinute=state.world.minute;
    r.pendingContext=pending;
}
static void requireFailedPrototypeDoesNotOwnTaughtSkill(bool firstReceiptRetained){
    SimulationRuleset rules=DefaultSimulationRuleset;
    rules.needs.hungerPerMinute=rules.needs.thirstPerMinute=rules.needs.sleepPerMinute=0;
    rules.needs.bladderPerMinute=rules.needs.hygienePerMinute=0;
    Simulation sim(18,0,CurrentWorldGenerationVersion,rules);sim.setupNewGame();
    Simulation restored(1,0,CurrentWorldGenerationVersion,rules);
    auto state=sim.captureSnapshot();
    constexpr CharacterId learner=1,teacher=2;
    const auto pos=state.runtime.at(learner).pos;
    for(auto& c:state.world.characters){
        c.needs={.02,.02,.02,.02,.02};
        auto& r=state.runtime.at(c.id);
        r.plan={{ActionType::Idle,0,120}};r.actionIndex=0;r.pendingContext.clear();
        r.gatherProspect={};r.navigationRoute.clear();r.navigationRouteIndex=0;
        r.navigationHasTarget=false;r.navigationArrived=false;r.navigationRouteFailed=false;
    }
    for(const auto id:{learner,teacher}){
        auto& c=actor(state,id);
        c.civilization.inventory=Inventory{};
        c.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Stone,2,.6,1});
        c.personality.curiosity=.95;c.personality.openness=.95;
        c.civilization.craftingSkill=.9;
        state.runtime.at(id).pos=pos;
    }
    auto& relation=state.relationships.getOrCreate(learner,teacher);
    relation.trust=relation.respect=relation.familiarity=relation.comfort=.97;
    const auto design=proposeArtifact(actor(state,learner));
    assert(design && artifactRawCost(design->design)==1);
    const auto designId=artifactDesignId(design->design);
    assert(artifactDesignId(proposeArtifact(actor(state,teacher))->design)==designId);
    PendingContextAction trial;trial.kind=ContextActionKind::Civilization;
    trial.civilization.intent=CivilizationIntent::Experiment;
    trial.civilization.experiment=ExperimentKind::ComposeMaterials;
    trial.civilization.resourceNode=designId;
    trial.civilization.material=MaterialKind::Stone;
    trial.civilization.quantity=static_cast<int>(std::ceil(measureArtifact(design->design).work));
    arm(state,learner,trial);arm(state,teacher,trial);
    std::string error;
    const auto load=[&](const SimulationStateSnapshot& s){
        assert(sim.restoreSnapshot(s,&error));
        SimulationStateSnapshot decoded;
        assert(decodeSimulationSnapshot(encode(sim),decoded,&error));
        assert(restored.restoreSnapshot(decoded,&error));
    };
    std::size_t compared=0;
    const auto steps=[&](int count){
        for(int i=0;i<count;++i){
            sim.step();restored.step();
            assert(encode(sim)==encode(restored));++compared;
        }
    };
    load(state);
    steps(contextActionDurationTicks(trial)+1);
    const auto& failed=actor(sim,learner).civilization;
    const auto& made=actor(sim,teacher).civilization;
    assert(failed.invention.ledger.size()==1&&made.invention.ledger.size()==1);
    const auto failure=failed.invention.ledger.front();
    const auto creation=made.invention.ledger.front();
    std::cout<<"trial learner="<<learner<<" kind="<<static_cast<int>(failure.kind)
             <<" teacher="<<teacher<<" kind="<<static_cast<int>(creation.kind)
             <<" design="<<designId<<" artifact="<<creation.artifact<<" at="<<sim.world().minute<<std::endl;
    assert(failure.kind==ArtifactEventKind::Failed && failure.rawUnits==1 && !failure.artifact);
    assert(failed.invention.techniques.size()==1 && !failed.invention.techniques.front().reproducible());
    assert(failed.invention.techniques.front().trials==1 && failed.invention.techniques.front().successes==0);
    assert(failed.inventory.artifacts.empty() &&
           failed.inventory.count(ItemKind::RawMaterial,MaterialKind::Stone)==1);
    assert(creation.kind==ArtifactEventKind::Created && creation.rawUnits==1 && creation.artifact);
    assert(made.inventory.artifacts.size()==1 && made.inventory.artifacts.front().creator==teacher);
    assert(made.inventory.count(ItemKind::RawMaterial,MaterialKind::Stone)==1);
    assert(made.invention.techniques.front().reproducible()
           && made.invention.techniques.front().source==teacher
           && made.invention.techniques.front().provenance==ArtifactKnowledgeSource::Experiment);
    auto gather=sim.captureSnapshot();
    ResourceNode clay{};clay.id=9009001;clay.material=MaterialKind::Clay;clay.quantity=20;clay.maxQuantity=20;clay.pos=pos;
    gather.world.resourceNodes.push_back(clay);
    PendingContextAction harvest;harvest.kind=ContextActionKind::Civilization;
    harvest.civilization.intent=CivilizationIntent::Gather;harvest.civilization.material=MaterialKind::Clay;
    harvest.civilization.resourceNode=clay.id;harvest.civilization.quantity=2;
    arm(gather,teacher,harvest);
    load(gather);
    steps(1);
    assert(actor(sim,teacher).civilization.inventory.artifacts.front().uses==1);
    const auto clayLeft=std::find_if(sim.world().resourceNodes.begin(),sim.world().resourceNodes.end(),
        [&](const ResourceNode& node){return node.id==clay.id;});
    const int clayHeld=actor(sim,teacher).civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Clay);
    assert(clayLeft!=sim.world().resourceNodes.end() && clayHeld>2 && clayHeld==20-clayLeft->quantity);
    std::cout<<"actual clay gathered="<<clayHeld<<" stock="<<clayLeft->quantity<<std::endl;
    assert(actor(sim,teacher).civilization.invention.ledger.back().kind==ArtifactEventKind::Used);
    const auto beforeLessons=sim.captureSnapshot();
    for(int lesson=0;lesson<2;++lesson){
        auto plan=sim.captureSnapshot();
        plan.world.minute=600+60*lesson; // isolated spacing, not an offline simulation.
        if(lesson==1 &&!firstReceiptRetained){
            // Represents an older compacted history, not a natural eviction run.
            auto& ledger=actor(plan,learner).civilization.invention.ledger;
            assert(ledger.size()==2 &&ledger.back().kind==ArtifactEventKind::Taught);
            ledger.pop_back();
        }
        const auto previousReceipts=actor(plan,learner).civilization.invention.ledger.size();
        plan.runtime.at(learner).pos=pos;
        plan.runtime.at(learner).plan={{ActionType::Idle,0,120}};
        plan.runtime.at(learner).actionIndex=0;
        plan.runtime.at(learner).pendingContext.clear();
        plan.runtime.at(teacher).pos=pos;
        PendingContextAction show;show.kind=ContextActionKind::KnowledgeTeaching;
        show.knowledgeTeachingTarget=learner;
        show.civilization.experiment=ExperimentKind::ComposeMaterials;
        show.civilization.resourceNode=creation.artifact;
        show.hasSpatialTarget=true;show.targetPos=pos;
        arm(plan,teacher,show);
        const auto stoneBefore=actor(plan,learner).civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Stone);
        load(plan);
        const int ticks=contextActionDurationTicks(show);
        assert(ticks==6);
        steps(ticks);
        assert(actor(sim,learner).civilization.invention.ledger.size()==previousReceipts);
        steps(1);
        const auto& c=actor(sim,learner).civilization;
        const auto& learned=c.invention.techniques.front();
        const auto& receipt=c.invention.ledger.back();
        assert(c.invention.techniques.size()==1 && c.invention.ledger.size()==previousReceipts+1);
        assert(receipt.kind==ArtifactEventKind::Taught && receipt.other==teacher && receipt.artifact==creation.artifact);
        assert(receipt.design==designId && receipt.minute==plan.world.minute+ticks);
        assert(learned.trials==1 && learned.successes==0 && learned.demonstrations==lesson+1);
        assert(learned.reproducible()==(lesson==1));
        assert(c.inventory.artifacts.empty() && c.inventory.count(ItemKind::RawMaterial,MaterialKind::Stone)==stoneBefore);
        assert(learned.origin==learner);
        assert(c.invention.ledger.front().kind==ArtifactEventKind::Failed
            && c.invention.ledger.front().minute==failure.minute
            && c.invention.ledger.front().rawUnits==failure.rawUnits);
        if(lesson==0 ||!firstReceiptRetained){
            // Do not replace the paid hypothesis when the first lesson
            // has not established reproducibility or its proof was lost.
            assert(learned.source==learner
                && learned.provenance==ArtifactKnowledgeSource::Experiment);
        }else{
            std::cout<<"paid trial m"<<failure.minute<<"; teaching m"<<receipt.minute
                <<" actor "<<receipt.other<<"; source "<<learned.source
                <<"; provenance "<<static_cast<int>(learned.provenance)<<std::endl;
            assert(learned.source==teacher
                && learned.provenance==ArtifactKnowledgeSource::Demonstration);
        }
    }
    std::cout<<"continuous/restore byte equal "<<compared<<"/"<<compared<<" (paid failure then two verified lessons)"<<std::endl;
    if(!firstReceiptRetained) return;

    // Distinct native production path: the first actual physical lesson
    // also transfers a physically written record. Reading is the second
    // evidence, but its medium must not overwrite the first acquisition.
    auto write=beforeLessons;
    auto& pile=actor(write,teacher).civilization.inventory;
    pile.add({ItemKind::RecordTablet,MaterialKind::Clay,1,.6,1});
    PendingContextAction document;
    document.kind=ContextActionKind::Civilization;
    document.civilization.intent=CivilizationIntent::Experiment;
    document.civilization.experiment=ExperimentKind::RecordArtifact;
    document.civilization.resourceNode=designId;
    document.civilization.material=MaterialKind::Stone;
    arm(write,teacher,document);
    load(write);
    steps(contextActionDurationTicks(document)+1);
    const auto& inventory=actor(sim,teacher).civilization.inventory;
    assert(inventory.count(ItemKind::RecordTablet,MaterialKind::Unknown,true)==0
        &&inventory.artifactRecords.size()==1
        &&inventory.artifactRecords.front().author==teacher);
    assert(actor(sim,teacher).civilization.invention.ledger.back().kind==ArtifactEventKind::Recorded);

    auto teach=sim.captureSnapshot();
    teach.world.minute=600;
    teach.runtime.at(learner).pos=pos;
    teach.runtime.at(teacher).pos=pos;
    teach.runtime.at(learner).plan={{ActionType::Idle,0,120}};
    teach.runtime.at(learner).actionIndex=0;
    teach.runtime.at(learner).pendingContext.clear();
    PendingContextAction show;
    show.kind=ContextActionKind::KnowledgeTeaching;
    show.knowledgeTeachingTarget=learner;
    show.civilization.experiment=ExperimentKind::ComposeMaterials;
    show.civilization.resourceNode=creation.artifact;
    show.hasSpatialTarget=true;show.targetPos=pos;
    arm(teach,teacher,show);
    load(teach);
    steps(contextActionDurationTicks(show)+1);
    const auto& afterLesson=actor(sim,learner).civilization;
    assert(afterLesson.inventory.artifactRecords.size()==1
        &&actor(sim,teacher).civilization.inventory.artifactRecords.empty());
    assert(afterLesson.invention.ledger.back().artifact==creation.artifact
        &&!afterLesson.invention.techniques.front().reproducible());

    auto read=sim.captureSnapshot();
    read.world.minute=660;
    document.civilization.experiment=ExperimentKind::ReadArtifactRecord;
    arm(read,learner,document);
    load(read);
    steps(contextActionDurationTicks(document)+1);
    const auto& result=actor(sim,learner).civilization;
    assert(sim.observeResidentPresentation(learner).civilizationExperiment==ExperimentKind::ReadArtifactRecord);
    const auto& receipt=result.invention.ledger.back();
    const auto& learned=result.invention.techniques.front();
    assert(receipt.kind==ArtifactEventKind::Taught &&receipt.artifact==0 &&receipt.other==teacher);
    assert(learned.reproducible() &&learned.trials==1 &&learned.successes==0 &&learned.origin==learner);
    assert(learned.source==teacher &&learned.provenance==ArtifactKnowledgeSource::Demonstration);
    assert(result.inventory.artifacts.empty() &&result.inventory.artifactRecords.size()==1);
    std::cout<<"PASS actual paid writing, physical transfer and read preserve the first verified learning source; total replay "
        <<compared<<"/"<<compared<<std::endl;
}
// Real paid physical notes, not a global list of discoverable technology.
static void requireRecordChoiceByExistingLearning(){
    Simulation sim(818181);sim.setupNewGame();
    auto initial=sim.captureSnapshot();
    const auto author=initial.world.characters.at(1).id, reader=initial.world.characters.at(0).id;
    auto& maker=actor(initial,author);auto& student=actor(initial,reader);
    const auto pos=initial.runtime.at(reader).pos;
    initial.runtime.at(author).pos=pos;
    for(auto* c:{&maker,&student}){c->civilization.inventory={};c->needs={.02,.02,.02,.02,.02};}
    student.personality.curiosity=.95;student.civilization.learningSkill=.95;
    const ArtifactDesign first{{{MaterialKind::Stone,ArtifactShape::Point,ArtifactJoint::Integral,1}}};
    const ArtifactDesign second{{{MaterialKind::Clay,ArtifactShape::Bowl,ArtifactJoint::Integral,2}}};
    const auto a=artifactDesignId(first),b=artifactDesignId(second);
    maker.civilization.inventory.add({ItemKind::RecordTablet,MaterialKind::Clay,2,.6,1});
    for(const auto& design:{first,second}){
        auto* known=rememberArtifactDesign(maker,design,470,author,author,ArtifactKnowledgeSource::Experiment);
        assert(known);known->trials=known->successes=1;
        assert(recordArtifactTechnique(maker,artifactDesignId(design),480));
    }
    assert(!transferArtifactRecord(maker,student,b,pos,{pos.x+3,pos.y}));
    for(auto id:{a,b})assert(transferArtifactRecord(maker,student,id,pos,pos));
    assert(maker.civilization.inventory.count(ItemKind::RecordTablet,MaterialKind::Unknown,true)==0);
    assert(maker.civilization.inventory.artifactRecords.empty() && student.civilization.inventory.artifactRecords.size()==2);
    auto choose=[&](SimulationStateSnapshot& state){
        return bestExperimentDecisionAtPosition(state.world,actor(state,reader),pos);
    };
    initial.world.minute=600;
    assert(choose(initial).experiment==ExperimentKind::ReadArtifactRecord && choose(initial).resourceNode==a);
    auto reversed=initial;
    std::reverse(actor(reversed,reader).civilization.inventory.artifactRecords.begin(),actor(reversed,reader).civilization.inventory.artifactRecords.end());
    assert(choose(reversed).resourceNode==b); // tied: keep the first actual record.
    auto single=initial;actor(single,reader).civilization.inventory.artifactRecords.pop_back();
    assert(choose(single).resourceNode==a);
    for(auto* s:{&initial,&reversed}){
        auto& c=actor(*s,reader);
        assert(readArtifactRecord(c,500,b)); // An actual earlier read, not a scoring flag.
        s->world.minute=559;assert(choose(*s).resourceNode==a); // repeat not available yet
        s->world.minute=560;
        std::string fixtureError;assert(sim.restoreSnapshot(*s,&fixtureError));
        const auto decision=choose(*s);
        assert(decision.experiment==ExperimentKind::ReadArtifactRecord);
        if(decision.resourceNode!=b)std::cerr<<"ready prior record "<<b<<", Core chose "<<decision.resourceNode<<" instead\n";
        assert(decision.resourceNode==b);
        PendingContextAction read;read.kind=ContextActionKind::Civilization;read.civilization=decision;
        arm(*s,reader,read);std::string err;assert(sim.restoreSnapshot(*s,&err));
        SimulationStateSnapshot decoded;assert(decodeSimulationSnapshot(encode(sim),decoded,&err));
        Simulation replay(1);assert(replay.restoreSnapshot(decoded,&err));
        for(int tick=0;tick<=contextActionDurationTicks(read);++tick){sim.step();replay.step();assert(encode(sim)==encode(replay));}
        const auto& learned=actor(sim,reader).civilization;
        assert(learned.invention.techniques.size()==1 &&
            artifactDesignId(learned.invention.techniques.front().design)==b &&
            learned.invention.techniques.front().reproducible());
        assert(learned.invention.ledger.back().design==b && learned.invention.ledger.back().other==author &&
            learned.invention.ledger.back().kind==ArtifactEventKind::Taught && learned.invention.ledger.back().artifact==0);
        assert(learned.inventory.artifactRecords.size()==2 && learned.inventory.artifacts.empty());
        std::cout<<"actual paid notes=2 reader="<<reader<<" source="<<author<<" chosen="<<decision.resourceNode
            <<" at="<<s->world.minute<<" read="<<learned.invention.ledger.back().minute<<" save/replay equal\n";
    }
}

int main(){
    requireRecordChoiceByExistingLearning();
    requireFailedPrototypeDoesNotOwnTaughtSkill(true);
    requireFailedPrototypeDoesNotOwnTaughtSkill(false);
    SimulationRuleset rules=DefaultSimulationRuleset;
    rules.needs.hungerPerMinute=rules.needs.thirstPerMinute=rules.needs.sleepPerMinute=0;
    rules.needs.bladderPerMinute=rules.needs.hygienePerMinute=0;
    Simulation original(874213954,0,CurrentWorldGenerationVersion,rules);original.setupNewGame();
    for(auto& c:original.world().characters)c.needs={0.03,0.03,0.03,0.03,0.03};
    auto& actor=original.world().characters.front();const auto actorId=actor.id;
    actor.personality.curiosity=0.95;actor.civilization.craftingSkill=0.9;
    for(auto m:{MaterialKind::Stone,MaterialKind::Flint,MaterialKind::Wood,MaterialKind::Fiber,MaterialKind::Clay})
        actor.civilization.inventory.add({ItemKind::RawMaterial,m,12,0.6,1});
    const auto design=proposeArtifact(actor);assert(design);
    auto start=original.captureSnapshot();auto& runtime=start.runtime.at(actorId);
    runtime.plan.clear();runtime.actionIndex=0;runtime.goal=Goal::Idle;
    PendingContextAction pending;pending.token=start.nextContextActionToken++;
    pending.kind=ContextActionKind::Civilization;pending.issuedMinute=start.world.minute;
    pending.civilization.intent=CivilizationIntent::Experiment;
    pending.civilization.experiment=ExperimentKind::ComposeMaterials;
    pending.civilization.resourceNode=artifactDesignId(design->design);
    pending.civilization.material=design->design.parts.front().material;
    pending.civilization.quantity=static_cast<int>(std::ceil(measureArtifact(design->design).work));
    runtime.pendingContext=pending;
    std::string error;assert(original.restoreSnapshot(start,&error));
    const auto first=encode(original);SimulationStateSnapshot decoded;
    assert(decodeSimulationSnapshot(first,decoded,&error));
    Simulation replay(1,0,CurrentWorldGenerationVersion,rules);assert(replay.restoreSnapshot(decoded,&error));
    const int duration=contextActionDurationTicks(pending);
    for(int tick=0;tick<duration-1;++tick){original.step();replay.step();
        assert(original.world().characters.front().civilization.invention.ledger.empty());}
    bool attempted=false;
    for(int tick=0;tick<10;++tick){original.step();replay.step();
        if(!original.world().characters.front().civilization.invention.ledger.empty()){attempted=true;break;}}
    assert(attempted);assert(encode(original)==encode(replay));
    const auto& result=original.world().characters.front();
    assert(result.civilization.invention.techniques.size()==1);
    const auto event=result.civilization.invention.ledger.front();
    assert(event.design==artifactDesignId(design->design));assert(event.minute>=480+duration);
    assert(event.rawUnits==artifactRawCost(design->design));
    bool memory=false;
    for(const auto& m:result.memory.entries)for(const auto& tag:m.tags)
        if(tag.find("Civilization:Experiment:Artifact:")==0)memory=true;
    assert(memory);
    if(const char* directory=std::getenv("LIFELENS_ARTIFACT_FIXTURE_DIR")){
        std::filesystem::create_directories(directory);
        const auto put=[&](const char* name,const std::vector<std::uint8_t>& bytes){
            std::ofstream f(std::filesystem::path(directory)/name,std::ios::binary);
            f.write(reinterpret_cast<const char*>(bytes.data()),bytes.size());assert(f.good());};
        put("start.bin",first);put("result.bin",encode(original));
        std::ofstream ticks(std::filesystem::path(directory)/"minutes.txt");ticks<<original.world().minute-480;
        WebClientBridge bridge;assert(bridge.restoreSnapshotBase64(causalFixtureBase64(encode(original))));
        std::ofstream residents(std::filesystem::path(directory)/"residents.json");residents<<bridge.residentsJson();
    }
    // The completed physical vessel must actually improve a real gather
    // before its creator can demonstrate its use. All commands still pass
    // through ordinary production ticks, elapsed time and exact tokens.
    auto gather=original.captureSnapshot();auto& gr=gather.runtime.at(actorId);
    ResourceNode source;source.id=9009001;source.material=MaterialKind::PlantFood;
    source.quantity=20;source.maxQuantity=20;source.pos=gr.pos;
    gather.world.resourceNodes.push_back(source);
    gr.plan.clear();gr.actionIndex=0;gr.pendingContext.clear();
    gr.pendingContext.token=gather.nextContextActionToken++;
    gr.pendingContext.kind=ContextActionKind::Civilization;gr.pendingContext.issuedMinute=gather.world.minute;
    gr.pendingContext.civilization.intent=CivilizationIntent::Gather;
    gr.pendingContext.civilization.material=MaterialKind::PlantFood;
    gr.pendingContext.civilization.resourceNode=source.id;gr.pendingContext.civilization.quantity=2;
    assert(original.restoreSnapshot(gather,&error));
    original.step();
    assert(original.world().characters.front().civilization.inventory.artifacts.front().uses>0);
    const auto learnerId=original.world().characters[1].id;
    {
        // Keep the real production/gather result, but control the pair's
        // availability. The hourly scheduler, not the fixture, issues the lesson.
        auto startLesson=original.captureSnapshot();
        startLesson.world.minute=719;
        for(auto& [id,resident]:startLesson.runtime){
            resident.plan.clear();resident.actionIndex=0;resident.goal=Goal::Idle;
            resident.pendingContext.clear();resident.gatherProspect={};
            resident.navigationRoute.clear();resident.navigationRouteIndex=0;
            resident.navigationHasTarget=false;resident.navigationArrived=false;
            resident.navigationRouteFailed=false;
        }
        startLesson.runtime.at(learnerId).pos=startLesson.runtime.at(actorId).pos;
        startLesson.world.characters[1].personality.openness=.95;
        auto& relation=startLesson.relationships.getOrCreate(learnerId,actorId);
        relation.trust=relation.respect=relation.familiarity=relation.comfort=.99;
        Simulation lesson(1,0,CurrentWorldGenerationVersion,rules);
        assert(lesson.restoreSnapshot(startLesson,&error));
        lesson.step();
        const auto issued=lesson.observePendingContextAction(actorId);
        assert(lesson.world().minute==720);
        assert(issued.kind==ContextActionKind::KnowledgeTeaching&&issued.targetResident==learnerId);
        lesson.step();
        const auto checkpoint=lesson.captureSnapshot(); // m721, first nearby tick
        const auto learn=[&]()->const auto&{
            return lesson.world().characters[1].civilization.invention.techniques;
        };
        assert(learn().empty());
        const int required=contextActionDurationTicks(checkpoint.runtime.at(actorId).pendingContext);
        assert(required==6);
        for(bool leaves:{false,true}){
            auto start=checkpoint;
            const auto origin=start.runtime.at(actorId).pos;
            auto& learner=start.runtime.at(learnerId);
            learner.plan={{ActionType::Idle,0,120}};learner.actionIndex=0;learner.pendingContext.clear();
            if(leaves){
                bool found=false;
                for(int dx=-12;dx<=12&&!found;++dx) for(int dy=-12;dy<=12&&!found;++dy){
                    const GridPos pos{origin.x+dx,origin.y+dy};
                    std::vector<GridPos> route;
                    if(!buildCoreGroundRoute(start.world,origin,pos,1,route)
                       ||route.size()<9||route.size()>28) continue;
                    SmartObject destination;
                    destination.id=9009002;destination.kind=ObjectKind::Chair;destination.pos=pos;
                    start.world.objects.push_back(destination);
                    learner.plan={{ActionType::MoveTo,destination.id,1},{ActionType::Idle,0,120}};
                    found=true;
                }
                assert(found);
            }
            assert(lesson.restoreSnapshot(start,&error));
            bool walkedAway=false,restoredMidLesson=false;
            int contact=1;
            for(int tick=0;tick<120&&learn().empty();++tick){
                const auto before=lesson.captureSnapshot();
                const auto teacherBefore=before.runtime.at(actorId).pos;
                const auto learnerBefore=before.runtime.at(learnerId).pos;
                assert(before.runtime.at(actorId).pendingContext.token==issued.token);
                lesson.step();
                const auto after=lesson.captureSnapshot();
                const auto teacherAfter=after.runtime.at(actorId).pos;
                // The teacher runs first in this fixture. Use the learner's
                // position at that native turn, before their own movement.
                assert(before.world.characters[0].id==actorId&&before.world.characters[1].id==learnerId);
                const bool alreadyNear=contextActionNearTarget(teacherBefore,learnerBefore,1);
                if(!alreadyNear) walkedAway=true;
                contact=alreadyNear&&teacherAfter.x==teacherBefore.x&&teacherAfter.y==teacherBefore.y
                    ?contact+1:0;
                if(contact<required) assert(learn().empty());
                if(restoredMidLesson){replay.step();assert(encode(lesson)==encode(replay));}
                else if(leaves&&walkedAway&&contact==3&&learn().empty()){
                    assert(decodeSimulationSnapshot(encode(lesson),decoded,&error));
                    assert(replay.restoreSnapshot(decoded,&error));
                    assert(encode(lesson)==encode(replay));
                    restoredMidLesson=true;
                }
            }
            assert(!learn().empty());
            assert(walkedAway==leaves);
            if(leaves){assert(restoredMidLesson&&contact==required);}
            else{assert(learn().front().learnedMinute==726);}
        }
        for(bool expired:{false,true}){
            auto failure=checkpoint;
            if(expired){failure.world.minute=901;} // m720 issue + 3h expiration
            else {failure.world.characters.front().civilization.inventory.artifacts.front().durability=.01;}
            auto& learner=failure.runtime.at(learnerId);
            learner.plan={{ActionType::Idle,0,20}};learner.actionIndex=0;
            assert(lesson.restoreSnapshot(failure,&error));
            for(int tick=0;tick<8&&lesson.captureSnapshot().runtime.at(actorId).pendingContext.active();++tick)
                lesson.step();
            assert(learn().empty());
            assert(!lesson.captureSnapshot().runtime.at(actorId).pendingContext.active());
        }
        // The external executor still owns its independent acknowledgment
        // path; native contact credit is not required for an external ACK.
        auto external=checkpoint;
        external.runtime.at(actorId).pendingContext.civilization.quantity=0;
        const auto position=external.runtime.at(actorId).pos;
        assert(lesson.restoreSnapshot(external,&error));
        lesson.setExternalPhysicalExecution(true);
        assert(!lesson.completeExternalContextAction(actorId,issued.token,position));
        while(lesson.world().minute<726) lesson.step();
        assert(lesson.captureSnapshot().runtime.at(actorId).pendingContext.civilization.quantity==0);
        assert(lesson.completeExternalContextAction(actorId,issued.token,position));
        assert(!learn().empty()&&learn().front().learnedMinute==726);
        std::cout<<"PASS native artifact lesson requires six close stationary ticks after real separation; mid-contact restore, breakage, expiry\n";
    }
    for(int meeting=0;meeting<2;++meeting){
        auto lesson=original.captureSnapshot();
        if(meeting)lesson.world.minute+=60; // controlled spacing, not offline catch-up
        auto& tr=lesson.runtime.at(actorId);auto& lr=lesson.runtime.at(learnerId);
        lr.pos=tr.pos;lr.plan={{ActionType::Idle,0,20}};lr.actionIndex=0;lr.pendingContext.clear();
        lesson.world.characters[1].personality.openness=0.9;
        lesson.world.characters[1].needs={0.03,0.03,0.03,0.03,0.03};
        auto& relation=lesson.relationships.getOrCreate(learnerId,actorId);
        relation.trust=relation.respect=relation.familiarity=relation.comfort=0.9;
        tr.plan.clear();tr.actionIndex=0;tr.pendingContext.clear();
        tr.pendingContext.token=lesson.nextContextActionToken++;
        tr.pendingContext.kind=ContextActionKind::KnowledgeTeaching;
        tr.pendingContext.issuedMinute=lesson.world.minute;
        tr.pendingContext.knowledgeTeachingTarget=learnerId;
        tr.pendingContext.civilization.experiment=ExperimentKind::ComposeMaterials;
        tr.pendingContext.civilization.resourceNode=lesson.world.characters.front().civilization.inventory.artifacts.front().id;
        tr.pendingContext.hasSpatialTarget=true;tr.pendingContext.targetPos=lr.pos;
        const auto lessonMinute=lesson.world.minute;
        assert(original.restoreSnapshot(lesson,&error));
        const auto lessonBinary=encode(original);
        assert(decodeSimulationSnapshot(lessonBinary,decoded,&error));
        assert(replay.restoreSnapshot(decoded,&error));
        for(int tick=0;tick<7;++tick){original.step();replay.step();
            if(tick<6)assert(original.world().characters[1].civilization.invention.techniques.size()==static_cast<std::size_t>(meeting));}
        assert(encode(original)==encode(replay));
        const auto& learned=original.world().characters[1].civilization.invention.techniques;
        assert(learned.size()==1&&learned.front().demonstrations==meeting+1);
        assert(learned.front().learnedMinute>=lessonMinute+6);
        assert(learned.front().reproducible()==(meeting==1));
        assert(learned.front().origin==actorId && learned.front().source==actorId
            && learned.front().provenance==ArtifactKnowledgeSource::Demonstration);
    }
    assert(hasSocietyApprenticeship(original.captureSnapshot().socialKnowledge,actorId,learnerId));
    std::cout<<"PASS actual production gather use and two timed saved demonstrations -> apprenticeship\n";
    std::cout<<"PASS controlled production token="<<pending.token<<" duration="<<duration
        <<" actual="<<event.minute-480<<" paid="<<event.rawUnits<<" success="
        <<(event.kind==ArtifactEventKind::Created)<<" binary-replay=equal firsthand-memory=true\n";
}
