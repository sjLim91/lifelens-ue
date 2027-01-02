#include <cassert>
#include <cmath>
#include <limits>
#include <vector>
#include "lifelens/WaterSourceExperience.h"
#include "lifelens/UtilityAI.h"

using namespace lifelens;

int main()
{
    Character first;
    first.id=1;
    first.name="First";
    Character second;
    second.id=2;
    second.name="Second";

    const std::vector<ExperiencedWaterAccess> sources={
        {100,{1,0}},{200,{2,0}}};
    GridPos target{};
    assert(chooseExperiencedWaterAccess(first,{0,0},500,sources,target));
    assert(target.x==1 && target.y==0);

    // Only real firsthand evidence changes the preferred water source.
    MemoryRecord observed;
    observed.where=environmentalGridLabel({1,0});
    observed.what="experienced unsanitary surroundings";
    observed.minute=480;
    observed.confidence=1.0;
    observed.importance=1.0;
    observed.sourceCharacter=first.id;
    observed.source=MemorySource::DirectWitness;
    observed.witnessed=true;
    observed.tags={"environment","contamination","avoidance"};
    first.memory.add(observed);
    assert(chooseExperiencedWaterAccess(first,{0,0},500,sources,target));
    assert(target.x==2 && target.y==0);

    // Another resident did not personally witness it and chooses differently.
    assert(chooseExperiencedWaterAccess(second,{0,0},500,sources,target));
    assert(target.x==1 && target.y==0);

    // Hearsay is not direct sensory knowledge of that location.
    Character hearsay=second;
    observed.source=MemorySource::Inferred;
    hearsay.memory.add(observed);
    assert(chooseExperiencedWaterAccess(hearsay,{0,0},500,sources,target));
    assert(target.x==1 && target.y==0);

    // A very distant alternative must not make a starving/thirsty resident
    // abandon the only nearby source, even if they distrust that location.
    const std::vector<ExperiencedWaterAccess> longDetour={
        {100,{1,0}},{200,{50,0}}};
    assert(chooseExperiencedWaterAccess(first,{0,0},500,longDetour,target));
    assert(target.x==1 && target.y==0);

    // The undesirable source remains usable when there is no other option.
    assert(chooseExperiencedWaterAccess(
        first,{0,0},500,{{100,{1,0}}},target));
    assert(target.x==1 && target.y==0);

    // Memory confidence decays; ancient hearsay cannot permanently override
    // available water. A direct memory may still affect later decisions.
    assert(directlyRememberedWaterHazard(first,{1,0},500)
           >directlyRememberedWaterHazard(first,{1,0},500+4000*1440));

    // No candidate or null resource is not actionable. No fabricated water.
    assert(!chooseExperiencedWaterAccess(first,{0,0},500,{},target));
    assert(!chooseExperiencedWaterAccess(first,{0,0},500,
        {{0,{1,0}}},target));

    // The water NEED itself is unchanged by the location's remembered hazard.
    World world(33);
    first.needs.thirst=0.60;
    second.needs.thirst=0.60;
    assert(std::abs(scoreGoal(world,first,Goal::Drink)
                    -scoreGoal(world,second,Goal::Drink))<1e-12);

    // P03: valid extreme grid coordinates must not wrap the travel distance
    // into a negative or tiny value that makes a distant source look closer.
    const std::vector<ExperiencedWaterAccess> extremeMin={
        {100,{3,0}},{200,{std::numeric_limits<int>::min(),0}}};
    assert(chooseExperiencedWaterAccess(second,{0,0},500,extremeMin,target));
    assert(target.x==3 && target.y==0);

    const std::vector<ExperiencedWaterAccess> extremeMax={
        {100,{1,0}},{200,{std::numeric_limits<int>::max(),0}}};
    assert(chooseExperiencedWaterAccess(second,{-1,0},500,extremeMax,target));
    assert(target.x==1 && target.y==0);

    const std::vector<ExperiencedWaterAccess> bothAxes={
        {100,{std::numeric_limits<int>::max(),std::numeric_limits<int>::max()}},
        {200,{2,0}}};
    assert(chooseExperiencedWaterAccess(second,{0,0},500,bothAxes,target));
    assert(target.x==2 && target.y==0);

    // P14: a remembered water hazard is only the resident's own, validly
    // dated firsthand record. A persisted memory with a negative minute
    // (decoded snapshots accept any i32 minute) is not a fresh sighting:
    // the age subtraction must not overflow into a negative age that makes
    // an ancient record look current, and it must not outweigh a nearer
    // source. Same for a firsthand record owned by another resident.
    Character invalid=second;
    invalid.memory.entries.clear();
    MemoryRecord forged=observed;
    forged.source=MemorySource::DirectWitness;
    forged.witnessed=true;
    forged.sourceCharacter=invalid.id;
    forged.minute=std::numeric_limits<int>::min();
    invalid.memory.add(forged);
    assert(directlyRememberedWaterHazard(invalid,{1,0},500)==0.0);
    assert(chooseExperiencedWaterAccess(invalid,{0,0},500,sources,target));
    assert(target.x==1 && target.y==0);
    invalid.memory.entries.back().minute=-1;
    assert(directlyRememberedWaterHazard(invalid,{1,0},500)==0.0);
    assert(chooseExperiencedWaterAccess(invalid,{0,0},500,sources,target));
    assert(target.x==1 && target.y==0);
    invalid.memory.entries.back().minute=480;
    invalid.memory.entries.back().sourceCharacter=first.id;
    assert(directlyRememberedWaterHazard(invalid,{1,0},500)==0.0);
    assert(chooseExperiencedWaterAccess(invalid,{0,0},500,sources,target));
    assert(target.x==1 && target.y==0);
    return 0;
}
