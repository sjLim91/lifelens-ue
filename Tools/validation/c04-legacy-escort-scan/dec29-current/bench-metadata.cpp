#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include <chrono>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <iostream>
#include <iterator>
#include <string>
#include <vector>
using namespace lifelens;
static void must(bool ok,const char* what){if(!ok){std::cerr<<what<<"\n";std::exit(2);}}
int main(int ac,char**av){
  must(ac==6,"source,count,repeat,out,extra");std::ifstream in(av[1],std::ios::binary);must(bool(in),"read input");
  std::vector<std::uint8_t> bytes(std::istreambuf_iterator<char>(in),{});SimulationStateSnapshot s;std::string err;
  must(decodeSimulationSnapshot(bytes,s,&err),err.c_str());int num=atoi(av[2]),repeat=atoi(av[3]);
  const size_t n0=s.world.characters.size(); if(num>0){
    auto model=s.world.characters.at(0);auto rt=s.runtime.at(model.id);
    must(n0==4&&!rt.pendingContext.active(),"control requires genuine initial 4");
    for(int i=n0;i<num;++i){Character c=model;c.id=static_cast<CharacterId>(i+10000);c.name="control"+std::to_string(i);c.civilization.character=c.id;
      s.runtime.emplace(c.id,rt);s.world.characters.push_back(std::move(c));}
    must(encodeSimulationSnapshot(s,bytes,&err),err.c_str());SimulationStateSnapshot round;must(decodeSimulationSnapshot(bytes,round,&err),err.c_str());s=std::move(round);
  }
  Simulation target{s.world.seed,s.world.populationSeed,s.world.generationVersion,s.ruleset};must(target.restoreSnapshot(s,&err),err.c_str());
  auto tm=std::chrono::steady_clock::now();for(int i=0;i<repeat;i++)must(target.restoreSnapshot(s,&err),err.c_str());
  auto elapsed=std::chrono::duration<double,std::micro>(std::chrono::steady_clock::now()-tm).count()/repeat;
  std::vector<std::uint8_t> after;must(encodeSimulationSnapshot(target.captureSnapshot(),after,&err),err.c_str());
  const int extra=atoi(av[5]);if(extra){target.runMinutes(extra);must(encodeSimulationSnapshot(target.captureSnapshot(),after,&err),err.c_str());}
  std::ofstream out(av[4],std::ios::binary);out.write(reinterpret_cast<const char*>(after.data()),after.size());std::cout<<"generationVersion="<<s.world.generationVersion<<";seed="<<s.world.seed<<";minute="<<s.world.minute<<";rows="<<s.runtime.size()<<","<<bytes.size()<<","<<elapsed<<","<<after.size()<<","<<extra<<std::endl;
}
