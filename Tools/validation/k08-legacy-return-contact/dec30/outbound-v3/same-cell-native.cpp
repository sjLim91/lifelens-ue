#include <iostream>
#include <fstream>
#include <vector>
#include <iterator>
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
using namespace lifelens;
using Bytes=std::vector<uint8_t>;
int main(int argc,char**argv){
for(int i=1;i<argc;++i){std::ifstream f(argv[i],std::ios::binary);Bytes b((std::istreambuf_iterator<char>(f)),{});SimulationStateSnapshot in;if(!decodeSimulationSnapshot(b,in))return 2;
auto& ad=in.runtime.at(1);auto& kid=in.runtime.at(7002);auto& p=ad.pendingContext;auto& site=in.world.primitiveSanitationSites.front();
std::cout<<argv[i]<<",quantity="<<p.civilization.quantity<<",target="<<p.civilization.hasFacilityTarget<<",before_site="<<site.id<<",pending_site="<<p.sanitationSiteId<<",original_token="<<p.token<<",previous_custody="<<ad.dependentEscort.child;
ad.pos=kid.pos;Bytes formatted;if(!encodeSimulationSnapshot(in,formatted))return 3;SimulationStateSnapshot x;if(!decodeSimulationSnapshot(formatted,x))return 4;Simulation sim(50505);std::string error;if(!sim.restoreSnapshot(x,&error)){std::cout<<",rejected="<<error<<"\n";continue;}
auto pre=sim.captureSnapshot();std::cout<<",on_restore="<<pre.runtime.at(1).dependentEscort.child;
int moved=0,actorfirstUse=-1;for(int t=0;t<20;t++){auto y=sim.captureSnapshot();auto old=y.runtime.at(7002).pos;auto original=y.runtime.at(1).pendingContext.token==p.token;sim.step();auto a=sim.captureSnapshot();if(original&&a.runtime.at(1).dependentEscort.child==7002&&!sameGridPos(old,a.runtime.at(7002).pos))moved++;if(original&&a.world.primitiveSanitationSites.front().useCount!=y.world.primitiveSanitationSites.front().useCount&&actorfirstUse<0)actorfirstUse=a.world.minute;}
std::cout<<",original_custody_moves="<<moved<<",world_site_use_during_original_token="<<actorfirstUse<<"\n";
}}
