#include <stdexcept>
#include <iostream>
#include "lifelens/ArtifactInvention.h"
#include "lifelens/Simulation.h"
#include "lifelens/ResidentCivilizationOutcomeLearning.h"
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
      actor.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Clay,12,.6,1});
      auto start=sim.captureSnapshot();
      for(bool known:{false,true}){
        auto arm=start;auto& c=arm.world.characters.front();
        if(known){
          auto* k=rememberArtifactDesign(c,bowl,arm.world.minute,actorId,actorId,ArtifactKnowledgeSource::Experiment);
          k->trials=k->successes=1;k->confidence=.75;
        }
        auto p=proposeArtifact(c);verify(static_cast<bool>(p)==known,"proposal must require personal knowledge");
        if(p) verify(artifactDesignId(p->design)==id,"proposal design mismatch");
        auto& r=arm.runtime.at(actorId);r.plan.clear();r.actionIndex=0;r.goal=Goal::Idle;
        PendingContextAction command;command.token=arm.nextContextActionToken++;
        command.kind=ContextActionKind::Civilization;command.issuedMinute=arm.world.minute;
        command.civilization.intent=CivilizationIntent::Experiment;command.civilization.experiment=ExperimentKind::ComposeMaterials;
        command.civilization.resourceNode=id;command.civilization.material=MaterialKind::Clay;
        command.civilization.quantity=static_cast<int>(std::ceil(measureArtifact(bowl).work));r.pendingContext=command;
        std::vector<std::uint8_t> bytes;std::string error;SimulationStateSnapshot decoded;
        verify(encodeSimulationSnapshot(arm,bytes,&error) && decodeSimulationSnapshot(bytes,decoded,&error),"snapshot encoding/decoding failed");
        verify(sim.restoreSnapshot(decoded,&error),"snapshot restore failed");
        for(int i=0;i<command.civilization.quantity+8;++i) {
          sim.step();
          if(!sim.world().characters.front().civilization.invention.ledger.empty()) break;
        }
        const auto& end=sim.world().characters.front();const auto& l=end.civilization.invention.ledger;
        const auto& a=end.civilization.inventory.artifacts;
        std::cout<<"seed="<<seed<<" known="<<known<<" proposed="<<bool(p)
                 <<" elapsed="<<sim.world().minute-start.world.minute<<" clay="<<stock(start.world.characters.front(),MaterialKind::Clay)
                 <<"->"<<stock(end,MaterialKind::Clay)<<" artifact="<<a.size()<<" durability="<<(a.empty()?0.:a[0].durability)
                 <<" receipt="<<(l.empty()?0:static_cast<int>(l[0].kind))
                 <<" raw="<<(l.empty()?0:l[0].rawUnits)<<" work="<<(l.empty()?0.:l[0].work)
                 <<" accepted_elapsed="<<(l.empty()?0:l[0].minute-start.world.minute)<<"\n";
        if(!known){
            verify(l.empty() && a.empty() && stock(end,MaterialKind::Clay)==12,
                   "unknown arm produced work, object, or stock change");
        }else{
            const auto perf=measureArtifact(bowl);
            verify(l.size()==1 && a.size()==1,"expected one receipt and one object");
            const auto& event=l.front();
            const auto& artifact=a.front();
            verify(event.kind==ArtifactEventKind::Created && event.design==id
                   && event.artifact==artifact.id && artifactDesignId(artifact.design)==id,
                   "creation receipt must match physical artifact and intended design");
            verify(event.rawUnits==artifactRawCost(bowl)
                   && stock(end,MaterialKind::Clay)==12-event.rawUnits,
                   "creation must consume exact clay stock");
            verify(event.minute-start.world.minute==command.civilization.quantity
                   && artifact.createdMinute==event.minute,
                   "creation must occur at exact work duration");
            verify(event.work==perf.work && artifact.durability==perf.durability
                   && artifact.durability>0.0 && artifact.creator==actorId,
                   "physical work, starting durability or maker does not match");
        }
        // Separate controlled downstream affordance check: issue ordinary water
        // Gather at a reachable source in both arms, then compare physical stock.
        auto gather=sim.captureSnapshot();
        auto& gr=gather.runtime.at(actorId);
        gr.plan.clear();gr.actionIndex=0;gr.goal=Goal::Idle;gr.pendingContext.clear();
        ResourceNode water;
        water.id=9009001;water.material=MaterialKind::Water;water.quantity=water.maxQuantity=20;water.pos=gr.pos;
        gather.world.resourceNodes.push_back(water);
        if(!known){
          auto natural=gather;
          natural.world.characters.front().needs.thirst=.8;
          for(auto& n:natural.world.resourceNodes)
            if(n.material==MaterialKind::Water && n.id!=water.id) n.quantity=0;
          const auto& actor=natural.world.characters.front();
          const auto refused=bestGatherDecisionAtPosition(natural.world,actor,gr.pos,nullptr,MaterialKind::Water);
          verify(refused.intent==CivilizationIntent::None,"normal planning must reject vessel-less Water Gather");
          verify(sim.restoreSnapshot(natural,&error),"could not restore no-command direct water fixture");
          int directAt=-1,remaining=20;
          for(int i=0;i<60;++i){
            sim.step();
            if(sim.world().characters.front().needs.thirst<.8){
              directAt=sim.world().minute-natural.world.minute;
              for(const auto& n:sim.world().resourceNodes) if(n.id==water.id)remaining=n.quantity;
              break;
            }
          }
          const auto& actorAfter=sim.world().characters.front();
          CivilizationUtilityDecision gatherKey;gatherKey.intent=CivilizationIntent::Gather;gatherKey.material=MaterialKind::Water;
          const auto witness=buildResidentResourceOutcomeIndex(actorAfter,sim.world().minute)
             .find(water.id,civilizationActionExperienceKey(gatherKey));
          verify(directAt>0 && remaining==19 && rawWaterUnitCount(actorAfter.civilization.inventory)==0,
                 "no-command fixture must drink directly from finite source");
          verify(!witness.hasEvidence,"direct Drink must not claim a water gather receipt");
          std::cout<<"water_evidence seed="<<seed<<" natural_direct="<<directAt<<" finite_node="<<remaining
                   <<" native_gather_evidence="<<witness.hasEvidence<<"\n";
        }
        gr.pendingContext.token=gather.nextContextActionToken++;
        gr.pendingContext.kind=ContextActionKind::Civilization;gr.pendingContext.issuedMinute=gather.world.minute;
        gr.pendingContext.civilization.intent=CivilizationIntent::Gather;
        gr.pendingContext.civilization.material=MaterialKind::Water;gr.pendingContext.civilization.resourceNode=water.id;
        gr.pendingContext.civilization.quantity=1;
        verify(sim.restoreSnapshot(gather,&error),"could not restore Water Gather fixture");
        int nodeUnits=20;
        for(int i=0;i<6;++i){
          sim.step();
          for(const auto& n:sim.world().resourceNodes)if(n.id==water.id)nodeUnits=n.quantity;
          if(nodeUnits<20)break;
        }
        const auto& gatheredActor=sim.world().characters.front();
        const auto gatherEvidence=buildResidentResourceOutcomeIndex(gatheredActor,sim.world().minute)
            .find(water.id,civilizationActionExperienceKey(gr.pendingContext.civilization));
        verify(gatherEvidence.hasEvidence && gatherEvidence.reason==(known
             ?ResidentResourceOutcomeReason::Success:ResidentResourceOutcomeReason::ContainerMissing),
             "controlled gather must produce authoritative success/container blocker");
        std::cout<<"water_gather_evidence seed="<<seed<<" known="<<known<<" reason="
                 <<(known?"success":"container-missing")<<"\n";
        const auto& inv=sim.world().characters.front().civilization.inventory;
        verify(simpleContainerCount(inv)==int(known),"wrong physical capacity");
        verify(nodeUnits==20-int(known) && portableWaterCount(inv)==int(known)
            &&rawWaterUnitCount(inv)==int(known),"finite water stock or portable count diverged");
        const double beforeDurability=known?inv.artifacts.front().durability:0.;
        if(known)verify(beforeDurability==measureArtifact(bowl).durability,"water should not use generic gather wear");

        // Freeze the downstream use checkpoint with all direct sources depleted.
        // Do not send a Drink command: the ordinary agent fills that need itself.
        auto downstream=sim.captureSnapshot();
        for(auto& node:downstream.world.resourceNodes) if(node.material==MaterialKind::Water) node.quantity=0;
        auto& dr=downstream.runtime.at(actorId);
        dr.plan.clear();dr.actionIndex=0;dr.goal=Goal::Idle;dr.pendingContext.clear();
        downstream.world.characters.front().needs.thirst=.80;
        if(!sim.restoreSnapshot(downstream,&error))throw std::runtime_error("could not restore carried use checkpoint: "+error);
        bool drunk=false;
        int drinksAt=-1;
        for(int i=0;i<60;++i){
          sim.step();
          const auto& c=sim.world().characters.front();
          if(c.needs.thirst<.80){ drunk=true;drinksAt=sim.world().minute-downstream.world.minute;break; }
        }
        verify(drunk==known,"wrong autonomous thirst outcome");
        const auto& final=sim.world().characters.front();
        verify(rawWaterUnitCount(final.civilization.inventory)==0,"Drink must consume held water");
        if(known)verify(final.civilization.inventory.artifacts.size()==1
             &&final.civilization.inventory.artifacts.front().durability==beforeDurability,"Drink must leave actual durable vessel");
        std::cout<<"water_closure seed="<<seed<<" known="<<known<<" finite_node="<<nodeUnits
                 <<" carried_after_gather="<<int(known)<<" drink_at="<<drinksAt
                 <<" thirst_after="<<final.needs.thirst<<" durable="<<beforeDurability<<"\n";
      }
    }
} catch(const std::exception& exc) {
    std::cerr<<"R2 prerequisite failed: "<<exc.what()<<'\n';
    return 1;
}
