#include "lifelens/SimulationSnapshotCodec.h"
#include <cassert>
#include <fstream>
#include <iostream>
#include <iterator>
using namespace lifelens;
std::vector<uint8_t> bytes(const std::string& p){std::ifstream f(p,std::ios::binary);assert(f);return {std::istreambuf_iterator<char>(f),{}};}
int main(){for(int a=0;a<2;++a)for(int m=360;m<=369;++m){std::vector<uint8_t> base;
 for(bool candidate:{false,true}){const std::string side=candidate?"candidate":"public";const auto b=bytes("a14-settle-results/"+side+"-arm"+std::to_string(a)+"-"+std::to_string(m)+".bin");
 if(!candidate)base=b;else assert((base==b)==(a==0||m==360));
 SimulationStateSnapshot s;assert(decodeSimulationSnapshot(b,s));assert(s.world.minute==m);
 const auto& actor=s.world.characters.at(0);const auto& learner=s.world.characters.at(1);const auto &teacher=s.runtime.at(actor.id), &carer=s.runtime.at(learner.id), &child=s.runtime.at(7002);
 const bool taught=m>360&&(!candidate||a==0);int attempts=0;
 for(const auto& r:actor.memory.entries)if(r.where=="core-context-token:1"&&r.tags.size()==3&&r.tags[0]=="action_experience"&&r.tags[1]=="CoreContext:Teaching"&&r.sourceCharacter==actor.id&&r.who==learner.id)++attempts;
 assert(attempts==int(taught));assert(learner.civilization.knowledge.level(TechniqueId::SharpFlake)==(taught?KnowledgeLevel::Observed:KnowledgeLevel::Unknown));
 assert(teacher.pendingContext.token==(m==360?1u:0u));
 if(a==1){assert(carer.dependentEscort.child==(m==369?0u:7002u));assert(carer.pos.x==child.pos.x&&carer.pos.y==child.pos.y);
 if(m>360&&m<369){assert(carer.pendingContext.token==2&&carer.pendingContext.parentingTarget==7002);}
 if(m==369)assert(child.pos.x==0&&child.pos.y==3);}
 std::cout<<side<<" arm="<<a<<" m="<<m<<" observation="<<int(learner.civilization.knowledge.level(TechniqueId::SharpFlake))<<" attempts="<<attempts<<" custody="<<carer.dependentEscort.child<<" teacherToken="<<teacher.pendingContext.token<<" parentingToken="<<carer.pendingContext.token<<" child="<<child.pos.x<<","<<child.pos.y<<"\n";
 }}}
