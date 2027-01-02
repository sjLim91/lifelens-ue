#include <cassert>
#include <cmath>
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/ResidentGatherAssessment.h"

using namespace lifelens;

namespace {
// At the fixed current health state, assert the exact same additive fatigue
// and thirst pressure as a minute of Core activity. The healthy gate and the
// existing food/water exception are unchanged; no new thresholds are added.
void healthAwareForecast()
{
    const auto& rules=DefaultSimulationRuleset;
    const int minutes=30;
    Character actor;
    actor.health.illnessSeverity=.8;
    actor.health.infectionEpisodes=1;
    actor.health.pathogenLoad=.7;
    const auto pressure=healthNeedsPressurePerMinute(actor.health);
    const auto limit=rules.utilityAI.urgentThreshold;
    const auto ending=[&](Character c){
        for(int i=0;i<minutes;++i){
            c.needs.decay(rules.needs,c.metabolism,c.sleepTendency);
            c.needs.apply(healthNeedsPressurePerMinute(c.health));
        }
        return c.needs;
    };
    actor.needs={.05,.05,limit-minutes*(rules.needs.sleepPerMinute+.5*pressure.sleep),.05,.05};
    assert(ending(actor).sleep>limit);
    assert(!residentGatherSurvivalAllows(actor,MaterialKind::Wood,minutes));
    assert(residentGatherSurvivalAllows(actor,MaterialKind::Wood,0));
    auto healthy=actor;healthy.health=HealthState{};
    assert(ending(healthy).sleep<limit);
    assert(residentGatherSurvivalAllows(healthy,MaterialKind::Wood,minutes));
    auto injured=actor;injured.health=HealthState{};injured.health.injurySeverity=.65;
    injured.needs.sleep=limit-minutes*(rules.needs.sleepPerMinute+
        .5*healthNeedsPressurePerMinute(injured.health).sleep);
    assert(ending(injured).sleep>limit);
    assert(!residentGatherSurvivalAllows(injured,MaterialKind::Wood,minutes));
    actor.needs={.05,limit-minutes*(rules.needs.thirstPerMinute+.5*pressure.thirst),.05,.05,.05};
    assert(ending(actor).thirst>limit);
    assert(residentGatherSurvivalAllows(actor,MaterialKind::Water,minutes));
    assert(!residentGatherSurvivalAllows(actor,MaterialKind::PlantFood,minutes));
    assert(!residentGatherSurvivalAllows(actor,MaterialKind::Wood,minutes));
    actor.needs={limit-minutes*(rules.needs.hungerPerMinute+.5*pressure.hunger),.05,.05,.05,.05};
    assert(ending(actor).hunger>limit);
    assert(residentGatherSurvivalAllows(actor,MaterialKind::PlantFood,minutes));
    assert(!residentGatherSurvivalAllows(actor,MaterialKind::Water,minutes));
    actor.needs={.05,.05,.05,.05,.05};
    assert(residentGatherSurvivalAllows(actor,MaterialKind::Wood,minutes));
}

// An existing harvest triggers the actual alternate-source replan. The
// same reachable, observed resource is admitted for a healthy or adequately
// rested ill resident, not for the ill resident whose known current pressure
// crosses the existing urgent band during travel. The original source and
// goal remain eligible for the existing fallback logic.
void actualHealthPressureReplan()
{
    for(int arm=0;arm<4;++arm){
        Simulation sim(874213954ULL),replay(874213954ULL);
        sim.setupNewGame();
        auto fixture=sim.captureSnapshot();fixture.world.minute=500;
        const auto origin=chunkOriginGrid(fixture.world.initialStartRegion().region.coord);
        GridPos here{};bool found=false;
        for(int y=2;y<28&&!found;++y)for(int x=2;x<20&&!found;++x){
            bool dry=true;for(int dx=0;dx<14;++dx)
                dry&=coreGroundTraversable(fixture.world,{origin.x+x+dx,origin.y+y});
            if(dry){here={origin.x+x,origin.y+y};found=true;}
        }
        assert(found);
        const GridPos original{here.x+4,here.y},alternative{here.x+11,here.y};
        constexpr ResourceNodeId originalSource=101,alternateSource=103;
        for(auto& node:fixture.world.resourceNodes)node.quantity=0;
        fixture.world.resourceNodes.push_back({originalSource,MaterialKind::Stone,8,8,false,0,original});
        fixture.world.resourceNodes.push_back({alternateSource,MaterialKind::Stone,8,8,false,0,alternative});
        const auto worker=fixture.world.characters[0].id,observer=fixture.world.characters[1].id;
        for(auto& actor:fixture.world.characters){
            actor.needs={.05,.05,.05,.05,.05};actor.civilization.inventory={};
            actor.civilization.gatheringSkill=.5;
            if(actor.id!=observer)actor.civilization.inventory.add({ItemKind::RawMaterial,
                MaterialKind::Stone,actor.id==worker?4:8,.5,1.0});
            auto& runtime=fixture.runtime.at(actor.id);runtime={};
            runtime.pos=actor.id==worker?original:actor.id==observer?here:GridPos{here.x,here.y+20};
        }
        fixture.world.wildlifePopulations.clear();
        auto& patient=fixture.world.characters[1];
        if(arm==1||arm==2){patient.health.illnessSeverity=.8;
            patient.health.infectionEpisodes=1;patient.health.pathogenLoad=.7;}
        if(arm==3){patient.health.injurySeverity=.65;patient.health.accidentEpisodes=1;}
        assert(rememberResidentKnownLocalResources(fixture.world,patient,alternative)>0);
        const auto pending=[&](CharacterId actor,std::uint64_t token,int quantity){
            PendingContextAction decision;decision.kind=ContextActionKind::Civilization;
            decision.token=token;decision.issuedMinute=495;decision.hasSpatialTarget=true;
            decision.targetPos=original;decision.civilization.intent=CivilizationIntent::Gather;
            decision.civilization.resourceNode=originalSource;
            decision.civilization.material=MaterialKind::Stone;
            decision.civilization.quantity=quantity;decision.civilization.utility=.6;
            auto& goal=decision.gatherGoal;goal.goalId=goal.token=token;goal.actor=actor;
            goal.material=MaterialKind::Stone;goal.createdMinute=goal.issuedMinute=495;
            goal.expiresMinute=615;goal.inventoryAtIssue=actor==worker?4:0;
            goal.targetQuantity=8;goal.attempt=1;return decision;
        };
        fixture.runtime.at(worker).pendingContext=pending(worker,1,4);
        fixture.runtime.at(observer).pendingContext=pending(observer,2,8);
        fixture.nextContextActionToken=3;
        const auto& gather=fixture.runtime.at(observer).pendingContext.civilization;
        const auto alternatives=assessResidentGatherAlternatives(fixture.world,patient,here,gather,615,8);
        const auto alt=std::find_if(alternatives.begin(),alternatives.end(),[](const auto& a){return a.source==alternateSource;});
        assert(alt!=alternatives.end()&&alt->reachable&&alt->quantity==8);
        const int travel=alt->travelMinutes;
        const double base=DefaultSimulationRuleset.needs.sleepPerMinute*patient.sleepTendency;
        const double pressure=healthNeedsPressurePerMinute(patient.health).sleep;
        const double limit=DefaultSimulationRuleset.utilityAI.urgentThreshold;
        patient.needs.sleep=arm==0?limit-base*(travel+1)-.001:arm==2?.35:
            limit-base*(travel+1)-pressure*(1+.5*travel);
        std::vector<std::uint8_t> bytes,other;
        SimulationStateSnapshot restored;
        assert(encodeSimulationSnapshot(fixture,bytes)&&decodeSimulationSnapshot(bytes,restored));
        assert(sim.restoreSnapshot(fixture)&&replay.restoreSnapshot(restored));
        sim.step();replay.step();
        assert(findCivilizationResourceNodeSpatial(sim.world(),originalSource)->quantity==4);
        assert(findCivilizationResourceNodeSpatial(sim.world(),alternateSource)->quantity==8);
        const auto chosen=sim.observePendingContextAction(observer);
        assert(chosen.active);
        if(arm==1||arm==3){
            assert(chosen.token==2&&chosen.resourceNode==originalSource);
        }else{
            assert(chosen.token!=2&&chosen.resourceNode==alternateSource);
            assert(chosen.gatherGoal.goalId==2&&chosen.gatherGoal.previousToken==2);
        }
        assert(encodeSimulationSnapshot(sim.captureSnapshot(),bytes));
        assert(encodeSimulationSnapshot(replay.captureSnapshot(),other)&&bytes==other);
        assert(decodeSimulationSnapshot(bytes,restored)&&replay.restoreSnapshot(restored));
        for(int i=0;i<travel+10;++i){sim.step();replay.step();}
        assert(encodeSimulationSnapshot(sim.captureSnapshot(),bytes));
        assert(encodeSimulationSnapshot(replay.captureSnapshot(),other)&&bytes==other);
        if(arm==0||arm==2){
            assert(findCivilizationResourceNodeSpatial(sim.world(),alternateSource)->quantity==0);
        }
    }
}
// The travel survival forecast used only Needs::decay and the health
// pressure. Every real Simulation minute ALSO applies the local
// environmental Need pressure, so a hot/cold/wet trip looked cheaper than the
// same minutes really are. The read-only per-minute helper must match the
// authoritative application, and a trip whose real environmental cost pushes
// a Need over the urgent threshold must no longer be admitted.
void environmentPressureForecast()
{
    // 1) The read-only helper reproduces exactly the authoritative per-minute
    //    application (same weather consequence, same shelter reduction).
    {
        Simulation probe(874213954ULL);
        probe.setupNewGame();
        World& w=probe.world();
        w.minute=500;
        const GridPos position=w.initialStartRegionCenterGrid();
        Character copy=w.characters[0];
        copy.needs={};
        applyResidentEnvironmentalNeedPressure(w,copy,position);
        const NeedsDelta perMinute=
            residentEnvironmentalNeedsPressurePerMinute(w,position);
        assert(perMinute.sleep>0.0);
        assert(perMinute.sleep<1e-3);
        assert(copy.needs.hunger==Needs::clamp01(perMinute.hunger));
        assert(copy.needs.thirst==Needs::clamp01(perMinute.thirst));
        assert(copy.needs.sleep==Needs::clamp01(perMinute.sleep));
        assert(copy.needs.bladder==Needs::clamp01(perMinute.bladder));
        assert(copy.needs.hygiene==Needs::clamp01(perMinute.hygiene));
        // A sheltered position keeps the same helper contract.
        ConstructedFacility shelter;
        shelter.id=77;shelter.kind=FacilityKind::Shelter;
        shelter.state=FacilityState::Operational;shelter.active=true;
        shelter.durability=1.0;shelter.pos=position;
        w.facilities.push_back(shelter);
        const double protection=settlementShelterProtection01(w,position);
        assert(protection>0.0);
        assert(std::abs(residentEnvironmentalNeedsPressurePerMinute(w,position).sleep
            -perMinute.sleep*(1.0-protection))<1e-15);
    }

    // 2) Real gather-alternative fixture. The healthy resident's sleep stays
    //    below the urgent band under decay+health alone, but the local
    //    weather pressure accumulated along the actual travel pushes it over.
    for(int arm=0;arm<2;++arm){
        Simulation sim(874213954ULL),replay(874213954ULL);
        sim.setupNewGame();
        auto fixture=sim.captureSnapshot();fixture.world.minute=500;
        const auto origin=chunkOriginGrid(fixture.world.initialStartRegion().region.coord);
        GridPos here{};bool found=false;
        for(int y=2;y<28&&!found;++y)for(int x=2;x<20&&!found;++x){
            bool dry=true;for(int dx=0;dx<14;++dx)
                dry&=coreGroundTraversable(fixture.world,{origin.x+x+dx,origin.y+y});
            if(dry){here={origin.x+x,origin.y+y};found=true;}
        }
        assert(found);
        const GridPos original{here.x+4,here.y},alternative{here.x+11,here.y};
        constexpr ResourceNodeId originalSource=101,alternateSource=103;
        for(auto& node:fixture.world.resourceNodes)node.quantity=0;
        fixture.world.resourceNodes.push_back({originalSource,MaterialKind::Stone,8,8,false,0,original});
        fixture.world.resourceNodes.push_back({alternateSource,MaterialKind::Stone,8,8,false,0,alternative});
        const auto worker=fixture.world.characters[0].id,observer=fixture.world.characters[1].id;
        for(auto& actor:fixture.world.characters){
            actor.needs={.05,.05,.05,.05,.05};actor.civilization.inventory={};
            actor.civilization.gatheringSkill=.5;
            if(actor.id!=observer)actor.civilization.inventory.add({ItemKind::RawMaterial,
                MaterialKind::Stone,actor.id==worker?4:8,.5,1.0});
            auto& runtime=fixture.runtime.at(actor.id);runtime={};
            runtime.pos=actor.id==worker?original:actor.id==observer?here:GridPos{here.x,here.y+20};
        }
        fixture.world.wildlifePopulations.clear();
        auto& patient=fixture.world.characters[1];
        assert(rememberResidentKnownLocalResources(fixture.world,patient,alternative)>0);
        const auto pending=[&](CharacterId actor,std::uint64_t token,int quantity){
            PendingContextAction decision;decision.kind=ContextActionKind::Civilization;
            decision.token=token;decision.issuedMinute=495;decision.hasSpatialTarget=true;
            decision.targetPos=original;decision.civilization.intent=CivilizationIntent::Gather;
            decision.civilization.resourceNode=originalSource;
            decision.civilization.material=MaterialKind::Stone;
            decision.civilization.quantity=quantity;decision.civilization.utility=.6;
            auto& goal=decision.gatherGoal;goal.goalId=goal.token=token;goal.actor=actor;
            goal.material=MaterialKind::Stone;goal.createdMinute=goal.issuedMinute=495;
            goal.expiresMinute=615;goal.inventoryAtIssue=actor==worker?4:0;
            goal.targetQuantity=8;goal.attempt=1;return decision;
        };
        fixture.runtime.at(worker).pendingContext=pending(worker,1,4);
        fixture.runtime.at(observer).pendingContext=pending(observer,2,8);
        fixture.nextContextActionToken=3;
        const auto& gather=fixture.runtime.at(observer).pendingContext.civilization;
        // The first assessment uses low needs; it exposes the same route the
        // forecast later walks.
        const auto baseline=assessResidentGatherAlternatives(
            fixture.world,patient,here,gather,615,8);
        const auto baseAlt=std::find_if(baseline.begin(),baseline.end(),
            [](const auto& a){return a.source==alternateSource;});
        assert(baseAlt!=baseline.end()&&baseAlt->reachable&&baseAlt->feasible);
        const int travel=baseAlt->travelMinutes;
        assert(travel>0&&!baseAlt->route.empty());
        NeedsDelta travelEnvironment{};
        const int forecastTravel=residentGatherTravelMinutes(
            fixture.world,patient,here,baseAlt->route,1,&travelEnvironment);
        assert(forecastTravel==travel);
        assert(travelEnvironment.sleep>0.0);
        assert(travelEnvironment.hunger>=0.0&&travelEnvironment.thirst>0.0);
        const double base=DefaultSimulationRuleset.needs.sleepPerMinute*patient.sleepTendency;
        const double limit=DefaultSimulationRuleset.utilityAI.urgentThreshold;
        // Arm 0: decay+health alone keeps sleep under the urgent band, the
        // real environmental pressure accumulated in travel crosses it.
        // Arm 1: the same trip with enough margin stays admissible.
        patient.needs.sleep=arm==0
            ? limit-base*travel-travelEnvironment.sleep*0.5
            : limit-base*travel-travelEnvironment.sleep-0.002;
        assert(residentGatherSurvivalAllows(patient,MaterialKind::Stone,travel));
        // The decay+health-only projection (no travel environmental pressure)
        // still admits the trip in both arms.
        assert(patient.needs.sleep+base*travel<limit);
        assert(patient.needs.sleep+base*travel+travelEnvironment.sleep
            >=limit ? arm==0 : arm==1);
        const auto alternatives=assessResidentGatherAlternatives(
            fixture.world,patient,here,gather,615,8);
        const auto alt=std::find_if(alternatives.begin(),alternatives.end(),
            [](const auto& a){return a.source==alternateSource;});
        assert(alt!=alternatives.end()&&alt->reachable&&alt->quantity==8);
        assert(alt->travelMinutes==travel);
        if(arm==0){
            assert(!alt->feasible);
            assert(std::string(alt->reason)=="survival-priority");
        }else{
            assert(alt->feasible);
            assert(std::string(alt->reason)=="known-stock-within-budget");
        }
        // Same production path as actualHealthPressureReplan: a rejected
        // alternative keeps the originally issued source; an admitted one
        // replans to the alternate source.
        std::vector<std::uint8_t> bytes,other;
        SimulationStateSnapshot restored;
        assert(encodeSimulationSnapshot(fixture,bytes)&&decodeSimulationSnapshot(bytes,restored));
        assert(sim.restoreSnapshot(fixture)&&replay.restoreSnapshot(restored));
        sim.step();replay.step();
        const auto chosen=sim.observePendingContextAction(observer);
        assert(chosen.active);
        if(arm==0) assert(chosen.token==2&&chosen.resourceNode==originalSource);
        else assert(chosen.token!=2&&chosen.resourceNode==alternateSource);
        assert(encodeSimulationSnapshot(sim.captureSnapshot(),bytes));
        assert(encodeSimulationSnapshot(replay.captureSnapshot(),other)&&bytes==other);
    }
}
}

