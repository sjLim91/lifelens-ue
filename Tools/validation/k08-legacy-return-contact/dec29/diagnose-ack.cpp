#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include <fstream>
#include <iostream>
#include <vector>
using namespace lifelens;
void dump(const char* phase,const SimulationStateSnapshot&s){
 for(const auto&[id,r]:s.runtime){const auto&p=r.pendingContext;const auto&e=r.dependentEscort;
 if(!p.parentingTarget && !e.active()){continue;}
 auto it=s.runtime.find(p.parentingTarget?p.parentingTarget:e.child);
 std::cout<<phase<<" minute="<<s.world.minute<<" actor="<<id<<" pos="<<r.pos.x<<","<<r.pos.y<<" pending="<<(int)p.kind<<" parenting="<<(int)p.parentingAction<<" token="<<p.token<<" child="<<p.parentingTarget
 <<" childPos="<<(it!=s.runtime.end()?it->second.pos.x:0)<<","<<(it!=s.runtime.end()?it->second.pos.y:0)<<" tokenSite="<<p.sanitationSiteId<<" quantity="<<p.civilization.quantity<<" issued="<<p.issuedMinute<<" tokenOrigin="<<p.civilization.facilityTargetPos.x<<","<<p.civilization.facilityTargetPos.y<<" escortChild="<<e.child<<" origin="<<e.origin.x<<","<<e.origin.y<<" site="<<e.site<<" started="<<e.startedMinute<<" returning="<<e.returning<<"\n";}
}
int main(int argc,char**argv){ std::ifstream f(argv[1],std::ios::binary); std::vector<std::uint8_t> b(std::istreambuf_iterator<char>(f),{});SimulationStateSnapshot s;std::string err;if(!decodeSimulationSnapshot(b,s,&err)) return 1;dump("fromFile",s); Simulation a(s.world.seed,s.world.populationSeed,s.world.generationVersion,s.ruleset);if(!a.restoreSnapshot(s,&err))return 2;
 a.setExternalPhysicalExecution(true);
 auto pre=a.captureSnapshot();dump("beforeACK",pre);const auto& p=pre.runtime.at(1).pendingContext;
 bool accepted=a.completeExternalContextAction(1,p.token,p.targetPos);
 const auto after=a.captureSnapshot();auto x=after.runtime.at(7002).pos,old=pre.runtime.at(7002).pos;
 std::cout<<"accepted="<<accepted<<" child-before="<<old.x<<","<<old.y<<" child-after="<<x.x<<","<<x.y<<" owner-before="<<pre.runtime.at(1).dependentEscort.child<<" siteUse-before="<<pre.world.primitiveSanitationSites[0].useCount<<" siteUse-after="<<after.world.primitiveSanitationSites[0].useCount<<" pending-after="<<after.runtime.at(1).pendingContext.active()<<"\n";}