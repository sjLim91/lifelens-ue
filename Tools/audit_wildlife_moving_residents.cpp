#include "lifelens/Simulation.h"
#include "lifelens/WildlifeEcology.h"
#include <algorithm>
#include <array>
#include <charconv>
#include <cstdint>
#include <cstring>
#include <iostream>
#include <limits>
#include <map>
#include <set>
#include <stdexcept>
#include <tuple>
#include <vector>

using namespace lifelens;
namespace {
using Count=std::int64_t;
using Animals=std::map<std::uint64_t,WildlifeAnimal>;
using People=std::map<CharacterId,GridPos>;
using ResourceKey=decltype(ResourceNode::id);

void require(bool yes,const char* msg){if(!yes)throw std::runtime_error(msg);}
bool samePos(GridPos a,GridPos b){return a.x==b.x&&a.y==b.y;}
int distance(GridPos a,GridPos b){return std::abs(a.x-b.x)+std::abs(a.y-b.y);}
People people(const Simulation& sim){
    People out;
    for(const auto& c:sim.world().characters){
        GridPos pos{};
        if(c.alive&&sim.runtimePosition(c.id,pos))require(out.emplace(c.id,pos).second,"duplicate resident");
    }
    return out;
}
Animals animals(const std::vector<WildlifePopulation>& pools){
    Animals out;
    for(const auto& pool:pools)for(const auto& a:pool.animals)if(a.alive){
        require(chunkCoordForGrid(a.position)==pool.habitat.coord,"unexpected wildlife chunk crossing");
        require(out.emplace(a.id,a).second,"duplicate animal");
    }
    return out;
}
bool equalAnimals(const Animals& a,const Animals& b){
    if(a.size()!=b.size())return false;
    for(const auto& entry:a){
        const auto it=b.find(entry.first);
        if(it==b.end()) return false;
        const auto& p=entry.second;const auto& q=it->second;
        if(!samePos(p.position,q.position)||std::tie(p.species,p.sex,p.ageDays,p.hunger01)!=
                   std::tie(q.species,q.sex,q.ageDays,q.hunger01))return false;
    }
    return true;
}
int category(MaterialKind m){
    if(m==MaterialKind::PlantFood) return 0;
    if(m==MaterialKind::Fiber) return 1;
    if(m==MaterialKind::Wood) return 2;
    return -1;
}
struct Ledger {
    Count births=0,natural=0,predation=0,feed=0;
    std::array<Count,3> removed{};
};
bool equalLedger(const Ledger& a,const Ledger& b){
    return std::tie(a.births,a.natural,a.predation,a.feed,a.removed)==
           std::tie(b.births,b.natural,b.predation,b.feed,b.removed);
}
void add(Ledger& a,const Ledger& b){
    a.births+=b.births;a.natural+=b.natural;a.predation+=b.predation;a.feed+=b.feed;
    for(std::size_t i=0;i<a.removed.size();++i)a.removed[i]+=b.removed[i];
}
struct Branch{Animals after; Ledger ledger; std::vector<int> nodeStocks;};
Branch branch(std::vector<WildlifePopulation> pools,std::vector<ResourceNode> nodes,
              const std::vector<GridPos>& coords,int minute,const Animals& before){
    const bool midnight=minute%1440==0;
    const auto saved=nodes;
    Branch out;
    for(auto& p:pools){
        if(midnight){
            const auto r=stepWildlifeDay(p,minute/1440,coords,&nodes);
            require(r.advanced,"daily transition skipped");
            out.ledger.births+=r.births;out.ledger.natural+=r.naturalDeaths;
            out.ledger.predation+=r.predationDeaths;out.ledger.feed+=r.foraged;
        }else stepWildlifeHour(p,minute/60,coords,&nodes);
    }
    out.after=animals(pools);
    require(static_cast<Count>(before.size())+out.ledger.births-out.ledger.natural-
        out.ledger.predation==static_cast<Count>(out.after.size()),"wildlife headcount failed");
    std::set<ResourceKey> ids;
    for(std::size_t i=0;i<nodes.size();++i){
        const auto& n=nodes[i];const auto& p=saved[i];
        require(n.id==p.id&&ids.insert(n.id).second,"invalid resource identity");
        require(n.quantity>=0&&n.quantity<=p.quantity,"invalid stock change");
        const auto target=category(n.material);
        if(target>=0)out.ledger.removed[target]+=p.quantity-n.quantity;
        else require(n.quantity==p.quantity,"unrelated resource consumed");
        out.nodeStocks.push_back(n.quantity);
    }
    return out;
}
struct Counts{
    Count residentMoves=0,hours=0,midnights=0,nearHours=0,branchDifferent=0;
    Count naturalFishMoves=0,naturalLandMoves=0,naturalLandEnterWet=0;
    Count actualAgreementSamples=0,actualAgreement=0,movingNearHours=0;
};
void writePos(GridPos p){std::cout<<"["<<p.x<<","<<p.y<<"]";}
void writeLedger(const Ledger& x){
    std::cout<<"{\"births\":"<<x.births<<",\"naturalDeaths\":"<<x.natural
             <<",\"predationDeaths\":"<<x.predation<<",\"feedingEvents\":"<<x.feed
             <<",\"removedPlantFiberWood\":["<<x.removed[0]<<","<<x.removed[1]<<","<<x.removed[2]<<"]}";
}
template<class T> bool number(const char* s,T& n){
    const auto stop=s+std::strlen(s);const auto result=std::from_chars(s,stop,n);
    return result.ptr==stop&&result.ec==std::errc{};
}
}
int main(int argc,char** argv){
    WorldSeed seed=0;int days=0;
    if(argc!=3||!number(argv[1],seed)||seed==0||!number(argv[2],days)||days<1||days>365){
        std::cerr<<"Usage: audit_wildlife_moving_residents <seed> <days 1..365>\n";return 2;
    }
    try{
    Simulation sim(seed,0,4);sim.setupNewGame();
    const int start=sim.world().minute,stop=start+days*1440;
    const auto initial=people(sim);
    People prior=initial;
    Counts n;
    Ledger realTotals,farTotals;
    std::set<CharacterId> observedResidents;
    bool example=false;
    while(sim.world().minute<stop){
        const int at=sim.world().minute+1;
        if(at%60){sim.step();continue;}
        const auto pools=sim.world().wildlifePopulations;
        const auto before=animals(pools);
        auto nodes=sim.world().resourceNodes;
        for(auto& node:nodes){node.ecologyMinute=at;node.ensureTrees();}
        sim.step();
        const auto current=people(sim);
        std::vector<GridPos> real,far;
        std::set<CharacterId> moving;
        int maxX=0;
        for(const auto& item:before)maxX=std::max(maxX,item.second.position.x);
        require(maxX<std::numeric_limits<int>::max()-128,"far control outside supported coordinate");
        for(const auto& person:current){
            const auto id=person.first;const auto pos=person.second;
            observedResidents.insert(id);real.push_back(pos);far.push_back({maxX+128,pos.y});
            if(const auto it=prior.find(id);it!=prior.end()&&!samePos(it->second,pos)){
                ++n.residentMoves;moving.insert(id);
            }
        }
        bool near=false,movingNear=false;
        for(const auto& pool:pools)for(const auto& a:pool.animals)if(a.alive){
            // At hourly boundaries, resident presence can also affect hungry
            // predators and veto a next-cell forage step just outside normal
            // avoidance range. Midnight uses the ordinary current-cell radius.
            const auto avoidance=wildlifeHumanAvoidanceRadius(a.species);
            const auto radius=at%1440&&avoidance>0
                ? std::max(avoidance+1,wildlifeHungryHumanPursuitRadius(pool,a)) : avoidance;
            const auto inEnvelope=[&](GridPos pos){return radius>0&&distance(a.position,pos)<=radius;};
            for(const auto& p:far)require(!inEnvelope(p),"separation control left a nearby resident");
            for(const auto& person:current)if(inEnvelope(person.second)){
                near=true;
                movingNear|=moving.count(person.first)>0;
            }
        }
        const auto observed=branch(pools,nodes,real,at,before);
        const auto separated=branch(pools,nodes,far,at,before);
        if(n.hours%24==0){
            const auto empty=branch(pools,nodes,{},at,before);
            require(equalAnimals(empty.after,separated.after)&&equalLedger(empty.ledger,separated.ledger)
                &&empty.nodeStocks==separated.nodeStocks,"far control is not neutral");
        }
        const bool difference=!equalAnimals(observed.after,separated.after)||
            !equalLedger(observed.ledger,separated.ledger)||observed.nodeStocks!=separated.nodeStocks;
        if(!near)require(!difference,"nonoverlap generated treatment effect");

        const auto& actualPools=sim.world().wildlifePopulations;
        const auto actual=animals(actualPools);
        std::set<ChunkCoord> originalChunks,currentChunks;
        for(const auto& p:pools)originalChunks.insert(p.habitat.coord);
        for(const auto& p:actualPools){
            currentChunks.insert(p.habitat.coord);
            const auto h=wildlifeHydrology(p);
            for(const auto& a:p.animals)if(a.alive){
                const auto it=before.find(a.id);
                if(it==before.end()||samePos(it->second.position,a.position))continue;
                require(a.species==it->second.species,"animal identity changed species");
                if(a.species==WildlifeSpecies::FreshwaterFish){
                    require(isFreshSurfaceWater(h)&&surfaceWaterGroundContainsGrid(h,it->second.position)&&
                        surfaceWaterGroundContainsGrid(h,a.position)&&distance(it->second.position,a.position)==1,
                        "fish moved outside native freshwater cardinal adjacency");
                    ++n.naturalFishMoves;
                }else{
                    if(surfaceWaterGroundContainsGrid(h,a.position)&&
                        !surfaceWaterGroundContainsGrid(h,it->second.position))++n.naturalLandEnterWet;
                    ++n.naturalLandMoves;
                }
            }
        }
        if(at%1440&&currentChunks==originalChunks){
            ++n.actualAgreementSamples;
            n.actualAgreement+=equalAnimals(observed.after,actual);
        }
        if(!example&&difference&&movingNear){
            for(const auto& item:before){
                const auto a=observed.after.find(item.first), b=separated.after.find(item.first),c=actual.find(item.first);
                if(a==observed.after.end()||b==separated.after.end()||c==actual.end()||
                   samePos(a->second.position,b->second.position)||!samePos(a->second.position,c->second.position))continue;
                for(const auto& person:current)if(moving.count(person.first)&&
                    wildlifeResidentClose(item.second,{person.second})){
                    std::cout<<"{\"kind\":\"corroborated-movement\",\"seed\":"<<seed
                             <<",\"minute\":"<<at<<",\"residentId\":\""<<person.first
                             <<"\",\"animalId\":\""<<item.first<<"\",\"species\":"
                             <<static_cast<int>(item.second.species)<<",\"residentFrom\":";
                    writePos(prior.at(person.first));std::cout<<",\"residentTo\":";writePos(person.second);
                    std::cout<<",\"animalFrom\":";writePos(item.second.position);
                    std::cout<<",\"actualAndProximateTo\":";writePos(c->second.position);
                    std::cout<<",\"separatedTo\":";writePos(b->second.position);std::cout<<"}\n";
                    example=true;break;
                }
                if(example)break;
            }
        }
        prior=current;++n.hours;n.midnights+=(at%1440==0);n.nearHours+=near;
        n.movingNearHours+=movingNear;n.branchDifferent+=difference;
        add(realTotals,observed.ledger);add(farTotals,separated.ledger);
    }
    std::cout<<"{\"kind\":\"summary\",\"scope\":\"natural-residents-one-boundary-paired-replay\",\"seed\":"
        <<seed<<",\"daysElapsed\":"<<days<<",\"startingMinute\":"<<start
        <<",\"endingMinute\":"<<stop<<",\"hours\":"<<n.hours<<",\"midnights\":"<<n.midnights
        <<",\"residentIds\":"<<observedResidents.size()<<",\"residentHourMoves\":"<<n.residentMoves
        <<",\"nearHours\":"<<n.nearHours<<",\"movingNearHours\":"<<n.movingNearHours
        <<",\"differentHours\":"<<n.branchDifferent<<",\"naturalFishMoves\":"<<n.naturalFishMoves
        <<",\"naturalLandMoves\":"<<n.naturalLandMoves<<",\"naturalLandEnterWet\":"<<n.naturalLandEnterWet
        <<",\"actualAgreement\":"<<n.actualAgreement<<",\"actualAgreementSamples\":"<<n.actualAgreementSamples
        <<",\"proximate\":";writeLedger(realTotals);std::cout<<",\"separated\":";writeLedger(farTotals);
    std::cout<<"}\n";
    }catch(const std::exception& e){std::cerr<<"B-04: "<<e.what()<<"\n";return 1;}
}
