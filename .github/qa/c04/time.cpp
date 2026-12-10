#include <chrono>
#include <ctime>
#include <fstream>
#include <iostream>
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
int main(int argc,char**argv){
 using namespace lifelens;if(argc!=4)return 1;
 std::ifstream f(argv[1],std::ios::binary);std::vector<std::uint8_t>b((std::istreambuf_iterator<char>(f)),{});
 SimulationStateSnapshot input;std::string e;Simulation sim(2,0,4);
 if(!decodeSimulationSnapshot(b,input,&e)||!sim.restoreSnapshot(input,&e)){std::cerr<<e;return 2;}
 const auto start=std::chrono::steady_clock::now(); const auto cpu=std::clock();
 sim.runMinutes(std::stoi(argv[2])*1440);
 const auto doneCpu=std::clock();const auto end=std::chrono::steady_clock::now();
 std::cout<<std::chrono::duration<double,std::milli>(end-start).count()<<' '<<(1000.0*(doneCpu-cpu)/CLOCKS_PER_SEC)<<' '<<sim.world().minute<<' '<<sim.logs().size()<<'\n';
 std::vector<std::uint8_t> out;if(!encodeSimulationSnapshot(sim.captureSnapshot(),out,&e))return 3;
 std::ofstream o(argv[3],std::ios::binary);o.write(reinterpret_cast<const char*>(out.data()),out.size());
 std::ofstream events(std::string(argv[3])+".events");for(const auto& v:sim.logs())events<<v<<'\n';
 std::ofstream rng(std::string(argv[3])+".rng");rng<<sim.world().rng<<'\n';
 return !o||!events||!rng;
}
