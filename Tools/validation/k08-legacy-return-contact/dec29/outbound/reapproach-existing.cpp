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

for(int d:{-8,-3,-1,0,1,3,8}){
 auto in=base;auto& a=in.runtime.at(1);auto& c=in.runtime.at(7002);a.dependentEscort.clear(); a.pos.x+=d;
 const auto site=in.world.primitiveSanitationSites.front().pos;
 // Controlled counterfactual, not a product change: initial supported
 // first-leg request as used by the actual closed-site/no-owner branch.
 a.pendingContext.sanitationSiteId=0; a.pendingContext.hasSpatialTarget=true;a.pendingContext.targetPos=c.pos;
 a.navigationRoute.clear();a.navigationRouteIndex=0;a.navigationHasTarget=false;a.navigationArrived=false;a.navigationRouteFailed=false;
 Simulation live(50505);SimulationStateSnapshot z;if(!decodeSimulationSnapshot(pack(in),z)||!live.restoreSnapshot(z))return 8;
 int diffs=0,useAt=-1,pickupAt=-1,beforeNear=-1,afterNear=-1,childMaxDelta=0,touchWithoutReceipt=0;bool previousOwned=false;int leg2=0;uint64_t pickedChild=0,ownerBeforeArrival=0;
 for(int t=0;t<40;t++){
 const auto old=live.captureSnapshot();const auto& olda=old.runtime.at(1);const auto& oldc=old.runtime.at(7002);
 const auto bytes=pack(old);SimulationStateSnapshot s2;if(!decodeSimulationSnapshot(bytes,s2))return 4;Simulation re(50505);if(!re.restoreSnapshot(s2))return 5;const auto reLoaded=pack(re.captureSnapshot());re.step();live.step();const auto after=live.captureSnapshot();const auto& na=after.runtime.at(1);const auto& nc=after.runtime.at(7002);
 auto man=[](const GridPos& u,const GridPos& v){return std::max(std::abs(u.x-v.x),std::abs(u.y-v.y));};
 const int delta=man(oldc.pos,nc.pos); if(!olda.dependentEscort.active())childMaxDelta=std::max(childMaxDelta,delta);
 if(!olda.dependentEscort.active()&&na.dependentEscort.child==7002&&pickupAt<0){pickupAt=after.world.minute;beforeNear=man(olda.pos,oldc.pos);afterNear=man(na.pos,oldc.pos);pickedChild=na.dependentEscort.child;leg2=na.pendingContext.sanitationSiteId;}
 if(useAt<0 &&after.world.primitiveSanitationSites.front().useCount>0){useAt=after.world.minute;ownerBeforeArrival=olda.dependentEscort.child;}
 if(bytes!=reLoaded||pack(after)!=pack(re.captureSnapshot()))diffs++;
 }
 const auto end=live.captureSnapshot();
 std::cout<<"offset="<<d<<" distinct_checkpoints=40 differing="<<diffs<<" pickup_min="<<pickupAt<<" pre_distance="<<beforeNear<<" distance_to_original_child_at_pickup="<<afterNear<<" new_owner_child="<<pickedChild<<" actual_selected_site="<<leg2<<" child_max_distance_before_custody="<<childMaxDelta<<" first_use_min="<<useAt<<" owner_before_use="<<ownerBeforeArrival<<" end_uses="<<end.world.primitiveSanitationSites.front().useCount<<"\n";
} }
