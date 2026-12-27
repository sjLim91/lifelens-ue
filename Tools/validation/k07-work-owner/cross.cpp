#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include <cassert>
#include <fstream>
#include <iostream>
using namespace lifelens;using B=std::vector<std::uint8_t>;
B load(std::string p){std::ifstream f(p,std::ios::binary);assert(f);return B(std::istreambuf_iterator<char>(f),{});}
void put(std::string p,const B&b){std::ofstream f(p,std::ios::binary);f.write((const char*)b.data(),b.size());assert(f.good());}
int main(int argc,char**v){assert(argc==4);std::string inputs=v[1],browser=v[2],mode=v[3];
 for(int a=0;a<5;++a){auto input=load(inputs+"/work-"+std::to_string(a)+".bin");SimulationStateSnapshot s;std::string e;assert(decodeSimulationSnapshot(input,s,&e));Simulation game(s.world.seed,s.world.populationSeed,s.world.generationVersion,s.ruleset);assert(game.restoreSnapshot(s,&e));for(int n=0;n<2;++n){auto native=game.captureSnapshot();B nb;assert(encodeSimulationSnapshot(native,nb,&e));auto bb=load(browser+"/"+mode+"-arm"+std::to_string(a)+"-"+std::to_string(n)+".bin");SimulationStateSnapshot wb;assert(decodeSimulationSnapshot(bb,wb,&e));auto length=[](const B&b){assert(b.size()>=32);return std::uint32_t(b[28])|std::uint32_t(b[29])<<8|std::uint32_t(b[30])<<16|std::uint32_t(b[31])<<24;};auto ni=length(nb),bi=length(bb);assert(ni<=nb.size()-32&&bi<=bb.size()-32);bool hdr=std::equal(nb.begin(),nb.begin()+28,bb.begin());bool payload=std::equal(nb.begin()+32+ni,nb.end(),bb.begin()+32+bi,bb.end());auto nr=native.world.rng,br=wb.world.rng;for(unsigned i=0;i<std::mt19937_64::state_size*2+5;++i)assert(nr()==br());std::cout<<mode<<" "<<a<<" "<<n<<" header="<<hdr<<" payload="<<payload<<" nativeTextLength="<<ni<<" wasmTextLength="<<bi<<" firstRngDrawsEqual=629 actualMinute="<<wb.world.minute<<std::endl;assert(hdr&&payload);game.step();}}
 }
