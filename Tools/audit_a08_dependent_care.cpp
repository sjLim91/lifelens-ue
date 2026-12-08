#include <cassert>
#include <iostream>
#include <stdexcept>
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
using namespace lifelens;
static void check(bool x,const char* why){if(!x)throw std::runtime_error(why);}
static Character& find(World& w,CharacterId id){for(auto& c:w.characters)if(c.id==id)return c;throw std::runtime_error("missing actor");}
static ResourceNode& node(World& w,ResourceNodeId id){for(auto& n:w.resourceNodes)if(n.id==id)return n;throw std::runtime_error("missing source");}
struct Fixture {
    SimulationStateSnapshot state;
    CharacterId caregiver=0,child=9001;
    ResourceNodeId source=0;
    GridPos home{},access{};
};
static Fixture makeFixture(){
    Simulation initial(707070,0,4);initial.setupNewGame();
    Fixture f;f.state=initial.captureSnapshot();auto& s=f.state;
    const auto parent=s.world.characters[0].id;
    f.caregiver=s.world.characters[1].id;
    for(auto& c:s.world.characters){c.needs={.05,.05,.05,.05,.05};c.alive=c.id==f.caregiver;}
    auto& actor=find(s.world,f.caregiver);
    actor.civilization.inventory.add({ItemKind::SimpleContainer,MaterialKind::Unknown,1,.7,1});
    actor.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::PlantFood,1,.7,1});
    for(const auto& n:s.world.resourceNodes){
        if(n.material!=MaterialKind::Water||n.quantity<=0||
           !resolveCivilizationResourceAccessGridPosition(s.world,n.id,f.access))continue;
        for(const auto d:{GridPos{18,0},GridPos{-18,0},GridPos{0,18},GridPos{0,-18}}){
            f.home={f.access.x+d.x,f.access.y+d.y};
            std::vector<GridPos> outbound,inbound;
            if(coreGroundTraversable(s.world,f.home)&&buildCoreGroundRoute(s.world,f.home,f.access,1,outbound)
               &&buildCoreGroundRoute(s.world,f.access,f.home,1,inbound)&&outbound.size()>8){f.source=n.id;break;}
        }
        if(f.source)break;
    }
    check(f.source!=0,"no generated source with route");
    for(auto& n:s.world.resourceNodes)if(n.material==MaterialKind::Water&&n.id!=f.source){
        n.quantity=0;n.regenerationPerDay=0;
    }
    auto& rt=s.runtime.at(f.caregiver);rt.pos=f.home;rt.plan.clear();rt.actionIndex=0;rt.goal=Goal::Idle;
    Character child;child.id=f.child;child.name="RouteCareBaby";child.sex=Sex::Female;
    child.alive=true;child.lifeStage=LifeStage::Baby;child.hasBirthMinute=true;child.birthMinute=s.world.minute;
    child.parentIds={parent,f.caregiver};child.civilization.character=child.id;
    child.needs={.05,.96,.05,.05,.05};child.development.health=1;applyLifeStageProfile(child,LifeStage::Baby);
    s.world.characters.push_back(child);SimulationRuntimeSnapshot cr;cr.pos=f.home;s.runtime.emplace(child.id,cr);
    check(s.genealogy.registerBirth(child.id,parent,f.caregiver),"child genealogy invalid");
    auto& rel=s.relationships.getOrCreate(f.caregiver,child.id);rel.affection=rel.commitment=rel.comfort=.95;
    return f;
}
static void restore(Simulation& s,const SimulationStateSnapshot& state){
    std::string error;if(!s.restoreSnapshot(state,&error))throw std::runtime_error(error);
}
static std::vector<std::uint8_t> encode(const SimulationStateSnapshot& s){
    std::vector<std::uint8_t> b;std::string e;
    if(!encodeSimulationSnapshot(s,b,&e))throw std::runtime_error(e);
    return b;
}
int main(int argc,char** argv) try {
    check(argc==2,"expected baseline/candidate flag");
    const bool fix=std::string(argv[1])=="1";
    const auto common=makeFixture();
    for(int lane=0;lane<7;++lane){
      auto scenario=common;
      auto& actor=find(scenario.state.world,scenario.caregiver);
      auto& child=find(scenario.state.world,scenario.child);
      child.needs={.4248,.74149,.675576,.539968,.282436}; // sampled from actual baseline before sleep receipt
      actor.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Water,1,.7,1});
      if(lane==1){
          std::swap(child.parentIds.front(),child.parentIds.back());
          actor.civilization.inventory=Inventory{};
      }
      if(lane==2){
          actor.civilization.inventory=Inventory{};
          actor.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::PlantFood,1,.7,1});
      }
      if(lane==3)child.needs.sleep=.97;
      if(lane==4){
          child.development.health=.10;
          child.development.stress=.98;
      }
      if(lane==5){
          actor.needs.hunger=.99;
          auto& r=scenario.state.runtime.at(actor.id);
          r.plan={{ActionType::Idle,0,30}};r.actionIndex=0;
      }
      if(lane==6)scenario.state.ruleset.utilityAI.urgentThreshold=.85;
      const auto expectedThirst=child.needs.thirst;
      const auto beforeWater=portableWaterCount(actor.civilization.inventory);
      const auto beforeFood=actor.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::PlantFood);
      const auto beforeCaregiverThirst=actor.needs.thirst;
      const auto beforeHealth=child.development.health;
      Simulation sim(707070,0,4,scenario.state.ruleset),replay(707070,0,4,scenario.state.ruleset);
      restore(sim,scenario.state);
      SimulationStateSnapshot decoded;std::string error;
      check(decodeSimulationSnapshot(encode(scenario.state),decoded,&error),"fixture binary decode");
      restore(replay,decoded);
      std::vector<CoreContextOutcomeEvent> receipts;
      std::string action;
      sim.onEvent([&](const std::string& event){
         const std::string wording="cared for RouteCareBaby -> ";
         const auto at=event.find(wording);
         if(at!=std::string::npos &&action.empty())action=event.substr(at+wording.size());
      });
      sim.onCoreContextOutcome([&](const auto& e){if(e.actor==scenario.caregiver&&e.target==scenario.child
           &&e.kind==ContextActionKind::Parenting&&e.code==CoreContextOutcomeCode::ParentingPerformed)receipts.push_back(e);});
      sim.step();replay.step();
      check(encode(sim.captureSnapshot())==encode(replay.captureSnapshot()),"exact native reloaded feed mismatch");
      const auto& a=find(sim.world(),scenario.caregiver);
      const auto& c=find(sim.world(),scenario.child);
      const int water=portableWaterCount(a.civilization.inventory);
      const int food=a.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::PlantFood);
      if(lane!=5)check(receipts.size()==1 && receipts.front().token!=0, "actual matching child receipt missing");
      if(lane<=1 &&fix){
         check(action==(lane==0?"Feed":"Feed nursing")&&c.needs.thirst<expectedThirst-.3,"Feed did not relieve actual matching urgent thirst");
         if(lane==0)check(beforeWater==1&&water==0&&beforeFood==1&&food==0,"Feed did not conserve actual water and food");
         if(lane==1)check(beforeWater==0&&water==0&&beforeFood==0&&food==0&&
             a.needs.thirst>beforeCaregiverThirst+.023,"nursing did not pay its real caregiver cost or fabricated stocks");
      }else{
         check(c.needs.thirst>=expectedThirst &&water==beforeWater,"target food-less/sleep/health/self control wrongly drank");
         if(lane==4)check(action=="HealthCare"&&c.development.health>beforeHealth,"stronger health need did not win");
         if(lane==3)check(action=="PutToSleep"&&c.needs.sleep<.5,"stronger sleep did not win");
         if(lane==6)check(action=="PutToSleep","custom urgency threshold was ignored");
         if(lane==5)check(receipts.empty(),"caregiver critical self need should not lose active work to child");
      }
      std::cout<<"variant="<<fix<<" lane="<<lane<<" action="<<(action.empty()?"none":action)<<" receiver="<<scenario.child
        <<" receipts="<<receipts.size()<<" thirst="<<expectedThirst<<"->"<<c.needs.thirst<<" water="<<beforeWater<<"->"<<water
        <<" food="<<beforeFood<<"->"<<food<<" caregiver_thirst="<<beforeCaregiverThirst<<"->"<<a.needs.thirst
        <<" replay=equal\n";
    }
} catch(const std::exception& e){std::cerr<<e.what()<<'\n';return 1;}
