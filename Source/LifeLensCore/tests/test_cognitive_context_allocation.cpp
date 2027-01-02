#include <cassert>
#include <cstdlib>
#include <iostream>
#include <new>
#include <string>
#include "fixtures/cognitive_request_reference.h"
#include "lifelens/CognitiveDecisionJournal.h"
#include "lifelens/Simulation.h"

static thread_local bool measuring=false;
static thread_local std::size_t allocatedBytes=0;
void* operator new(std::size_t bytes){
    if(measuring) allocatedBytes+=bytes;
    if(void* p=std::malloc(bytes ? bytes : 1))return p;
    throw std::bad_alloc();
}
void operator delete(void* p) noexcept {std::free(p);}
void operator delete(void* p,std::size_t) noexcept {std::free(p);}
void* operator new[](std::size_t bytes){return ::operator new(bytes);}
void operator delete[](void* p) noexcept {std::free(p);}
void operator delete[](void* p,std::size_t) noexcept {std::free(p);}

using namespace lifelens;
int main()
{
    Character actor;
    actor.id=7;
    actor.lifeStage=LifeStage::Adult;
    for(int i=0;i<8000;++i){
        MemoryRecord m;
        m.who=i%3==0 ? actor.id : 9;
        m.sourceCharacter=actor.id;
        m.minute=10000-i%2000;
        m.what=std::string(768,'a'+i%20)+std::to_string(i%97);
        m.where=std::string(128,'x')+std::to_string(i%13);
        m.importance=(i%31)/31.0;
        m.emotionIntensity=(i%17)/17.0;
        m.confidence=(i%23)/23.0;
        m.source=static_cast<MemorySource>(i%3);
        m.witnessed=i%2==0;
        m.tags={"ordinary-event",std::to_string(i%7)};
        actor.memory.add(m);
    }
    for(int minute:{9980,9990}){
        MemoryRecord attempt;
        attempt.who=actor.id;
        attempt.sourceCharacter=actor.id;
        attempt.minute=minute;
        attempt.what="low-salience real failed gather";
        attempt.importance=0.0;
        attempt.confidence=0.01;
        attempt.tags={"action_experience","Civilization:Gather:Wood","failure"};
        actor.memory.add(attempt);
    }
    MemoryRecord fresh;
    fresh.who=actor.id;
    fresh.sourceCharacter=actor.id;
    fresh.minute=9999;
    fresh.what="latest actual aid received";
    fresh.importance=0.0;
    fresh.confidence=0.01;
    fresh.tags={"injury_care_provision"};
    actor.memory.add(fresh);
    const auto count=actor.memory.entries.size();
    const auto firstText=actor.memory.entries.front().what;
    RelationshipBook relationships;
    for(const std::size_t limit:{0,1,2,3,8,32,100}){
        const auto reference=referenceBuildCognitiveRequest(
            actor,relationships,10000,CognitiveTriggerKind::Reflection,
            cognitiveStrategicIntentCatalog(),limit,8,8);
        const auto request=buildCognitiveRequest(
            actor,relationships,10000,CognitiveTriggerKind::Reflection,
            cognitiveStrategicIntentCatalog(),limit,8,8);
        assert(request.memories.size()<=limit);
        assert(cognitiveRequestFingerprint(request)==
               cognitiveRequestFingerprint(reference));
    }

    allocatedBytes=0;measuring=true;
    const auto reference=referenceBuildCognitiveRequest(
        actor,relationships,10000,CognitiveTriggerKind::Reflection,
        cognitiveStrategicIntentCatalog(),8,8,8);
    measuring=false;
    const auto referenceBytes=allocatedBytes;
    allocatedBytes=0;measuring=true;
    const auto request=buildCognitiveRequest(
        actor,relationships,10000,CognitiveTriggerKind::Reflection,
        cognitiveStrategicIntentCatalog(),8,8,8);
    measuring=false;
    const auto candidateBytes=allocatedBytes;
    assert(cognitiveRequestFingerprint(request)==
           cognitiveRequestFingerprint(reference));
    assert(candidateBytes*2<referenceBytes);
    assert(actor.memory.entries.size()==count);
    assert(actor.memory.entries.front().what==firstText);
    const auto retainedFingerprint=cognitiveRequestFingerprint(request);
    actor.memory.entries.clear();
    assert(cognitiveRequestFingerprint(request)==retainedFingerprint);
    std::cout<<"context allocation baseline="<<referenceBytes
             <<" candidate="<<candidateBytes<<" bytes; fingerprints equal\n";

    // Memory-context ties must not depend on the standard library's unstable
    // sort permutation (Native libstdc++ vs WASM libc++). Perceptions recorded
    // in one minute share (recallScore, minute, who, what) and differ only in
    // where/tags; exact ties keep the resident's personal memory order.
    {
        Character tiedActor;
        tiedActor.id=7;
        tiedActor.lifeStage=LifeStage::Adult;
        const int tiedMinute=1000;
        for(int i=0;i<40;++i){
            MemoryRecord memory;
            memory.who=tiedActor.id;
            memory.sourceCharacter=tiedActor.id;
            memory.minute=tiedMinute;
            memory.source=MemorySource::DirectWitness;
            memory.witnessed=true;
            memory.confidence=0.9;
            memory.importance=0.30;
            memory.what="주변의 실제 대상을 관찰했다. 이후 상태는 다시 확인해야 한다.";
            memory.where="grid:"+std::to_string(100+i)+",200";
            memory.tags={"mind_perception_v1","시각","resource",
                "subject:"+std::to_string(9000+i),"observations:1"};
            tiedActor.memory.add(std::move(memory));
        }
        RelationshipBook tiedRelationships;
        const auto tied=buildCognitiveRequest(
            tiedActor,tiedRelationships,tiedMinute,
            CognitiveTriggerKind::Reflection,
            cognitiveStrategicIntentCatalog(),8,8,8);
        assert(tied.memories.size()==8);
        for(int i=0;i<8;++i){
            const auto& evidence=tied.memories[static_cast<std::size_t>(i)];
            assert(evidence.where=="grid:"+std::to_string(100+i)+",200");
            assert(evidence.tags[3]=="subject:"+std::to_string(9000+i));
        }
    }
    // Same rule on a real New Game state: seed 874213954 v4 at minute 540 has
    // four simultaneous visual perceptions at minute 525. They tie on every
    // sort key, so an unstable sort let native libstdc++ reverse them and even
    // swap resident 3's selected memory[6] against the WASM libc++ request.
    {
        Simulation experience(874213954,0,4);
        experience.setupNewGame();
        experience.runMinutes(60);
        const auto first=experience.observeCognitiveRequest(
            1,CognitiveTriggerKind::Reflection);
        assert(first.minute==540);
        const std::string expectedFirst[4]={
            "subject:4767439730284144928","subject:17560116202221600771",
            "subject:8841613462346874609","subject:4910042051224201274"
        };
        std::size_t seen=0;
        for(const auto& memory:first.memories){
            if(memory.minute!=525 || memory.who!=1
               || memory.tags.size()<4
               || memory.tags[0]!="mind_perception_v1") continue;
            assert(seen<4);
            assert(memory.tags[3]==expectedFirst[seen]);
            ++seen;
        }
        assert(seen==4);
        const auto third=experience.observeCognitiveRequest(
            3,CognitiveTriggerKind::Reflection);
        // who ascending keeps the observed person (who=1) first, then the
        // three tied who=3 perceptions in their personal memory order.
        const std::string expectedThird[4]={
            "subject:1","subject:8841613462346874609",
            "subject:4767439730284144928","subject:17560116202221600771"
        };
        seen=0;
        for(const auto& memory:third.memories){
            if(memory.minute!=525 || memory.tags.size()<4
               || memory.tags[0]!="mind_perception_v1") continue;
            assert(seen<4);
            assert(memory.tags[3]==expectedThird[seen]);
            ++seen;
        }
        assert(seen==4);
    }
}
