#pragma once

#include <algorithm>
#include <cstdint>
#include <unordered_set>
#include <utility>
#include <vector>

#include "SimulationSnapshot.h"

namespace lifelens {

// Optional append-only v8 tail. An older in-flight Gather has no recorded
// objective; loading it must not invent one or change its physical command.
inline constexpr char ResidentGatherGoalExtensionMagic[]=
    {'L','L','G','G','O','A','L','1'};
// v2 adds suspended goals after the unchanged v1 active rows. The reader
// continues accepting v1 saves; the outer binary format remains v8.
inline constexpr std::uint32_t ResidentGatherGoalExtensionVersion=2;
inline constexpr std::uint32_t ResidentGatherProspectExtensionVersion=3;

inline void hashGatherGoalInteger(std::uint64_t& hash,std::uint64_t value)
{
    for(int byte=0;byte<8;++byte){
        hash^=value&0xffU;
        hash*=1099511628211ULL;
        value>>=8;
    }
}

inline void hashGatherGoal(std::uint64_t& hash,const ResidentGatherGoalLink& goal)
{
    for(const auto value:{goal.actor,goal.goalId,goal.token,
        static_cast<std::uint64_t>(goal.material),
        static_cast<std::uint64_t>(goal.createdMinute),
        static_cast<std::uint64_t>(goal.issuedMinute),
        static_cast<std::uint64_t>(goal.expiresMinute),
        static_cast<std::uint64_t>(goal.inventoryAtIssue),
        static_cast<std::uint64_t>(goal.targetQuantity),goal.previousToken,
        static_cast<std::uint64_t>(goal.attempt),
        static_cast<std::uint64_t>(goal.composed)})
        hashGatherGoalInteger(hash,value);
}

inline bool validAttachedResidentGatherGoal(
    CharacterId actor,const PendingContextAction& pending,int currentMinute)
{
    const auto& goal=pending.gatherGoal;
    if(!goal.active()) return goal.token==0;
    return validResidentGatherGoal(goal)
        &&pending.active()
        &&pending.kind==ContextActionKind::Civilization
        &&pending.civilization.intent==CivilizationIntent::Gather
        &&pending.civilization.resourceNode!=0
        &&pending.civilization.quantity>0
        &&goal.actor==actor
        &&goal.token==pending.token
        &&goal.material==pending.civilization.material
        &&goal.issuedMinute==pending.issuedMinute
        &&goal.issuedMinute<=currentMinute;
}

template<typename W>
void writeResidentGatherGoalRecord(W& w,const ResidentGatherGoalLink& goal)
{
    w.u64(goal.actor);
    w.u64(goal.goalId);
    w.u64(goal.token);
    w.enumeration(goal.material);
    w.i32(goal.createdMinute);
    w.i32(goal.issuedMinute);
    w.i32(goal.expiresMinute);
    w.i32(goal.inventoryAtIssue);
    w.i32(goal.targetQuantity);
    w.u64(goal.previousToken);
    w.i32(goal.attempt);
    w.boolean(goal.composed);
}

template<typename R>
bool readResidentGatherGoalRecord(R& r,ResidentGatherGoalLink& goal)
{
    return r.u64(goal.actor) &&goal.actor!=0
        &&r.u64(goal.goalId) &&r.u64(goal.token)
        &&r.enumeration(goal.material)
        &&r.i32(goal.createdMinute) &&r.i32(goal.issuedMinute)
        &&r.i32(goal.expiresMinute) &&r.i32(goal.inventoryAtIssue)
        &&r.i32(goal.targetQuantity) &&r.u64(goal.previousToken)
        &&r.i32(goal.attempt) &&r.boolean(goal.composed);
}

template<typename W>
void writeResidentGatherGoalExtension(
    W& w,const SimulationStateSnapshot& snapshot)
{
    w.raw(ResidentGatherGoalExtensionMagic,sizeof(ResidentGatherGoalExtensionMagic));
    std::vector<CharacterId> actors,suspendedActors,prospectActors;
    for(const auto& entry:snapshot.runtime){
        if(entry.second.pendingContext.gatherGoal.active())
            actors.push_back(entry.first);
        if(entry.second.suspendedGather.active())
            suspendedActors.push_back(entry.first);
        if(entry.second.gatherProspect.active())
            prospectActors.push_back(entry.first);
    }
    w.u32(prospectActors.empty() ? ResidentGatherGoalExtensionVersion
                               : ResidentGatherProspectExtensionVersion);
    std::sort(prospectActors.begin(),prospectActors.end());
    std::sort(actors.begin(),actors.end());
    std::sort(suspendedActors.begin(),suspendedActors.end());
    w.u32(static_cast<std::uint32_t>(actors.size()));
    std::uint64_t checksum=14695981039346656037ULL;
    hashGatherGoalInteger(checksum,actors.size());
    for(CharacterId actor:actors){
        const auto& goal=snapshot.runtime.at(actor).pendingContext.gatherGoal;
        writeResidentGatherGoalRecord(w,goal);
        hashGatherGoal(checksum,goal);
    }
    w.u32(static_cast<std::uint32_t>(suspendedActors.size()));
    hashGatherGoalInteger(checksum,suspendedActors.size());
    for(CharacterId actor:suspendedActors){
        const auto& suspended=snapshot.runtime.at(actor).suspendedGather;
        writeResidentGatherGoalRecord(w,suspended.goal);
        w.u64(suspended.source);
        w.i32(suspended.requestedQuantity);
        hashGatherGoal(checksum,suspended.goal);
        hashGatherGoalInteger(checksum,suspended.source);
        hashGatherGoalInteger(checksum,static_cast<std::uint64_t>(suspended.requestedQuantity));
    }
    if(!prospectActors.empty()){
        w.u32(static_cast<std::uint32_t>(prospectActors.size()));
        hashGatherGoalInteger(checksum,prospectActors.size());
        for(CharacterId actor:prospectActors){
            const auto& s=snapshot.runtime.at(actor).gatherProspect;
            writeResidentGatherGoalRecord(w,s.goal);
            w.u64(s.failedSource);
            for(const auto value:{s.requestedQuantity,s.startedMinute,s.origin.x,s.origin.y,
                                   s.waypoint.x,s.waypoint.y}) w.i32(value);
            hashGatherGoal(checksum,s.goal);
            hashGatherGoalInteger(checksum,s.failedSource);
            for(const auto value:{s.requestedQuantity,s.startedMinute,s.origin.x,s.origin.y,
                                   s.waypoint.x,s.waypoint.y})
                hashGatherGoalInteger(checksum,static_cast<std::uint64_t>(value));
        }
    }
    w.u64(checksum);
}

template<typename R>
bool readResidentGatherGoalExtension(R& r,SimulationStateSnapshot& snapshot)
{
    char magic[sizeof(ResidentGatherGoalExtensionMagic)]{};
    std::uint32_t version=0,count=0;
    if(!r.raw(magic,sizeof(magic))
       ||!std::equal(magic,magic+sizeof(magic),ResidentGatherGoalExtensionMagic)
       ||!r.u32(version) ||(version!=1 &&version!=ResidentGatherGoalExtensionVersion
                          &&version!=ResidentGatherProspectExtensionVersion)
       ||!r.count(count) ||count>snapshot.runtime.size()) return false;

    std::unordered_set<CharacterId> seen;
    std::vector<std::pair<CharacterId,ResidentGatherGoalLink>> staged;
    std::vector<std::pair<CharacterId,ResidentSuspendedGatherGoal>> suspendedStaged;
    staged.reserve(count);
    std::uint64_t checksum=14695981039346656037ULL;
    hashGatherGoalInteger(checksum,count);
    for(std::uint32_t i=0;i<count;++i){
        ResidentGatherGoalLink goal;
        if(!readResidentGatherGoalRecord(r,goal)
           ||!seen.insert(goal.actor).second) return false;
        const auto found=snapshot.runtime.find(goal.actor);
        if(found==snapshot.runtime.end()
           ||found->second.pendingContext.gatherGoal.active()) return false;
        PendingContextAction pending=found->second.pendingContext;
        pending.gatherGoal=goal;
        if(!goal.active()
           ||!validAttachedResidentGatherGoal(goal.actor,pending,snapshot.world.minute))
            return false;
        staged.emplace_back(goal.actor,goal);
        hashGatherGoal(checksum,goal);
    }
    if(version>=2){
        std::uint32_t suspendedCount=0;
        if(!r.count(suspendedCount)
           ||suspendedCount>snapshot.runtime.size()) return false;
        hashGatherGoalInteger(checksum,suspendedCount);
        std::unordered_set<CharacterId> suspendedSeen;
        for(std::uint32_t i=0;i<suspendedCount;++i){
            ResidentSuspendedGatherGoal suspended;
            if(!readResidentGatherGoalRecord(r,suspended.goal)
               ||!r.u64(suspended.source)
               ||!r.i32(suspended.requestedQuantity)
               ||!suspendedSeen.insert(suspended.goal.actor).second) return false;
            const auto found=snapshot.runtime.find(suspended.goal.actor);
            const auto active=std::find_if(
                staged.begin(),staged.end(),[&](const auto& entry){
                    return entry.first==suspended.goal.actor;
                });
            // An urgent provision Gather can coexist with a different,
            // suspended Stone/Wood goal; never store the SAME goal twice.
            if(found==snapshot.runtime.end()
               ||found->second.suspendedGather.active()
               ||(active!=staged.end()
                  &&active->second.goalId==suspended.goal.goalId)
               ||!validResidentSuspendedGatherGoal(
                   suspended.goal.actor,suspended,snapshot.world.minute))
                return false;
            suspendedStaged.emplace_back(suspended.goal.actor,suspended);
            hashGatherGoal(checksum,suspended.goal);
            hashGatherGoalInteger(checksum,suspended.source);
            hashGatherGoalInteger(checksum,
                static_cast<std::uint64_t>(suspended.requestedQuantity));
        }
    }
    std::vector<std::pair<CharacterId,ResidentGatherProspect>> prospectStaged;
    if(version==ResidentGatherProspectExtensionVersion){
        std::uint32_t prospectCount=0;
        if(!r.count(prospectCount)||prospectCount==0||prospectCount>snapshot.runtime.size())return false;
        hashGatherGoalInteger(checksum,prospectCount);
        std::unordered_set<CharacterId> prospectSeen;
        for(std::uint32_t i=0;i<prospectCount;++i){
            ResidentGatherProspect s;
            if(!readResidentGatherGoalRecord(r,s.goal)||!r.u64(s.failedSource)||
               !r.i32(s.requestedQuantity)||!r.i32(s.startedMinute)||
               !r.i32(s.origin.x)||!r.i32(s.origin.y)||
               !r.i32(s.waypoint.x)||!r.i32(s.waypoint.y)||
               !s.active()||!prospectSeen.insert(s.goal.actor).second||seen.count(s.goal.actor)||
               std::any_of(suspendedStaged.begin(),suspendedStaged.end(),
                   [&](const auto& entry){return entry.first==s.goal.actor;}))return false;
            const auto found=snapshot.runtime.find(s.goal.actor);
            if(found==snapshot.runtime.end()||found->second.gatherProspect.active())return false;
            auto bound=found->second;
            bound.gatherProspect=s;
            if(!validResidentGatherProspectBinding(s.goal.actor,bound,snapshot.world.minute,
                   snapshot.world.externalPhysicalExecution))return false;
            prospectStaged.emplace_back(s.goal.actor,s);
            hashGatherGoal(checksum,s.goal);
            hashGatherGoalInteger(checksum,s.failedSource);
            for(const auto value:{s.requestedQuantity,s.startedMinute,s.origin.x,s.origin.y,
                                   s.waypoint.x,s.waypoint.y})
                hashGatherGoalInteger(checksum,static_cast<std::uint64_t>(value));
        }
    }
    std::uint64_t expected=0;
    if(!r.u64(expected) ||expected!=checksum) return false;
    // A malformed later entry must never attach any earlier active/suspended
    // promises to the partially decoded world.
    for(const auto& [actor,goal]:staged)
        snapshot.runtime.at(actor).pendingContext.gatherGoal=goal;
    for(const auto& [actor,suspended]:suspendedStaged)
        snapshot.runtime.at(actor).suspendedGather=suspended;
    for(const auto& [actor,scout]:prospectStaged)
        snapshot.runtime.at(actor).gatherProspect=scout;
    return true;
}

} // namespace lifelens
