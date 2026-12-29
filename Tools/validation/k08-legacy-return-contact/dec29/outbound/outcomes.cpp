#include <iostream>
#include <algorithm>
#include <cstdio>
#include <fstream>
#include <vector>
#include <iterator>
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
using namespace lifelens;
using Bytes=std::vector<uint8_t>;
static Bytes pack(const SimulationStateSnapshot& x){Bytes b;if(!encodeSimulationSnapshot(x,b))std::abort();return b;}
int main(){
std::ifstream f("../k08-verify-dec29/proof/outbound-m481.bin",std::ios::binary);Bytes b((std::istreambuf_iterator<char>(f)),{});SimulationStateSnapshot base;if(!decodeSimulationSnapshot(b,base))return 2;
for(int d: {-8,-3,-1,0,1,3,8}){
auto source=base;auto &a=source.runtime.at(1);a.dependentEscort.clear();a.pos.x+=d;Simulation first(50505),resumed(50505);if(!first.restoreSnapshot(source))return 3;int at=d<0?(-2*d):0;
for(int t=0;t<at;t++)first.step();const auto mid=first.captureSnapshot();SimulationStateSnapshot m2;if(!decodeSimulationSnapshot(pack(mid),m2)||!resumed.restoreSnapshot(m2))return 4;
const auto restored=resumed.captureSnapshot();for(int i=0;i<40-at;i++){first.step();resumed.step();}const auto n=first.captureSnapshot(),r=resumed.captureSnapshot();
std::cout<<"offset="<<d<<" checkpoint="<<mid.world.minute<<" originalOwner="<<mid.runtime.at(1).dependentEscort.child<<" restoredOwner="<<restored.runtime.at(1).dependentEscort.child<<" endMinute="<<n.world.minute<<" liveUse="<<n.world.primitiveSanitationSites.front().useCount<<" reloadUse="<<r.world.primitiveSanitationSites.front().useCount<<" endSame="<<(pack(n)==pack(r))<<"\n";
}for(int near:{0,1,4}){auto s=base;auto& a=s.runtime.at(1);auto& c=s.runtime.at(7002);a.dependentEscort.clear();const auto dst=s.world.primitiveSanitationSites.front().pos;a.pos=dst;c.pos={dst.x+near,dst.y};Simulation sim(50505);if(!sim.restoreSnapshot(s))return 5;sim.setExternalPhysicalExecution(true);const auto original=sim.captureSnapshot();bool ok=sim.completeExternalContextAction(1,a.pendingContext.token,dst),twice=sim.completeExternalContextAction(1,a.pendingContext.token,dst);const auto after=sim.captureSnapshot();std::cout<<"near="<<near<<" ack="<<ok<<" duplicate="<<twice<<" originalOwner="<<original.runtime.at(1).dependentEscort.child<<" finalOwner="<<after.runtime.at(1).dependentEscort.child<<" beforeUse="<<original.world.primitiveSanitationSites.front().useCount<<" afterUse="<<after.world.primitiveSanitationSites.front().useCount<<" beforeChildX="<<original.runtime.at(7002).pos.x<<" afterChildX="<<after.runtime.at(7002).pos.x<<"\n";}
}