int main()
{
    healthAwareForecast();
    actualHealthPressureReplan();
    environmentPressureForecast();
    World world(874213954ULL);
    world.minute=100;
    Character actor;
    actor.id=1;actor.alive=true;actor.lifeStage=LifeStage::Adult;
    actor.needs={0.05,0.05,0.05,0.05,0.05};
    world.characters.push_back(actor);
    auto& resident=world.characters.front();
    const auto origin=chunkOriginGrid(world.initialStartRegion().region.coord);
    GridPos here{};bool found=false;
    for(int y=2;y<28 &&!found;++y) for(int x=2;x<18 &&!found;++x){
        bool dry=true;
        for(int n=0;n<12;++n) dry&=coreGroundTraversable(world,{origin.x+x+n,origin.y+y});
        if(dry){here={origin.x+x,origin.y+y};found=true;}
    }
    assert(found);
    GridPos distant{here.x+10,here.y};
    world.resourceNodes={{101,MaterialKind::Wood,10,10,false,0,distant},
        {102,MaterialKind::Wood,100,100,false,0,{distant.x+1,distant.y}}};
    // Only one source was personally sensed; an unknown remote source is
    // deliberately added after observation to test information boundaries.
    world.resourceNodes.pop_back();
    rememberResidentKnownLocalResources(world,resident,distant);
    world.resourceNodes.push_back({102,MaterialKind::Wood,100,100,false,0,{distant.x+1,distant.y}});
    CivilizationUtilityDecision gather;
    gather.intent=CivilizationIntent::Gather;gather.resourceNode=99;
    gather.material=MaterialKind::Wood;gather.quantity=4;
    auto candidates=assessResidentGatherAlternatives(world,resident,here,gather,220,4);
    assert(candidates.size()==1 &&candidates[0].source==101 &&candidates[0].feasible);
    const int cost=candidates[0].travelMinutes;
    assert(cost>0);
    assert(!assessResidentGatherAlternatives(world,resident,here,gather,100+cost,4)[0].feasible);
    world.resourceNodes[0].quantity=0;
    candidates=assessResidentGatherAlternatives(world,resident,here,gather,220,4);
    assert(candidates[0].quantity==10); // distant change is unknown
    candidates=assessResidentGatherAlternatives(world,resident,distant,gather,220,4);
    const auto unavailable=std::find_if(candidates.begin(),candidates.end(),[](const auto& c){return c.source==101;});
    assert(unavailable!=candidates.end() &&!unavailable->feasible &&unavailable->quantity==0);

    // A reachable, remembered edible source may be hidden by a shelter.
    // Hidden stock changes cannot replan the resident until direct sight.
    {
        World occluded=world;
        occluded.facilities.clear();
        occluded.generatedNaturalChunks.clear();
        auto& replanActor=occluded.characters.front();
        replanActor.memory.entries.clear();
        replanActor.needs.hunger=0.50;
        const GridPos patch{here.x+4,here.y};
        occluded.resourceNodes={{103,MaterialKind::PlantFood,9,9,false,0,patch}};
        assert(rememberResidentKnownLocalResources(occluded,replanActor,patch)==1);
        const int lastSeen=occluded.minute;
        occluded.minute+=10;
        ConstructedFacility shelter;
        shelter.id=55;shelter.kind=FacilityKind::Shelter;
        shelter.state=FacilityState::Operational;shelter.active=true;
        shelter.durability=1.0;shelter.pos={here.x+2,here.y};
        occluded.facilities.push_back(shelter);
        assert(!residentHasLineOfSight(occluded,here,patch));
        CivilizationUtilityDecision food=gather;
        food.material=MaterialKind::PlantFood;
        const auto assess=[&](){
            const auto result=assessResidentGatherAlternatives(
                occluded,replanActor,here,food,220,4);
            assert(result.size()==1 &&result[0].source==103);
            return result.front();
        };
        const auto unchanged=assess();
        assert(unchanged.remembered &&unchanged.observedMinute==lastSeen);
        assert(unchanged.quantity==9 &&unchanged.reachable &&unchanged.feasible);
        assert(!unchanged.route.empty());

        occluded.resourceNodes.front().quantity=0;
        const auto hiddenLoss=assess();
        assert(hiddenLoss.remembered &&hiddenLoss.observedMinute==lastSeen);
        assert(hiddenLoss.quantity==9 &&hiddenLoss.reachable &&hiddenLoss.feasible);
        assert(hiddenLoss.travelMinutes==unchanged.travelMinutes);

        occluded.facilities.clear();
        assert(residentHasLineOfSight(occluded,here,patch));
        const auto visibleLoss=assess();
        assert(visibleLoss.quantity==0 &&!visibleLoss.feasible);
        occluded.resourceNodes.front().quantity=4;
        const auto visibleStock=assess();
        assert(!visibleStock.remembered &&visibleStock.observedMinute==occluded.minute);
        assert(visibleStock.quantity==4 &&visibleStock.reachable &&visibleStock.feasible);
    }

    PendingContextAction pending;
    pending.kind=ContextActionKind::Civilization;pending.token=7;
    pending.civilization=gather;
    auto& goal=pending.gatherGoal;
    goal.goalId=goal.token=7;goal.actor=1;goal.material=MaterialKind::Wood;
    goal.createdMinute=goal.issuedMinute=100;goal.expiresMinute=220;
    goal.targetQuantity=8;goal.attempt=1;
    rememberResidentGatherAssessment(resident,pending,101,GatherAssessmentCause::LocalCompetition,false,true,6);
    rememberResidentGatherAssessment(resident,pending,102,GatherAssessmentCause::LocalCompetition,false,true,2);
    ResidentGatherAssessment assessment;
    assert(readResidentGatherAssessment(resident.memory.entries.back(),1,102,assessment));
    assert(assessment.quantity==2 &&!assessment.actualFailure &&assessment.token==7);
    auto corrupt=resident.memory.entries.back();
    corrupt.tags[1]="-1 7 99 5 220 2 0 1";
    assert(!readResidentGatherAssessment(corrupt,1,102,assessment));
    corrupt=resident.memory.entries.back();corrupt.where="resource-node:555";
    assert(!readResidentGatherAssessment(corrupt,1,102,assessment));
    assert(!readResidentGatherAssessment(resident.memory.entries.back(),2,102,assessment));
    for(int n=0;n<25;++n){
        goal.goalId=goal.token=pending.token=100+n;
        goal.createdMinute=goal.issuedMinute=2000*n+100;
        goal.expiresMinute=goal.createdMinute+120;
        rememberResidentGatherAssessment(resident,pending,goal.createdMinute,
            GatherAssessmentCause::DeadlineInsufficient,false,false,0);
    }
    int count=0;
    for(const auto& memory:resident.memory.entries)
        if(!memory.tags.empty() &&memory.tags[0]=="gather_assessment_v1") ++count;
    assert(count==12);
}
