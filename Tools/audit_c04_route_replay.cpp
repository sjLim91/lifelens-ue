#include <cassert>
#include <chrono>
#include <ctime>
#include <fstream>
#include <iostream>
#include <iterator>
#include <stdexcept>
#include <string>
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/CoreNavigation.h"
using namespace lifelens;

int main(int argc,char** argv){
    if(argc!=4 && argc!=5 && argc!=6){
        std::cerr<<"사용법: route_replay <seed> <days> <output-prefix> "
            <<"[route-repeats] [input-save]\n";
        return 2;
    }
    const auto seed=std::stoull(argv[1]);
    const int days=std::stoi(argv[2]);
    const std::string prefix=argv[3];
    Simulation sim(seed,0,4);
    if(argc==6){
        std::ifstream input(argv[5],std::ios::binary);
        if(!input) throw std::runtime_error("입력 저장본을 열지 못했습니다");
        const std::vector<std::uint8_t> data{
            std::istreambuf_iterator<char>(input),std::istreambuf_iterator<char>()};
        SimulationStateSnapshot checkpoint;
        std::string error;
        assert(decodeSimulationSnapshot(data,checkpoint,&error));
        assert(sim.restoreSnapshot(checkpoint,&error));
        std::vector<std::uint8_t> roundTrip;
        assert(encodeSimulationSnapshot(sim.captureSnapshot(),roundTrip,&error));
        assert(roundTrip==data);
    }else{
        sim.setupNewGame();
    }
    const auto worldMinuteBefore=sim.world().minute;
    GridPos startPos{};
    const auto source=sim.world().characters.front().id;
    assert(sim.runtimePosition(source,startPos));
    const auto a=std::chrono::steady_clock::now();
    const auto ca=std::clock();
    sim.runMinutes(days*1440);
    const auto cb=std::clock();
    assert(sim.world().minute==worldMinuteBefore+days*1440);
    const auto b=std::chrono::steady_clock::now();
    std::cout<<"seed="<<seed<<" days="<<days<<" simulation_ms="
       <<std::chrono::duration<double,std::milli>(b-a).count()
       <<" simulation_cpu_ms="<<(1000.0*(cb-ca)/CLOCKS_PER_SEC)
       <<" minute="<<sim.world().minute<<" logs="<<sim.logs().size()<<'\n';
    std::string error;
    std::vector<std::uint8_t> bytes;
    assert(encodeSimulationSnapshot(sim.captureSnapshot(),bytes,&error));
    std::ofstream save(prefix+".save",std::ios::binary);
    save.write(reinterpret_cast<const char*>(bytes.data()),static_cast<std::streamsize>(bytes.size()));
    assert(save.good());
    std::ofstream rng(prefix+".rng");
    rng<<sim.world().rng<<'\n';
    std::ofstream outputs(prefix+".events");
    for(const auto& line:sim.logs()) outputs<<line<<'\n';
    std::ofstream routes(prefix+".routes");
    GridPos at=startPos;
    sim.runtimePosition(source,at);
    for(int dx=-36;dx<=36;dx+=4) for(int dy=-36;dy<=36;dy+=4){
        for(const int r:{0,1}){
            const GridPos target{at.x+dx,at.y+dy};
            std::vector<GridPos> path;
            const bool found=buildCoreGroundRoute(sim.world(),at,target,r,path);
            if(found){
                GridPos previous=at;
                for(const auto point:path){
                    assert(manhattan(point,previous)==1);
                    assert(coreGroundTraversable(sim.world(),point));
                    previous=point;
                }
                assert(gridWithinRadius(previous,target,r));
            }else{
                assert(path.empty());
            }
            routes<<dx<<','<<dy<<':'<<r<<':'<<found;
            for(const auto& p:path)routes<<';'<<p.x<<','<<p.y;
            routes<<'\n';
        }
    }

    const int repeats=argc>4?std::stoi(argv[4]):0;
    if(repeats>0){
        std::uint64_t digest=14695981039346656037ULL;
        const auto mix=[&](std::uint64_t v){digest=(digest^v)*1099511628211ULL;};
        int passed=0,total=0;
        std::vector<GridPos> path;
        const auto ca=std::clock();
        const auto ta=std::chrono::steady_clock::now();
        for(int loop=0;loop<repeats;++loop){
            for(int dx=-24;dx<=24;dx+=8) for(int dy=-24;dy<=24;dy+=8)
                for(const int radius:{0,1}){
                    const GridPos target{at.x+dx,at.y+dy};
                    const bool ok=buildCoreGroundRoute(sim.world(),at,target,radius,path);
                    ++total;passed+=ok;mix(ok);mix(path.size());
                    for(const auto& point:path)
                        mix(gridRouteKey(point));
                }
        }
        const auto tb=std::chrono::steady_clock::now();
        const auto cb=std::clock();
        std::cout<<"route_replay_total="<<total<<" passed="<<passed
            <<" route_digest="<<digest<<" route_ms="
            <<std::chrono::duration<double,std::milli>(tb-ta).count()
            <<" route_cpu_ms="<<(1000.0*(cb-ca)/CLOCKS_PER_SEC)<<'\n';
    }
}
