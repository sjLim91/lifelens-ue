#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include <cassert>
#include <fstream>
#include <iostream>
using namespace lifelens;using B=std::vector<std::uint8_t>;
B load(std::string p){std::ifstream f(p,std::ios::binary);assert(f);return B(std::istreambuf_iterator<char>(f),{});}
void put(std::string p,const B&b){std::ofstream f(p,std::ios::binary);f.write((const char*)b.data(),b.size());assert(f.good());}
int main(int argc,char**v){assert(argc==4);std::string inputs=v[1],browser=v[2],mode=v[3];
 for(int a=0;a<6;++a){auto input=load(inputs+"/comfort-"+std::to_string(a)+".bin");SimulationStateSnapshot s;std::string e;assert(decodeSimulationSnapshot(input,s,&e));Simulation game(s.world.seed,s.world.populationSeed,s.world.generationVersion,s.ruleset);assert(game.restoreSnapshot(s,&e));for(int n=0;n<2;++n){auto native=game.captureSnapshot();B nb;assert(encodeSimulationSnapshot(native,nb,&e));auto bb=load(browser+"/"+mode+"-arm"+std::to_string(a)+"-"+std::to_string(n)+".bin");SimulationStateSnapshot wb;assert(decodeSimulationSnapshot(bb,wb,&e));auto length=[](const B&b){assert(b.size()>=32);return std::uint32_t(b[28])|std::uint32_t(b[29])<<8|std::uint32_t(b[30])<<16|std::uint32_t(b[31])<<24;};auto ni=length(nb),bi=length(bb);assert(ni<=nb.size()-32&&bi<=bb.size()-32);bool hdr=std::equal(nb.begin(),nb.begin()+28,bb.begin());bool payload=std::equal(nb.begin()+32+ni,nb.end(),bb.begin()+32+bi,bb.end());auto nr=native.world.rng,br=wb.world.rng;for(unsigned i=0;i<std::mt19937_64::state_size*2+5;++i)assert(nr()==br());std::cout<<mode<<" "<<a<<" "<<n<<" header="<<hdr<<" payload="<<payload<<" nativeTextLength="<<ni<<" wasmTextLength="<<bi<<" firstRngDrawsEqual=629 actualMinute="<<wb.world.minute<<std::endl;assert(hdr&&payload);
 if(n==1){auto& rt=wb.runtime.at(1);const auto& original=s.runtime.at(1);
  auto food=[](const Character& r){return r.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::PlantFood);};
  assert(food(wb.world.characters.at(0))==food(s.world.characters.at(0)));
  if(a>=1&&a<=3&&mode=="candidate"){
   assert(rt.pendingContext.token==0&&sameGridPos(rt.pos,original.pos)&&rt.navigationHasTarget);
   assert(sameGridPos(rt.navigationTarget,original.navigationTarget)&&rt.navigationArrivalRadius==original.navigationArrivalRadius&&rt.navigationRouteIndex==original.navigationRouteIndex);
   assert(rt.navigationRoute.size()==original.navigationRoute.size());
   for(std::size_t i=0;i<rt.navigationRoute.size();++i)assert(sameGridPos(rt.navigationRoute[i],original.navigationRoute[i]));
   if(a==3)assert(rt.plan.size()==1&&rt.plan.front().type==ActionType::EmergencyUse&&rt.plan.front().remainingTicks==4);
  }
  if(a>=1&&a<=3&&mode=="public")assert(rt.pendingContext.token==407&&!sameGridPos(rt.pos,original.pos));
  std::cout<<"route arm="<<a<<" mode="<<mode<<" pos="<<rt.pos.x<<","<<rt.pos.y<<" token="<<rt.pendingContext.token<<" radius="<<rt.navigationArrivalRadius<<" food="<<food(wb.world.characters.at(0))<<"\n";
 }game.step();}}
 }
