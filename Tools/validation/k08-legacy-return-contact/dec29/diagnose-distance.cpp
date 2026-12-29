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
int main(int argc,char**argv){ std::ifstream f(argv[1],std::ios::binary); std::vector<std::uint8_t> b(std::istreambuf_iterator<char>(f),{});SimulationStateSnapshot s;std::string err;if(!decodeSimulationSnapshot(b,s,&err)) return 1;if(argc>2){auto& child=s.runtime.at(7002);child.pos.x=s.runtime.at(1).pos.x+std::atoi(argv[2]);}dump("fromFile",s); Simulation a(s.world.seed,s.world.populationSeed,s.world.generationVersion,s.ruleset);if(!a.restoreSnapshot(s,&err))return 2;
 for(int i=0;i<=3;++i){auto snap=a.captureSnapshot(); dump("live",snap);auto prior=snap;std::vector<std::uint8_t>bytes;encodeSimulationSnapshot(snap,bytes,&err);SimulationStateSnapshot dec;decodeSimulationSnapshot(bytes,dec,&err);Simulation n(s.world.seed,s.world.populationSeed,s.world.generationVersion,s.ruleset);if(!n.restoreSnapshot(dec,&err))return 3;auto after=n.captureSnapshot();dump("reload",after);for(auto&[id,r]:after.runtime)r.dependentEscort=prior.runtime.at(id).dependentEscort;std::vector<std::uint8_t> norm;encodeSimulationSnapshot(after,norm,&err);std::cout<<"COMPARE "<<snap.world.minute<<" diff_after_only_replacing_escort="<<(norm==bytes?0:1)<<"\n";a.step();}
}
