#include "lifelens/Simulation.h"
#include "lifelens/WildlifeEcology.h"
#include <algorithm>
#include <cstdint>
#include <array>
#include <iostream>
#include <set>
#include <stdexcept>
#include <string>
#include <vector>

using namespace lifelens;
using Count=long long;
using Stocks=std::array<Count,3>;
struct Lane{
    std::vector<WildlifePopulation> populations;
    std::vector<ResourceNode> nodes;
    Stocks eaten{},grown{},initial{};
    Count founders=0,born=0,natural=0,predation=0,feeding=0,moved=0,exposures=0;
};
void require(bool condition,const char* message){if(!condition)throw std::runtime_error(message);}
int slot(MaterialKind kind){
    if(kind==MaterialKind::PlantFood)return 0;
    if(kind==MaterialKind::Fiber)return 1;
    if(kind==MaterialKind::Wood)return 2;
    return -1;
}
Stocks stock(const Lane& lane){
    Stocks result{};
    std::set<ResourceNodeId> ids;
    for(const auto& node:lane.nodes){
        require(ids.insert(node.id).second,"duplicate node ID");
        require(node.quantity>=0&&node.quantity<=node.maxQuantity,"node outside capacity");
        const auto s=slot(node.material);
        if(s>=0)result[s]+=node.quantity;
        if(s==2){
            Count sum=0;
            for(const auto& tree:node.trees){
                require(tree.remainingWood>=0&&tree.remainingWood<=tree.capacity,"tree outside capacity");
                sum+=tree.remainingWood;
            }
            require(sum==node.quantity,"tree ledger drift");
        }
    }
    return result;
}
Count animals(const Lane& lane){
    Count n=0;
    std::set<decltype(WildlifeAnimal::id)> ids;
    for(const auto& pool:lane.populations)for(const auto& animal:pool.animals)if(animal.alive){
        require(ids.insert(animal.id).second,"duplicate living animal ID");
        ++n;
    }
    return n;
}
void advance(Lane& lane,const std::vector<GridPos>& residents,int minute){
    const bool day=minute%1440==0;
    const auto before=day?stock(lane):Stocks{};
    const auto livingBefore=day?animals(lane):0;
    const auto oldBirths=lane.born, oldDeaths=lane.natural+lane.predation;
    for(auto& n:lane.nodes)n.ecologyMinute=minute;
    for(auto& p:lane.populations){
        for(const auto& a:p.animals)if(a.alive&&wildlifeResidentClose(a,residents))++lane.exposures;
        if(day){
            const auto report=stepWildlifeDay(p,minute/1440,residents,&lane.nodes);
            require(report.advanced,"daily update skipped");
            lane.born+=report.births;lane.natural+=report.naturalDeaths;
            lane.predation+=report.predationDeaths;lane.feeding+=report.foraged;
            lane.moved+=report.moved;
        }else lane.moved+=stepWildlifeHour(p,minute/60,residents,&lane.nodes);
    }
    if(!day)return;
    require(livingBefore+(lane.born-oldBirths)-(lane.natural+lane.predation-oldDeaths)==animals(lane),
        "daily headcount does not reconcile");
    const auto afterGrazing=stock(lane);
    for(auto& node:lane.nodes){
        const int available=node.quantity;
        const int expected=node.renewable&&node.regenerationPerDay>0
            ?std::min(node.maxQuantity-available,node.regenerationPerDay):0;
        node.regenerateDay();
        require(node.quantity==available+expected,"per-node regeneration differs from capacity/rate");
    }
    const auto afterGrowth=stock(lane);
    for(unsigned i=0;i<before.size();++i){
        require(afterGrazing[i]<=before[i],"daily grazing increased a stock");
        require(afterGrowth[i]>=afterGrazing[i],"daily regeneration decreased a stock");
        lane.eaten[i]+=before[i]-afterGrazing[i];
        lane.grown[i]+=afterGrowth[i]-afterGrazing[i];
        require(lane.initial[i]-lane.eaten[i]+lane.grown[i]==afterGrowth[i],
            "cumulative stock drift (including between daily boundaries)");
    }
}
void jsonStocks(const Stocks& stock){std::cout<<"["<<stock[0]<<","<<stock[1]<<","<<stock[2]<<"]";}
void report(WorldSeed seed,int days,const char* laneName,const Lane& a){
    const auto living=animals(a);
    require(a.founders+a.born-a.natural-a.predation==living,"cumulative headcount drift");
    std::cout<<"{\"scope\":\"paired-cumulative-fixed-initial-footprint-frozen-start-resident-positions\","
        <<"\"seed\":"<<seed<<",\"days\":"<<days<<",\"lane\":\""<<laneName
        <<"\",\"chunks\":"<<a.populations.size()<<",\"nodes\":"<<a.nodes.size()
        <<",\"founders\":"<<a.founders<<",\"living\":"<<living<<",\"births\":"<<a.born
        <<",\"naturalDeaths\":"<<a.natural<<",\"predationDeaths\":"<<a.predation
        <<",\"feedingEvents\":"<<a.feeding<<",\"moves\":"<<a.moved
        <<",\"nearAnimalHours\":"<<a.exposures<<",\"materialOrder\":[\"plantFood\",\"fiber\",\"wood\"]"
        <<",\"initialUnits\":";jsonStocks(a.initial);
    std::cout<<",\"removedUnits\":";jsonStocks(a.eaten);
    std::cout<<",\"regrownUnits\":";jsonStocks(a.grown);
    std::cout<<",\"remainingUnits\":";jsonStocks(stock(a));
    std::cout<<"}\n";
}
int main(){
    try{
        for(const WorldSeed seed:{77,874213955}){
            Simulation sim(seed,0,4);
            sim.setupNewGame();
            const auto& world=sim.world();
            Lane reference;
            reference.populations=world.wildlifePopulations;
            std::set<ChunkCoord> footprint;
            for(const auto& p:reference.populations)footprint.insert(p.habitat.coord);
            for(const auto& node:world.resourceNodes)
                if(footprint.count(chunkCoordForGrid(node.pos)))reference.nodes.push_back(node);
            require(!reference.populations.empty()&&!reference.nodes.empty(),"empty seeded footprint");
            for(auto& n:reference.nodes)n.ensureTrees();
            reference.founders=animals(reference);
            reference.initial=stock(reference);
            auto exposed=reference;
            const auto residentLocations=sim.livingResidentPositions();
            require(!residentLocations.empty(),"no canonical initial resident positions");
            for(int minute=world.minute-(world.minute%60)+60;minute<=1000*1440;minute+=60){
                advance(reference,{},minute);
                advance(exposed,residentLocations,minute);
                if(minute==365*1440||minute==1000*1440){
                    report(seed,minute/1440,"no-proximity",reference);
                    report(seed,minute/1440,"frozen-start-proximity",exposed);
                }
            }
        }
    }catch(const std::exception& e){std::cerr<<"R5 ledger: "<<e.what()<<"\n";return 1;}
}
