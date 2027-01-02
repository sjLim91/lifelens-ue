#include <array>
#include <cstdint>
#include <iostream>
#include <string>
#include <vector>

#include "lifelens/CivilizationKnowledgeTransmission.h"
#include "lifelens/CoreNavigation.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/SocialKnowledgeSnapshotCodec.h"

using namespace lifelens;

#define CHECK(expr) do { \
    if(!(expr)) { \
        std::cerr << "CHECK failed: " #expr << " at line " << __LINE__ << '\n'; \
        return 1; \
    } \
} while(false)

static bool sameSocialKnowledge(
    const SocialKnowledgeBook& a,
    const SocialKnowledgeBook& b)
{
    if(a.facts().size()!=b.facts().size() || a.receipts().size()!=b.receipts().size()) return false;
    for(std::size_t i=0;i<a.facts().size();++i){
        const SocialFact& x=a.facts()[i];
        const SocialFact& y=b.facts()[i];
        if(x.id!=y.id || x.subject!=y.subject || x.proposition!=y.proposition ||
           x.where!=y.where || x.eventMinute!=y.eventMinute || x.supports!=y.supports ||
           x.importance!=y.importance || x.confidence!=y.confidence ||
           x.emotionValence!=y.emotionValence || x.emotionIntensity!=y.emotionIntensity) return false;
    }
    for(std::size_t i=0;i<a.receipts().size();++i){
        const KnowledgeReceipt& x=a.receipts()[i];
        const KnowledgeReceipt& y=b.receipts()[i];
        if(x.factId!=y.factId || x.holder!=y.holder || x.originWitness!=y.originWitness ||
           x.immediateSource!=y.immediateSource || x.subject!=y.subject || x.supports!=y.supports ||
           x.confidence!=y.confidence || x.learnedMinute!=y.learnedMinute || x.source!=y.source ||
           x.transmissionPath!=y.transmissionPath) return false;
    }
    return true;
}

static Character makeLearner(CharacterId id)
{
    Character c;
    c.id=id;
    c.name="Learner"+std::to_string(id);
    c.civilization.character=id;
    c.civilization.learningSkill=1.0;
    c.personality.curiosity=1.0;
    c.personality.openness=1.0;
    c.personality.sociability=0.8;
    return c;
}

