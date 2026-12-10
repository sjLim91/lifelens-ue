#include <fstream>
#include <iostream>
#include <map>
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
namespace lifelens {
bool c04ProbeInScope=false;
using ProbeKey=std::pair<int,std::uint64_t>;
struct ActorEligibility { bool alive; bool directCare; int visits; };
std::map<ProbeKey,int> c04Counts;
std::map<ProbeKey,ActorEligibility> c04Eligibility;
bool sampleMinute(int minute){
 return minute==719||minute==720||minute==734||minute==735||minute==1439||minute==1440;
}
void c04ProbeObservation(std::uint64_t actor,int minute){
 if(sampleMinute(minute))++c04Counts[{minute,actor}];
}
void c04ProbeEligibility(std::uint64_t actor,int minute,bool alive,bool directCare){
 if(!sampleMinute(minute))return;
 const auto [it,inserted]=c04Eligibility.emplace(ProbeKey{minute,actor},
     ActorEligibility{alive,directCare,1});
 if(!inserted)++it->second.visits;
}
}
int main(int argc,char** argv){
 using namespace lifelens;if(argc!=3)return 1;
 std::ifstream f(argv[1],std::ios::binary);std::vector<std::uint8_t> save((std::istreambuf_iterator<char>(f)),{});
 SimulationStateSnapshot input;std::string error;Simulation sim(2,0,4);
 if(!decodeSimulationSnapshot(save,input,&error)||!sim.restoreSnapshot(input,&error)){std::cerr<<error;return 2;}
 // Simulation::step senses the current world minute before increment.
 // Ending at m1440 would not have executed scheduler tick 1440.
 sim.runMinutes(1441-sim.world().minute);
 if(sim.world().minute!=1441)return 4;
 int eligibleAt720=0;
 for(const int minute:{719,720,734,735,1439,1440})for(std::uint64_t actor=1;actor<=4;actor++){
  const ProbeKey key{minute,actor};
  const auto entry=c04Eligibility.find(key);
  if(entry==c04Eligibility.end()||entry->second.visits!=1){
   std::cerr<<"missing or repeated actor step "<<minute<<' '<<actor<<'\n';return 4;
  }
  const auto state=entry->second;
  const bool eligible=state.alive&&!state.directCare;
  if(minute==720&&eligible)++eligibleAt720;
  const int n=c04Counts[key];
  const int expected=!eligible?0:minute%720==0?std::stoi(argv[2]):minute%15==0?1:0;
  std::cout<<minute<<' '<<actor<<' '<<state.alive<<' '<<state.directCare<<' '
           <<n<<' '<<expected<<'\n';
  if(n!=expected)return 3;
 }
 if(eligibleAt720==0)return 4;
}
