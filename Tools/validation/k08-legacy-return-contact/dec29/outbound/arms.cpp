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
puts("offset,t,ax,ay,cx,cy,live_owned,reloaded_owned,token,qty,uses,roundtrip_equal,next_equal,next_original_childx,next_reload_childx,next_original_uses,next_reload_uses,delta_bytes");
for(int d:{-8,-3,-1,0,1,3,8}){
 auto in=base;auto& adult=in.runtime.at(1);const auto origin=in.runtime.at(7002).pos;adult.dependentEscort.clear();adult.pos.x=origin.x+d;
 SimulationStateSnapshot z;if(!decodeSimulationSnapshot(pack(in),z))return 3;Simulation live(50505);if(!live.restoreSnapshot(z))return 4;
 for(int t=0;t<40;t++){
  const auto s=live.captureSnapshot();const auto& a=s.runtime.at(1);const auto& c=s.runtime.at(7002);const auto before=pack(s);
  Simulation re(50505);SimulationStateSnapshot s2;if(!decodeSimulationSnapshot(before,s2)||!re.restoreSnapshot(s2))return 5;
  const auto normalize=re.captureSnapshot();const auto afterReload=pack(normalize);const auto& ar=normalize.runtime.at(1);
  live.step();re.step();const auto next=live.captureSnapshot(),rnext=re.captureSnapshot();const auto nbytes=pack(next),rbytes=pack(rnext);
  printf("%d,%d,%d,%d,%d,%d,%llu,%llu,%llu,%d,%u,%d,%d,%d,%d,%u,%u,%lld\n",d,t,a.pos.x,a.pos.y,c.pos.x,c.pos.y,(unsigned long long)a.dependentEscort.child,(unsigned long long)ar.dependentEscort.child,(unsigned long long)a.pendingContext.token,(int)a.pendingContext.civilization.quantity,(unsigned)s.world.primitiveSanitationSites.front().useCount,(int)(before==afterReload),(int)(nbytes==rbytes),next.runtime.at(7002).pos.x,rnext.runtime.at(7002).pos.x,(unsigned)next.world.primitiveSanitationSites.front().useCount,(unsigned)rnext.world.primitiveSanitationSites.front().useCount,(long long)afterReload.size()-(long long)before.size());
 }
}
}
