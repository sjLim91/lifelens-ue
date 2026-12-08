#include <stdexcept>
#include <iostream>
#include "lifelens/ArtifactInvention.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
using namespace lifelens;
static void verify(bool ok, const char* what){
    if(!ok) throw std::runtime_error(what);
}
static int stock(const Character& c, MaterialKind k){
    return c.civilization.inventory.count(ItemKind::RawMaterial,k);
}
int main() try {
    auto rules=DefaultSimulationRuleset;
    rules.needs.hungerPerMinute=rules.needs.thirstPerMinute=rules.needs.sleepPerMinute=0;
    rules.needs.bladderPerMinute=rules.needs.hygienePerMinute=0;
    const ArtifactDesign bowl{{{MaterialKind::Clay,ArtifactShape::Bowl,ArtifactJoint::Integral,2}}};
    const auto id=artifactDesignId(bowl);
    for(auto seed:{874213954ULL,874213955ULL,874213956ULL,874213957ULL}){
      Simulation sim(seed,0,CurrentWorldGenerationVersion,rules);sim.setupNewGame();
      for(auto& c:sim.world().characters)c.needs={.03,.03,.03,.03,.03};
      auto& actor=sim.world().characters.front();
      const auto actorId=actor.id;
      actor.personality.curiosity=.45;actor.civilization.craftingSkill=.9;
      actor.needs.thirst=.37;
      actor.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Clay,12,.6,1});
      auto start=sim.captureSnapshot();
      auto& r=start.runtime.at(actorId);
      // A nearby factual water source, no vessel, and moderate thirst. All
      // sensing, scheduling and dispatch below happen in ordinary Core ticks.
      ResourceNode water;
      water.id=9009001;water.material=MaterialKind::Water;water.quantity=water.maxQuantity=20;
      water.pos=r.pos;
      start.world.resourceNodes.push_back(water);
      r.plan.clear();r.actionIndex=0;r.goal=Goal::Idle;
      r.pendingContext.clear();
      verify(r.productionPlan.id==0,"unexpected existing production plan");
      for(bool known:{false,true}){
        auto arm=start;auto& c=arm.world.characters.front();
        if(known){
          auto* k=rememberArtifactDesign(c,bowl,arm.world.minute,actorId,actorId,ArtifactKnowledgeSource::Experiment);
          verify(k!=nullptr,"cannot inject prior knowledge");
          k->trials=k->successes=1;k->confidence=.75;
        }
        auto p=proposeArtifact(c);
        verify(static_cast<bool>(p)==known,"proposal must require personal knowledge");
        if(p) verify(artifactDesignId(p->design)==id,"proposal design mismatch");
        std::vector<std::uint8_t> bytes,a,b;std::string error;SimulationStateSnapshot decoded;
        verify(encodeSimulationSnapshot(arm,bytes,&error) && decodeSimulationSnapshot(bytes,decoded,&error),"snapshot encoding/decoding failed");
        Simulation replay(seed,0,CurrentWorldGenerationVersion,rules);
        verify(sim.restoreSnapshot(arm,&error) && replay.restoreSnapshot(decoded,&error),"snapshot restore failed");
        int first=-1,finish=-1,seen=-1,receipt=0, firstDecision=-1, firstIntent=-1, firstExperiment=-1; std::uint64_t planId=0, pendingToken=0;
        auto previous=r.pos;
        int movementTicks=0, movementCells=0, drinkGoalTicks=0, firstMaterial=-1;
        const bool initialUrgent=urgentSurvivalProvisionDecisionAtPosition(arm.world,c,r.pos).intent!=CivilizationIntent::None;
        for(int i=0;i<180;++i) {
          sim.step();replay.step();
          const auto& current=sim.world().characters.front();
          const auto now=sim.captureSnapshot();
          const auto& actorRuntime=now.runtime.at(actorId);
          const int delta=manhattan(previous,actorRuntime.pos);
          movementTicks+=delta>0;movementCells+=delta;
          drinkGoalTicks+=actorRuntime.goal==Goal::Drink;
          previous=actorRuntime.pos;
          if(seen<0) for(const auto& m:current.memory.entries)
             if(std::find(m.tags.begin(),m.tags.end(),"node:9009001")!=m.tags.end())seen=now.world.minute-start.world.minute;
          const auto& pending=actorRuntime.pendingContext;
          const auto& plan=actorRuntime.productionPlan;
          if(firstDecision<0 && pending.active() && pending.kind==ContextActionKind::Civilization){
             firstDecision=now.world.minute-start.world.minute;
             firstIntent=static_cast<int>(pending.civilization.intent);
             firstMaterial=static_cast<int>(pending.civilization.material);
             firstExperiment=firstIntent==static_cast<int>(CivilizationIntent::Experiment)
                 ?static_cast<int>(pending.civilization.experiment):-1;
          }
          if(first<0 && pending.active() && pending.kind==ContextActionKind::Civilization
             &&pending.civilization.intent==CivilizationIntent::Experiment
             &&pending.civilization.experiment==ExperimentKind::ComposeMaterials &&pending.civilization.resourceNode==id){
            first=pending.issuedMinute-start.world.minute;
            pendingToken=pending.token;
            planId=plan.id;
          }
          const auto& l=current.civilization.invention.ledger;
          if(!l.empty()){
             finish=l.front().minute-start.world.minute;
             receipt=static_cast<int>(l.front().kind);
             verify(l.front().design==id,"observed a different artifact design");
             verify(known && first>=0 && l.front().rawUnits==artifactRawCost(bowl),"receipt must follow a scheduled knowledge-backed paid action");
             break;
          }
        }
        verify(seen>=0,"fixture water was not actually sensed");
        verify(encodeSimulationSnapshot(sim.captureSnapshot(),a,&error) && encodeSimulationSnapshot(replay.captureSnapshot(),b,&error) && a==b,"replay diverged");
        const auto& end=sim.world().characters.front();
        const auto& inv=end.civilization.inventory.artifacts;
        std::cout<<"seed="<<seed<<" known="<<known<<" proposed="<<bool(p)
                 <<" sensed="<<seen<<" issued="<<first<<" finished="<<finish<<" pendingToken="<<pendingToken<<" plan="<<planId
                 <<" clay="<<stock(start.world.characters.front(),MaterialKind::Clay)<<"->"<<stock(end,MaterialKind::Clay)
                 <<" artifact="<<inv.size()<<" durability="<<(inv.empty()?0.:inv.front().durability)
                 <<" receipt="<<receipt<<" firstCivilization="<<firstDecision
                 <<" intent="<<firstIntent<<" experiment="<<firstExperiment
                 <<" material="<<firstMaterial<<" movementTicks="<<movementTicks<<" movementCells="<<movementCells
                 <<" drinkGoalTicks="<<drinkGoalTicks<<" initialUrgentProvision="<<initialUrgent
                 <<" replay=equal\n";
      }
    }
} catch(const std::exception& exc) {
    std::cerr<<"R2 autonomous probe failed: "<<exc.what()<<'\n';
    return 1;
}
