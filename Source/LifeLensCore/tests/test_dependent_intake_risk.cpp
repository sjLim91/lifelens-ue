#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include <cassert>
#include <iostream>
using namespace lifelens;

int main(){
    // Both parents have a provision. The first parent is farther away.
    for(int lane=0;lane<7;++lane){
        const bool hunger=lane==1 || lane==6;
        const bool absent=lane==2;
        const bool distant=lane==3;
        Simulation sim(707070,0,4);
        sim.setupNewGame();
        auto s=sim.captureSnapshot();
        auto& people=s.world.characters;
        const auto a=people[0].id,b=people[1].id;
        const auto home=s.runtime.at(b).pos;
        s.runtime.at(a).pos=home;
        s.runtime.at(a).pos.x+=8;
        const auto material=hunger?MaterialKind::PlantFood:MaterialKind::Water;
        for(auto& adult:people){
            adult.needs={.02,.02,.02,.02,.02};
            adult.civilization.inventory=Inventory{};
            if(absent || (adult.id!=a && adult.id!=b))continue;
            auto& inv=adult.civilization.inventory;
            if(!hunger)inv.add({ItemKind::SimpleContainer,MaterialKind::Unknown,1,.7,1});
            inv.add({ItemKind::RawMaterial,material,1,.8,1});
        }
        Character child;
        child.id=9091;child.name="Dependent";child.alive=true;
        child.parentIds={a,b};
        child.hasBirthMinute=true;
        const auto stage=lane==6 ? LifeStage::Child : LifeStage::Toddler;
        child.birthMinute=s.world.minute-(lane==6?6:3)*LifeMinutesPerYear;
        child.civilization.character=child.id;
        applyLifeStageProfile(child,stage);
        child.lifeStage=stage;
        child.needs={hunger?1.0:lane==4?.98:.4,hunger?.3:lane==4?.975:lane==5?.91:1.0,1,.20,1};
        child.development.health=1;
        people.push_back(child);
        assert(s.genealogy.registerBirth(child.id,a,b));
        auto& runtime=s.runtime[child.id];
        runtime.pos=home;
        if(distant)runtime.pos.x+=4;
        Simulation replay(1);
        std::vector<uint8_t> bytes;
        SimulationStateSnapshot restored;
        assert(encodeSimulationSnapshot(s,bytes) && decodeSimulationSnapshot(bytes,restored));
        assert(sim.restoreSnapshot(s) && replay.restoreSnapshot(restored));
        sim.step();replay.step();
        auto after=sim.captureSnapshot();
        const auto& next=after.world.characters;
        const auto count=[&](int index){return next[index].civilization.inventory.count(ItemKind::RawMaterial,material);};
        const auto& needs=next.back().needs;
        const double intake=hunger?needs.hunger:needs.thirst;
        if(absent || distant){
            assert(intake>.99);
            if(distant){
                assert(count(0)==1 && count(1)==1);
                const auto& pending=after.runtime.at(a).pendingContext;
                assert(pending.kind==ContextActionKind::Parenting && pending.parentingTarget==child.id
                    && pending.parentingAction==ParentingAction::Feed);
            }
        }else{
            assert(intake<.8 && count(0)==1 && count(1)==0);
            assert(needs.hygiene>.99);
        }
        std::vector<uint8_t> expected,actual;
        assert(encodeSimulationSnapshot(after,expected));
        assert(encodeSimulationSnapshot(replay.captureSnapshot(),actual) && expected==actual);
        std::cout<<"lane "<<lane<<" intake "<<intake<<std::endl;
    }
}
