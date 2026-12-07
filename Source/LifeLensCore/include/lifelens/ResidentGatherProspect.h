#pragma once

#include <algorithm>
#include <cstdint>
#include "ResidentGatherGoal.h"

namespace lifelens {

// Purely physical survey of a waypoint. This carries an intention from a
// completed Gather, not an executable harvest token or an unknown source ID.
inline constexpr int ResidentProspectMaxMinutes=24;
inline constexpr int ResidentProspectMaxWalkSteps=24;
inline constexpr int ResidentProspectMaxRadius=12;

struct ResidentGatherProspect {
    ResidentGatherGoalLink goal{};
    ResourceNodeId failedSource=0;
    int requestedQuantity=0;
    int startedMinute=-1;
    GridPos origin{};
    GridPos waypoint{};
    bool active() const { return goal.active(); }
};

inline std::int64_t residentProspectAxisDistance(int a,int b)
{
    const std::int64_t delta=static_cast<std::int64_t>(a)-b;
    return delta<0 ? -delta : delta;
}

inline std::int64_t residentProspectDistance(GridPos a,GridPos b)
{
    return std::max(residentProspectAxisDistance(a.x,b.x),residentProspectAxisDistance(a.y,b.y));
}

inline bool validResidentGatherProspect(
    CharacterId actor,const ResidentGatherProspect& scout,int minute)
{
    if(!scout.active())return scout.goal.token==0 &&scout.goal.actor==0
        &&scout.failedSource==0 &&scout.requestedQuantity==0 &&scout.startedMinute==-1
        &&residentProspectDistance(scout.origin,{})==0
        &&residentProspectDistance(scout.waypoint,{})==0;
    const auto distance=residentProspectDistance(scout.origin,scout.waypoint);
    return validResidentGatherGoal(scout.goal) &&scout.goal.actor==actor
        &&scout.goal.attempt==1
        &&scout.startedMinute>=scout.goal.issuedMinute &&scout.startedMinute<scout.goal.expiresMinute
        &&scout.startedMinute<=minute &&minute<=scout.goal.expiresMinute
        &&static_cast<std::int64_t>(minute)-scout.startedMinute<=ResidentProspectMaxMinutes
        &&scout.failedSource!=0 &&scout.requestedQuantity>0 &&scout.requestedQuantity<=100000
        &&distance>0 &&distance<=ResidentProspectMaxRadius;
}

// The existing native navigation record carries the only motion cursor.
template<class RuntimeState>
bool validResidentGatherProspectBinding(
    CharacterId actor,const RuntimeState& r,int minute,bool externalExecution)
{
    const auto& s=r.gatherProspect;
    if(!validResidentGatherProspect(actor,s,minute))return false;
    if(!s.active())return true;
    const auto& route=r.navigationRoute;
    if(externalExecution||r.pendingContext.active()||r.suspendedGather.active()||
       r.dependentEscort.active()||r.tradeJourney.active||r.productionPlan.open()||r.socialActive||!r.plan.empty()||
       !r.navigationHasTarget||r.navigationArrivalRadius!=0||r.navigationRouteFailed||
       residentProspectDistance(r.navigationTarget,s.waypoint)!=0||
       route.empty()||route.size()>ResidentProspectMaxWalkSteps||
       r.navigationRouteIndex>route.size()||
       residentProspectDistance(route.back(),s.waypoint)!=0)return false;
    GridPos prev=s.origin;
    for(const auto next:route){
        if(residentProspectAxisDistance(prev.x,next.x)+residentProspectAxisDistance(prev.y,next.y)!=1||
           residentProspectDistance(s.origin,next)>ResidentProspectMaxRadius)return false;
        prev=next;
    }
    const auto cursor=r.navigationRouteIndex;
    return residentProspectDistance(r.pos,cursor ? route[cursor-1] : s.origin)==0
        &&r.navigationArrived==(cursor==route.size());
}

} // namespace lifelens
