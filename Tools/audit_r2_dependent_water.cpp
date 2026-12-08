#include <iostream>
#include <stdexcept>
#include "lifelens/ArtifactInvention.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
using namespace lifelens;

static void check(bool ok,const char* message){if(!ok)throw std::runtime_error(message);}
static int stock(const World& world,ResourceNodeId id){
    for(const auto& n:world.resourceNodes)if(n.id==id)return n.quantity;
    return -1;
}
static std::vector<std::uint8_t> save(const SimulationStateSnapshot& snapshot){
    std::vector<std::uint8_t> bytes;std::string error;
    if(!encodeSimulationSnapshot(snapshot,bytes,&error))throw std::runtime_error(error);
    return bytes;
}
static const Character& get(const World& world,CharacterId id){
    for(const auto& resident:world.characters)if(resident.id==id)return resident;
    throw std::runtime_error("missing resident");
}
int main() try {
  constexpr std::uint64_t seed=707070;
  const ArtifactDesign bowl{{{MaterialKind::Clay,ArtifactShape::Bowl,ArtifactJoint::Integral,2}}};
  const auto designId=artifactDesignId(bowl);
  Simulation initial(seed);initial.setupNewGame();
  auto start=initial.captureSnapshot();
  const auto parent=start.world.characters[0].id;
  const auto caregiver=start.world.characters[1].id;
  for(auto& resident:start.world.characters){
      resident.needs={.05,.05,.05,.05,.05};
      if(resident.id!=caregiver)resident.alive=false;
  }
  auto& adult=start.world.characters[1];
  adult.personality.curiosity=.45;adult.civilization.craftingSkill=.9;
  adult.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Clay,12,.6,1});
  auto* known=rememberArtifactDesign(adult,bowl,start.world.minute,caregiver,caregiver,ArtifactKnowledgeSource::Experiment);
  check(known!=nullptr,"known design could not be set");known->trials=known->successes=1;known->confidence=.75;

  GridPos home{},access{};
  ResourceNodeId source=0;
  for(const auto& node:start.world.resourceNodes){
    if(node.material!=MaterialKind::Water||node.quantity<=0||
       !resolveCivilizationResourceAccessGridPosition(start.world,node.id,access))continue;
    for(const auto offset:{GridPos{6,0},GridPos{-6,0},GridPos{0,6},GridPos{0,-6}}){
       home={access.x+offset.x,access.y+offset.y};
       std::vector<GridPos> outgoing,returning;
       if(coreGroundTraversable(start.world,home)&&
          buildCoreGroundRoute(start.world,home,access,1,outgoing)&&
          buildCoreGroundRoute(start.world,access,home,1,returning)){
          source=node.id;break;
       }
    }
    if(source)break;
  }
  check(source!=0,"no generated water with a valid controlled home route");
  auto& r=start.runtime.at(caregiver);
  r.pos=home;r.goal=Goal::Idle;r.plan={{ActionType::Idle,0,120}};r.actionIndex=0;
  Character baby;
  baby.id=9001;baby.name="CarePriorityBaby";baby.sex=Sex::Female;
  baby.alive=true;baby.hasBirthMinute=true;baby.birthMinute=start.world.minute;
  baby.lifeStage=LifeStage::Baby;baby.parentIds={parent,caregiver};baby.civilization.character=baby.id;
  baby.needs={.10,.96,.10,.10,.10};baby.development.health=1;
  baby.development.attachment=.70;baby.development.emotionalSecurity=.70;
  applyLifeStageProfile(baby,LifeStage::Baby);
  start.world.characters.push_back(baby);
  SimulationRuntimeSnapshot childRuntime;childRuntime.pos=home;start.runtime.emplace(baby.id,childRuntime);
  check(start.genealogy.registerBirth(baby.id,parent,caregiver),"cannot establish dependent");
  auto& toChild=start.relationships.getOrCreate(caregiver,baby.id);
  toChild.affection=.92;toChild.commitment=.90;toChild.comfort=.88;
  auto& toParent=start.relationships.getOrCreate(baby.id,caregiver);
  toParent.affection=.80;toParent.comfort=.82;

  for(int arm=0;arm<4;++arm){
    auto trial=start;
    auto& inventory=trial.world.characters[1].civilization.inventory;
    if(arm==1){
      PhysicalArtifact artifact;artifact.id=318239;artifact.creator=caregiver;artifact.createdMinute=start.world.minute;
      artifact.design=bowl;artifact.durability=measureArtifact(bowl).durability;
      inventory.artifacts.push_back(artifact);
    }else if(arm==2)inventory.add({ItemKind::SimpleContainer,MaterialKind::Unknown,1,.70,1});
    if(arm==3)trial.runtime.at(caregiver).plan.clear();
    check(emptySimpleContainerCount(inventory)==(arm==1||arm==2),"wrong starting capacity");
    Simulation sim(seed), replay(seed);
    SimulationStateSnapshot decoded;std::string error;
    check(decodeSimulationSnapshot(save(trial),decoded,&error),"decode failed");
    if(!sim.restoreSnapshot(trial,&error)||!replay.restoreSnapshot(decoded,&error))throw std::runtime_error(error);
    std::vector<CoreContextOutcomeEvent> receipts;
    sim.onCoreContextOutcome([&](const CoreContextOutcomeEvent& event){receipts.push_back(event);});
    int firstGather=-1, firstCarry=-1, firstFeed=-1, feedCompleted=-1, waterBeforeGather=-1, waterAfterGather=-1;
    int compose=0, ownDrink=0, movement=0;
    ResourceNodeId waterNode=0;
    GridPos fetch{},prev=home,predictedReturn{};
    std::uint64_t gatherToken=0,feedToken=0,composeToken=0;
    double beforeFeed=-1,afterFeed=-1;
    for(int tick=1;tick<=90;++tick){
      const double oldThirst=get(sim.world(),baby.id).needs.thirst;
      const int preWater=waterNode?stock(sim.world(),waterNode):-1;
      sim.step();replay.step();
      GridPos now;check(sim.runtimePosition(caregiver,now),"caregiver position absent");
      movement+=manhattan(prev,now);prev=now;
      const auto state=sim.captureSnapshot();const auto& rt=state.runtime.at(caregiver);
      const auto& p=rt.pendingContext;
      ownDrink+=rt.goal==Goal::Drink;
      if(firstGather<0&&p.active()&&p.kind==ContextActionKind::Civilization&&p.civilization.intent==CivilizationIntent::Gather&&p.civilization.material==MaterialKind::Water){
         firstGather=tick;gatherToken=p.token;waterNode=p.civilization.resourceNode;fetch=p.targetPos;
      }
      if(p.active()&&p.kind==ContextActionKind::Civilization&&p.civilization.intent==CivilizationIntent::Experiment&&p.civilization.experiment==ExperimentKind::ComposeMaterials&&p.civilization.resourceNode==designId&&p.token!=composeToken){++compose;composeToken=p.token;}
      const int carried=portableWaterCount(get(state.world,caregiver).civilization.inventory);
      if(firstCarry<0&&carried>0){
         firstCarry=tick;waterBeforeGather=preWater;waterAfterGather=stock(state.world,waterNode);
         check(firstGather>=0 && waterBeforeGather-waterAfterGather==1,"carry without exact resource debit");
         check(manhattan(now,fetch)<=1,"remote water acquisition");
      }
      if(firstFeed<0&&p.active()&&p.kind==ContextActionKind::Parenting&&p.parentingTarget==baby.id&&p.parentingAction==ParentingAction::Feed){
         firstFeed=tick; feedToken=p.token;predictedReturn=p.targetPos;
      }
      for(const auto& e:receipts)if(e.actor==caregiver&&e.target==baby.id&&e.token==feedToken&&e.code==CoreContextOutcomeCode::ParentingPerformed){
         feedCompleted=tick;beforeFeed=oldThirst;afterFeed=get(state.world,baby.id).needs.thirst;
         check(firstCarry>=0&&carried==0&&afterFeed<beforeFeed,"feeding must use acquired water");
         check(manhattan(now,predictedReturn)<=1&&manhattan(predictedReturn,home)==0,"remote dependent provision");
         break;
      }
      receipts.clear();
      if(feedCompleted>=0)break;
    }
    check(save(sim.captureSnapshot())==save(replay.captureSnapshot()),"byte replay mismatch");
    const auto& finalActor=get(sim.world(),caregiver);
    check(ownDrink==0,"care was driven by personal drink instead of real dependent need");
    if(arm==0)check(feedCompleted<0&&firstGather<0&&firstCarry<0,"knowledge alone must not bypass physical stock");
    if(arm==1||arm==2)check(feedCompleted>=0 && firstGather>=0 && firstCarry>=0,"physical vessel did not complete the admitted route");
    int craftReceipts=0, useReceipts=0;
    for(const auto& e:finalActor.civilization.invention.ledger){
       craftReceipts+=(e.kind==ArtifactEventKind::Created||e.kind==ArtifactEventKind::Rediscovered);
       useReceipts+=(e.kind==ArtifactEventKind::Used);
    }
    std::cout<<"seed="<<seed<<" arm="<<(arm==0?"known-only":arm==1?"actual-bowl":arm==2?"legacy-container":"known-no-idle-plan")
             <<" candidate_distance="<<manhattan(access,home)<<" selected_distance="<<(waterNode?manhattan(fetch,home):-1)
             <<" gather="<<firstGather<<" gather_token="<<gatherToken<<" source="<<waterNode
             <<" carry="<<firstCarry<<" stock="<<waterBeforeGather<<"->"<<waterAfterGather
             <<" feed="<<firstFeed<<" feed_token="<<feedToken<<" feed_completed="<<feedCompleted
             <<" thirst="<<beforeFeed<<"->"<<afterFeed<<" movement="<<movement<<" own_drink_ticks="<<ownDrink
             <<" compose_tokens="<<compose<<" craft_receipts="<<craftReceipts<<" artifact_use_receipts="<<useReceipts
             <<" child_final_thirst="<<get(sim.world(),baby.id).needs.thirst
             <<" replay=equal\n";
  }
} catch(const std::exception& e){std::cerr<<"R2 dependent water: "<<e.what()<<'\n';return 1;}