static int verifyNativeLessonExpiryBeforeMovement()
{
    constexpr WorldSeed seed=626262;
    constexpr CharacterId teacher=1, learner=2;
    constexpr TechniqueId technique=TechniqueId::SharpFlake;
    auto rules=DefaultSimulationRuleset;
    rules.needs.hungerPerMinute=rules.needs.thirstPerMinute=rules.needs.sleepPerMinute=0;
    rules.needs.bladderPerMinute=rules.needs.hygienePerMinute=0;
    struct Trial { bool near; int age; bool moves; bool learns; };
    const std::array<Trial,5> trials{{
        {true,179,false,true}, {false,178,true,false}, {true,180,false,false},
        {false,180,false,false}, {false,181,false,false},
    }};
    for(const auto& trial:trials){
        Simulation origin(seed,0,CurrentWorldGenerationVersion,rules);
        origin.setupNewGame();
        auto state=origin.captureSnapshot();
        state.world.minute=359;
        const GridPos start=state.runtime.at(teacher).pos;
        bool found=false;
        for(int distance:(trial.near?std::array<int,3>{1,1,1}:std::array<int,3>{14,12,8})){
            const std::array<GridPos,4> targets{{
                {start.x+distance,start.y},{start.x-distance,start.y},
                {start.x,start.y+distance},{start.x,start.y-distance}}};
            for(const auto target:targets){
                std::vector<GridPos> route;
                if(coreGroundTraversable(state.world,target)
                   &&buildCoreGroundRoute(state.world,start,target,1,route)){
                    state.runtime.at(learner).pos=target;
                    found=true;
                    break;
                }
            }
            if(found) break;
        }
        CHECK(found);
        for(auto& c:state.world.characters){
            if(c.id>learner){c.alive=false;c.deathMinute=350;continue;}
            c.needs={.02,.02,.02,.02,.02};
            c.civilization.inventory=Inventory{};
            auto& rt=state.runtime.at(c.id);
            rt.goal=Goal::Idle;
            rt.plan={{ActionType::Idle,0,1}};
            rt.actionIndex=0;
            rt.pendingContext.clear();
        }
        auto& maker=state.world.characters[0];
        auto& student=state.world.characters[1];
        CHECK(maker.id==teacher && student.id==learner);
        maker.civilization.knowledge.learn(technique,KnowledgeLevel::Mastered,.99);
        student.civilization.knowledge.learn(technique,KnowledgeLevel::Understood,.72);
        student.civilization.learningSkill=1;
        student.personality.curiosity=student.personality.openness=1;
        maker.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Flint,2,.5,1});
        student.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Flint,4,.5,1});
        CivilizationUtilityDecision work;
        work.intent=CivilizationIntent::Craft;
        work.technique=technique;
        work.material=MaterialKind::Flint;
        work.quantity=1;
        const auto paid=executeCivilizationDecisionAtPosition(state.world,maker,work,start);
        CHECK(paid.executed && paid.success);
        CHECK(maker.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Flint)==0);
        auto& rel=state.relationships.getOrCreate(learner,teacher);
        rel.trust=rel.respect=rel.familiarity=rel.comfort=1;
        const auto* original=registerTechniqueOrigin(
            state.socialKnowledge,maker,technique,state.world.minute,paid.event.type,seed);
        CHECK(original!=nullptr);
        const auto fact=original->factId;
        CHECK(state.socialKnowledge.findReceipt(learner,fact)==nullptr);
        std::string error;
        CHECK(origin.restoreSnapshot(state,&error));
        origin.step();
        const auto issued=origin.observePendingContextAction(teacher);
        CHECK(issued.active && issued.kind==ContextActionKind::KnowledgeTeaching
              && issued.targetResident==learner && issued.technique==technique
              && issued.issuedMinute==360 && !origin.world().externalPhysicalExecution);
        state=origin.captureSnapshot();
        // Change the clock only; neither the native-issued token nor its result is fabricated.
        state.world.minute=360+trial.age;
        CHECK(contextActionExpired(state.runtime.at(teacher).pendingContext,state.world.minute)
              ==(trial.age>=180));
        Simulation run(seed,0,CurrentWorldGenerationVersion,rules);
        Simulation replay(seed,0,CurrentWorldGenerationVersion,rules);
        std::vector<std::uint8_t> pre;
        SimulationStateSnapshot decoded;
        CHECK(encodeSimulationSnapshot(state,pre,&error));
        CHECK(decodeSimulationSnapshot(pre,decoded,&error));
        CHECK(run.restoreSnapshot(state,&error));
        CHECK(replay.restoreSnapshot(decoded,&error));
        const GridPos from=state.runtime.at(teacher).pos;
        run.step();
        replay.step();
        const auto next=run.captureSnapshot();
        const auto& runtime=next.runtime.at(teacher);
        CHECK((runtime.pos.x!=from.x || runtime.pos.y!=from.y)==trial.moves);
        CHECK(runtime.pendingContext.token==(trial.moves?issued.token:0));
        const auto* learned=run.socialKnowledge().findReceipt(learner,fact);
        CHECK((learned!=nullptr)==trial.learns);
        if(learned)
            CHECK(learned->source==MemorySource::ToldByOther && learned->immediateSource==teacher
                  && learned->learnedMinute==state.world.minute);
        CHECK(next.world.characters[1].civilization.knowledge.level(technique)
              ==(trial.learns?KnowledgeLevel::Reproducible:KnowledgeLevel::Understood));
        CHECK(next.world.characters[0].civilization.inventory.count(ItemKind::SharpFlake,MaterialKind::Flint)==1);
        CHECK(next.world.characters[1].civilization.inventory.count(ItemKind::SharpFlake,MaterialKind::Flint)==0);
        CHECK(next.world.characters[0].civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Flint)==0);
        CHECK(next.world.characters[1].civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Flint)==4);
        for(int i=0;i<2;++i){
            std::vector<std::uint8_t> a,b;
            CHECK(encodeSimulationSnapshot(run.captureSnapshot(),a,&error));
            CHECK(encodeSimulationSnapshot(replay.captureSnapshot(),b,&error));
            CHECK(a==b);
            if(i==0){
                CHECK(decodeSimulationSnapshot(a,decoded,&error));
                CHECK(replay.restoreSnapshot(decoded,&error));
                run.step();
                replay.step();
            }
        }
    }
    return 0;
}

