// Standalone bounded observer for actual #5, seed 874213954, from the retained m805680 save.
// Writes stdout only. "admission_proxy" mirrors the local busy/self guard, not final chosen care.
#include "lifelens/CoreNavigation.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include <algorithm>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <iterator>
#include <stdexcept>
#include <string>
using namespace lifelens;
static const Character& resident(const World& w,CharacterId id){
    for(const auto& c:w.characters)if(c.id==id)return c;
    throw std::runtime_error("missing resident");
}
static int dxy(GridPos a,GridPos b){return std::abs(a.x-b.x)+std::abs(a.y-b.y);}
template<class RuntimeT> static bool prospect(const RuntimeT& r){
    if constexpr(requires{r.gatherProspect.active();})return r.gatherProspect.active();
    return false;
}
static const char* admission(const Character& c,const SimulationRuntimeSnapshot& r,bool critical){
    if(!c.alive||!lifeStageProfile(c.lifeStage).canParent)return "ineligible";
    if(r.dependentEscort.active())return "escorting";
    if(!r.pendingContext.active()&&!prospect(r)&&r.plan.empty())return "free";
    if(!critical)return "ordinary-busy";
    if(r.pendingContext.active()&&r.pendingContext.kind==ContextActionKind::Parenting)return "already-parenting";
    if(c.needs.hunger>=.90||c.needs.thirst>=.90||c.needs.sleep>=.97||c.needs.bladder>=.97)return "busy-self-critical";
    return "interruptible";
}
static void route(const World& w,GridPos from,GridPos goal){
    std::vector<GridPos> cells;
    const bool ok=buildCoreGroundRoute(w,from,goal,1,cells);
    std::cout<<','<<ok<<','<<(ok?static_cast<int>(cells.size()):-1);
}
int main(int argc,char** argv) try {
    if(argc!=2)throw std::runtime_error("usage: care-gap natural-v8.bin");
    std::ifstream f(argv[1],std::ios::binary);
    if(!f)throw std::runtime_error("read checkpoint");
    const std::vector<std::uint8_t> bytes((std::istreambuf_iterator<char>(f)),{});
    SimulationStateSnapshot state;
    std::string e;
    if(!decodeSimulationSnapshot(bytes,state,&e))throw std::runtime_error(e);
    if(state.world.minute!=805680||state.world.seed!=874213954)throw std::runtime_error("wrong clock or seed");
    Simulation sim{state.world.seed,0,4,state.ruleset};
    if(!sim.restoreSnapshot(state,&e))throw std::runtime_error(e);
    const auto* birth=sim.births().find(5);
    if(!birth||birth->parentA!=3||birth->parentB!=1||birth->birthMinute!=805680)throw std::runtime_error("wrong birth record");
    std::cout<<std::setprecision(10);
    const auto momName=resident(sim.world(),3).name,dadName=resident(sim.world(),1).name,babyName=resident(sim.world(),5).name;
    sim.onEvent([&](const std::string& x){
        const auto minute=sim.world().minute;
        if(minute<807950||minute>810300)return;
        if(x.find(momName)!=std::string::npos||x.find(dadName)!=std::string::npos||x.find(babyName)!=std::string::npos
           ||x.find("actor=3 ")!=std::string::npos||x.find("actor=1 ")!=std::string::npos)
            std::cout<<"core_log,"<<minute<<','<<std::quoted(x)<<'\n';
    });
    sim.onCoreContextOutcome([&](const auto& x){
        if(x.target==5&&x.kind==ContextActionKind::Parenting)
            std::cout<<"actual_receipt,"<<x.minute<<','<<x.actor<<','<<x.target<<','<<x.token<<','<<int(x.code)<<'\n';
    });
    std::cout<<"scan_schema,minute,parent,babyHunger,babyThirst,babyHealth,parentHunger,parentThirst,parentSleep,parentBladder,nursingEligible,admission_proxy,parentX,parentY,babyX,babyY,goal,planLeft,token,kind,parentingTarget,material,source,store,routeLeft,routeFailed,waterInBag,foodInBag,emptyVessels,childRouteOK,childRouteLength,nearestStoredWater,storeStock,storeRouteOK,storeRouteLength,nearestNodeWater,nodeStock,nodeRouteOK,nodeRouteLength\n";
    while(sim.world().minute<810301){
        const auto m=sim.world().minute;
        if(m>=807950&&m%5==0){
            const auto s=sim.captureSnapshot();
            const auto& w=s.world;
            const auto& baby=resident(w,5);
            const auto at=s.runtime.at(5).pos;
            const bool critical=requiresDirectCare(baby.lifeStage)
                &&(std::max({baby.needs.hunger,baby.needs.thirst,baby.needs.sleep,baby.needs.bladder,baby.needs.hygiene})>=s.ruleset.utilityAI.urgentThreshold
                   ||baby.development.health<.50);
            for(auto id:{CharacterId{3},CharacterId{1}}){
                const auto& a=resident(w,id);
                const auto& r=s.runtime.at(id);
                const auto& p=r.pendingContext;
                const auto& inv=a.civilization.inventory;
                int storeDist=2147483647,nodeDist=2147483647;
                StorageId store=0;ResourceNodeId node=0;GridPos storeAt{},nodeAt{};int supply=-1,stock=-1;
                for(const auto& v:w.storageSites){
                    GridPos g{};const auto amount=portableWaterCount(v.inventory);
                    if(v.id==0||amount<=0||!resolveCivilizationStorageGridPosition(w,v.id,g))continue;
                    const auto d=dxy(r.pos,g);
                    if(d<storeDist||(d==storeDist&&v.id<store)){storeDist=d;store=v.id;storeAt=g;supply=amount;}
                }
                for(const auto& v:w.resourceNodes){
                    GridPos g{};
                    if(v.id==0||v.material!=MaterialKind::Water||v.quantity<=0||!resolveCivilizationResourceAccessGridPosition(w,v.id,g))continue;
                    const auto d=dxy(r.pos,g);
                    if(d<nodeDist||(d==nodeDist&&v.id<node)){nodeDist=d;node=v.id;nodeAt=g;stock=v.quantity;}
                }
                std::cout<<"scan,"<<m<<','<<id<<','<<baby.needs.hunger<<','<<baby.needs.thirst<<','<<baby.development.health
                    <<','<<a.needs.hunger<<','<<a.needs.thirst<<','<<a.needs.sleep<<','<<a.needs.bladder<<','
                    <<nursingCareAvailable(a,baby)<<','<<admission(a,r,critical)<<','<<r.pos.x<<','<<r.pos.y<<','<<at.x<<','<<at.y
                    <<','<<int(r.goal)<<','<<(r.plan.size()-std::min(r.plan.size(),r.actionIndex))
                    <<','<<p.token<<','<<int(p.kind)<<','<<p.parentingTarget<<','<<int(p.civilization.material)
                    <<','<<p.civilization.resourceNode<<','<<p.civilization.storage
                    <<','<<(r.navigationRoute.size()-std::min(r.navigationRoute.size(),r.navigationRouteIndex))
                    <<','<<r.navigationRouteFailed<<','<<portableWaterCount(inv)
                    <<','<<inv.count(ItemKind::RawMaterial,MaterialKind::PlantFood)<<','<<emptySimpleContainerCount(inv);
                route(w,r.pos,at);
                std::cout<<','<<store<<','<<supply;
                if(store)route(w,r.pos,storeAt);else std::cout<<",0,-1";
                std::cout<<','<<node<<','<<stock;
                if(node)route(w,r.pos,nodeAt);else std::cout<<",0,-1";
                std::cout<<'\n';
            }
        }
        sim.step();
    }
} catch(const std::exception& e){std::cerr<<e.what()<<'\n';return 2;}
