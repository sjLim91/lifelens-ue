#include <cassert>
#include <climits>
#include <cstdint>
#include <string>

#include "lifelens/FamilyProgression.h"
#include "lifelens/HealthSnapshotCodec.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/CoreNavigation.h"

using namespace lifelens;

int main()
{
    constexpr std::uint64_t seed=616161;
    Simulation sim(seed);
    sim.setupNewGame();
    SimulationStateSnapshot snapshot=sim.captureSnapshot();
    assert(snapshot.world.characters.size()>=2);

    const CharacterId firstParent=snapshot.world.characters[0].id;
    const CharacterId secondParent=snapshot.world.characters[1].id;
    for(Character& resident:snapshot.world.characters){
        resident.alive=false;
    }

    DailyHealthInputs severe;
    severe.hunger01=1.0;
    severe.thirst01=1.0;
    severe.sleep01=0.5;
    severe.hygiene01=0.5;
    severe.geneticHealthPotential01=0.5;
    severe.baselinePhysicalHealth01=1.0;
    severe.directCareDependency01=1.0;
    const double chance=deprivationFatalChance(severe);
    assert(chance>0.0);

    // Daily family/health progression runs at minute 720. Choose a deterministic
    // child id whose day-0 deprivation roll is inside the fatal band so this
    // integration regression needs only one simulation step.
    CharacterId childId=0;
    for(CharacterId id=1000;id<100000;++id){
        if(deterministicHealthRoll(
               seed,id,0,0x4845414c54484450ULL)<chance){
            childId=id;
            break;
        }
    }
    assert(childId!=0);

    Character child;
    child.id=childId;
    child.name="UncaredBaby";
    child.sex=Sex::Female;
    child.alive=true;
    child.hasBirthMinute=true;
    child.birthMinute=0;
    child.lifeStage=LifeStage::Baby;
    child.parentIds={firstParent,secondParent};
    child.civilization.character=child.id;
    child.needs={1.0,1.0,0.5,0.5,0.5};
    child.lifeCondition.physicalHealth=1.0;
    child.genetics.healthPotential=0.5;
    applyLifeStageProfile(child,LifeStage::Baby);
    snapshot.world.characters.push_back(child);

    SimulationRuntimeSnapshot childRuntime;
    childRuntime.pos=snapshot.world.initialStartRegionCenterGrid();
    snapshot.runtime.emplace(child.id,childRuntime);
    assert(snapshot.genealogy.registerBirth(
        child.id,firstParent,secondParent));

    snapshot.world.minute=FamilyProgressionDecisionMinuteOfDay-1;

    std::string error;
    assert(sim.restoreSnapshot(snapshot,&error));
    assert(error.empty());

    sim.step();
    assert(sim.world().minute==FamilyProgressionDecisionMinuteOfDay);

    Character* liveChild=nullptr;
    for(Character& resident:sim.world().characters){
        if(resident.id==childId){
            liveChild=&resident;
            break;
        }
    }
    assert(liveChild!=nullptr);
    assert(!liveChild->alive);
    assert(!liveChild->lifeHistory.empty());
    const LifeHistoryEntry& death=liveChild->lifeHistory.back();
    assert(death.type==LifeEventType::Death);
    assert(death.value==static_cast<int>(DeathCause::Deprivation));


    // A valid, not-yet-reached Feed must be released on this actual death
    // boundary so an eligible living sibling can receive paid care.
    auto queued=snapshot;
    queued.world.minute=FamilyProgressionDecisionMinuteOfDay-5;
    queued.world.objects.clear();
    auto& carer=queued.world.characters[0];
    carer.alive=true;
    carer.needs={0.02,0.02,0.02,0.02,0.02};
    carer.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::PlantFood,2,0.75,1.0});
    carer.civilization.inventory.add({ItemKind::SimpleContainer,MaterialKind::Clay,1,0.75,1.0});
    carer.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Water,1,0.75,1.0});
    queued.world.characters.back().parentIds={secondParent,firstParent};
    assert(queued.births.add({childId,secondParent,firstParent,0,0}));
    const auto home=queued.runtime.at(firstParent).pos;
    bool reachable=false;
    for(const auto d:{GridPos{18,0},GridPos{0,18},GridPos{-18,0},GridPos{0,-18}}){
        const GridPos p{home.x+d.x,home.y+d.y};
        std::vector<GridPos> route;
        if(coreGroundTraversable(queued.world,p)&&buildCoreGroundRoute(queued.world,home,p,0,route)){
            queued.runtime.at(childId).pos=p;reachable=true;break;
        }
    }
    assert(reachable);
    Character sibling=queued.world.characters.back();
    sibling.id=childId+1;sibling.name="LivingSibling";sibling.civilization.character=sibling.id;
    sibling.needs={0.94,0.02,0.02,0.02,0.02};
    queued.world.characters.push_back(sibling);
    SimulationRuntimeSnapshot atHome;atHome.pos=home;
    queued.runtime.emplace(sibling.id,atHome);
    assert(queued.genealogy.registerBirth(sibling.id,secondParent,firstParent));
    assert(queued.births.add({sibling.id,secondParent,firstParent,0,0}));
    const auto material=[](const Simulation& s){
        return s.world().characters[0].civilization.inventory.count(
            ItemKind::RawMaterial,MaterialKind::PlantFood);
    };
    Simulation caring(seed), replay(seed);
    assert(caring.restoreSnapshot(queued));
    caring.step();
    const auto admitted=caring.observePendingContextAction(firstParent);
    assert(admitted.active && admitted.targetResident==childId && admitted.parentingAction==ParentingAction::Feed);
    caring.runMinutes(3);
    const auto before=caring.captureSnapshot();
    assert(before.world.minute==FamilyProgressionDecisionMinuteOfDay-1);
    assert(before.runtime.at(firstParent).pendingContext.token==admitted.token);
    std::vector<std::uint8_t> directBytes,replayBytes;
    assert(encodeSimulationSnapshot(before,directBytes));
    SimulationStateSnapshot reopened;
    assert(decodeSimulationSnapshot(directBytes,reopened) && replay.restoreSnapshot(reopened));
    int oldReceipts=0,newFeedReceipts=0;
    caring.onCoreContextOutcome([&](const CoreContextOutcomeEvent& e){
        oldReceipts+=e.actor==firstParent && e.token==admitted.token;
        newFeedReceipts+=e.actor==firstParent && e.target==sibling.id && e.code==CoreContextOutcomeCode::ParentingPerformed;
    });
    const auto beforeFood=material(caring);
    caring.step();replay.step();
    const auto boundary=caring.captureSnapshot();
    assert(boundary.world.minute==FamilyProgressionDecisionMinuteOfDay);
    const auto& expired=boundary.world.characters[boundary.world.characters.size()-2];
    assert(!expired.alive && expired.deathMinute==FamilyProgressionDecisionMinuteOfDay);
    assert(expired.lifeHistory.back().value==static_cast<int>(DeathCause::Deprivation));
    const auto& released=boundary.runtime.at(firstParent);
    assert(!released.pendingContext.active() && !released.navigationHasTarget);
    assert(material(caring)==beforeFood && oldReceipts==0);
    for(int i=0;i<5;i++){
        caring.step();replay.step();
        assert(encodeSimulationSnapshot(caring.captureSnapshot(),directBytes));
        assert(encodeSimulationSnapshot(replay.captureSnapshot(),replayBytes));
        assert(directBytes==replayBytes);
    }
    assert(oldReceipts==0 && newFeedReceipts==1);
    assert(material(caring)==beforeFood-1);
    assert(caring.world().characters.back().alive && caring.world().characters.back().needs.hunger<0.5);

    // P12 cumulative recovery/death adjudication: a valid persisted HealthState
    // may hold INT_MAX illness/recovery/accident episode counters. The next
    // illness episode or accident must saturate instead of overflowing int and
    // wrapping the cumulative counter negative, which invalidates later saves
    // (validHealthState) and breaks cumulative recovery episode accounting.
    {
        HealthState saturated;
        saturated.infectionEpisodes=INT_MAX;
        saturated.recoveryEpisodes=INT_MAX;
        saturated.illnessSeverity=0.17; // below Ill threshold -> wasIll false
        saturated.pathogenLoad=0.90;    // enough to cross Ill today
        const DailyHealthInputs calm;
        const DailyHealthOutcome illness=advanceHealthOneDay(
            saturated,calm,seed,1001,FamilyProgressionDecisionMinuteOfDay);
        assert(illness.becameIll);
        assert(saturated.infectionEpisodes==INT_MAX);
        assert(saturated.recoveryEpisodes==INT_MAX);
        assert(validHealthState(saturated));

        HealthState injuredState;
        injuredState.accidentEpisodes=INT_MAX;
        injuredState.illnessSeverity=1.0;
        DailyHealthInputs hazard;
        hazard.hazardPotential01=1.0;
        hazard.baselinePhysicalHealth01=0.0;
        // accidentChance=(1.0-0.38)*0.020*clamp(0.35+0.35+0.20)=0.01116
        CharacterId accidentId=0;
        for(CharacterId id=1;id<100000;++id){
            if(deterministicHealthRoll(
                   seed,id,0,0x4845414c54484143ULL)<0.01116){
                accidentId=id;
                break;
            }
        }
        assert(accidentId!=0);
        const DailyHealthOutcome accident=advanceHealthOneDay(
            injuredState,hazard,seed,accidentId,0);
        assert(accident.accidentOccurred);
        assert(injuredState.accidentEpisodes==INT_MAX);
        assert(validHealthState(injuredState));
    }
    return 0;
}
