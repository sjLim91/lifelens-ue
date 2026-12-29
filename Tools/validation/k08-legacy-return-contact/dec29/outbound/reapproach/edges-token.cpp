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

for(const char* arm: {"standard","dead-child","other-parent-alive","expired","retired-child","competing-child","onsite0","onsite1","onsite4","near-site-cross","same-cell"}){auto in=base;auto& adult=in.runtime.at(1);auto& kid=in.runtime.at(7002);auto& pit=in.world.primitiveSanitationSites.front();adult.dependentEscort.clear();adult.pos.x-=3;auto mode=std::string(arm);
for(auto& c:in.world.characters) {if(c.id==7002){if(mode=="dead-child")c.alive=false;if(mode=="other-parent-alive")c.parentIds={2,3};if(mode=="retired-child")c.lifeStage=LifeStage::Adult;}if(c.id==2&&(mode=="other-parent-alive"||mode=="competing-child"))c.alive=true;}
if(mode=="expired")adult.pendingContext.issuedMinute=0;
if(mode=="competing-child"){auto& other=in.runtime.at(2);other.dependentEscort={7002,kid.pos,pit.id,in.world.minute,false};other.pos=kid.pos;}
if(mode=="same-cell")adult.pos=kid.pos;
if(mode.find("onsite")==0){int near=std::stoi(mode.substr(6));adult.pos=pit.pos;kid.pos={pit.pos.x+near,pit.pos.y};}
if(mode=="near-site-cross"){kid.pos={pit.pos.x-1,pit.pos.y};adult.pos.x=kid.pos.x-4;}
auto input=pack(in);SimulationStateSnapshot decoded;Simulation live(50505);if(!decodeSimulationSnapshot(input,decoded)||!live.restoreSnapshot(decoded)){std::cout<<arm<<" restore_rejected\n";continue;}int diffs=0,firstOwn=-1,firstPay=-1,ownIssued=-1,payIssued=-1,paidActor=-1,firstOwnedStage=-1,firstOwnedAlive=-1;const auto start=live.captureSnapshot();int movedWithout=0;for(int t=0;t<40;t++){const auto a=live.captureSnapshot();const auto& aa=a.runtime.at(1);auto orig=a.runtime.at(7002).pos;Simulation re(50505);SimulationStateSnapshot rt;if(!decodeSimulationSnapshot(pack(a),rt)||!re.restoreSnapshot(rt))return 5;const bool same=pack(a)==pack(re.captureSnapshot());live.step();re.step();const auto end=live.captureSnapshot();const auto& n=end.runtime.at(1);if(!same||pack(end)!=pack(re.captureSnapshot()))++diffs;if(firstOwn<0&&n.dependentEscort.child==7002){firstOwn=end.world.minute;ownIssued=aa.pendingContext.token;for(const auto& cc:end.world.characters)if(cc.id==7002){firstOwnedAlive=cc.alive;firstOwnedStage=(int)cc.lifeStage;}}if(firstPay<0&&end.world.primitiveSanitationSites.front().useCount){firstPay=end.world.minute;payIssued=aa.pendingContext.token;}auto pos=end.runtime.at(7002).pos;if(aa.dependentEscort.child!=7002&&n.dependentEscort.child!=7002&& !sameGridPos(orig,pos))++movedWithout;}
const auto end=live.captureSnapshot();std::cout<<arm<<" originalOwn="<<start.runtime.at(1).dependentEscort.child<<" firstOwn="<<firstOwn<<" firstUse="<<firstPay<<" originalOrReissuedWhenOwn="<<ownIssued<<" actor1TokenAtFirstUse="<<payIssued<<" siteUser="<<paidActor<<" ownedChildAlive="<<firstOwnedAlive<<" ownedChildStage="<<firstOwnedStage<<" totalUse="<<end.world.primitiveSanitationSites.front().useCount<<" mismatched="<<diffs<<" no_owner_child_position_changed="<<movedWithout<<"\n";}
}