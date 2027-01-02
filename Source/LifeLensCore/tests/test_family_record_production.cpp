#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/CivilizationDecision.h"
#include <cassert>
#include <iostream>
using namespace lifelens;

int main(){
    Simulation sim(2041,0,4);
    sim.setupNewGame();
    auto s=sim.captureSnapshot();
    auto& parent=s.world.characters[1];
    auto& child=s.world.characters[2];
    parent.childrenIds.push_back(child.id);
    child.parentIds={parent.id,s.world.characters[3].id};
    s.world.characters[3].childrenIds.push_back(child.id);
    assert(s.genealogy.registerBirth(child.id,parent.id,s.world.characters[3].id));
    parent.needs={.05,.05,.05,.05,.05};
    parent.personality.conscientiousness=.95;
    const ArtifactDesign bowl{{{MaterialKind::Clay,ArtifactShape::Bowl,ArtifactJoint::Integral,3}}};
    const auto id=artifactDesignId(bowl);
    auto& inv=parent.civilization.inventory;
    inv=Inventory{};
    inv.artifacts.push_back({777,parent.id,400,bowl,measureArtifact(bowl).durability});
    auto* t=rememberArtifactDesign(parent,bowl,400,parent.id,parent.id,ArtifactKnowledgeSource::Experiment);
    t->successes=t->trials=1;
    rememberArtifactUse(parent,777,420,1,false);
    const auto wood=MaterialKind::Wood;
    const int reserve=residentExchangeReserve(parent,wood);
    inv.add({ItemKind::RawMaterial,wood,reserve+1,.7,1});
    const auto choose=[&]{return bestExperimentDecisionAtPosition(s.world,parent,s.runtime.at(parent.id).pos);};
    assert(choose().experiment!=ExperimentKind::RecordArtifact);
    rememberArtifactUse(parent,777,450,1,false);
    auto d=choose();
    assert(d.experiment==ExperimentKind::RecordArtifact && d.material==wood && d.resourceNode==id);
    child.alive=false;
    assert(!inscribePersonalRecord(s.world,parent,d));
    auto apprentice=parent;
    apprentice.childrenIds.clear();
    apprentice.civilization.invention.techniques.front().demonstrations=2;
    assert(inscribePersonalRecord(s.world,apprentice,d));
    child.alive=true;
    auto scarce=parent;
    assert(scarce.civilization.inventory.remove(ItemKind::RawMaterial,wood,1));
    assert(!inscribePersonalRecord(s.world,scarce,d));
    assert(scarce.civilization.inventory.artifactRecords.empty());
    auto clay=parent;
    clay.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Clay,4,.8,1});
    auto clayDecision=bestExperimentDecisionAtPosition(s.world,clay,s.runtime.at(parent.id).pos);
    assert(clayDecision.material==MaterialKind::Clay && inscribePersonalRecord(s.world,clay,clayDecision));
    assert(!inscribePersonalRecord(s.world,clay,clayDecision));
    assert(clay.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Clay)==3);
    std::string err;
    assert(sim.restoreSnapshot(s,&err));
    Simulation replay(42);
    int issued=-1;
    for(int i=0;i<180;++i){
        sim.step();
        if(issued>=0)replay.step();
        auto snap=sim.captureSnapshot();
        const auto& pending=snap.runtime.at(parent.id).pendingContext;
        const auto& writer=snap.world.characters[1].civilization;
        if(issued<0 && pending.kind==ContextActionKind::Civilization
           && pending.civilization.experiment==ExperimentKind::RecordArtifact){
            issued=pending.issuedMinute;
            assert(writer.inventory.artifactRecords.empty());
            std::vector<uint8_t> bytes;
            assert(encodeSimulationSnapshot(snap,bytes));
            SimulationStateSnapshot decoded;
            assert(decodeSimulationSnapshot(bytes,decoded,&err) && replay.restoreSnapshot(decoded,&err));
        }
        if(writer.inventory.artifactRecords.empty())continue;
        const auto& e=writer.invention.ledger.back();
        assert(issued>=0 && e.minute>=issued+7 && e.kind==ArtifactEventKind::Recorded);
        assert(e.design==id && e.rawUnits==1 && e.work==7);
        assert(writer.inventory.count(ItemKind::RawMaterial,wood)==reserve);
        assert(writer.inventory.artifactRecords.size()==1 && writer.inventory.artifactRecords[0].author==parent.id);
        assert(!writer.inventory.count(ItemKind::RecordTablet,MaterialKind::Unknown,true));
        std::vector<uint8_t> a,b;
        assert(encodeSimulationSnapshot(snap,a) && encodeSimulationSnapshot(replay.captureSnapshot(),b) && a==b);
        std::cout<<issued<<" "<<e.minute<<" reserve "<<reserve<<std::endl;
        return 0;
    }
    assert(false);
}
