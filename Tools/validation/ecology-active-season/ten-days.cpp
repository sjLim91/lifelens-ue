#include "lifelens/NaturalEcologyLifecycle.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include <cassert>
#include <fstream>
#include <iterator>
#include <iostream>
#include <chrono>
#include <ctime>
#include <iomanip>
using namespace lifelens;
int main(int ac,char**av){assert(ac==5); std::ifstream f(av[1],std::ios::binary);
std::vector<uint8_t> raw(std::istreambuf_iterator<char>(f),{});SimulationStateSnapshot s;
assert(decodeSimulationSnapshot(raw,s));auto&w=s.world;
int wide=std::stoi(av[2]);auto c=w.initialStartRegionCoord;
if(wide)for(int dy=-4;dy<=4;dy++)for(int dx=-4;dx<=4;dx++)w.materializeNaturalChunk({c.x+dx,c.y+dy});
w.minute=std::stoi(av[3]);int fn=0,pn=0;double sum=0;
w.minute+=5;advanceNaturalEcology(w);  // do not time initial snowpack construction
auto cpu=std::clock(); auto t0=std::chrono::steady_clock::now();
for(int i=0;i<2880;i++){w.minute+=5;advanceNaturalEcology(w);}
double duration=1000.0*(std::clock()-cpu)/CLOCKS_PER_SEC;
double wall=std::chrono::duration<double,std::milli>(std::chrono::steady_clock::now()-t0).count();
for(const auto&n:w.resourceNodes){if(!naturalPlantPhenologyTracked(n))continue;++pn;if(n.flower01!=0||n.fruit01!=0)++fn;sum+=n.flower01+n.fruit01;}
std::vector<uint8_t>end;assert(encodeSimulationSnapshot(s,end));std::ofstream out(av[4],std::ios::binary);out.write((const char*)end.data(),end.size());
std::cout<<w.seed<<" "<<w.minute<<" "<<w.generatedNaturalChunks.size()<<" "<<w.resourceNodes.size()<<" "<<pn<<" "<<fn<<" "<<std::setprecision(17)<<sum<<" "<<duration<<" "<<wall<<" "<<end.size()<<std::endl;
}
