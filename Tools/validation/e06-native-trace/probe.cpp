#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include <algorithm>
#include <array>
#include <cassert>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <vector>
using namespace lifelens;namespace fs=std::filesystem;using B=std::vector<uint8_t>;
B bytes(const Simulation& s){B b;std::string e;assert(encodeSimulationSnapshot(s.captureSnapshot(),b,&e));return b;}
void save(const B&b,const std::string&p){std::ofstream o(p,std::ios::binary);o.write((const char*)b.data(),b.size());assert(o);}
B load(const std::string&p){std::ifstream f(p,std::ios::binary);assert(f);return B{std::istreambuf_iterator<char>(f),{}};}
void restore(Simulation&s,const B&b){SimulationStateSnapshot st;std::string e;assert(decodeSimulationSnapshot(b,st,&e)&&s.restoreSnapshot(st,&e)&&bytes(s)==b);}
std::string crop(const World&w){std::ostringstream o;o<<std::setprecision(17);for(const auto&f:w.facilities)if(f.cropPlanted)o<<f.id<<','<<f.cropPlantedMinute<<','<<f.cropGrowth01<<','<<f.cropCare01<<','<<f.cropMoisture01<<','<<f.cropHarvestUnits<<';';return o.str();}
std::string resident(const Simulation&s,const Character&c){GridPos g{};assert(s.runtimePosition(c.id,g));const auto p=s.observeResidentPresentation(c.id);std::ostringstream o;o<<std::setprecision(17)<<c.id<<','<<c.alive<<','<<g.x<<','<<g.y<<','<<int(p.kind)<<','<<goalName(p.physicalGoal)<<','<<civilizationIntentName(p.civilizationIntent)<<','<<int(p.civilizationTechnique)<<','<<int(p.facilityAction)<<','<<p.facilityId<<','<<p.civilizationQuantity<<','<<p.civilizationResourceNode<<','<<p.contextActionToken<<','<<c.needs.sleep<<','<<c.needs.hunger<<','<<c.needs.thirst<<','<<c.needs.bladder<<','<<c.needs.hygiene;return o.str();}
int main(int argc,char**argv){assert(argc>=3);std::string arm=argv[1],mode=argv[2];std::string path="raw/";Simulation s(2);s.setupNewGame();s.enableSleepDiagnostics(true);
 if(mode=="swap"){const auto a=load(path+"stock-post.bin"),b=load(path+"candidate-post.bin");SimulationStateSnapshot aa,bb;std::string e;assert(decodeSimulationSnapshot(a,aa,&e)&&decodeSimulationSnapshot(b,bb,&e));assert(aa.world.minute==bb.world.minute);
 for(auto& f:bb.world.facilities){for(const auto&r:aa.world.facilities)if(r.id==f.id){f.cropGrowth01=r.cropGrowth01;f.cropMoisture01=r.cropMoisture01;f.cropCare01=r.cropCare01;}}
 B changed;assert(encodeSimulationSnapshot(bb,changed,&e));std::cout<<"reverse only growth, care, moisture equal all native saved bytes: "<<(a==changed)<<" minute "<<aa.world.minute<<" bytes "<<a.size()<<'\n';return 0;}
 if(mode=="cross"){assert(argc==4);std::string input=argv[3];restore(s,load(path+input+"-post.bin"));int prior=0;for(int n:{0,1,60,1440,4320,10080}){s.runMinutes(n-prior);prior=n;save(bytes(s),path+arm+"-from-"+input+"-"+std::to_string(n)+".bin");}return 0;}
 assert(mode=="annual");auto init=bytes(s);if(arm=="stock")save(init,path+"initial.bin");assert(load(path+"initial.bin")==init);restore(s,load(path+"initial.bin"));s.enableSleepDiagnostics(true);auto& w=s.world();int start=w.minute,cut=-1;std::ofstream tr(path+arm+"-first.tsv");std::ofstream sat(path+arm+"-sleep.tsv");sat<<std::setprecision(17);int peak=0,streak=0,ends=0,tot=0;
 for(int k=1;k<=365*1440;k++){if(cut<0 && (w.minute+1)%1440==0){for(auto&f:w.facilities)if(f.cropPlanted&&f.cropPlantedMinute>w.minute+1-1440){cut=w.minute+1;save(bytes(s),path+arm+"-pre.bin");break;}}
 s.step();if(w.minute==cut)save(bytes(s),path+arm+"-post.bin");
 if(k<=65*1440){tr<<w.minute<<'\t'<<crop(w);for(const auto&c:w.characters)tr<<'\t'<<resident(s,c);tr<<'\n';}
 const auto&c=w.characters.at(1);assert(c.id==2);if(c.alive&&c.needs.sleep>=.999){++streak;++tot;if(streak>peak){peak=streak;ends=w.minute;}sat<<w.minute<<'\t'<<resident(s,c)<<'\n';}else streak=0;
 }int alive=0;for(auto&c:w.characters)alive+=c.alive;std::cout<<"annual "<<arm<<" seed=2 start="<<start<<" end="<<w.minute<<" firstPartial="<<cut<<" actor2total="<<tot<<" longest="<<peak<<" from="<<ends-peak+1<<" to="<<ends<<" alive="<<alive<<'\n';return 0;}
