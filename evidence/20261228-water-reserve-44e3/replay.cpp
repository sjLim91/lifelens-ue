#include <lifelens/Simulation.h>
#include <lifelens/SimulationSnapshotCodec.h>
#include <fstream>
#include <iostream>
#include <filesystem>
#include <cassert>
using namespace lifelens;namespace fs=std::filesystem;
std::vector<uint8_t> get(Simulation&s){std::vector<uint8_t>b;std::string e;assert(encodeSimulationSnapshot(s.captureSnapshot(),b,&e));return b;}
int main(int argc,char**argv){assert(argc==3);auto output=fs::path(argv[2]);for(const auto &f:fs::directory_iterator(argv[1])){if(f.path().extension()!=".bin")continue;std::ifstream in(f.path(),std::ios::binary);std::vector<uint8_t> bytes((std::istreambuf_iterator<char>(in)),{});
 Simulation sim(1);SimulationStateSnapshot s;std::string e;assert(decodeSimulationSnapshot(bytes,s,&e));assert(sim.restoreSnapshot(s,&e));sim.setExternalPhysicalExecution(false);
 for(int step=0;step<=3;step++){auto a=sim.captureSnapshot();auto checkpoint=get(sim);Simulation other(1);assert(other.restoreSnapshot(a,&e));other.setExternalPhysicalExecution(false);assert(get(other)==checkpoint);std::ofstream(output/(f.path().stem().string()+"-"+std::to_string(step)+".bin"),std::ios::binary).write((char*)checkpoint.data(),checkpoint.size());
 std::cout<<f.path().stem().string()<<","<<step<<","<<a.world.minute<<","<<a.world.characters.front().civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Water)<<","<<a.world.storageSites.front().inventory.count(ItemKind::RawMaterial,MaterialKind::Water)<<"\n";sim.step();other.step();assert(get(sim)==get(other));}}
}
