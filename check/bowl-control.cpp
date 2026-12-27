#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/CoreNavigation.h"
#include "lifelens/ToolEffectiveness.h"
#include <fstream>
#include <iostream>
#include <iterator>
using namespace lifelens;
void put(const std::string& path,const std::vector<uint8_t>& bytes){std::ofstream out(path,std::ios::binary);out.write(reinterpret_cast<const char*>(bytes.data()),bytes.size());}
int main(){
 std::ifstream input("s13-natural112964.bin",std::ios::binary);std::vector<uint8_t> bytes((std::istreambuf_iterator<char>(input)),{});SimulationStateSnapshot historic;std::string err;
 if(!decodeSimulationSnapshot(bytes,historic,&err)){std::cerr<<err;return 1;}
 auto original=std::find_if(historic.world.characters.begin(),historic.world.characters.end(),[](const Character& c){return c.id==4;});if(original==historic.world.characters.end())return 2;
 auto physical=original->civilization.inventory.artifacts.at(0);std::cout<<physical.id<<" clayBowl from real writer uses="<<physical.uses<<" size="<<physical.design.parts[0].size<<"\n";
 for (bool present:{false,true}){
 Simulation sim(20,0,4);sim.setupNewGame();auto s=sim.captureSnapshot();s.world.minute=500;s.world.externalPhysicalExecution=true;GridPos access{};ResourceNodeId source=0;for(const auto& n:s.world.resourceNodes){if(n.material==MaterialKind::Water&&n.quantity>=6&&resolveCivilizationResourceAccessGridPosition(s.world,n.id,access)){source=n.id;break;}}if(!source)return 3;
 auto& self=s.world.characters.at(3);for(auto& c:s.world.characters){auto& rt=s.runtime.at(c.id);rt={};rt.pos=c.id==self.id?access:GridPos{access.x+40,access.y+20};c.needs={.05,.05,.05,.05,.05};c.civilization.inventory={};}
 if(present){physical.createdMinute=490;self.civilization.inventory.artifacts.push_back(physical);}else self.civilization.inventory.add({ItemKind::SimpleContainer,MaterialKind::Clay,3,.5,1});auto& rt=s.runtime.at(self.id);auto& q=rt.pendingContext;q.token=101;q.kind=ContextActionKind::Civilization;q.issuedMinute=499;q.hasSpatialTarget=true;q.targetPos=access;q.civilization.intent=CivilizationIntent::Gather;q.civilization.resourceNode=source;q.civilization.material=MaterialKind::Water;q.civilization.quantity=1;q.civilization.utility=.6;s.nextContextActionToken=102;std::vector<uint8_t> out;
 if(!sim.restoreSnapshot(s,&err)||!encodeSimulationSnapshot(sim.captureSnapshot(),out,&err)){std::cerr<<err<<"\n";return 4;}put(present?"d08-control-bowl.bin":"d08-control-no-bowl.bin",out);const auto observed=sim.observeResidentPresentation(self.id);std::cout<<self.id<<" "<<source<<" "<<access.x<<","<<access.y<<" phase "<<(int)observed.phase<<" token "<<observed.contextActionToken<<" restored "<<out.size()<<"\n";
 if(present){if(!sim.completeExternalContextAction(self.id,101,access))return 9;std::vector<uint8_t>end;if(!encodeSimulationSnapshot(sim.captureSnapshot(),end,&err))return 10;put("d08-control-settled.bin",end);auto after=sim.observeResidentPresentation(self.id);std::cout<<"actual settlement token "<<after.contextActionToken<<"\n";}

 }
}
