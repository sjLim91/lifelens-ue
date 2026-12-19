#include <cassert>
#include <iostream>
#include "lifelens/Simulation.h"
#include "lifelens/CoreNavigation.h"
#include "lifelens/ResidentMind.h"
#include "lifelens/ResidentPredatorResponse.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

static ConstructedFacility facility(FacilityId id,FacilityKind kind,GridPos pos)
{
    ConstructedFacility f;
    f.id=id; f.kind=kind; f.pos=pos; f.active=true;
    f.state=FacilityState::Operational; f.durability=1.0;
    f.initiatedBy=1; f.lastWorkedBy=1; f.startedMinute=0; f.completedMinute=0;
    const auto spec=facilityConstructionSpec(kind);
    f.requiredWork=spec.requiredWork; f.constructionWork=f.requiredWork;
    f.requirements=spec.requirements;
    for(auto& r:f.requirements) r.delivered=r.required;
    return f;
}

static int weatherMinute(const World& world,GridPos pos,bool rain)
{
    for(int minute=0;minute<365*1440;minute+=60){
        const auto w=deriveDynamicEnvironment(world.genesisIdentity(),chunkCoordForGrid(pos),minute);
        const auto e=evaluateSleepEnvironment(w,deriveEnvironmentalConsequences(w),false);
        if(rain ? w.precipitationIntensity01>=0.70 : e.exposure01<0.25) return minute;
    }
    assert(false && "deterministic weather fixture unavailable"); return 0;
}

