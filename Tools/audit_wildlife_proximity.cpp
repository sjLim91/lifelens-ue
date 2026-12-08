#include "lifelens/Simulation.h"
#include "lifelens/WildlifeEcology.h"
#include <algorithm>
#include <charconv>
#include <cstring>
#include <stdexcept>
#include <iostream>
#include <set>
#include <tuple>
#include <vector>
using namespace lifelens;
struct Totals{
    long moved=0,born=0,natural=0,predation=0,feeding=0;
    bool operator==(const Totals& b) const {
        return std::tie(moved,born,natural,predation,feeding)==std::tie(b.moved,b.born,b.natural,b.predation,b.feeding);
    }
};
std::size_t alive(const WildlifePopulation& p){
    return std::count_if(p.animals.begin(),p.animals.end(),[](const auto& a){return a.alive;});
}
Totals advance(std::vector<WildlifePopulation>& pools,std::vector<ResourceNode>& food,
               const std::vector<GridPos>& residents,int at){
    Totals t;
    for(auto& pool:pools){
        if(at%1440==0){
            const auto before=alive(pool);
            const auto day=stepWildlifeDay(pool,at/1440,residents,&food);
            if(static_cast<long>(alive(pool))!=static_cast<long>(before)+day.births-day.naturalDeaths-day.predationDeaths)
                throw std::runtime_error("wildlife daily counters do not reconcile");
            t.born+=day.births;t.natural+=day.naturalDeaths;t.predation+=day.predationDeaths;
            t.feeding+=day.foraged;t.moved+=day.moved;
        }else t.moved+=stepWildlifeHour(pool,at/60,residents,&food);
    }
    return t;
}
bool same(const std::vector<WildlifePopulation>& a,const std::vector<WildlifePopulation>& b,
          const std::vector<ResourceNode>& af,const std::vector<ResourceNode>& bf){
    if(a.size()!=b.size()||af.size()!=bf.size())return false;
    for(std::size_t i=0;i<a.size();++i){
        const auto& x=a[i];const auto& y=b[i];
        if(x.habitat.coord!=y.habitat.coord||x.dayIndex!=y.dayIndex||x.nextSerial!=y.nextSerial||x.animals.size()!=y.animals.size())return false;
        for(std::size_t k=0;k<x.animals.size();++k){
            const auto& p=x.animals[k];const auto& q=y.animals[k];
            if(std::tie(p.id,p.species,p.sex,p.position.x,p.position.y,p.ageDays,p.hunger01,p.alive)!=
               std::tie(q.id,q.species,q.sex,q.position.x,q.position.y,q.ageDays,q.hunger01,q.alive))return false;
        }
    }
    for(std::size_t i=0;i<af.size();++i)
        if(af[i].id!=bf[i].id||af[i].quantity!=bf[i].quantity)return false;
    return true;
}
template<class T> bool parseNumber(const char* value,T& out){
    const char* end=value+std::strlen(value);
    const auto result=std::from_chars(value,end,out);
    return result.ec==std::errc{}&&result.ptr==end;
}
int main(int argc,char** argv){
    WorldSeed seed=0;
    int days=0;
    if(argc!=3||!parseNumber(argv[1],seed)||seed==0
       ||!parseNumber(argv[2],days)||days<1||days>100){
        std::cerr<<"Usage: audit_wildlife_proximity <seed> <days 1..100>\n";
        return 2;
    }
    try{
    Simulation sim(seed,0,4);sim.setupNewGame();
    std::set<ChunkCoord> footprint;
    for(const auto& p:sim.world().wildlifePopulations)footprint.insert(p.habitat.coord);
    const int start=sim.world().minute;
    long hours=0,midnights=0,different=0,animalScans=0,near=0,exposureHours=0;
    Totals totalA,totalB;
    auto add=[](Totals& a,const Totals& b){a.moved+=b.moved;a.born+=b.born;a.natural+=b.natural;a.predation+=b.predation;a.feeding+=b.feeding;};
    while(sim.world().minute<start+days*1440){
        const int at=sim.world().minute+1;
        if(at%60){sim.step();continue;}
        std::vector<WildlifePopulation> a;
        for(const auto& p:sim.world().wildlifePopulations)if(footprint.count(p.habitat.coord))a.push_back(p);
        auto af=sim.world().resourceNodes;
        for(auto& node:af){node.ecologyMinute=at;node.ensureTrees();}
        auto b=a;auto bf=af;
        sim.step();
        const auto people=sim.livingResidentPositions();
        bool exposure=false;
        for(const auto& p:a)for(const auto& animal:p.animals)if(animal.alive){
            ++animalScans;
            if(wildlifeResidentClose(animal,people)){++near;exposure=true;}
        }
        exposureHours+=exposure;
        const auto ta=advance(a,af,people,at),tb=advance(b,bf,{},at);
        const auto equal=same(a,b,af,bf);
        if(people.empty()&&(!equal||!(ta==tb)))
            throw std::runtime_error("empty resident schedule changed a comparison");
        different+=!equal || !(ta==tb);
        add(totalA,ta);add(totalB,tb);
        ++hours;midnights+=at%1440==0;
    }
    auto row=[](const Totals&t){std::cout<<"{\"moved\":"<<t.moved<<",\"births\":"<<t.born
        <<",\"naturalDeaths\":"<<t.natural<<",\"predationDeaths\":"<<t.predation<<",\"feedingEvents\":"<<t.feeding<<"}";};
    std::cout<<"{\"scope\":\"single-transition-proximity-only\",\"generationVersion\":4,\"seed\":\""<<seed<<"\",\"days\":"<<days<<",\"initialChunks\":"<<footprint.size()
             <<",\"hourlyPaths\":"<<hours<<",\"midnights\":"<<midnights<<",\"animalScans\":"<<animalScans
             <<",\"alreadyNear\":"<<near<<",\"exposureHours\":"<<exposureHours<<",\"branchDifferent\":"<<different
             <<",\"sameSchedule\":";row(totalA);std::cout<<",\"withoutProximity\":";row(totalB);
    std::cout<<"}\n";
    }catch(const std::exception& error){
        std::cerr<<"Wildlife proximity audit failed: "<<error.what()<<'\n';
        return 1;
    }
}

