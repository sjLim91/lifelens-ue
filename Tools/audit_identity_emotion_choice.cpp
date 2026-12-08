#include <algorithm>
#include <cassert>
#include <iomanip>
#include <iostream>
#include <string>
#include <vector>

#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

namespace {
using Bytes=std::vector<std::uint8_t>;

Bytes encoded(const SimulationStateSnapshot& snapshot)
{
    Bytes out;
    std::string error;
    assert(encodeSimulationSnapshot(snapshot,out,&error));
    assert(error.empty()&&!out.empty());
    return out;
}

int food(const Character& actor)
{
    return actor.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::PlantFood);
}

SimulationStateSnapshot fixture(WorldSeed seed,double hunger,double sleep)
{
    Simulation initialized(seed,0,4);
    initialized.setupNewGame();
    auto state=initialized.captureSnapshot();
    assert(state.world.characters.size()==4);
    state.world.minute=481; // First choice occurs off the ordinary civilization cadence.
    for(auto& [id,r]:state.runtime){
        r.plan.clear();
        r.pendingContext.clear();
        r.goal=Goal::Idle;
        // Hold social opportunities constant while testing two physical needs.
        r.socialCooldownUntilMinute=600;
    }
    for(auto& actor:state.world.characters)
        actor.needs={.05,.05,.05,.05,.05};
    auto& actor=state.world.characters.front();
    actor.emotion={};
    actor.personality.introversion=.50;
    actor.needs={hunger,.05,sleep,.05,.05};
    actor.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::PlantFood,5,.70,1.0});
    assert(food(actor)==5);
    return state;
}

enum class Input { Introversion, Sadness };

void setInput(Character& actor,Input input,double value)
{
    if(input==Input::Introversion) actor.personality.introversion=value;
    else {
        actor.emotion.sadness=value;
        // Derived valence/arousal are not another experimental input.
        actor.emotion.refreshSummary();
    }
}

struct Result {
    Goal goal=Goal::Idle;
    int minute=0;
    int provisions=0;
    double hungerDelta=0;
    double sleepDelta=0;
    double sadness=0;
    double relief=0;
    Bytes final;
};

Result run(const Bytes& input,CharacterId id)
{
    SimulationStateSnapshot snapshot;
    std::string error;
    assert(decodeSimulationSnapshot(input,snapshot,&error));
    Simulation sim(1);
    assert(sim.restoreSnapshot(snapshot,&error));
    assert(encoded(sim.captureSnapshot())==input);
    const auto original=snapshot.world.characters.front();
    assert(original.id==id &&id!=0);
    for(int elapsed=0;elapsed<13;++elapsed){
        const auto before=sim.world().characters.front();
        sim.step();
        const auto& after=sim.world().characters.front();
        assert(sim.world().minute==snapshot.world.minute+elapsed+1);
        assert(after.id==id &&after.name==original.name &&after.alive);
        const int spent=food(before)-food(after);
        const double hungerDelta=after.needs.hunger-before.needs.hunger;
        const double sleepDelta=after.needs.sleep-before.needs.sleep;
        const auto observation=sim.observeResidentPresentation(id);
        if(spent==1 &&hungerDelta<-.1){
            // Primitive eating lasts one minute, so the presentation can
            // already be cleared. The retained Core goal plus actual food
            // debit and hunger effect are required together as evidence.
            const auto result=sim.captureSnapshot();
            assert(result.runtime.at(id).lastGoal==Goal::Eat);
            assert(after.emotion.relief>before.emotion.relief);
            return {Goal::Eat,sim.world().minute,spent,hungerDelta,sleepDelta,
                after.emotion.sadness,after.emotion.relief,encoded(result)};
        }
        if(observation.active &&observation.kind==PresentationActionKind::Physical
           &&observation.phase==PresentationActionPhase::Interacting
           &&observation.physicalGoal==Goal::Sleep &&sleepDelta<0){
            assert(spent==0);
            assert(after.emotion.relief>before.emotion.relief);
            return {Goal::Sleep,sim.world().minute,spent,hungerDelta,sleepDelta,
                after.emotion.sadness,after.emotion.relief,encoded(sim.captureSnapshot())};
        }
    }
    assert(false&&"Neither observed physical action produced an actual effect");
    return {};
}

void paired(const char* label,WorldSeed seed,double hunger,double tired,
            Input input,double low,double high,Goal expectedLow,Goal expectedHigh)
{
    const auto common=fixture(seed,hunger,tired);
    auto control=common;
    auto treatment=common;
    setInput(control.world.characters.front(),input,low);
    setInput(treatment.world.characters.front(),input,high);
    const auto controlBytes=encoded(control);
    const auto treatmentBytes=encoded(treatment);
    auto normalized=treatment;
    setInput(normalized.world.characters.front(),input,low);
    assert(encoded(normalized)==controlBytes &&treatmentBytes!=controlBytes);
    const auto actor=common.world.characters.front().id;
    const auto a=run(controlBytes,actor);
    const auto b=run(treatmentBytes,actor);
    assert(a.goal==expectedLow &&b.goal==expectedHigh);
    if(input==Input::Sadness) assert(b.sadness>0 &&b.sadness<high);
    assert(run(controlBytes,actor).final==a.final);
    assert(run(treatmentBytes,actor).final==b.final);
    const auto print=[](const Result& r){
        std::cout<<goalName(r.goal)<<'@'<<r.minute
            <<",food_spent="<<r.provisions<<",dh="<<r.hungerDelta
            <<",ds="<<r.sleepDelta<<",sadness="<<r.sadness<<",relief="<<r.relief;
    };
    std::cout<<label<<" seed="<<seed<<" generation=4 actor="<<actor
        <<" start_minute="<<common.world.minute<<" sleep="<<tired
        <<" hunger="<<hunger<<" low="<<low<<" high="<<high
        <<" matched_snapshot=1 replay=1 control=";
    print(a);
    std::cout<<" treatment="; print(b);
    std::cout<<'\n';
}
}

int main()
{
    std::cout<<std::fixed<<std::setprecision(6);
    for(const auto seed:{77ULL,42ULL,874213954ULL}){
        const double emotionMargin=seed==77?.489:seed==42?.495:.491;
        paired("introversion",seed,.50,.49,Input::Introversion,.15,.85,Goal::Eat,Goal::Sleep);
        paired("sadness",seed,.50,emotionMargin,Input::Sadness,0,.85,Goal::Eat,Goal::Sleep);
        paired("off_margin",seed,.50,.38,Input::Sadness,0,.85,Goal::Eat,Goal::Eat);
        paired("urgent_hunger",seed,.95,.85,Input::Sadness,0,.85,Goal::Eat,Goal::Eat);
    }
}
