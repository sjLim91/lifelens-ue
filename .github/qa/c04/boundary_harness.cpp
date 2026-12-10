#include <array>
#include <fstream>
#include <iostream>
#include <stdexcept>
#include <string>
#include <vector>
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/ResidentKnownResourceMemory.h"
#include "lifelens/ResidentLocalResourceMemory.h"
using namespace lifelens;
namespace {
using Bytes=std::vector<std::uint8_t>;
void require(bool ok,const char* label){if(!ok) throw std::runtime_error(label);}
Bytes read(const std::string& file){std::ifstream in(file,std::ios::binary);require(bool(in),"read");return {std::istreambuf_iterator<char>(in),{}};}
void write(const std::string& path,const Bytes& data){std::ofstream out(path,std::ios::binary);out.write(reinterpret_cast<const char*>(data.data()),data.size());require(bool(out),"write");}
Bytes encode(const Simulation& s){Bytes bytes;std::string err;require(encodeSimulationSnapshot(s.captureSnapshot(),bytes,&err),err.c_str());return bytes;}
void compareRestore(Simulation& s,const Bytes& bytes){SimulationStateSnapshot snap;std::string err;require(decodeSimulationSnapshot(bytes,snap,&err),err.c_str());require(s.restoreSnapshot(snap,&err),err.c_str());require(encode(s)==bytes,"canonical world replay");}
}
int main(int argc,char* argv[]){
 if(argc!=4&&argc!=5)return 2;
 const auto seed=std::stoull(argv[1]);const std::string input=argv[2],out=argv[3];
 Simulation s(seed,0,4);
 if(argc==5&&std::string(argv[4])=="create"){s.setupNewGame();write(input,encode(s));}
 compareRestore(s,read(input));
 const auto start=s.world().minute,m=((start/720)+1)*720;
 const std::array<int,6> marks={m-1,m,m+14,m+15,m+719,m+720};
 std::ofstream event(out+".events"), rows(out+".rows");
 s.onEvent([&](const std::string& e){event<<s.world().minute<<'|'<<e<<'\n';});
 for(auto minute:marks){
  const int n=minute-s.world().minute;require(n>=0,"minute");s.runMinutes(n);
  write(out+"."+std::to_string(minute)+".save",encode(s));
  std::ofstream rng(out+"."+std::to_string(minute)+".rng");rng<<s.world().rng<<'\n';
  for(const auto& a:s.world().characters){
   GridPos pos{};if(!a.alive||!s.runtimePosition(a.id,pos))continue;
   const auto proximity=observeLocalResourceProximity(s.world(),a.id,pos,6,4);
   rows<<minute<<':'<<a.id<<':'<<pos.x<<','<<pos.y<<':'<<proximity.nearbyResources.size();
   for(const auto& q:proximity.nearbyResources)
     rows<<'|'<<q.nodeId<<','<<int(q.material)<<','<<q.position.x<<','<<q.position.y<<','<<q.distanceCells<<','<<int(q.abundance);
   rows<<"::";
   for(const auto& memory:a.memory.entries){
    if(memory.tags.empty())continue;
    if(memory.tags[0]!=ResidentKnownResourceMemoryTag&&!isResidentSensedResourceMemory(memory,a.id))continue;
    rows<<memory.minute<<':'<<memory.what<<':'<<memory.where;
    for(const auto& tag:memory.tags)rows<<':'<<tag;
    rows<<'|';
   }
   rows<<'\n';
  }
 }
 std::cout<<"seed="<<seed<<" origin="<<start<<" checkpoints=";
 for(const auto minute:marks)std::cout<<minute<<',';
 std::cout<<"\n";
}
