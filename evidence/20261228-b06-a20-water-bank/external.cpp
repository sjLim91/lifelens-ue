#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include <cassert>
#include <fstream>
#include <sstream>
#include <iostream>
using namespace lifelens;
int main(int argc,char**argv){
 std::ifstream list(argv[1]);std::string line;
 while(std::getline(list,line)){
   if(line.rfind("case,",0))continue;
   std::istringstream csv(line);std::string f;std::vector<std::string>a;
   while(std::getline(csv,f,','))a.push_back(f);
   int64_t id=std::stoll(a[4]);ResourceNodeId nid=std::stoull(a[6]);GridPos bank{std::stoi(a[9]),std::stoi(a[10])};
   std::ifstream in(std::string(argv[2])+"/"+a[1]+".bin",std::ios::binary);std::vector<uint8_t> bytes((std::istreambuf_iterator<char>(in)),{});assert(bytes.size());
   for(int mode=0;mode<3;mode++){
     SimulationStateSnapshot state;std::string error;assert(decodeSimulationSnapshot(bytes,state,&error));
     if(mode==2)for(auto& n:state.world.resourceNodes)if(n.material==MaterialKind::Water)n.quantity=0;
     Simulation sim(1);assert(sim.restoreSnapshot(state,&error));sim.setExternalPhysicalExecution(true);
     auto held=[&]{for(auto& n:sim.world().resourceNodes)if(n.id==nid)return n.quantity;return -1;};
     const int before=held();const auto target=mode==1?GridPos{bank.x+5000,bank.y}:bank;
     assert(sim.completeExternalPhysicalAction(id,true,target)==(mode==0));const int after=held();assert(after==before-(mode==0));
     std::vector<uint8_t> out;assert(encodeSimulationSnapshot(sim.captureSnapshot(),out,&error));
     std::ofstream(std::string(argv[3])+"/"+a[1]+"-"+std::to_string(mode)+".bin",std::ios::binary).write((const char*)out.data(),out.size());
     std::cout<<a[1]<<","<<id<<","<<a[5]<<","<<mode<<","<<before<<","<<after<<"\n";
   }
 }
}
