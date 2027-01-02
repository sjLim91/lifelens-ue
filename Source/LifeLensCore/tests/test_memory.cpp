#include <cassert>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <vector>
#include "lifelens/Memory.h"

using namespace lifelens;

static bool near(double a,double b,double eps=1e-9){return std::fabs(a-b)<=eps;}

int main()
{
    MemoryRecord direct;
    direct.who=20;
    direct.what="helped with food";
    direct.where="kitchen";
    direct.minute=100;
    direct.importance=0.7;
    direct.confidence=0.9;
    direct.emotionValence=0.6;
    direct.emotionIntensity=0.5;
    direct.witnessed=true;
    direct.source=MemorySource::DirectWitness;
    direct.tags={"help","food","positive"};
    direct.normalize();

    MemoryRecord told=direct;
    told.source=MemorySource::ToldByOther;
    told.witnessed=false;
    told.sourceCharacter=30;

    MemoryRecord inferred=direct;
    inferred.source=MemorySource::Inferred;
    inferred.witnessed=false;

    const int later=100+1440*5;
    assert(direct.effectiveConfidence(later)>told.effectiveConfidence(later));
    assert(told.effectiveConfidence(later)>inferred.effectiveConfidence(later));
    assert(direct.effectiveConfidence(later)<direct.confidence);

    MemoryRecord important=direct;
    important.importance=1.0;
    important.emotionIntensity=1.0;
    important.decayPerDay=0.08;

    MemoryRecord trivial=direct;
    trivial.importance=0.05;
    trivial.emotionIntensity=0.0;
    trivial.decayPerDay=0.08;

    assert(important.effectiveConfidence(later)>trivial.effectiveConfidence(later));

    MemoryState state;
    state.add(direct);

    MemoryRecord conflict;
    conflict.who=40;
    conflict.what="argument in hallway";
    conflict.where="hallway";
    conflict.minute=later-30;
    conflict.importance=0.65;
    conflict.confidence=0.95;
    conflict.emotionValence=-0.8;
    conflict.emotionIntensity=0.9;
    conflict.tags={"conflict","anger"};
    state.add(conflict);

    MemoryRecord rumor;
    rumor.who=20;
    rumor.what="heard a rumor";
    rumor.where="livingroom";
    rumor.minute=later-10;
    rumor.importance=0.2;
    rumor.confidence=0.7;
    rumor.witnessed=false;
    rumor.source=MemorySource::ToldByOther;
    rumor.tags={"rumor"};
    state.add(rumor);

    const MemoryRecord* conflictRecall=state.bestRecall(later,40,{"conflict"});
    assert(conflictRecall!=nullptr);
    assert(conflictRecall->who==40);
    assert(conflictRecall->what=="argument in hallway");

    const MemoryRecord* helpRecall=state.bestRecall(later,20,{"help","food"});
    assert(helpRecall!=nullptr);
    assert(helpRecall->who==20);
    assert(helpRecall->what=="helped with food");

    const auto conflictSet=state.recallAbove(later,0.45,40,{"conflict"});
    assert(!conflictSet.empty());
    assert(conflictSet.front()->who==40);

    // R1: isolate each retrieval factor with the same baseline episode.
    // The coefficients are the shipped Core contract, not weights copied
    // from Park et al. Set decay to zero to distinguish recency from trust.
    MemoryRecord baseline=direct;
    baseline.decayPerDay=0.0;
    const double score=baseline.recallScore(later);
    const double expected=0.28*baseline.importance+0.18*baseline.emotionIntensity
        +0.20*baseline.confidence+0.14*std::exp(-0.08*5.0);
    assert(near(score,expected));
    MemoryRecord recent=baseline;
    recent.minute=later;
    assert(near(recent.recallScore(later)-score,0.14*(1.0-std::exp(-0.08*5.0))));
    MemoryRecord salient=baseline;
    salient.importance+=0.1;
    assert(near(salient.recallScore(later)-score,0.028));
    MemoryRecord secondhand=baseline;
    secondhand.witnessed=false;
    secondhand.source=MemorySource::ToldByOther;
    assert(near(score-secondhand.recallScore(later),0.20*baseline.confidence*(1.0-0.72)));
    assert(near(baseline.recallScore(later,20,{"help","unrelated"})-score,0.15));
    assert(near(baseline.recallScore(later,40,{"unrelated"}),score));

    // Relevance must actually change selection, not merely the exposed score.
    // Keep the same resident episodes in both queries.
    MemoryState resident;
    MemoryRecord rival=baseline;
    rival.who=40;
    rival.what="other event";
    rival.importance+=0.1;
    rival.tags={"unrelated"};
    resident.add(baseline);
    resident.add(rival);
    assert(resident.bestRecall(later)->who==40);
    assert(resident.bestRecall(later,20,{"help"})->who==20);
    const auto selected=resident.recallAbove(later,0.0,20,{"help"});
    assert(selected.size()==2 && selected[0]->who==20 && selected[1]->who==40);

    MemoryRecord clamped;
    clamped.importance=2.0;
    clamped.confidence=-1.0;
    clamped.emotionValence=5.0;
    clamped.emotionIntensity=4.0;
    clamped.decayPerDay=-2.0;
    clamped.normalize();
    assert(near(clamped.importance,1.0));
    assert(near(clamped.confidence,0.0));
    assert(near(clamped.emotionValence,1.0));
    assert(near(clamped.emotionIntensity,1.0));
    assert(near(clamped.decayPerDay,0.0));

    // K06: memory decay and belief confidence use a fixed binary64 exponential
    // so Native (glibc) and WASM (Emscripten musl) compute identical memory
    // and belief weights. These bits pin the deterministic fdlibm evaluation.
    {
        struct ExpVector{ double input; std::uint64_t bits; };
        const ExpVector vectors[]={
            {0.0, 0x3ff0000000000000ULL},
            {-1e-10, 0x3feffffffff24190ULL},
            {0.5, 0x3ffa61298e1e069cULL},
            {1.0, 0x4005bf0a8b14576aULL},
            {-0.05, 0x3fee7078b0a726a6ULL},
            {-0.1, 0x3fecf46d99d52b3aULL},
            {-0.5, 0x3fe368b2fc6f960aULL},
            {-1.0, 0x3fd78b56362cef38ULL},
            {-1.5, 0x3fcc8f87724b5c1dULL},
            {-2.5, 0x3fb50385c094f425ULL},
            {-5.0, 0x3f7b993fe00d5376ULL},
            {-8.908057, 0x3f21bbba86dd3bf8ULL},
            {-9.6, 0x3f11c132d5399efcULL},
            {-10.288036587571643, 0x3f01d87c974774adULL},
            {-24.0, 0x3dc4c1078fe9228aULL},
            {-700.0, 0x00d14f2b0fb9307fULL},
            {-745.5, 0x0000000000000000ULL},
            {700.0, 0x7f0d945df4f8ec8eULL},
        };
        for(const ExpVector& vector:vectors){
            const double value=deterministicExp(vector.input);
            std::uint64_t bits=0;
            std::memcpy(&bits,&value,sizeof(bits));
            assert(bits==vector.bits);
        }
    }

    return 0;
}