static std::vector<std::uint8_t> bytes(const Simulation& a){std::vector<std::uint8_t> b;assert(encodeSimulationSnapshot(a.captureSnapshot(),b));return b;}
static void inspectActualSleepVision(){
 auto rules=DefaultSimulationRuleset;
 rules.needs.hungerPerMinute=rules.needs.thirstPerMinute=rules.needs.sleepPerMinute=0;
 rules.needs.bladderPerMinute=rules.needs.hygienePerMinute=0;
 Simulation sim(2,0,CurrentWorldGenerationVersion,rules),replay(1,0,CurrentWorldGenerationVersion,rules);
 sim.setupNewGame();
 auto& world=sim.world();for(std::size_t i=1;i<world.characters.size();++i)world.characters[i].alive=false;
 world.facilities.clear();world.objects.clear();
 world.characters.front().needs={.01,.01,1.0,.01,.01};
 GridPos grid;assert(sim.runtimePosition(1,grid));
 ConstructedFacility bed;
 bed.id=498821;bed.kind=FacilityKind::SleepingPlace;bed.pos=grid;bed.active=true;bed.state=FacilityState::Operational;bed.durability=1;
 bed.initiatedBy=1;bed.lastWorkedBy=1;bed.startedMinute=bed.completedMinute=0;
 const auto spec=facilityConstructionSpec(bed.kind);bed.requiredWork=bed.constructionWork=spec.requiredWork;bed.requirements=spec.requirements;
 for(auto& r:bed.requirements)r.delivered=r.required;
 world.facilities.push_back(bed);
 sim.step();assert(world.characters.front().needs.sleep<1.0);
 const auto started=sim.observeResidentPresentation(1);
 assert(started.physicalGoal==Goal::Sleep&&started.phase==PresentationActionPhase::Interacting);
 auto checkpoint=sim.captureSnapshot();assert(checkpoint.world.minute==481);
 ResourceNode newResource;newResource.id=9102287;newResource.material=MaterialKind::Stone;GridPos resourcePos;bool adjacent=false;
 for(auto offset:{GridPos{1,0},GridPos{-1,0},GridPos{0,1},GridPos{0,-1}}){
  GridPos t{grid.x+offset.x,grid.y+offset.y};
  if(coreGroundTraversable(world,t)&&residentHasLineOfSight(world,grid,t)){resourcePos=t;adjacent=true;break;}
 }
 assert(adjacent);newResource.pos=resourcePos;
 auto isSight=[](const auto& m){return m.tags.size()>=4 &&m.tags[0]=="mind_perception_v1"&&m.tags[1]=="시각"&&m.tags[2]=="resource"&&m.tags[3]=="subject:9102287";};
 assert(std::none_of(checkpoint.world.characters.front().memory.entries.begin(),checkpoint.world.characters.front().memory.entries.end(),isSight));
 newResource.quantity=newResource.maxQuantity=12;
 checkpoint.world.resourceNodes.push_back(newResource);
 const auto placePredator=[&](Simulation& sim){
  auto& w=sim.world();
  w.wildlifeEnabled=true;
  for(auto& population:w.wildlifePopulations) population.animals.clear();
  const auto chunk=chunkCoordForGrid(grid);
  auto it=std::find_if(w.wildlifePopulations.begin(),w.wildlifePopulations.end(),
    [chunk](const WildlifePopulation& p){return p.habitat.coord==chunk;});
  if(it==w.wildlifePopulations.end()){
   WildlifeHabitat habitat;
   habitat.coord=chunk;habitat.available=true;
   w.wildlifePopulations.push_back(startWildlifePopulation(w.genesisIdentity(),habitat));
   it=std::prev(w.wildlifePopulations.end());
  }
  it->habitat.carryingCapacity[wildlifeSpeciesIndex(WildlifeSpecies::Tiger)]=2;
  auto animal=wildlifeCreateAnimal(*it,WildlifeSpecies::Tiger,true);
  animal.position=grid;
  it->animals.push_back(animal);
  const auto threat=observeResidentPredatorThreat(w,grid);
  GridPos escape{};
  assert(threat.detected && threat.animalId==animal.id
    && chooseResidentPredatorEscapeStep(w,grid,escape));
  return animal.id;
 };
 for(int scenario:{0,2,3,1}){
  const bool initiallySleeping=scenario!=0;
  std::uint64_t threatId=0;
  auto setup=checkpoint;
  if(!initiallySleeping){
   setup.world.characters.front().needs.sleep=.02;
   auto& r=setup.runtime.at(1);r.plan={{ActionType::Idle,0,40}};r.actionIndex=0;r.goal=Goal::Idle;
  }
  assert(sim.restoreSnapshot(setup));
  auto same=bytes(sim);SimulationStateSnapshot decoded;assert(decodeSimulationSnapshot(same,decoded)&&replay.restoreSnapshot(decoded));
  while(sim.world().minute<496){
   const auto before=sim.observeResidentPresentation(1);
   if(initiallySleeping) assert(before.physicalGoal==Goal::Sleep&&before.phase==PresentationActionPhase::Interacting);
   else assert(before.physicalGoal!=Goal::Sleep);
   const auto need=sim.world().characters.front().needs.sleep;
   const bool wakingNow=scenario==2 && sim.world().minute==495;
   if(sim.world().minute==495){
    const auto& old=sim.world().characters.front().memory.entries;
    assert(std::none_of(old.begin(),old.end(),isSight));
   }
   if(scenario==3 && sim.world().minute==495){
    threatId=placePredator(sim);
    assert(threatId==placePredator(replay));
   }
   if(wakingNow){
    sim.world().characters.front().needs.sleep=0.6;
    replay.world().characters.front().needs.sleep=0.6;
    sim.world().characters.front().needs.thirst=1.0;
    replay.world().characters.front().needs.thirst=1.0;
   }
   sim.step();replay.step();assert(bytes(sim)==bytes(replay));
   if(wakingNow||threatId!=0) assert(sim.observeResidentPresentation(1).physicalGoal!=Goal::Sleep);
   else if(initiallySleeping) assert(sim.world().characters.front().needs.sleep<need);
  }
  const auto& resident=sim.world().characters.front();
  const auto memory=std::find_if(resident.memory.entries.begin(),resident.memory.entries.end(),isSight);
  if(threatId!=0) assert(recentResidentPredatorSighting(resident,496,threatId));
  if(scenario==1){
   assert(memory==resident.memory.entries.end() && "actual continued sleep must not witness new Vision");
  }else{
   assert(memory!=resident.memory.entries.end());
   assert(memory->minute==495&&memory->witnessed);
   assert(memory->source==MemorySource::DirectWitness&&memory->sourceCharacter==1);
  }
 }
}

