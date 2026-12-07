#include "lifelens/ResidentGatherProspectGeometry.h"
#include <cassert>
#include <iostream>
using namespace lifelens;
int main(){
    const auto all=[](GridPos){return true;};
    const auto none=[](GridPos){return false;};
    assert(prospectNewGeometryCells({0,0},{{0,0}},all)==0);
    assert(prospectNewGeometryCells({0,0},{{1,0}},all)==13);
    assert(prospectNewGeometryCells({0,0},{{1,0},{2,0}},all)==26);
    assert(prospectNewGeometryCells({0,0},{{1,0},{1,0}},all)==13);
    assert(prospectNewGeometryCells({0,0},{{1,0},{2,0}},none)==0);
    auto routes=[](GridPos,GridPos p,int)->std::optional<ProspectGeometryPath>{
        if(p.x==4&&p.y==0)return ProspectGeometryPath{{{1,0},{2,0},{3,0},{4,0}},8};
        if(p.x==0&&p.y==8)return ProspectGeometryPath{{{0,1},{0,2},{0,3},{0,4},{0,5},{0,6},{0,7},{0,8}},16};
        return std::nullopt;
    };
    const auto four=chooseProspectGeometry(GridPos{0,0},{-1,0},0,13,routes,all);
    const auto eight=chooseProspectGeometry(GridPos{0,0},{-1,0},0,30,routes,all);
    assert(four&&four->waypoint.x==4&&four->newlyVisible==52);
    assert(eight&&eight->waypoint.y==8&&eight->newlyVisible==104);
    assert(!chooseProspectGeometry(GridPos{0,0},{-1,0},0,11,routes,all));
    std::cout<<"GEOMETRY route_coverage=52->104 budget_limit=1 initial_view_removed=1 mask_empty=1 no_resource_input=1\n";
}
