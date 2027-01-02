#include <cassert>
#include <iostream>
#include "lifelens/Simulation.h"
#include "fixtures/native_2041_v4.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/CivilizationDecision.h"
#include "lifelens/PracticedWorkDemand.h"
#include "lifelens/ToolEffectiveness.h"
using namespace lifelens;

static void workloadGate() {
    Character c;
    c.alive=true;c.id=c.civilization.character=1;c.lifeStage=LifeStage::Adult;
    c.needs={.05,.05,.05,.05,.05};
    ArtifactDesign bowl{{{MaterialKind::Clay,ArtifactShape::Bowl,ArtifactJoint::Integral,2}}};
    auto larger=bowl;
    larger.parts.front().size++;
    auto& inv=c.civilization.inventory;
    inv.artifacts.push_back({11,1,480,bowl,measureArtifact(bowl).durability});
    auto* technique=rememberArtifactDesign(c,bowl,480,1,1,ArtifactKnowledgeSource::Experiment);
    technique->successes=1;
    auto use=[&](int minute){
        GatherToolUseProfile tool;
        assert(consumeGatherToolUse(inv,MaterialKind::Water,&tool));
        assert(tool.artifactId==11);
        rememberArtifactUse(c,tool.artifactId,minute,1,false);
    };
    use(510);
    assert(practicedWorkDemand(c,larger,600)==0);
    use(540);use(570);
    const auto bonus=practicedWorkDemand(c,larger,600);
    assert(bonus>0 && bonus<=.45);
    assert(practicedWorkDemand(c,bowl,600)==0);
    assert(practicedWorkDemand(c,larger,4000)==0);
    auto spare=c;
    spare.civilization.inventory.add({ItemKind::SimpleContainer,MaterialKind::Clay,3,.7,1});
    assert(practicedWorkDemand(spare,larger,600)==0);
    assert(!proposeArtifact(c)); // Workload cannot supply missing clay.
    inv.add({ItemKind::RawMaterial,MaterialKind::Clay,3,.7,1});
    auto urgent=c;urgent.needs.thirst=.9;
    assert(!proposeArtifact(urgent));
    auto& l=c.civilization.invention;
    l.record({ArtifactEventKind::Failed,0,artifactDesignId(larger),0,600,3,14,0});
    assert(practicedWorkDemand(c,larger,640)==0);
    use(660);use(720);
    assert(practicedWorkDemand(c,larger,760)>0);
    rememberArtifactDesign(c,larger,780,1,1,ArtifactKnowledgeSource::Experiment)->successes=1;
    assert(practicedWorkDemand(c,larger,820)==0);
}

// Unmodified pre-fix new game. No supplied inventory, knowledge, needs or token.
static void naturalUpgrade() {
    Simulation sim(2041,0,4);
    restoreNative2041(sim);
    sim.runMinutes(3885-sim.world().minute);
    const auto& maker=sim.world().characters.at(1);
    const auto actor=maker.id;
    const auto p=proposeArtifact(maker);
    assert(p && p->design.parts.size()==1);
    const auto id=artifactDesignId(p->design);
    assert(p->design.parts.front().shape==ArtifactShape::Bowl);
    assert(p->design.parts.front().size==3);
    const auto& old=maker.civilization.invention.techniques.front();
    assert(old.uses==3 && old.design.parts.front().size==2);
    const auto pos=sim.captureSnapshot().runtime.at(actor).pos;
    auto experiment=[&](const Character& c){
        return bestExperimentDecisionAtPosition(sim.world(),c,pos).experiment;
    };
    assert(experiment(maker)==ExperimentKind::ComposeMaterials);
    // Remove the receipts only in a read-only comparison. Retain knowledge,
    // use counts, personality, raw inventory and the same feasible proposal.
    auto without=maker;
    auto& ledger=without.civilization.invention.ledger;
    ledger.erase(std::remove_if(ledger.begin(),ledger.end(),[](const ArtifactEvent& e){
        return e.kind==ArtifactEventKind::Used;
    }),ledger.end());
    const auto other=proposeArtifact(without);
    assert(other && artifactDesignId(other->design)==id);
    assert(experiment(without)!=ExperimentKind::ComposeMaterials);
    auto clay=[](const Character& c){
        return c.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Clay);
    };
    const int stock=clay(maker);
    sim.runMinutes(7);
    const auto mid=sim.captureSnapshot();
    const auto& pending=mid.runtime.at(actor).pendingContext;
    assert(pending.kind==ContextActionKind::Civilization && pending.issuedMinute==3885);
    assert(pending.civilization.experiment==ExperimentKind::ComposeMaterials);
    assert(pending.civilization.resourceNode==id && clay(sim.world().characters.at(1))==stock);
    std::vector<std::uint8_t> bytes,a,b;
    std::string error;
    assert(encodeSimulationSnapshot(mid,bytes,&error));
    SimulationStateSnapshot decoded;
    assert(decodeSimulationSnapshot(bytes,decoded,&error));
    Simulation restored(1);
    assert(restored.restoreSnapshot(decoded,&error));
    sim.runMinutes(8);
    restored.runMinutes(8);
    assert(encodeSimulationSnapshot(sim.captureSnapshot(),a,&error));
    assert(encodeSimulationSnapshot(restored.captureSnapshot(),b,&error));
    assert(a==b);
    const auto& result=sim.world().characters.at(1);
    const auto& event=result.civilization.invention.ledger.back();
    assert(event.kind==ArtifactEventKind::Created && event.design==id && event.artifact);
    assert(event.rawUnits==3 && clay(result)==stock-3);
    assert(event.minute==pending.issuedMinute+static_cast<int>(std::ceil(event.work)));
    const auto improved=event.artifact;
    assert(inspectGatherTool(result.civilization.inventory,MaterialKind::Water).artifactId==improved);
    std::cout<<"seed 2041 actor "<<actor<<" issued "<<pending.issuedMinute
             <<" completed "<<event.minute<<" clay "<<stock<<" -> "<<clay(result)<<'\n';
    sim.runMinutes(4249-sim.world().minute);
    const auto& used=sim.world().characters.at(1).civilization.invention.ledger.back();
    assert(used.kind==ArtifactEventKind::Used && used.artifact==improved && used.design==id);
    std::cout<<"improved vessel "<<used.artifact<<" used at "<<used.minute<<'\n';
}

int main(){workloadGate();naturalUpgrade();}
