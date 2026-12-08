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
      }
    }
} catch(const std::exception& exc) {
    std::cerr<<"R2 prerequisite failed: "<<exc.what()<<'\n';
    return 1;
}