static void inspectTravellingSleeperDoesNotOccupyAnotherSite()
{
    Simulation live(42);
    live.setupNewGame();
    auto setup=live.captureSnapshot();
    assert(setup.world.objects.empty());
    const auto actor=setup.world.characters[0].id;
    const auto traveller=setup.world.characters[1].id;
    const auto next=setup.world.characters[2].id;
    const GridPos occupied{-184,549}, destination{-196,549};
    const GridPos walkStart{-181,549}, nextStart{-184,548};
    setup.world.facilities={
        facility(99101,FacilityKind::SleepingPlace,occupied),
        facility(99102,FacilityKind::SleepingPlace,destination)
    };
    assert(settlementPlanningCapacity(FacilityKind::SleepingPlace)==1);
    assert(!facilityFootprintsConflict(
        FacilityKind::SleepingPlace,occupied,FacilityKind::SleepingPlace,destination));
    assert(settlementSleepFacilityGroundUsable(setup.world,setup.world.facilities[0]));
    assert(settlementSleepFacilityGroundUsable(setup.world,setup.world.facilities[1]));
    std::vector<GridPos> route;
    assert(buildCoreGroundRoute(setup.world,walkStart,destination,0,route));
    assert(std::any_of(route.begin(),route.end(),
        [&](GridPos part){return sameGridPos(part,occupied);}));
    for(auto& resident:setup.world.characters){
        resident.needs={0.05,0.05,resident.id==actor ? 0.88
                              : resident.id==traveller ? 0.90 : 0.05,0.05,0.05};
    }
    setup.runtime.at(actor).pos=occupied;
    setup.runtime.at(traveller).pos=walkStart;
    setup.runtime.at(next).pos=nextStart;
    assert(live.restoreSnapshot(setup));
    bool crossings=false;
    for(int i=0;i<20 && !crossings;++i){
        live.step();
        const auto incumbent=live.observeSleepRuntimeDiagnostic(actor);
        const auto passing=live.observeSleepRuntimeDiagnostic(traveller);
        assert(incumbent.goal==Goal::Sleep && incumbent.arrived
            && sameGridPos(incumbent.target,occupied));
        assert(passing.goal==Goal::Sleep && passing.hasTarget && !passing.arrived
            && sameGridPos(passing.target,destination));
        crossings=sameGridPos(passing.position,occupied);
    }
    assert(crossings);
    const auto shared=live.captureSnapshot();
    assert(shared.world.characters[0].needs.sleep<0.88);
    GridPos offer{};
    FacilityId site=0;
    assert(!live.settlementSleepTarget(next,offer,site)); // both real places already claimed

    for(const bool wake:{false,true}){
        auto checkpoint=shared;
        // The ordinary physiological threshold stays in the actual runtime;
        // this control differs only in the incumbent's bladder pressure.
        if(wake) checkpoint.world.characters[0].needs.bladder=0.99;
        const auto before=checkpoint.world.characters[0].needs.sleep;
        Simulation direct(2),replay(3);
        assert(direct.restoreSnapshot(checkpoint));
        SimulationStateSnapshot decoded;
        assert(decodeSimulationSnapshot(bytes(direct),decoded)&&replay.restoreSnapshot(decoded));
        direct.enableSleepDiagnostics(true);
        direct.step();
        replay.step();
        assert(bytes(direct)==bytes(replay));
        const auto resting=direct.observeSleepRuntimeDiagnostic(actor);
        const auto passing=direct.observeSleepRuntimeDiagnostic(traveller);
        assert(sameGridPos(passing.target,destination)&&!passing.arrived);
        assert(resting.counters.failedPlansByGoal[static_cast<std::size_t>(Goal::Sleep)]==0);
        assert(direct.world().facilities[0].usageCount==0);
        assert(direct.world().facilities[0].durability==1.0);
        if(wake){
            assert(!resting.hasAction && !resting.hasTarget);
            assert(direct.world().characters[0].needs.sleep>=before);
            assert(direct.settlementSleepTarget(next,offer,site)
                && site==99101 && sameGridPos(offer,occupied));
        }else{
            assert(resting.goal==Goal::Sleep && resting.hasAction
                && resting.arrived && sameGridPos(resting.position,occupied));
            assert(direct.world().characters[0].needs.sleep<before);
            assert(!direct.settlementSleepTarget(next,offer,site));
        }
    }
}


