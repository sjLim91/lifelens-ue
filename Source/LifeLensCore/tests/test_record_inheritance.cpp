#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/ArtifactInvention.h"
#include <cassert>
#include <iostream>
using namespace lifelens;

static auto bytes(const Simulation& sim){
    std::vector<std::uint8_t> out;
    assert(encodeSimulationSnapshot(sim.captureSnapshot(),out));
    return out;
}

int main(){
    Simulation sim(2041,0,4);
    sim.setupNewGame();
    auto s=sim.captureSnapshot();
    s.world.minute=719;
    auto& ch=s.world.characters;
    auto& parent=ch[0];
    auto& child=ch[1];
    const auto home=s.runtime.at(parent.id).pos;
    for(auto& c:ch){
        s.runtime.at(c.id).pos=home;
        c.needs={.05,.05,.05,.05,.05};
        c.personality.curiosity=.1;
        c.civilization.craftingSkill=.95;
    }
    parent.hasBirthMinute=true;
    parent.birthMinute=700-110*LifeMinutesPerYear;
    parent.lifeStage=LifeStage::Elderly;
    ArtifactDesign bowl{{{MaterialKind::Clay,ArtifactShape::Bowl,ArtifactJoint::Integral,3}}};
    const auto id=artifactDesignId(bowl);
    auto* t=rememberArtifactDesign(parent,bowl,400,parent.id,parent.id,ArtifactKnowledgeSource::Experiment);
    t->successes=t->trials=1;
    auto& inv=parent.civilization.inventory;
    assert(!recordArtifactTechnique(parent,id,600));
    inv.add({ItemKind::RecordTablet,MaterialKind::Clay,1,.72,.92});
    assert(recordArtifactTechnique(parent,id,600));
    assert(!inv.count(ItemKind::RecordTablet,MaterialKind::Clay));
    std::string error;
    auto settle=[&](const SimulationStateSnapshot& start){
        assert(sim.restoreSnapshot(start,&error));
        sim.step();
        assert(!sim.world().characters[0].alive);
    };
    settle(s);
    assert(sim.world().characters[0].civilization.inventory.artifactRecords.size()==1);
    assert(s.genealogy.registerBirth(child.id,parent.id,ch[3].id));
    auto distant=s;
    distant.runtime.at(child.id).pos.x+=10;
    settle(distant);
    assert(sim.world().characters[0].civilization.inventory.artifactRecords.size()==1);
    auto siblings=s;
    assert(siblings.genealogy.registerBirth(ch[2].id,parent.id,ch[3].id));
    settle(siblings);
    assert(sim.world().characters[1].civilization.inventory.artifactRecords.size()==1);
    assert(sim.world().characters[2].civilization.inventory.artifactRecords.empty());
    auto duplicate=siblings;
    duplicate.world.characters[1].civilization.inventory.artifactRecords=inv.artifactRecords;
    settle(duplicate);
    assert(sim.world().characters[2].civilization.inventory.artifactRecords.size()==1);
    siblings.world.characters[1].hasBirthMinute=true;
    siblings.world.characters[1].birthMinute=parent.birthMinute;
    siblings.world.characters[1].lifeStage=LifeStage::Elderly;
    settle(siblings);
    assert(!sim.world().characters[1].alive);
    assert(sim.world().characters[2].civilization.inventory.artifactRecords.size()==1);

    assert(!child.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Clay));
    settle(s);
    const auto& family=sim.world().characters;
    assert(family[0].civilization.inventory.artifactRecords.empty());
    const auto& records=family[1].civilization.inventory.artifactRecords;
    assert(records.size()==1 && records.front().author==parent.id && records.front().minute==600);
    assert(family[1].civilization.invention.techniques.empty());
    Simulation replay(1);
    SimulationStateSnapshot decoded;
    assert(decodeSimulationSnapshot(bytes(sim),decoded,&error));
    assert(replay.restoreSnapshot(decoded,&error));
    int readings=0,last=0;
    std::uint64_t copy=0;
    while(sim.world().minute<7200){
        sim.step();
        replay.step();
        const auto& w=sim.world();
        const auto& memory=w.characters[1].civilization.invention;
        for(const auto& e:memory.ledger){
            if(e.minute!=w.minute-1 || e.design!=id)continue;
            std::cout<<e.minute<<" "<<int(e.kind)<<" "<<e.other<<" "<<e.artifact<<" "<<e.rawUnits<<std::endl;
            if(e.kind==ArtifactEventKind::Taught){
                assert(!e.artifact && e.other==parent.id && e.minute>=last+60);
                last=e.minute;
                ++readings;
                assert(memory.techniques.front().provenance==ArtifactKnowledgeSource::Record);
                assert(memory.techniques.front().reproducible()==(readings==2));
            }else if(e.kind==ArtifactEventKind::Created){
                assert(readings==2 && e.rawUnits==3 && e.artifact);
                copy=e.artifact;
            }else if(e.kind==ArtifactEventKind::Used){
                assert(copy && e.artifact==copy);
                assert(bytes(sim)==bytes(replay));
                return 0;
            }
        }
    }
    assert(false);
}
