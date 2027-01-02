#include "lifelens/Simulation.h"
#include "fixtures/native_2041_v4.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/ArtifactApprenticeship.h"
#include "lifelens/ToolEffectiveness.h"
#include <cassert>
#include <iostream>
using namespace lifelens;

// Controlled fixture. Supply family, trust, the original vessel and two
// later meetings, but never a teaching/production token or a learner's clay.
int main(){
 Simulation sim(2041,0,4);restoreNative2041(sim);
 auto s=sim.captureSnapshot();s.world.minute=494;
 auto& ch=s.world.characters;
 auto& parent=ch[0];auto& child=ch[1];auto& peer=ch[2];
 const auto home=s.runtime.at(parent.id).pos;
 assert(s.genealogy.registerBirth(child.id,parent.id,ch[3].id));
 child.lifeStage=LifeStage::Teen;child.hasBirthMinute=true;child.birthMinute=580-18*LifeMinutesPerYear;
 for(auto& c:ch){
  s.runtime.at(c.id).pos=home;c.needs={.05,.05,.05,.05,.05};
  c.personality.openness=.9;c.personality.curiosity=.1;c.civilization.craftingSkill=.95;
 }
 for(auto pair:{std::pair{child.id,parent.id},std::pair{peer.id,child.id}}){
   auto& r=s.relationships.getOrCreate(pair.first,pair.second);
   r.trust=r.respect=r.familiarity=r.comfort=.99;
 }
 ArtifactDesign bowl{{{MaterialKind::Clay,ArtifactShape::Bowl,ArtifactJoint::Integral,3}}};
 const auto id=artifactDesignId(bowl);
 auto& inv=parent.civilization.inventory;
 inv.artifacts.push_back({777,parent.id,400,bowl,measureArtifact(bowl).durability});
 auto* t=rememberArtifactDesign(parent,bowl,400,parent.id,parent.id,ArtifactKnowledgeSource::Experiment);
 t->successes=t->trials=1;
 for(int m:{420,450}){
  GatherToolUseProfile tool;
  assert(consumeGatherToolUse(inv,MaterialKind::Water,&tool));
  rememberArtifactUse(parent,tool.artifactId,m,1,false);
 }
 std::string error;
 assert(child.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Clay)==0);
 assert(peer.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Clay)==0);
 for(bool distant:{false,true}){
  auto denied=s;
  if(distant)denied.runtime.at(2).pos.x+=10;
  else denied.relationships.getOrCreate(2,1)=Relationship{2,1};
  assert(sim.restoreSnapshot(denied,&error));sim.step();
  assert(sim.captureSnapshot().runtime.at(1).pendingContext.knowledgeTeachingTarget!=2);
 }
 assert(sim.restoreSnapshot(s,&error));
 std::uint64_t copies[4]={0,777,0,0};
 int lessons[4]={},uses[4]={};
 bool soughtClay=false,neededClay=false;
 Simulation replay(1);
 auto bytes=[](const Simulation& instance){
   std::vector<std::uint8_t> out;
   assert(encodeSimulationSnapshot(instance.captureSnapshot(),out));
   return out;
 };
 for(int minute=495;minute<5300;minute++){
  if(minute==3240 || minute==3315){
    auto next=sim.captureSnapshot();
    for(auto id:{2,3}){
      auto& r=next.runtime.at(id);
      r.plan.clear();r.actionIndex=0;r.goal=Goal::Idle;r.pendingContext.clear();
      r.gatherProspect={};r.productionPlan={};r.navigationRoute.clear();
      r.navigationRouteIndex=0;r.navigationHasTarget=r.navigationArrived=r.navigationRouteFailed=false;
      r.pos=home;
      next.world.characters[id-1].needs={.05,.05,.05,.05,.05};
    }
    assert(sim.restoreSnapshot(next,&error));
  }
  sim.step();
  if(minute==498){
   SimulationStateSnapshot decoded;
   assert(decodeSimulationSnapshot(bytes(sim),decoded,&error));
   assert(replay.restoreSnapshot(decoded,&error));
  }else if(minute>498 && minute<=780){
   replay.step();
   if(minute==502 || minute==592 || minute==780)assert(bytes(sim)==bytes(replay));
  }
  const auto& w=sim.world();
  const auto& apprentice=w.characters.at(1);
  if(minute==502){
   assert(apprentice.lifeStage==LifeStage::Teen && lessons[2]==0);
   assert(!apprentice.civilization.invention.techniques.front().reproducible());
   assert(!proposeArtifact(apprentice));
  }
  if(minute==592){
   assert(apprentice.lifeStage==LifeStage::Teen);
   assert(!proposeArtifact(apprentice));
  }
  if(minute>592 && minute<780 && apprentice.lifeStage==LifeStage::YoungAdult){

   neededClay|=artifactPracticeTarget(apprentice,MaterialKind::Clay)==3;
  }
  if(minute>592 && minute<780 && minute%5==0){
   const auto snap=sim.captureSnapshot();
   const auto& p=snap.runtime.at(2).pendingContext;
   if(p.kind==ContextActionKind::Civilization && p.civilization.intent==CivilizationIntent::Gather
      && p.civilization.material==MaterialKind::Clay)soughtClay=true;
  }
  for(const auto& c:w.characters){
   if(c.id!=2 && c.id!=3)continue;
   const auto& l=c.civilization.invention;
   for(const auto& e:l.ledger){
    if(e.minute!=w.minute-1 || e.design!=id)continue;
    if(e.kind==ArtifactEventKind::Taught){
     assert(e.other==c.id-1 && e.artifact==copies[c.id-1] && e.artifact);
     if(c.id==3)assert(uses[2]>=2);
     ++lessons[c.id];
     assert(l.techniques.front().reproducible()==(lessons[c.id]==2));
    }else if(e.kind==ArtifactEventKind::Created){
     assert(lifeStageProfile(c.lifeStage).canWork);
     assert(lessons[c.id]==2 && e.rawUnits==3 && e.artifact && e.artifact!=copies[c.id-1]);
     copies[c.id]=e.artifact;
    }else if(e.kind==ArtifactEventKind::Used){
     assert(e.artifact && e.artifact==copies[c.id]);
     ++uses[c.id];
    }else continue;
    std::cout<<"minute "<<e.minute<<" actor "<<c.id<<" kind "<<int(e.kind)
             <<" teacher "<<e.other<<" artifact "<<e.artifact<<" cost "<<e.rawUnits<<std::endl;
   }
  }
 }
 assert(neededClay && soughtClay && lessons[2]==2 && lessons[3]==2 && uses[2]>=2 && uses[3]>0);
}
