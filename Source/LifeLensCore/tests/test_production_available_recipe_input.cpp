#include <cstdlib>
#include <iostream>
#include <string>
#include "lifelens/Simulation.h"
#include "lifelens/CoreNavigation.h"
#include "lifelens/SimulationSnapshotCodec.h"
using namespace lifelens;
static void req(bool x,const char* why){if(!x){std::cerr<<why<<"\n";std::exit(1);}}
static std::vector<std::uint8_t> encode(const Simulation& sim){
    std::vector<std::uint8_t> bytes;std::string e;
    if(!encodeSimulationSnapshot(sim.captureSnapshot(),bytes,&e)){std::cerr<<e<<'\n';std::exit(1);}return bytes;
}
static Character& first(Simulation& sim){return sim.world().characters.front();}
static ResourceNode& source(Simulation& sim,ResourceNodeId id){
    for(auto& n:sim.world().resourceNodes)if(n.id==id)return n;
    std::abort();
}
constexpr ResourceNodeId StoneA=9000201, WoodB=9000202, StoneC=9000203;
static Simulation fixture(){
    auto rules=DefaultSimulationRuleset;
    rules.needs.hungerPerMinute=rules.needs.thirstPerMinute=rules.needs.sleepPerMinute=0;
    rules.needs.bladderPerMinute=rules.needs.hygienePerMinute=0;
    Simulation sim(874213954,0,CurrentWorldGenerationVersion,rules);sim.setupNewGame();
    sim.world().wildlifePopulations.clear();sim.world().wildlifeEnabled=false;
    for(auto& c:sim.world().characters){
        c.needs={.03,.03,.03,.03,.03};
        if(c.id!=first(sim).id)c.alive=false;
    }
    auto& actor=first(sim);
    actor.civilization.inventory=Inventory{};
    actor.civilization.inventory.add({ItemKind::Cordage,MaterialKind::Fiber,1,.6,1});
    actor.civilization.knowledge=KnowledgeState{};
    actor.civilization.knowledge.learn(TechniqueId::StoneHammer,KnowledgeLevel::Reproducible,1);
    for(auto& n:sim.world().resourceNodes){n.quantity=0;n.regenerationPerDay=0;for(auto& t:n.trees)t.remainingWood=0;}
    GridPos from{};req(sim.runtimePosition(actor.id,from),"actor position");
    GridPos wood{};bool reachable=false;
    for(int d=3;d<=5&&!reachable;++d)for(auto off:{GridPos{d,0},GridPos{-d,0},GridPos{0,d},GridPos{0,-d}}){
        GridPos p{from.x+off.x,from.y+off.y};std::vector<GridPos> route;
        if(coreGroundTraversable(sim.world(),p)&&buildCoreGroundRoute(sim.world(),from,p,1,route)&&!route.empty()){
            wood=p;reachable=true;break;
        }
    }
    req(reachable,"wood footprint");
    const auto node=[](ResourceNodeId id, MaterialKind material,GridPos pos,int q){
        ResourceNode n;n.id=id;n.material=material;n.quantity=q;n.maxQuantity=20;n.pos=pos;n.renewable=false;return n;
    };
    sim.world().resourceNodes.push_back(node(StoneA,MaterialKind::Stone,from,20));
    sim.world().resourceNodes.push_back(node(WoodB,MaterialKind::Wood,wood,20));
    sim.world().resourceNodes.push_back(node(StoneC,MaterialKind::Stone,wood,0));
    const auto request=sim.observeCognitiveRequest(actor.id,CognitiveTriggerKind::Reflection);
    CognitiveProposal p;p.actor=actor.id;p.intent=CognitiveIntentKind::CraftUsefulTools;p.priority=.96;
    req(sim.acceptCognitiveProposal(request,p,"controlled-a02","existing recipe"),"accept existing craft");
    return sim;
}
int main(int argc,char** argv){
    const bool changed=argc==1||std::string(argv[1])=="1";
    auto seed=fixture();
    const auto id=first(seed).id;
    seed.step();
    const auto* p=seed.residentProductionPlan(id);
    if(!p||p->steps.empty()){std::cerr<<"no plan";return 2;}
    std::cout<<"initial "<<int(p->target)<<','<<int(p->steps.front().material)<<','<<p->steps.front().source<<"\n";
    req(p->target==TechniqueId::StoneHammer&&p->steps.front().source==StoneA,"genuine StoneHammer goal/StoneA");
    const auto token=p->id;const auto deadline=p->expiresMinute;
    source(seed,StoneA).quantity=0;
    const auto shared=seed.captureSnapshot();
    for(bool wood:{true,false}){
        Simulation sim(1,0,CurrentWorldGenerationVersion,seed.ruleset()),replay(1,0,CurrentWorldGenerationVersion,seed.ruleset());
        req(sim.restoreSnapshot(shared),"restore matching plan");
        if(!wood){auto& depleted=source(sim,WoodB);depleted.quantity=0;for(auto& tree:depleted.trees)tree.remainingWood=0;}
        SimulationStateSnapshot state;std::string e;
        if(!decodeSimulationSnapshot(encode(sim),state,&e)){std::cerr<<e<<'\n';std::exit(1);}
        req(replay.restoreSnapshot(state),"save/reload");
        GridPos initial{};sim.runtimePosition(id,initial);
        bool moved=false,woodTaken=false;
        for(int n=0;n<37;++n){
            sim.step();replay.step();req(encode(sim)==encode(replay),"deterministic save");
            const auto* plan=sim.residentProductionPlan(id);
            req(plan&&plan->id==token&&plan->expiresMinute==deadline,"same original contract");
            GridPos here{};sim.runtimePosition(id,here);moved|=!sameGridPos(here,initial);
            if(plan->steps.size()>1&&plan->steps[1].material==MaterialKind::Wood&&plan->steps[1].source==WoodB
               &&plan->steps[1].result==CognitiveStepResult::Succeeded){
                woodTaken=true;break;
            }
            if(!plan->open())break;
        }
        p=sim.residentProductionPlan(id);
        std::cout<<"wood "<<wood<<" changed "<<changed<<" pstate "<<int(p->state)<<" preason "<<int(p->reason)<<" steps "<<p->steps.size()<<" moved "<<moved<<" woodTaken "<<woodTaken<<" woodQty "<<source(sim,WoodB).quantity<<"\n";
        req(p->steps.front().reason==ProductionPlanReason::SourceExhausted,"actual first loss classified");
        req(woodTaken==(wood&&changed),"old/new distinction");
        if(woodTaken){
            req(moved&&source(sim,WoodB).quantity==19,"real relocation and exact one-unit source debit");
            req(first(sim).civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Wood)==1,"carried raw stock");
            req(first(sim).civilization.inventory.count(ItemKind::StoneHammer,MaterialKind::Stone)==0,"no imaginary tool");
            // Controlled restock of a different real quarry before the next decision.
            source(sim,StoneC).quantity=20;source(replay,StoneC).quantity=20;
            for(int n=0;n<45&&sim.residentProductionPlan(id)->open();++n){
                sim.step();replay.step();req(encode(sim)==encode(replay),"completion replay");
            }
            req(sim.residentProductionPlan(id)->state==ProductionPlanState::Completed,"real final craft");
            req(first(sim).civilization.inventory.count(ItemKind::StoneHammer,MaterialKind::Stone)==1,"one crafted Hammer");
            req(sim.residentProductionPlan(id)->steps.back().intent==CivilizationIntent::Craft,"native final craft receipt");
            req(source(sim,StoneC).quantity==18,"native quarry debit");
            req(first(sim).civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Wood)==0,"held Wood consumed by recipe");
            std::cout<<"crafted one native StoneHammer: stone source 20->18; stock conserved; replay exact\n";
        }else{
            req(p->reason==ProductionPlanReason::NoFeasibleStep,"no fake available input");
            req(p->steps.size()==1,"no additional owned tool step");
        }
    }
}