int main()
{
    CHECK(verifyNativeLessonExpiryBeforeMovement()==0);
    constexpr std::uint64_t seed=515151;

    Character teacher=makeLearner(1);
    teacher.name="Teacher";
    teacher.civilization.knowledge.learn(
        TechniqueId::SharpFlake,KnowledgeLevel::Mastered,0.98);
    teacher.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Flint,20,0.5,1.0});

    Character observer=makeLearner(2);
    observer.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Flint,4,0.5,1.0});

    SocialKnowledgeBook book;
    const KnowledgeReceipt* origin=registerTechniqueOrigin(
        book,teacher,TechniqueId::SharpFlake,600,
        CivilizationEventType::Crafted,seed);
    CHECK(origin!=nullptr);
    CHECK(book.facts().size()==1);
    CHECK(book.receipts().size()==1);
    CHECK(origin->source==MemorySource::DirectWitness);

    const SocialFact* fact=book.findFact(origin->factId);
    CHECK(fact!=nullptr);
    CHECK(fact->proposition=="demonstrated civilization technique:SharpFlake");
    const SocialFactId factId=fact->id;
    const TechniqueTransmissionOutcome witnessed=applyTechniqueWitness(
        book,*fact,teacher,observer,seed,601);
    CHECK(witnessed.receiptAccepted);
    CHECK(observer.civilization.knowledge.knowsAtLeast(
        TechniqueId::SharpFlake,KnowledgeLevel::Observed));
    CHECK(!observer.civilization.knowledge.knowsAtLeast(
        TechniqueId::SharpFlake,KnowledgeLevel::Reproducible));
    CHECK(book.findReceipt(observer.id,factId)!=nullptr);
    CHECK(observer.memory.entries.back().source==MemorySource::DirectWitness);

    // C1-F techniques must use the same physical witness path. Before this
    // regression fix, the scan stopped at Cultivation and silently discarded
    // Tin/Bronze facts for observers.
    Character bronzeTeacher=makeLearner(20);
    bronzeTeacher.name="BronzeTeacher";
    bronzeTeacher.civilization.knowledge.learn(
        TechniqueId::BronzeAxe,KnowledgeLevel::Mastered,0.99);
    Character bronzeObserver=makeLearner(21);
    SocialKnowledgeBook bronzeBook;
    const KnowledgeReceipt* bronzeOrigin=registerTechniqueOrigin(
        bronzeBook,bronzeTeacher,TechniqueId::BronzeAxe,605,
        CivilizationEventType::Crafted,seed);
    CHECK(bronzeOrigin!=nullptr);
    const SocialFact* bronzeFact=bronzeBook.findFact(bronzeOrigin->factId);
    CHECK(bronzeFact!=nullptr);
    CHECK(bronzeFact->proposition=="demonstrated civilization technique:BronzeAxe");
    const TechniqueTransmissionOutcome bronzeWitness=applyTechniqueWitness(
        bronzeBook,*bronzeFact,bronzeTeacher,bronzeObserver,seed,606);
    CHECK(bronzeWitness.receiptAccepted);
    CHECK(bronzeWitness.technique==TechniqueId::BronzeAxe);
    CHECK(bronzeObserver.civilization.knowledge.knowsAtLeast(
        TechniqueId::BronzeAxe,KnowledgeLevel::Observed));

    // Teaching/imitation prerequisites follow the actual metallurgy chain.
    Character bronzeLearner=makeLearner(22);
    CHECK(!techniquePrerequisiteContextSatisfied(
        bronzeLearner,TechniqueId::TinSmelting));
    bronzeLearner.civilization.knowledge.learn(
        TechniqueId::CopperSmelting,KnowledgeLevel::Reproducible,0.9);
    CHECK(techniquePrerequisiteContextSatisfied(
        bronzeLearner,TechniqueId::TinSmelting));
    CHECK(!techniquePrerequisiteContextSatisfied(
        bronzeLearner,TechniqueId::BronzeAlloying));
    bronzeLearner.civilization.knowledge.learn(
        TechniqueId::TinSmelting,KnowledgeLevel::Reproducible,0.9);
    CHECK(techniquePrerequisiteContextSatisfied(
        bronzeLearner,TechniqueId::BronzeAlloying));

    Character taught=makeLearner(3);
    taught.civilization.knowledge.learn(
        TechniqueId::SharpFlake,KnowledgeLevel::Understood,0.60);
    taught.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Flint,4,0.5,1.0});

    RelationshipBook relationships;
    Relationship& taughtToTeacher=relationships.getOrCreate(taught.id,teacher.id);
    taughtToTeacher.trust=1.0;
    taughtToTeacher.respect=1.0;
    taughtToTeacher.familiarity=1.0;
    taughtToTeacher.comfort=1.0;

    TechniqueTransmissionOutcome taughtOutcome;
    bool foundTeachingSuccess=false;
    for(std::uint64_t epoch=0;epoch<1000 && !foundTeachingSuccess;++epoch){
        SocialKnowledgeBook attemptBook=book;
        Character attemptLearner=taught;
        const TechniqueTransmissionOutcome candidate=teachTechnique(
            attemptBook,teacher,attemptLearner,TechniqueId::SharpFlake,
            relationships,seed,610,epoch);
        if(candidate.result==TechniqueTeachingResult::Advanced &&
           candidate.after==KnowledgeLevel::Reproducible){
            book=std::move(attemptBook);
            taught=std::move(attemptLearner);
            taughtOutcome=candidate;
            foundTeachingSuccess=true;
        }
    }
    CHECK(foundTeachingSuccess);
    CHECK(taughtOutcome.receiptAccepted);
    CHECK(taught.civilization.knowledge.knowsAtLeast(
        TechniqueId::SharpFlake,KnowledgeLevel::Reproducible));
    const KnowledgeReceipt* taughtReceipt=book.findReceipt(taught.id,factId);
    CHECK(taughtReceipt!=nullptr);
    CHECK(taughtReceipt->source==MemorySource::ToldByOther);
    CHECK(taughtReceipt->immediateSource==teacher.id);
    CHECK(taughtReceipt->transmissionPath.size()==2);

    SocialKnowledgeBook weakBook;
    Character weakTeacher=teacher;
    Character weakLearner=makeLearner(4);
    weakLearner.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Flint,4,0.5,1.0});
    CHECK(registerTechniqueOrigin(
        weakBook,weakTeacher,TechniqueId::SharpFlake,700,
        CivilizationEventType::Crafted,seed)!=nullptr);
    RelationshipBook weakRelationships;
    const TechniqueTransmissionOutcome weak=teachTechnique(
        weakBook,weakTeacher,weakLearner,TechniqueId::SharpFlake,
        weakRelationships,seed,701,1);
    CHECK(weak.result==TechniqueTeachingResult::TooWeak ||
          weak.result==TechniqueTeachingResult::ComprehensionFailed);
    CHECK(!weakLearner.civilization.knowledge.knowsAtLeast(
        TechniqueId::SharpFlake,KnowledgeLevel::Reproducible));

    const TechniqueTransmissionOutcome duplicate=teachTechnique(
        book,teacher,taught,TechniqueId::SharpFlake,
        relationships,seed,620,999);
    CHECK(duplicate.result==TechniqueTeachingResult::AlreadyKnown ||
          duplicate.result==TechniqueTeachingResult::NoFact ||
          duplicate.result==TechniqueTeachingResult::DuplicateOrLoop);

    Simulation sim(seed);
    sim.setupNewGame();
    Character& simTeacher=sim.world().characters[0];
    Character& simLearner=sim.world().characters[1];
    simTeacher.civilization.knowledge.learn(
        TechniqueId::FiberCordage,KnowledgeLevel::Mastered,0.97);
    const KnowledgeReceipt* simOrigin=registerTechniqueOrigin(
        sim.socialKnowledge(),simTeacher,TechniqueId::FiberCordage,
        sim.world().minute,CivilizationEventType::Crafted,seed);
    CHECK(simOrigin!=nullptr);
    const SocialFact* simFact=sim.socialKnowledge().findFact(simOrigin->factId);
    CHECK(simFact!=nullptr);
    CHECK(applyTechniqueWitness(
        sim.socialKnowledge(),*simFact,simTeacher,simLearner,
        seed,sim.world().minute).receiptAccepted);

    const SimulationStateSnapshot snapshot=sim.captureSnapshot();
    CHECK(sameSocialKnowledge(sim.socialKnowledge(),snapshot.socialKnowledge));

    std::string error;
    std::vector<std::uint8_t> bytes;
    CHECK(encodeSimulationSnapshot(snapshot,bytes,&error));
    CHECK(error.empty());
    CHECK(bytes.size()>32);
    CHECK(bytes[8]==static_cast<std::uint8_t>(SimulationSnapshotBinaryFormatVersion)
        && bytes[9]==0 && bytes[10]==0 && bytes[11]==0);

    SimulationStateSnapshot decoded;
    CHECK(decodeSimulationSnapshot(bytes,decoded,&error));
    CHECK(error.empty());
    CHECK(sameSocialKnowledge(snapshot.socialKnowledge,decoded.socialKnowledge));

    Simulation restored(1);
    CHECK(restored.restoreSnapshot(decoded,&error));
    CHECK(error.empty());
    CHECK(sameSocialKnowledge(sim.socialKnowledge(),restored.socialKnowledge()));

    sim.runMinutes(240);
    restored.runMinutes(240);
    std::vector<std::uint8_t> futureA,futureB;
    CHECK(encodeSimulationSnapshot(sim.captureSnapshot(),futureA,&error));
    CHECK(encodeSimulationSnapshot(restored.captureSnapshot(),futureB,&error));
    CHECK(futureA==futureB);

    sim.setupNewGame();
    CHECK(sim.socialKnowledge().facts().empty());
    CHECK(sim.socialKnowledge().receipts().empty());

    std::cout << "civilization witness/imitation/teaching + current snapshot persistence passed\n";
    return 0;
}
