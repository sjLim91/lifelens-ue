#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/CoreNavigation.h"
#include "lifelens/CultivationProgression.h"
#include <fstream>
#include <iostream>
#include <cassert>
using namespace lifelens;
int main(int argc,char**argv){assert(argc==2);std::ifstream f(argv[1],std::ios::binary);std::vector<uint8_t> bytes((std::istreambuf_iterator<char>(f)),{});assert(bytes.size());
SimulationStateSnapshot s;std::string err;assert(decodeSimulationSnapshot(bytes,s,&err));const auto&w=s.world;
for(auto& person:w.characters){const auto&r=s.runtime.at(person.id);auto c=r.pendingContext;auto&d=c.civilization;const auto p=d.facilityTargetPos;std::vector<GridPos> route;auto h=deriveHydrologyFacts(w.genesisIdentity(),chunkCoordForGrid(p));bool wet=surfaceWaterGroundContainsGrid(h,p);bool onRoute=buildCoreGroundRoute(w,r.pos,p,1,route);
std::cout<<w.minute<<","<<person.id<<","<<r.pos.x<<","<<r.pos.y<<","<<c.token<<","<<static_cast<int>(c.kind)<<","<<static_cast<int>(d.intent)<<","<<static_cast<int>(d.facilityAction)<<","<<d.hasFacilityTarget<<","<<p.x<<","<<p.y<<","<<wet<<","<<coreGroundTraversable(w,p)<<","<<onRoute<<","<<route.size()<<"\n";}
for(auto& facility:w.facilities)if(facility.kind==FacilityKind::CultivatedPlot)std::cout<<"plot,"<<facility.id<<","<<facility.pos.x<<","<<facility.pos.y<<","<<(int)facility.state<<","<<facility.cropPlanted<<","<<facility.cropHarvestUnits<<"\n";
}
