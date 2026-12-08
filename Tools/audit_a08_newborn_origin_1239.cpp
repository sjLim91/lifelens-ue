#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include <fstream>
#include <iostream>
#include <stdexcept>
using namespace lifelens;
int main(int argc,char** argv) try{
    if(argc!=2)throw std::runtime_error("output filename required");
    constexpr WorldSeed seed=874213954;
    Simulation sim{seed,0,4};sim.setupNewGame();
    while(sim.births().all().empty()&&sim.world().minute<805680)sim.step();
    if(sim.births().all().size()!=1)throw std::runtime_error("known natural first birth not found");
    const auto& birth=sim.births().all().front();
    if(birth.birthMinute!=805680||sim.world().minute!=birth.birthMinute||birth.childId!=5)
        throw std::runtime_error("unexpected natural birth; no synthetic state allowed");
    std::vector<std::uint8_t> data;std::string err;
    if(!encodeSimulationSnapshot(sim.captureSnapshot(),data,&err))throw std::runtime_error(err);
    if(data.size()<12||data[8]!=8||data[9]||data[10]||data[11])throw std::runtime_error("expected genuine v8 save");
    std::ofstream out(argv[1],std::ios::binary);
    out.write(reinterpret_cast<const char*>(data.data()),data.size());
    if(!out)throw std::runtime_error("could not save");
    std::cout<<"NATURAL_CHECKPOINT seed="<<seed<<" id="<<birth.childId<<" minute="<<birth.birthMinute<<" bytes="<<data.size()<<"\n";
} catch(const std::exception& e){std::cerr<<e.what()<<'\n';return 1;}
