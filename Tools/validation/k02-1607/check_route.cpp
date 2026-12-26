#include "lifelens/SimulationSnapshotCodec.h"
#include <fstream>
#include <iostream>
#include <iterator>
#include <cassert>
using namespace lifelens;
using Bytes=std::vector<std::uint8_t>;
Bytes read(std::string path){std::ifstream f(path,std::ios::binary);assert(f);return Bytes{std::istreambuf_iterator<char>(f),{}};}
int main(){for(int a=0;a<3;++a)for(int m=511;m<=513;++m){
 auto name=[&](std::string side){return "k02-browser-results/"+side+"-arm"+std::to_string(a)+"-"+std::to_string(m)+".bin";};
 auto old=read(name("public")),now=read(name("candidate"));SimulationStateSnapshot s,t;assert(decodeSimulationSnapshot(old,s));assert(decodeSimulationSnapshot(now,t));auto&r=s.runtime.at(1);const auto&c=t.runtime.at(1);
 const bool changed=a==0&&m>511;assert((old!=now)==changed);assert(r.pendingContext.token==(m==511?4:0));assert(c.pendingContext.token==r.pendingContext.token);
 if(changed){assert(r.navigationHasTarget&&r.navigationArrived);assert(!c.navigationHasTarget&&!c.navigationArrived&&c.navigationRoute.empty());r.navigationRoute.clear();r.navigationRouteIndex=0;r.navigationTarget={};r.navigationArrivalRadius=0;r.navigationHasTarget=false;r.navigationArrived=false;r.navigationRouteFailed=false;}
 Bytes b1,b2;assert(encodeSimulationSnapshot(s,b1));assert(encodeSimulationSnapshot(t,b2));assert(b1==b2);std::cout<<"arm="<<a<<" minute="<<m<<" onlyCancelledRouteChanged="<<changed<<" normalizedStateEqual=1\n";
}}