#include <fstream>
#include <iostream>
#include <map>
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
namespace lifelens {
bool c04ProbeInScope=false;
std::map<std::pair<int,std::uint64_t>,int> c04Counts;
void c04ProbeObservation(std::uint64_t actor,int minute){
 if(minute==719||minute==720||minute==734||minute==735||minute==1439||minute==1440)
  ++c04Counts[{minute,actor}];
}
}
int main(int argc,char** argv){
 using namespace lifelens;if(argc!=3)return 1;
 std::ifstream f(argv[1],std::ios::binary);std::vector<std::uint8_t> save((std::istreambuf_iterator<char>(f)),{});
 SimulationStateSnapshot input;std::string error;Simulation sim(2,0,4);
 if(!decodeSimulationSnapshot(save,input,&error)||!sim.restoreSnapshot(input,&error)){std::cerr<<error;return 2;}
 sim.runMinutes(1440-sim.world().minute);
 for(const int minute:{719,720,734,735,1439,1440})for(std::uint64_t actor=1;actor<=4;actor++){
  int n=c04Counts[{minute,actor}];
  const int expected=(minute%720==0?std::stoi(argv[2]):minute%15==0?1:0);
  std::cout<<minute<<' '<<actor<<' '<<n<<'\n';
  if(n!=expected)return 3;
 }
}
