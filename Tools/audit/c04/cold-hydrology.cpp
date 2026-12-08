#include "lifelens/Hydrology.h"
#include <chrono>
#include <ctime>
#include <fstream>
#include <iostream>
#include <vector>
using namespace lifelens;
int main(int argc,char** argv){
 if(argc!=2)return 2;
 const std::vector<WorldGenesisIdentity> identities{{16616437913577436908ULL,0,4},{77,0,3}};
 std::vector<HydrologyFacts> out;
 out.reserve(2048);
 const auto cpu=std::clock();
 const auto start=std::chrono::steady_clock::now();
 for(const auto& id:identities)
  for(int y=-20;y<0;++y)for(int x=-20;x<0;++x)
   out.push_back(deriveContinuousHydrologyFacts(id,{x,y}));
 const auto ms=std::chrono::duration<double,std::milli>(std::chrono::steady_clock::now()-start).count();
 std::ofstream sink(argv[1]);
 sink<<std::hexfloat;
 for(const auto& h:out)
  sink<<h.coord.x<<','<<h.coord.y<<','<<int(h.surfaceKind)<<','<<int(h.salinity)<<','
   <<h.surfaceWaterId<<','<<h.surfaceAvailability<<','<<h.flowPotential<<','<<h.groundwaterPotential<<','
   <<h.rechargePotential<<','<<h.runoffPotential<<','<<h.drainageAccumulationPotential<<','
   <<h.drainageSystemId<<','<<h.hasDownstream<<','<<h.downstream.x<<','<<h.downstream.y<<','
   <<h.hasMarineNeighbour<<','<<h.marineNeighbour.x<<','<<h.marineNeighbour.y<<'\n';
 std::cout<<"chunks="<<out.size()<<" wall_ms="<<ms<<" cpu_ms="<<1000.0*(std::clock()-cpu)/CLOCKS_PER_SEC<<'\n';
}
