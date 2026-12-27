#include "lifelens/NaturalEcologyLifecycle.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include <cassert>
#include <chrono>
#include <ctime>
#include <fstream>
#include <iostream>
#include <iomanip>
#include <iterator>
#include <map>
using namespace lifelens;
static unsigned built=0;
static void advance(World&w,const std::vector<GridPos>& humansInput)
{
// @@EXACT_CORE_HOUR@@
}
int main(int argc,char**argv){
 assert(argc==7); std::ifstream file(argv[1],std::ios::binary);
 std::vector<uint8_t> original(std::istreambuf_iterator<char>(file),{}); SimulationStateSnapshot s;
 assert(decodeSimulationSnapshot(original,s));auto&w=s.world;const auto center=w.initialStartRegionCoord;
 if(std::stoi(argv[2]))for(int y=-4;y<=4;++y)for(int x=-4;x<=4;++x)w.materializeNaturalChunk({center.x+x,center.y+y});
 const int modify=std::stoi(argv[3]); if(modify==1){unsigned n=0;for(auto&r:w.resourceNodes){
  if(r.material!=MaterialKind::Fiber &&r.material!=MaterialKind::PlantFood&&r.material!=MaterialKind::Wood)continue;
  if(n%3==0)r.pos={0,0};else if(n%3==1)r.pos={80,-80};if(++n>=30)break;
 }} else if(modify==2){for(auto&p:w.wildlifePopulations)p.animals.clear();}
 const int hours=std::stoi(argv[4]);const bool intermediate=std::stoi(argv[5]);std::vector<GridPos> humans;
 for(const auto&c:w.characters)if(c.alive)humans.push_back(s.runtime.at(c.id).pos);
 int animals=0;for(const auto&p:w.wildlifePopulations)animals+=p.animals.size();
 const auto start=std::clock();const auto wall=std::chrono::steady_clock::now();std::vector<uint8_t> bytes;
 for(int i=1;i<=hours;++i){w.minute+=60;advance(w,humans);
  if(intermediate &&(i==1||i==24||i==48)) {assert(encodeSimulationSnapshot(s,bytes));std::ofstream f(std::string(argv[6])+"."+std::to_string(i),std::ios::binary);f.write((char*)bytes.data(),bytes.size());}
 }
 const auto cpu=1000.0*(std::clock()-start)/CLOCKS_PER_SEC;
 const auto elapsed=std::chrono::duration<double,std::milli>(std::chrono::steady_clock::now()-wall).count();
 assert(encodeSimulationSnapshot(s,bytes));std::ofstream f(argv[6],std::ios::binary);f.write((char*)bytes.data(),bytes.size());
 std::cout<<w.seed<<" chunks "<<w.generatedNaturalChunks.size()<<" nodes "<<w.resourceNodes.size()<<" animals "<<animals<<" cpuMs "<<cpu<<" wallMs "<<elapsed<<" bytes "<<bytes.size()<<" built "<<built<<std::endl;
}
