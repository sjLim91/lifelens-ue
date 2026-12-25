#include "lifelens/CivilizationDecision.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include <cassert>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <iomanip>
using namespace lifelens;
int main(){for(const int age:{1,720,1439,1440,2880}){
 constexpr int end=144000;
 Simulation sim(42,0,4);sim.setupNewGame();auto& w=sim.world();w.minute=end-age;auto& c=w.characters.front();
 c.civilization.knowledge.learn(TechniqueId::Cultivation,KnowledgeLevel::Reproducible,.92);
 c.civilization.knowledge.learn(TechniqueId::DiggingStick,KnowledgeLevel::Reproducible,.95);
 c.civilization.inventory.add({ItemKind::DiggingStick,MaterialKind::Wood,1,.8,1.});
 const auto site=chooseCultivatedPlotSite(w,c.id,w.initialStartRegionCenterGrid());assert(site.available);
 auto* p=establishCultivatedPlotProject(w,c.id,site.pos);assert(p);
 int materials=0,work=0;
 for(const auto& r:p->requirements){int n=facilityMissingMaterial(*p,r.material);c.civilization.inventory.add({ItemKind::RawMaterial,r.material,n,.6,1.}); assert(deliverFacilityMaterial(*p,c.civilization.inventory,r.material,n)==n);materials+=n;}
 while(p->state!=FacilityState::Operational&&work<16){assert(workOnCultivatedPlot(w,c,p->id,2.).worked);++work;}
 assert(p->active);c.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::PlantFood,1,.7,1.});
 const int stock=c.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::PlantFood);
 assert(plantCultivatedPlot(w,c,*p));assert(stock-c.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==1);assert(p->cropPlantedMinute==end-age);
 w.minute=end-1;std::vector<uint8_t> a,b;std::string err;assert(encodeSimulationSnapshot(sim.captureSnapshot(),a,&err));SimulationStateSnapshot snap;assert(decodeSimulationSnapshot(a,snap,&err));
 Simulation again(42,0,4);if(!again.restoreSnapshot(snap,&err)){std::cerr<<"restore error "<<err<<"\n";return 1;}assert(encodeSimulationSnapshot(again.captureSnapshot(),b,&err)&&a==b);
 std::ofstream file("e06-firstday-proof/controlled-age"+std::to_string(age)+".bin",std::ios::binary);file.write((char*)a.data(),a.size());
 std::cout<<std::setprecision(12)<<"seed42 founding4 preMidnight="<<w.minute<<" ageAtMidnight="<<age<<" paidSowingMinute="<<p->cropPlantedMinute<<" paidMaterials="<<materials<<" constructionWorks="<<work<<" seedPaid=1 pos="<<site.pos.x<<","<<site.pos.y<<" inputMoisture="<<p->cropMoisture01<<" care="<<p->cropCare01<<" growth="<<p->cropGrowth01<<" reserve="<<p->cropHarvestUnits<<" bytes="<<a.size()<<" reopenIdentical=1\n";
 }}
