#pragma once
#include <algorithm>
#include <cstdint>
#include <unordered_map>
#include <unordered_set>
#include "FamilyProgression.h"
#include "SimulationSnapshot.h"

namespace lifelens {

inline constexpr char DependentRestTailMagic[]={'L','L','D','R','E','S','T','1'};
inline constexpr std::uint32_t DependentRestRecordBytes=2*8+4*4;

inline bool dependentRestCaregiverStageConsistent(
    const Character& caregiver,const DependentRestState& rest,int minute)
{
    if(lifeStageProfile(caregiver.lifeStage).canParent) return true;
    if(caregiver.lifeStage!=LifeStage::Elderly || !caregiver.hasBirthMinute
       || minute<FamilyProgressionDecisionMinuteOfDay) return false;

    // Contact authorization is historical: a resting child does not need
    // a caregiver to retain parenting eligibility while the child sleeps.
    // A valid (bounded) rest can span at most one daily aging boundary.
    const int agingMinute=minute
        -(minute-FamilyProgressionDecisionMinuteOfDay)%FamilyProgressionDayMinutes;
    if(rest.startedMinute>=agingMinute) return false;
    const auto stageAt=[&](std::int64_t at){
        const auto ageMinutes=std::max<std::int64_t>(0,at-caregiver.birthMinute);
        return lifeStageForAgeYears(static_cast<int>(ageMinutes/LifeMinutesPerYear));
    };
    return stageAt(agingMinute)==LifeStage::Elderly
        && lifeStageProfile(stageAt(
            static_cast<std::int64_t>(agingMinute)-FamilyProgressionDayMinutes)).canParent;
}

inline bool validDependentRests(const SimulationStateSnapshot& snapshot)
{
    std::unordered_set<CharacterId> resting,escorted;
    for(const auto& entry:snapshot.runtime){
        if(entry.second.dependentEscort.active())
            escorted.insert(entry.second.dependentEscort.child);
        const auto& rest=entry.second.dependentRest;
        if(!rest.active()){
            if(rest.position.x!=0 || rest.position.y!=0 || rest.startedMinute!=0
               || rest.remainingMinutes!=0) return false;
            continue;
        }
        if(rest.caregiver==entry.first || rest.startedMinute<0
           || rest.startedMinute>snapshot.world.minute || rest.remainingMinutes<=0
           || rest.remainingMinutes>MaximumSleepSessionMinutes
           // Contact records no sleep at its own minute. The outer clock
           // advances after each later recovery tick.
           || std::max(0,snapshot.world.minute-rest.startedMinute-1)
                 >MaximumSleepSessionMinutes-rest.remainingMinutes
           || rest.position.x!=entry.second.pos.x || rest.position.y!=entry.second.pos.y
           || entry.second.goal!=Goal::Idle || !entry.second.plan.empty()
           || entry.second.pendingContext.active()) return false;
        resting.insert(entry.first);
    }
    if(resting.empty()) return true;
    std::unordered_map<CharacterId,const Character*> characters;
    characters.reserve(snapshot.world.characters.size());
    for(const auto& person:snapshot.world.characters)
        characters.emplace(person.id,&person);
    for(const auto id:resting){
        const auto& rest=snapshot.runtime.at(id).dependentRest;
        const auto child=characters.find(id);
        const auto caregiver=characters.find(rest.caregiver);
        if(child==characters.end() || !child->second->alive
           || !requiresDirectCare(child->second->lifeStage)
           || caregiver==characters.end()
           || !dependentRestCaregiverStageConsistent(*caregiver->second,rest,snapshot.world.minute)
           || escorted.count(id)!=0) return false;
    }
    return true;
}

template<typename W>
void writeDependentRests(W& writer,const std::vector<CharacterId>& children,
                         const SimulationStateSnapshot& snapshot)
{
    writer.u32(static_cast<std::uint32_t>(children.size()));
    for(const auto child:children){
        const auto& rest=snapshot.runtime.at(child).dependentRest;
        writer.u64(child);writer.u64(rest.caregiver);
        writer.i32(rest.position.x);writer.i32(rest.position.y);
        writer.i32(rest.startedMinute);writer.i32(rest.remainingMinutes);
    }
}

template<typename R> bool readDependentRests(R& reader,SimulationStateSnapshot& snapshot)
{
    std::uint32_t count=0;
    if(!reader.count(count) || count==0 || count>snapshot.runtime.size()) return false;
    CharacterId previous=0;
    for(std::uint32_t i=0;i<count;++i){
        CharacterId child=0;DependentRestState rest;
        if(!reader.u64(child) || child<=previous
           || !reader.u64(rest.caregiver) || !rest.active()
           || !reader.i32(rest.position.x) || !reader.i32(rest.position.y)
           || !reader.i32(rest.startedMinute) || !reader.i32(rest.remainingMinutes)) return false;
        const auto found=snapshot.runtime.find(child);
        if(found==snapshot.runtime.end()) return false;
        found->second.dependentRest=rest;
        previous=child;
    }
    return validDependentRests(snapshot);
}

} // namespace lifelens
