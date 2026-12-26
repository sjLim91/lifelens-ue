#include "lifelens/SimulationSnapshotCodec.h"
#include <cassert>
#include <fstream>
#include <iostream>
#include <iterator>
using namespace lifelens;
std::vector<uint8_t> read(const std::string& p){std::ifstream f(p,std::ios::binary);assert(f);return {std::istreambuf_iterator<char>(f),{}};}
int main(){for(int a=0;a<7;++a){const int start=a?465:433; for(int m=start;m<start+(a<2?5:2);++m){std::vector<uint8_t> base;
 for(bool candidate:{false,true}){const std::string side=candidate?"candidate":"public";const auto b=read("k07-comfort-results/"+side+"-arm"+std::to_string(a)+"-"+std::to_string(m)+".bin");
 if(!candidate)base=b;else assert((base==b)==(!a||m==start));
 SimulationStateSnapshot s;assert(decodeSimulationSnapshot(b,s));assert(s.world.minute==m);
 const auto& actor=s.world.characters.at(0);const auto& patient=s.world.characters.at(1);const auto& rt=s.runtime.at(actor.id);
 auto food=[](const Character& r){return r.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::PlantFood);};
 auto gifts=[](const Character& r,const char* role){int n=0;for(const auto& v:r.memory.entries)if(v.tags.size()==3&&v.tags[0]=="injury_care_provision"&&v.tags[1]=="PlantFood"&&v.tags[2]==role&&v.witnessed&&v.sourceCharacter==r.id)++n;return n;};
 if(a==1){assert(rt.pos.x==(candidate?0:(m-start)/2)&&rt.pos.y==0);assert(rt.pendingContext.token==(!candidate||m==start?1u:0u));assert(food(actor)==3&&food(patient)==0);assert(gifts(actor,"given")==0&&gifts(patient,"received")==0);}
 if(a>=2){const int own=a-2;assert(food(actor)==3 && food(patient)==0);assert(rt.pos.x==0 && rt.pos.y==0);
 assert(rt.pendingContext.token==(candidate && m>465?0u:1u));if(candidate && m>465){
 assert(rt.navigationHasTarget==(own!=0));if(own){assert(rt.navigationArrivalRadius==(own==4?0:1));const GridPos want=own==1?GridPos{0,5}:GridPos{10,0};
 assert(rt.navigationTarget.x==want.x&&rt.navigationTarget.y==want.y&&rt.navigationRouteIndex==0&&rt.navigationRoute.size()==1);}
 if(own==2)assert(rt.plan.size()==1 && rt.plan.front().type==ActionType::EmergencyUse && rt.plan.front().remainingTicks==4);
 if(own==3){assert(rt.dependentEscort.child==7002 && rt.dependentEscort.returning);const auto& child=s.runtime.at(7002);assert(child.pos.x==rt.pos.x&&child.pos.y==rt.pos.y);}
 }}
 if(!a&&m==433){assert(rt.pendingContext.token==1u&&food(actor)==3&&food(patient)==0);}
 if(!a&&m==434){assert(rt.pendingContext.token!=1u&&food(actor)==2&&food(patient)==1);assert(gifts(actor,"given")==1&&gifts(patient,"received")==1);}
 std::cout<<side<<" arm="<<a<<" m="<<m<<" token="<<rt.pendingContext.token<<" nav="<<rt.navigationHasTarget<<" pos="<<rt.pos.x<<","<<rt.pos.y<<" food="<<food(actor)<<","<<food(patient)<<" gifts="<<gifts(actor,"given")<<","<<gifts(patient,"received")<<"\n";
 }}}}