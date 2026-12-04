#include <cstdint>
#include <fstream>
#include <iostream>
#include <vector>
#include "lifelens/Facility.h"
#include "lifelens/SettlementProgression.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
using namespace lifelens;
#define CHECK(q) do { if(!(q)){ std::cerr << #q << " at " << __LINE__ << '\n'; return 1; } } while(false)
int main(int argc,char** argv) {
 CHECK(argc==2);
 Simulation sim(991122);sim.setupNewGame();
 auto& w=sim.world();
 CHECK(w.facilities.empty() && w.characters.size()==4);
 auto& sleeper=w.characters[0];
 auto& builder=w.characters[1];
 sleeper.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Wood,2,0.5,1.0});
 sleeper.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Fiber,4,0.5,1.0});
 GridPos a{};CHECK(sim.runtimePosition(sleeper.id,a));
 const auto at=chooseSettlementFacilitySite(w,sleeper.id,FacilityKind::SleepingPlace,a);
 CHECK(at.available);
 auto* pad=establishSettlementFacilityProject(w,sleeper.id,FacilityKind::SleepingPlace,at.pos);
 CHECK(pad && pad->state==FacilityState::Planned);
 CHECK(deliverFacilityMaterial(*pad,sleeper.civilization.inventory,MaterialKind::Wood,8)==2);
 CHECK(deliverFacilityMaterial(*pad,sleeper.civilization.inventory,MaterialKind::Fiber,8)==4);
 const auto built=workOnSettlementFacility(w,sleeper,pad->id,20.0);
 CHECK(built.worked&&built.completed&&validConstructedFacility(*pad));
 const auto padId=pad->id; const auto padPos=pad->pos;
 GridPos b{};CHECK(sim.runtimePosition(builder.id,b));
 const auto shelterAt=chooseSettlementFacilitySite(w,builder.id,FacilityKind::Shelter,b);
 CHECK(shelterAt.available);
 auto* shelter=establishSettlementFacilityProject(w,builder.id,FacilityKind::Shelter,shelterAt.pos);
 CHECK(shelter&&shelter->state==FacilityState::Planned&&shelter->id!=padId);
 builder.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Wood,3,0.5,1.0});
 CHECK(deliverFacilityMaterial(*shelter,builder.civilization.inventory,MaterialKind::Wood,3)==3);
 CHECK(shelter->state==FacilityState::UnderConstruction&&validConstructedFacility(*shelter));
 std::vector<std::uint8_t> raw;std::string err;
 CHECK(encodeSimulationSnapshot(sim.captureSnapshot(),raw,&err));
 std::ofstream file(argv[1],std::ios::binary);
 file.write(reinterpret_cast<const char*>(raw.data()),raw.size());file.close();CHECK(file.good());
 std::cout<<"{\"seed\":\"991122\",\"minute\":"<<w.minute<<",\"facilities\":[{\"kind\":\"SleepingPlace\",\"id\":\""<<padId
          <<"\",\"x\":"<<padPos.x<<",\"y\":"<<padPos.y<<"},{\"kind\":\"Shelter\",\"id\":\""<<shelter->id
          <<"\",\"x\":"<<shelter->pos.x<<",\"y\":"<<shelter->pos.y<<"}]}\n";
}
