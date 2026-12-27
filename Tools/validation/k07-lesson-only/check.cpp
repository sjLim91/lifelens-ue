#include "lifelens/SimulationSnapshotCodec.h"
#include <cassert>
#include <fstream>
#include <iostream>
#include <iterator>
using namespace lifelens;
int main(){for(int a=0;a<4;++a)for(int m=540;m<=541;++m){std::vector<uint8_t> base;
 for(bool candidate:{false,true}){std::string side=candidate?"candidate":"public";
 std::ifstream f("k07-lesson-results/"+side+"-arm"+std::to_string(a)+"-"+std::to_string(m)+".bin",std::ios::binary);assert(f);std::vector<uint8_t>b((std::istreambuf_iterator<char>(f)),{});
 if(!candidate)base=b;else assert((base==b)==(a==0||m==540));
 SimulationStateSnapshot s;assert(decodeSimulationSnapshot(b,s));assert(s.world.minute==m);
 auto& actor=s.world.characters.at(0);auto& student=s.world.characters.at(1);auto& rt=s.runtime.at(actor.id);
 int attempts=0;for(const auto&e:actor.memory.entries)if(e.where=="core-context-token:1"&&e.tags.size()==3&&e.tags[1]=="CoreContext:Teaching")++attempts;
 assert(!attempts&&student.civilization.knowledge.level(TechniqueId::SharpFlake)==KnowledgeLevel::Unknown);
 assert(rt.pendingContext.token==(m==540?1u:0u));
 bool nav=m==540||(candidate&&a!=0);assert(rt.navigationHasTarget==nav);assert(rt.navigationRoute.size()==(nav?1u:0u));
 if(nav){assert(rt.navigationArrivalRadius==(a==2?0:1));assert(sameGridPos(rt.navigationTarget,(a==1?GridPos{0,3}:GridPos{1,0})));assert(sameGridPos(rt.navigationRoute[0],(a==1?GridPos{0,1}:GridPos{1,0})));}
 assert((rt.plan.size()==1&&rt.plan.front().type==ActionType::EmergencyUse&&rt.plan.front().remainingTicks==4)==(a==3));
 std::cout<<side<<" arm="<<a<<" minute="<<m<<" token="<<rt.pendingContext.token<<" navigation="<<rt.navigationHasTarget<<" emergency="<<(a==3)<<" learning="<<attempts<<'\n';
 }}}
