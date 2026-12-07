#pragma once
#include <array>
#include <bitset>
#include <limits>
#include <cstdlib>
#include <utility>
#include <optional>
#include <vector>
#include "lifelens/ResidentGatherProspect.h"

namespace lifelens {
struct ProspectGeometryPath {
    std::vector<GridPos> route;
    int travelMinutes=0;
};
struct ProspectGeometryChoice {
    GridPos waypoint{};
    ProspectGeometryPath path;
    std::size_t newlyVisible=0;
};

// Geometry only: route positions and materialized terrain presence.
// Axis metric matches the Core's real Manhattan resource-observation radius.
// The score estimates visible cells, not resource observations or yields.
template<class MaterializedTerrain>
std::size_t prospectNewGeometryCells(
    GridPos origin,const std::vector<GridPos>& path,MaterializedTerrain terrainPresent)
{
    constexpr int range=6;
    constexpr int extent=ResidentProspectMaxRadius+range;
    constexpr int side=2*extent+1;
    std::bitset<side*side> set;
    for(const auto p:path){
        const auto ox=static_cast<std::int64_t>(p.x)-origin.x;
        const auto oy=static_cast<std::int64_t>(p.y)-origin.y;
        if(ox < -ResidentProspectMaxRadius || ox > ResidentProspectMaxRadius ||
           oy < -ResidentProspectMaxRadius || oy > ResidentProspectMaxRadius)return 0;
        for(int dy=-range;dy<=range;++dy)for(int dx=-range+std::abs(dy);dx<=range-std::abs(dy);++dx){
            const int rx=static_cast<int>(ox)+dx, ry=static_cast<int>(oy)+dy;
            if(std::abs(rx)+std::abs(ry)<=range)continue;
            const auto coordX=static_cast<std::int64_t>(origin.x)+rx;
            const auto coordY=static_cast<std::int64_t>(origin.y)+ry;
            if(coordX<std::numeric_limits<int>::min()||coordX>std::numeric_limits<int>::max()||
               coordY<std::numeric_limits<int>::min()||coordY>std::numeric_limits<int>::max())continue;
            const auto idx=static_cast<std::size_t>((ry+extent)*side+rx+extent);
            if(!set[idx]&&terrainPresent(GridPos{static_cast<int>(coordX),static_cast<int>(coordY)}))set.set(idx);
        }
    }
    return set.count();
}

template<class BuildPath,class MaterializedTerrain>
std::optional<ProspectGeometryChoice> chooseProspectGeometry(
    GridPos origin,GridPos failed,int now,int expires,BuildPath buildPath,MaterializedTerrain terrainPresent)
{
    if(now<0||expires<=now||expires-now<=4)return std::nullopt;
    const int budget=std::min(ResidentProspectMaxMinutes-1,expires-now-4);
    constexpr std::array<GridPos,8> rays{{{1,0},{1,1},{0,1},{-1,1},{-1,0},{-1,-1},{0,-1},{1,-1}}};
    std::optional<ProspectGeometryChoice> best;
    for(const int dist:{12,8,4})for(const auto dir:rays){
        const int stride=dir.x&&dir.y?dist/2:dist;
        const auto x=static_cast<std::int64_t>(origin.x)+dir.x*stride;
        const auto y=static_cast<std::int64_t>(origin.y)+dir.y*stride;
        if(x<std::numeric_limits<int>::min()||x>std::numeric_limits<int>::max()||
           y<std::numeric_limits<int>::min()||y>std::numeric_limits<int>::max())continue;
        const GridPos candidate{static_cast<int>(x),static_cast<int>(y)};
        if(residentProspectDistance(candidate,failed)<=2||!terrainPresent(candidate))continue;
        auto path=buildPath(origin,candidate,budget);
        if(!path||path->route.empty()||path->route.size()>ResidentProspectMaxWalkSteps||
           path->travelMinutes<=0||path->travelMinutes>budget||
           residentProspectDistance(path->route.back(),candidate)!=0)continue;
        const auto coverage=prospectNewGeometryCells(origin,path->route,terrainPresent);
        if(coverage==0)continue;
        if(!best||coverage>best->newlyVisible||
           (coverage==best->newlyVisible&&path->travelMinutes<best->path.travelMinutes))
            best=ProspectGeometryChoice{candidate,std::move(*path),coverage};
    }
    return best;
}
}