int main()
{
    inspectActualSleepVision();
    inspectTravellingSleeperDoesNotOccupyAnotherSite();
    DynamicEnvironmentObservation clear; clear.airTemperatureC=19;
    auto dry=evaluateSleepEnvironment(clear,deriveEnvironmentalConsequences(clear),false);
    assert(!dry.weatherProtectionPreferred && dry.recoveryMultiplier01==1.0);
    auto storm=clear; storm.precipitationIntensity01=1; storm.surfaceWetness01=1;
    storm.windIntensity01=1; storm.airTemperatureC=-10;
    const auto exposed=evaluateSleepEnvironment(storm,deriveEnvironmentalConsequences(storm),false);
    const auto protectedSleep=evaluateSleepEnvironment(storm,deriveEnvironmentalConsequences(storm),true);
    assert(exposed.exposedEmergencyOnly && protectedSleep.weatherProtectionPreferred);
    assert(exposed.recoveryMultiplier01<protectedSleep.recoveryMultiplier01);
    assert(DefaultPhysiologyBalance.outdoorSleepRecoveryPerMinute*exposed.recoveryMultiplier01
        >DefaultSimulationRuleset.needs.sleepPerMinute
            +deriveEnvironmentalConsequences(storm).perMinuteNeedsDelta.sleep);
    assert(sleepTravelBudgetCells(1.0)<sleepTravelBudgetCells(0.6));

    Simulation sim(2); sim.setupNewGame();
    auto& world=sim.world(); world.characters.resize(1); world.objects.clear();
    const auto id=world.characters.front().id;
    world.characters.front().needs={0.01,0.01,1.0,0.01,0.01};
    GridPos start; assert(sim.runtimePosition(id,start));
    GridPos bed{},roof{}; bool found=false;
    for(const GridPos direction:std::vector<GridPos>{{1,0},{-1,0},{0,1},{0,-1}}){
        bed={start.x+direction.x*2,start.y+direction.y*2};
        roof={start.x+direction.x*5,start.y+direction.y*5};
        std::vector<GridPos> route;
        if(buildCoreGroundRoute(world,start,roof,0,route) && route.size()==5){found=true;break;}
    }
    assert(found);
    world.facilities={facility(99001,FacilityKind::SleepingPlace,bed),facility(99002,FacilityKind::Shelter,roof)};
    world.minute=weatherMinute(world,start,false);
    GridPos target; FacilityId targetId;
    assert(sim.settlementSleepTarget(id,target,targetId) && targetId==99001);
    world.minute=weatherMinute(world,start,true);
    assert(sim.settlementSleepTarget(id,target,targetId) && targetId==99002);
    for(int i=0;i<10;++i){ FacilityId repeat; assert(sim.settlementSleepTarget(id,target,repeat) && repeat==targetId); }
    assert(sleepRecoveryPerMinuteAt(world,bed,&world.facilities[0])
        <sleepRecoveryPerMinuteAt(world,roof,&world.facilities[1]));
    // A roof elsewhere provides no protection to exposed bedding/ground.
    const double unprotected=sleepRecoveryPerMinuteAt(world,bed,nullptr);
    assert(sleepRecoveryPerMinuteAt(world,bed,&world.facilities[1])==unprotected);
    double previousNeed=world.characters.front().needs.sleep;
    GridPos previous=start; bool arrived=false;
    for(int i=0;i<40;++i){
        sim.step(); GridPos current; assert(sim.runtimePosition(id,current));
        assert(manhattan(previous,current)<=1);
        if(!sameGridPos(current,roof)) assert(world.characters.front().needs.sleep>=previousNeed);
        if(sim.observeResidentPresentation(id).sleepContext==SleepContext::Protected){arrived=true;break;}
        previous=current; previousNeed=world.characters.front().needs.sleep;
    }
    assert(arrived);
    world.characters.front().needs.sleep=0.5;
    world.characters.front().needs.thirst=1.0;
    sim.step(); assert(sim.observeResidentPresentation(id).physicalGoal!=Goal::Sleep);

    // Full Shelter reserves all four slots: choose another usable roof.
    Simulation capacity(2); capacity.setupNewGame();
    auto crowded=capacity.captureSnapshot();
    const auto requester=crowded.world.characters.front().id;
    GridPos home=crowded.runtime.at(requester).pos;
    GridPos firstRoof{home.x+3,home.y},secondRoof{home.x+4,home.y};
    std::vector<GridPos> capacityRoute;
    assert(buildCoreGroundRoute(crowded.world,home,secondRoof,0,capacityRoute));
    crowded.world.facilities={facility(99201,FacilityKind::Shelter,firstRoof),
        facility(99202,FacilityKind::Shelter,secondRoof)};
    Character extra=crowded.world.characters.back(); extra.id=99999;
    extra.civilization.character=extra.id; extra.name="CapacityFixture";
    crowded.world.characters.push_back(extra);
    crowded.runtime[extra.id]=crowded.runtime.at(requester);
    for(std::size_t i=1;i<crowded.world.characters.size();++i){
        auto& r=crowded.runtime.at(crowded.world.characters[i].id);
        r.goal=Goal::Sleep; r.plan={{ActionType::EmergencyUse,0,600}}; r.actionIndex=0;
        r.pos=firstRoof; r.navigationHasTarget=true; r.navigationTarget=firstRoof;
        r.navigationArrived=true; r.pendingContext.clear();
    }
    crowded.world.characters.front().needs={0.01,0.01,1.0,0.01,0.01};
    crowded.world.minute=weatherMinute(crowded.world,home,true);
    std::string error;
    assert(capacity.restoreSnapshot(crowded,&error));
    assert(capacity.settlementSleepTarget(requester,target,targetId) && targetId==99202);

    // Clear-to-storm transition: existing exposed interaction replans at a
    // bounded checkpoint and walks, then stays committed to the roof.
    Simulation transitionSim(2); transitionSim.setupNewGame();
    for(std::size_t i=1;i<transitionSim.world().characters.size();++i) transitionSim.world().characters[i].alive=false;
    transitionSim.world().facilities={facility(99001,FacilityKind::SleepingPlace,bed),facility(99002,FacilityKind::Shelter,roof)};
    auto worsening=transitionSim.captureSnapshot();
    worsening.world.characters.front().needs={0.01,0.01,0.9,0.01,0.01};
    auto& resting=worsening.runtime.at(id);
    resting.goal=Goal::Sleep; resting.plan={{ActionType::EmergencyUse,0,600}};
    resting.actionIndex=0; resting.pos=bed; resting.navigationTarget=bed;
    resting.navigationHasTarget=true; resting.navigationArrived=true;
    resting.pendingContext.clear();
    worsening.world.minute=weatherMinute(worsening.world,bed,true);
    worsening.world.minute+=(15-worsening.world.minute%15)%15;
    if(!transitionSim.restoreSnapshot(worsening,&error)){std::cerr<<error<<"\n";return 1;}
    ResourceNode duringReplan;
    duringReplan.id=9199021;
    duringReplan.material=MaterialKind::Stone;
    duringReplan.pos=bed;
    duringReplan.quantity=duringReplan.maxQuantity=12;
    transitionSim.world().resourceNodes.push_back(duringReplan);
    transitionSim.step();
    const auto& replanMemory=transitionSim.world().characters.front().memory.entries;
    assert(std::any_of(replanMemory.begin(),replanMemory.end(),[&](const auto& record){
        return record.minute==worsening.world.minute && record.witnessed
            && record.source==MemorySource::DirectWitness && record.tags.size()>=4
            && record.tags[0]=="mind_perception_v1" && record.tags[1]=="시각"
            && record.tags[2]=="resource" && record.tags[3]=="subject:9199021";
    }));
    auto transition=transitionSim.observeResidentPresentation(id);
    assert(transition.phase==PresentationActionPhase::Moving);
    assert(transition.targetGrid.x==roof.x && transition.targetGrid.y==roof.y);
    for(int i=0;i<25;++i) transitionSim.step();
    assert(transitionSim.observeResidentPresentation(id).sleepContext==SleepContext::Protected);

    Simulation emergency(2); emergency.setupNewGame();
    emergency.world().characters.resize(1); emergency.world().facilities.clear();
    auto& tired=emergency.world().characters.front(); tired.needs={0.01,0.01,1.0,0.01,0.01};
    GridPos outside; assert(emergency.runtimePosition(tired.id,outside));
    emergency.world().minute=weatherMinute(emergency.world(),outside,true);
    emergency.step();
    assert(emergency.observeResidentPresentation(tired.id).sleepContext==SleepContext::ExposedEmergency);
    assert(tired.needs.sleep<1.0);
    // Failed local self-care must not turn its retry cooldown into a ban on
    // emergency rest. Reproduce the long-run saturated fatigue/bladder loop.
    Simulation backoff(2); backoff.setupNewGame();
    auto blocked=backoff.captureSnapshot();
    blocked.world.facilities.clear(); blocked.world.objects.clear();
    for(std::size_t i=1;i<blocked.world.characters.size();++i) blocked.world.characters[i].alive=false;
    auto& blockedResident=blocked.world.characters.front();
    blockedResident.needs={0.2,0.4,1.0,1.0,1.0};
    auto& blockedRuntime=blocked.runtime.at(blockedResident.id);
    blockedRuntime.goal=Goal::Idle; blockedRuntime.plan.clear(); blockedRuntime.actionIndex=0;
    blockedRuntime.pendingContext.clear(); blockedRuntime.penaltyUntilMinute=blocked.world.minute+60;
    const GridPos blockedPosition=blockedRuntime.pos;
    assert(backoff.restoreSnapshot(blocked,&error));
    backoff.step();
    const auto restingDuringBackoff=backoff.observeResidentPresentation(blockedResident.id);
    assert(restingDuringBackoff.physicalGoal==Goal::Sleep);
    assert(restingDuringBackoff.phase==PresentationActionPhase::Interacting);
    GridPos actual; assert(backoff.runtimePosition(blockedResident.id,actual));
    assert(sameGridPos(actual,blockedPosition));
    assert(backoff.world().characters.front().needs.sleep<1.0);
    std::cout<<"weather sleep selection, recovery, travel, interruption and emergency PASS\n";
}
