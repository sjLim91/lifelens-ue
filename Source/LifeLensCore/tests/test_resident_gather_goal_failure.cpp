#include <cassert>
#include <iostream>
#include "al1_natural_witness.h"
#include "lifelens/ResidentResourceOutcomePreference.h"
#include "lifelens/CoreNavigation.h"
#include "lifelens/ResidentGatherAssessment.h"
#include "lifelens/NaturalEcologyLifecycle.h"

using namespace lifelens;

namespace {

// This is a controlled executor regression, not evidence from untouched New
// Game. The fixture supplies work already in flight; every stock change,
// observation, replacement token and subsequent harvest still comes from Core.
void competitionReplan(bool fullAlternative,bool exhaustOriginal)
{
    Simulation sim(874213954ULL);
    sim.setupNewGame();
    auto fixture=sim.captureSnapshot();
    fixture.world.minute=500;
    const auto origin=chunkOriginGrid(fixture.world.initialStartRegion().region.coord);
    GridPos here{};
    bool found=false;
    for(int y=2;y<28 &&!found;++y) for(int x=2;x<20 &&!found;++x){
        bool dry=true;
        for(int dx=0;dx<10;++dx)
            dry&=coreGroundTraversable(fixture.world,{origin.x+x+dx,origin.y+y});
        if(dry){here={origin.x+x,origin.y+y};found=true;}
    }
    assert(found);
    const GridPos originalPosition{here.x+4,here.y};
    const GridPos fullPosition{here.x+8,here.y};
    constexpr ResourceNodeId originalSource=101,partialSource=102,fullSource=103;
    // Keep procedural patch identities/baselines valid in this controlled save.
    // Empty their stock so only the three explicit fixture sources compete.
    for(auto& source:fixture.world.resourceNodes) source.quantity=0;
    fixture.world.resourceNodes.push_back(
        {originalSource,MaterialKind::Stone,exhaustOriginal?4:8,8,false,0,originalPosition});
    fixture.world.resourceNodes.push_back(
        {partialSource,MaterialKind::Stone,2,2,false,0,here});
    if(fullAlternative)
        fixture.world.resourceNodes.push_back(
            {fullSource,MaterialKind::Stone,8,8,false,0,fullPosition});
    const CharacterId worker=fixture.world.characters[0].id;
    const CharacterId observer=fixture.world.characters[1].id;
    for(auto& actor:fixture.world.characters){
        actor.needs={0.05,0.05,0.05,0.05,0.05};
        actor.civilization.inventory={};
        actor.civilization.gatheringSkill=0.5;
        if(actor.id!=observer)
            actor.civilization.inventory.add(
                {ItemKind::RawMaterial,MaterialKind::Stone,actor.id==worker?4:8,0.5,1.0});
        auto& runtime=fixture.runtime.at(actor.id);
        runtime={};
        runtime.pos=actor.id==worker ? originalPosition
            : actor.id==observer ? here : GridPos{here.x,here.y+20};
    }
    const auto pending=[&](CharacterId actor,std::uint64_t token,int quantity){
        PendingContextAction action;
        action.kind=ContextActionKind::Civilization;
        action.token=token;action.issuedMinute=495;
        action.hasSpatialTarget=true;action.targetPos=originalPosition;
        action.civilization.intent=CivilizationIntent::Gather;
        action.civilization.resourceNode=originalSource;
        action.civilization.material=MaterialKind::Stone;
        action.civilization.quantity=quantity;action.civilization.utility=0.6;
        auto& goal=action.gatherGoal;
        goal.goalId=goal.token=token;goal.actor=actor;
        goal.material=MaterialKind::Stone;
        goal.createdMinute=goal.issuedMinute=495;goal.expiresMinute=615;
        goal.inventoryAtIssue=actor==worker?4:0;
        goal.targetQuantity=8;goal.attempt=1;
        return action;
    };
    fixture.runtime.at(worker).pendingContext=pending(worker,1,4);
    fixture.runtime.at(observer).pendingContext=pending(observer,2,8);
    fixture.nextContextActionToken=3;
    std::string error;
    const bool restored=sim.restoreSnapshot(fixture,&error);
    if(!restored) std::cerr<<"competition fixture restore: "<<error<<'\n';
    assert(restored);
    if(fullAlternative){
        const auto alternatives=assessResidentGatherAlternatives(
            sim.world(),al1_test::resident(sim,observer),here,
            fixture.runtime.at(observer).pendingContext.civilization,615,8);
        const auto partial=std::find_if(alternatives.begin(),alternatives.end(),
            [](const auto& candidate){return candidate.source==partialSource;});
        const auto full=std::find_if(alternatives.begin(),alternatives.end(),
            [](const auto& candidate){return candidate.source==fullSource;});
        assert(partial!=alternatives.end() &&full!=alternatives.end());
        assert(partial->feasible &&full->feasible &&partial->score>full->score);
    }
    sim.step(); // Worker really harvests before observer reevaluates its goal.
    assert(al1_test::resource(sim,originalSource).quantity==(exhaustOriginal?0:4));
    assert(al1_test::resident(sim,worker).civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Stone)==8);
    bool witnessed=false;
    for(const auto& memory:al1_test::resident(sim,observer).memory.entries){
        ResidentGatherAssessment assessment;
        if(readResidentGatherAssessment(memory,observer,sim.world().minute,assessment)
           &&assessment.cause==GatherAssessmentCause::LocalCompetition
           &&assessment.token==2 &&!assessment.actualFailure)
            witnessed=true;
    }
    assert(witnessed);
    auto selected=sim.observePendingContextAction(observer);
    if(fullAlternative){
        assert(selected.active &&selected.resourceNode==fullSource);
        assert(selected.token!=2 &&selected.gatherGoal.previousToken==2
            &&selected.gatherGoal.goalId==2 &&selected.gatherGoal.attempt==2
            &&selected.gatherGoal.createdMinute==495 &&selected.gatherGoal.expiresMinute==615);
    }else{
        // With no full-goal alternative, witnessed contention does not discard
        // still-useful stock for the higher-scoring two-unit source.
        assert(selected.active &&selected.token==2 &&selected.resourceNode==originalSource);
    }
    if(exhaustOriginal){
        for(int tick=0;tick<60 &&selected.token==2;++tick){
            sim.step();selected=sim.observePendingContextAction(observer);
        }
        assert(selected.active &&selected.resourceNode==partialSource
            &&selected.gatherGoal.previousToken==2 &&selected.gatherGoal.goalId==2);
    }
    const auto expectedSource=fullAlternative?fullSource:exhaustOriginal?partialSource:originalSource;
    const int expectedQuantity=fullAlternative?8:exhaustOriginal?2:4;
    bool completed=false;
    for(int tick=0;tick<60 &&!completed;++tick){
        sim.step();
        for(const auto& event:sim.logs()){
            if(event.find("AL1_CORE_GOAL_RESULT actor=")==std::string::npos
               ||al1_test::number(event,"pending_token")!=selected.token) continue;
            assert(al1_test::number(event,"source")==expectedSource);
            assert(al1_test::field(event,"outcome")==
                (fullAlternative?"achieved":"progress-unmet"));
            completed=true;
        }
    }
    assert(completed);
    assert(al1_test::resident(sim,observer).civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Stone)==expectedQuantity);
    assert(al1_test::resource(sim,expectedSource).quantity==0);
    const auto ending=sim.captureSnapshot().runtime.at(observer).pos;
    assert(!sameGridPos(ending,here) ||exhaustOriginal);
    std::cout<<"AL1_CONTROLLED_COMPETITION full_alternative="<<fullAlternative
        <<" exhausted_original="<<exhaustOriginal<<" selected_source="<<expectedSource
        <<" inventory_gain="<<expectedQuantity<<" natural_acceptance=NOT_PROVEN\n";
}

// A real first Gather can produce fewer materials than its declared goal.
// The next bounded Core token must reuse that SAME goal; logging a partial
// success and starting an unrelated fresh objective is not completion.
void partialGatherContinuesOriginalGoal(bool recoveredNative=false)
{
    Simulation sim(874213954ULL);
    sim.setupNewGame();
    auto fixture=sim.captureSnapshot();
    fixture.world.minute=500;
    const CharacterId actor=fixture.world.characters.front().id;
    const GridPos sourcePosition=fixture.runtime.at(actor).pos;
    constexpr ResourceNodeId source=10000003;
    for(auto& node:fixture.world.resourceNodes) node.quantity=0;
    fixture.world.resourceNodes.push_back(
        {source,MaterialKind::Stone,8,8,false,0,sourcePosition});
    for(auto& resident:fixture.world.characters){
        resident.needs={0.05,0.05,0.05,0.05,0.05};
        resident.civilization.inventory={};
        auto& state=fixture.runtime.at(resident.id);
        state={};
        state.pos=resident.id==actor ? sourcePosition
            : GridPos{sourcePosition.x+30,sourcePosition.y+30};
    }
    PendingContextAction first;
    first.token=101;
    first.kind=ContextActionKind::Civilization;
    first.issuedMinute=499;
    first.hasSpatialTarget=true;
    first.targetPos=sourcePosition;
    first.civilization.intent=CivilizationIntent::Gather;
    first.civilization.resourceNode=source;
    first.civilization.material=MaterialKind::Stone;
    first.civilization.quantity=2;
    first.civilization.utility=0.6;
    first.gatherGoal.token=101;first.gatherGoal.goalId=recoveredNative?100:101;
    first.gatherGoal.actor=actor;
    first.gatherGoal.material=MaterialKind::Stone;
    first.gatherGoal.createdMinute=first.gatherGoal.issuedMinute=499;
    first.gatherGoal.expiresMinute=619;
    first.gatherGoal.inventoryAtIssue=0;
    first.gatherGoal.targetQuantity=4;
    first.gatherGoal.attempt=recoveredNative?2:1;
    first.gatherGoal.previousToken=recoveredNative?100:0;
    first.gatherGoal.composed=!recoveredNative; // Explicit resident-authored resource predicate.
    fixture.runtime.at(actor).pendingContext=first;
    fixture.nextContextActionToken=102;
    std::string error;
    const bool restored=sim.restoreSnapshot(fixture,&error);
    if(!restored) std::cerr<<"partial continuation fixture restore: "<<error<<'\n';
    assert(restored);

    bool firstCompleted=false;
    for(int tick=0;tick<25 &&!firstCompleted;++tick){
        sim.step();
        for(const auto& log:sim.logs())
            if(log.find("AL1_CORE_GOAL_RESULT actor=")!=std::string::npos
               &&al1_test::number(log,"pending_token")==101
               &&al1_test::field(log,"outcome")=="progress-unmet")
                firstCompleted=true;
    }
    assert(firstCompleted);
    assert(al1_test::resident(sim,actor).civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Stone)==2);
    assert(al1_test::resource(sim,source).quantity==6);
    // The physical result remains visible even after the next token is
    // issued. It may NOT be overwritten by Core planning observability.
    const auto activity=sim.observeResidentCivilizationActivity(actor);
    assert(activity.active &&activity.success
        &&activity.kind==CivilizationActivityKind::Gather
        &&activity.resourceNode==source &&activity.quantity==2);
    const auto second=sim.observePendingContextAction(actor);
    assert(second.active &&second.token!=101 &&second.resourceNode==source);
    assert(second.gatherGoal.goalId==(recoveredNative?100:101) &&second.gatherGoal.previousToken==101
        &&second.gatherGoal.targetQuantity==4 &&second.gatherGoal.attempt==(recoveredNative?3:2)
        &&second.gatherGoal.createdMinute==499
        &&second.gatherGoal.expiresMinute==619);

    bool achieved=false;
    for(int tick=0;tick<25 &&!achieved;++tick){
        sim.step();
        for(const auto& log:sim.logs())
            if(log.find("AL1_CORE_GOAL_RESULT actor=")!=std::string::npos
               &&al1_test::number(log,"pending_token")==second.token
               &&al1_test::field(log,"outcome")=="achieved")
                achieved=true;
    }
    assert(achieved);
    assert(al1_test::resident(sim,actor).civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Stone)>=4);
    assert(al1_test::resource(sim,source).quantity<=4);
    assert(!sim.observePendingContextAction(actor).gatherGoal.active());
    std::cout<<"AL1_CONTROLLED_PARTIAL_CONTINUATION actor="<<actor
        <<" goal_id="<<first.gatherGoal.goalId<<" original_token=101 next_token="<<second.token
        <<" physical_goal_achieved=1 natural_acceptance=NOT_PROVEN\n";
}

// Controlled recovered token; all physical collection, follow-up issuance
// and stock changes still come from Core at real water access.
void partialWaterGatherChecksRemainingCapacity(bool hasSpare,bool loseSpare)
{
    Simulation sim(874213954ULL);
    sim.setupNewGame();
    auto fixture=sim.captureSnapshot();
    fixture.world.minute=500;
    fixture.world.externalPhysicalExecution=true;
    ResourceNodeId source=0;
    GridPos access{};
    int stock=0;
    for(const auto& node:fixture.world.resourceNodes){
        if(node.material!=MaterialKind::Water ||node.quantity<8
           ||!resolveCivilizationResourceAccessGridPosition(
               fixture.world,node.id,access)) continue;
        source=node.id;
        stock=node.quantity;
        break;
    }
    assert(source!=0);
    const CharacterId actor=fixture.world.characters.front().id;
    for(auto& character:fixture.world.characters){
        character.needs={0.05,0.05,0.05,0.05,0.05};
        character.civilization.inventory={};
        auto& state=fixture.runtime.at(character.id);
        state={};
        state.pos=character.id==actor
            ? access : GridPos{access.x+30,access.y+30};
    }
    auto& civ=fixture.world.characters.front().civilization;
    civ.gatheringSkill=0.5;
    civ.inventory.add({ItemKind::SimpleContainer,MaterialKind::Clay,
        hasSpare ? 4 : 3,0.5,1.0});

    PendingContextAction first;
    first.token=101;
    first.kind=ContextActionKind::Civilization;
    first.issuedMinute=499;
    first.hasSpatialTarget=true;
    first.targetPos=access;
    first.civilization.intent=CivilizationIntent::Gather;
    first.civilization.resourceNode=source;
    first.civilization.material=MaterialKind::Water;
    first.civilization.quantity=2;
    first.civilization.utility=0.6;
    auto& goal=first.gatherGoal;
    goal.token=101;
    goal.goalId=goal.previousToken=100;
    goal.actor=actor;
    goal.material=MaterialKind::Water;
    goal.createdMinute=goal.issuedMinute=499;
    goal.expiresMinute=619;
    goal.inventoryAtIssue=0;
    goal.targetQuantity=4;
    goal.attempt=2;
    fixture.runtime.at(actor).pendingContext=first;
    fixture.nextContextActionToken=102;
    std::string error;
    assert(sim.restoreSnapshot(fixture,&error));
    assert(sim.completeExternalContextAction(actor,first.token,access));
    const auto& carried=al1_test::resident(sim,actor).civilization.inventory;
    const auto firstActivity=sim.observeResidentCivilizationActivity(actor);
    assert(firstActivity.active &&firstActivity.success
           &&firstActivity.kind==CivilizationActivityKind::Gather
           &&firstActivity.resourceNode==source &&firstActivity.quantity==3);
    assert(portableWaterCount(carried)==3);
    assert(emptySimpleContainerCount(carried)==(hasSpare ? 1 : 0));
    assert(al1_test::resource(sim,source).quantity==stock-3);

    const auto next=sim.observePendingContextAction(actor);
    if(!hasSpare){
        assert(!next.active &&"full containers cannot authorize another trip");
        assert(sim.captureSnapshot().nextContextActionToken==102);
        return;
    }
    assert(next.active &&next.token==102 &&next.resourceNode==source
           &&next.gatherGoal.goalId==100 &&next.gatherGoal.previousToken==101
           &&next.gatherGoal.expiresMinute==619);

    // A genuine change after issuance still fails in physical execution.
    if(loseSpare){
        auto changed=sim.captureSnapshot();
        auto& inventory=changed.world.characters.front().civilization.inventory;
        assert(inventory.remove(ItemKind::SimpleContainer,MaterialKind::Clay,1));
        assert(sim.restoreSnapshot(changed,&error));
    }
    assert(sim.completeExternalContextAction(actor,next.token,access)==!loseSpare);
    const auto& finalInventory=al1_test::resident(sim,actor).civilization.inventory;
    assert(portableWaterCount(finalInventory)==(loseSpare ? 3 : 4));
    assert(al1_test::resource(sim,source).quantity==stock-(loseSpare ? 3 : 4));
    bool recordedFailure=false;
    for(const auto& log:sim.logs()){
        if(log.find("AL1_CORE_GATHER_FAILURE")!=std::string::npos
           &&al1_test::number(log,"pending_token")==next.token
           &&al1_test::field(log,"cause")=="container-missing")
            recordedFailure=true;
    }
    assert(recordedFailure==loseSpare);
}

// Controlled entry point, but *real* survival preemption, physical eating,
// resumed ContextAction issuance and actual Core gathering. Snapshot replay
// must remain byte-identical; the fixture does not claim natural goal selection.
void survivalInterruptResumesSameGoal()
{
    Simulation sim(874213954ULL);
    sim.setupNewGame();
    auto fixture=sim.captureSnapshot();
    fixture.world.minute=500;
    const CharacterId actor=fixture.world.characters.front().id;
    const GridPos location=fixture.runtime.at(actor).pos;
    constexpr ResourceNodeId source=10000004;
    for(auto& node:fixture.world.resourceNodes) node.quantity=0;
    fixture.world.resourceNodes.push_back(
        {source,MaterialKind::Stone,12,12,false,0,location});
    for(auto& resident:fixture.world.characters){
        resident.needs={0.02,0.02,0.02,0.02,0.02};
        resident.civilization.inventory={};
        auto& runtime=fixture.runtime.at(resident.id);
        runtime={};
        runtime.pos=resident.id==actor ? location
            : GridPos{location.x+28,location.y+28};
    }
    auto& worker=fixture.world.characters.front();
    worker.needs={0.96,0.02,0.02,0.02,0.02};
    worker.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::PlantFood,3,0.5,1.0});
    assert(actionAvailableFor(fixture.world,worker,Goal::Eat));

    PendingContextAction old;
    old.token=101;
    old.kind=ContextActionKind::Civilization;
    old.issuedMinute=499;
    old.hasSpatialTarget=true;
    old.targetPos=location;
    old.civilization.intent=CivilizationIntent::Gather;
    old.civilization.resourceNode=source;
    old.civilization.material=MaterialKind::Stone;
    old.civilization.quantity=4;
    old.civilization.utility=0.65;
    old.gatherGoal.goalId=old.gatherGoal.token=101;
    old.gatherGoal.actor=actor;
    old.gatherGoal.material=MaterialKind::Stone;
    old.gatherGoal.createdMinute=old.gatherGoal.issuedMinute=499;
    old.gatherGoal.expiresMinute=619;
    old.gatherGoal.inventoryAtIssue=0;
    old.gatherGoal.targetQuantity=4;
    old.gatherGoal.attempt=1;
    old.gatherGoal.composed=true;
    fixture.runtime.at(actor).pendingContext=old;
    fixture.nextContextActionToken=102;
    std::string error;
    assert(sim.restoreSnapshot(fixture,&error));

    sim.step(); // Actual high hunger preempts the in-flight Stone Gather.
    auto paused=sim.captureSnapshot();
    const auto& suspended=paused.runtime.at(actor).suspendedGather;
    assert(suspended.active());
    assert(suspended.goal.goalId==101 &&suspended.goal.token==101
        &&suspended.goal.expiresMinute==619 &&suspended.goal.attempt==1
        &&suspended.source==source &&suspended.requestedQuantity==4);
    assert(!sim.observePendingContextAction(actor).gatherGoal.active());
    bool loggedInterruption=false;
    for(const auto& log:sim.logs()){
        if(log.find("AL1_CORE_GOAL_SUSPENDED actor=")!=std::string::npos
           &&al1_test::number(log,"actor")==actor
           &&al1_test::number(log,"goal_id")==101)
            loggedInterruption=true;
    }
    assert(loggedInterruption);

    // This controlled branch supplies Stone independently of the old token.
    // Retirement can observe satisfaction but cannot attribute a harvest.
    auto supplied=paused;
    auto& suppliedInventory=supplied.world.characters.front().civilization.inventory;
    assert(suppliedInventory.count(ItemKind::RawMaterial,MaterialKind::Stone)==0);
    suppliedInventory.add({ItemKind::RawMaterial,MaterialKind::Stone,4,0.5,1.0});
    Simulation externallySatisfied(1);
    assert(externallySatisfied.restoreSnapshot(supplied,&error));
    const int suppliedStock=al1_test::resource(externallySatisfied,source).quantity;
    std::vector<std::string> retirementEvents;
    externallySatisfied.onEvent([&](const std::string& event){
        retirementEvents.push_back(event);
    });
    externallySatisfied.step();
    assert(al1_test::resource(externallySatisfied,source).quantity==suppliedStock);
    assert(al1_test::resident(externallySatisfied,actor).civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Stone)==4);
    assert(!externallySatisfied.captureSnapshot().runtime.at(actor).suspendedGather.active());
    int retirementReceipts=0;
    for(const auto& event:retirementEvents){
        if(al1_test::field(event,"actor")!=std::to_string(actor)
           ||al1_test::field(event,"pending_token")!="101") continue;
        assert(event.find("AL1_CORE_GOAL_UNMET actor=")==std::string::npos);
        assert(event.find("AL1_CORE_GATHER_RESULT actor=")==std::string::npos);
        assert(event.find("AL1_CORE_GOAL_RESULT actor=")==std::string::npos);
        if(event.find("AL1_CORE_GOAL_SATISFIED_WITHOUT_RESUME actor=")!=std::string::npos){
            assert(al1_test::number(event,"goal_id")==101);
            assert(al1_test::field(event,"disposition")=="already-achieved");
            ++retirementReceipts;
        }
    }
    assert(retirementReceipts==1);

    // No original token is revived by reloading the in-flight survival plan.
    const auto bytes=al1_test::bytes(paused);
    SimulationStateSnapshot decoded;
    assert(decodeSimulationSnapshot(bytes,decoded,&error));
    assert(decoded.runtime.at(actor).suspendedGather.active());
    assert(al1_test::bytes(decoded)==bytes);
    Simulation replay(1);
    assert(replay.restoreSnapshot(decoded,&error));
    assert(al1_test::bytes(replay.captureSnapshot())==bytes);

    bool sawPhysicalRelief=false,sawNewGather=false,sawHarvest=false;
    std::uint64_t resumedToken=0;
    const int stockBefore=al1_test::resource(sim,source).quantity;
    for(int tick=0;tick<116 &&!sawHarvest;++tick){
        sim.step();
        replay.step();
        const auto current=al1_test::bytes(sim.captureSnapshot());
        assert(current==al1_test::bytes(replay.captureSnapshot()));
        const Character& resident=al1_test::resident(sim,actor);
        if(resident.needs.hunger<0.8) sawPhysicalRelief=true;
        const auto token=sim.observePendingContextAction(actor);
        if(token.gatherGoal.active() &&token.gatherGoal.goalId==101
           &&token.gatherGoal.previousToken==101){
            assert(sawPhysicalRelief);
            assert(token.token!=101 &&token.gatherGoal.attempt==2);
            assert(token.gatherGoal.targetQuantity==4
                &&token.gatherGoal.expiresMinute==619);
            resumedToken=token.token;
            sawNewGather=true;
        }
        // A zero-distance Core Gather may issue token 102 and physically
        // harvest all four units within a SINGLE simulation minute. In that
        // legitimate case observePendingContextAction is already cleared;
        // the same-tick authoritative issue/result receipts are the proof.
        for(const auto& event:sim.logs()){
            if(event.find("AL1_CORE_GOAL_RESUMED actor=")!=std::string::npos
               &&al1_test::number(event,"actor")==actor
               &&al1_test::number(event,"goal_id")==101){
                assert(sawPhysicalRelief);
                assert(al1_test::number(event,"previous_token")==101);
                assert(al1_test::number(event,"attempt")==2);
                assert(al1_test::number(event,"target_quantity")==4);
                resumedToken=static_cast<std::uint64_t>(
                    al1_test::number(event,"pending_token"));
                assert(resumedToken>101);
                sawNewGather=true;
            }
            if(event.find("AL1_CORE_GOAL_RESULT actor=")!=std::string::npos
               &&al1_test::number(event,"goal_id")==101
               &&al1_test::field(event,"outcome")=="achieved"
               &&al1_test::number(event,"pending_token")!=101){
                assert(sawNewGather);
                assert(al1_test::number(event,"pending_token")==resumedToken);
                sawHarvest=true;
            }
        }
    }
    if(!(sawPhysicalRelief &&sawNewGather &&sawHarvest)){
        const auto& resident=al1_test::resident(sim,actor);
        const auto current=sim.captureSnapshot();
        const auto& runtime=current.runtime.at(actor);
        std::cerr<<"AL1_SURVIVAL_RESUME_DIAGNOSTIC relief="<<sawPhysicalRelief
            <<" resumed="<<sawNewGather<<" harvest="<<sawHarvest
            <<" minute="<<current.world.minute
            <<" hunger="<<resident.needs.hunger
            <<" thirst="<<resident.needs.thirst
            <<" sleep="<<resident.needs.sleep
            <<" bladder="<<resident.needs.bladder
            <<" hygiene="<<resident.needs.hygiene
            <<" plan_actions="<<runtime.plan.size()
            <<" goal="<<static_cast<int>(runtime.goal)
            <<" pending="<<runtime.pendingContext.token
            <<" pending_kind="<<static_cast<int>(runtime.pendingContext.kind)
            <<" pending_resource="<<runtime.pendingContext.civilization.resourceNode
            <<" suspended="<<runtime.suspendedGather.active()
            <<" stock="<<al1_test::resource(sim,source).quantity<<'\n';
        CivilizationUtilityDecision assess;
        assess.intent=CivilizationIntent::Gather;
        assess.material=MaterialKind::Stone;
        assess.quantity=4;
        for(const auto& candidate:assessResidentGatherAlternatives(
                sim.world(),resident,runtime.pos,assess,619,4)){
            std::cerr<<" candidate="<<candidate.source
                <<" quantity="<<candidate.quantity
                <<" feasible="<<candidate.feasible
                <<" reachable="<<candidate.reachable
                <<" reason="<<candidate.reason<<'\n';
        }
        int reported=0;
        for(const auto& event:sim.logs())
            if(event.find("AL1_CORE_")!=std::string::npos
               ||event.find("preempted")!=std::string::npos){
                if(++reported<=80) std::cerr<<" diag_log "<<event<<'\n';
            }
    }
    assert(sawPhysicalRelief &&sawNewGather &&sawHarvest);
    assert(resumedToken>101);
    assert(al1_test::resident(sim,actor).civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Stone)>=4);
    assert(al1_test::resource(sim,source).quantity<stockBefore);
    assert(!sim.captureSnapshot().runtime.at(actor).suspendedGather.active());

    // An expired suspended goal is NOT revived even when the actor is safe.
    auto expired=paused;
    expired.runtime.at(actor).suspendedGather.goal.expiresMinute=
        expired.world.minute;
    // Deadline cleanup must work even before the urgent Eat plan settles.
    Simulation urgentOverdue(1);
    assert(urgentOverdue.restoreSnapshot(expired,&error));
    urgentOverdue.step();
    assert(!urgentOverdue.captureSnapshot().runtime.at(actor).suspendedGather.active());
    auto& state=expired.runtime.at(actor);
    state.pendingContext.clear();
    state.plan.clear();
    state.goal=Goal::Idle;
    for(auto& resident:expired.world.characters)
        if(resident.id==actor)
            resident.needs={0.01,0.01,0.01,0.01,0.01};
    Simulation overdue(1);
    assert(overdue.restoreSnapshot(expired,&error));
    for(int tick=0;tick<12;++tick) overdue.step();
    assert(!overdue.captureSnapshot().runtime.at(actor).suspendedGather.active());
    for(const auto& log:overdue.logs())
        if(log.find("AL1_CORE_GOAL_RESUMED actor=")!=std::string::npos
           &&al1_test::number(log,"goal_id")==101)
            assert(false &&"expired Gather cannot issue a fresh token");

    std::cout<<"AL1_CONTROLLED_SURVIVAL_RESUME actor="<<actor
        <<" goal_id=101 original_token=101 resumed_token="<<resumedToken
        <<" actual_survival_relief=1 Core_harvest=1 snapshot_replay=equal"
        <<" natural_acceptance=NOT_PROVEN\n";
}

// Reuse a genuinely issued Wood Gather in a natural v4 world. The varied
// target/material pairs below are controlled supported saves, not a claim
// that natural residents currently issue mismatched source identities.
int explicitGatherMaterialOwnership()
{
    constexpr CharacterId actor=3;
    constexpr ResourceNodeId woodSource=9058415916864988904ULL;
    constexpr ResourceNodeId fiberSource=8646225875782860792ULL;
    Simulation natural(42,0,4);
    natural.setupNewGame();
    while(natural.world().minute<981) natural.step();
    const auto initial=natural.captureSnapshot();
    const auto& issued=initial.runtime.at(actor).pendingContext;
    assert(issued.active()&&issued.token==62&&issued.gatherGoal.goalId==62
        &&issued.gatherGoal.expiresMinute==1065&&issued.civilization.intent==CivilizationIntent::Gather
        &&issued.civilization.material==MaterialKind::Wood&&issued.civilization.resourceNode==woodSource);
    assert(al1_test::resource(natural,woodSource).material==MaterialKind::Wood);
    assert(al1_test::resource(natural,fiberSource).material==MaterialKind::Fiber);
    const auto sameStock=[](const ResourceNode& a,const ResourceNode& b){
        return a.quantity==b.quantity&&a.ecologyMinute==b.ecologyMinute
            &&a.flower01==b.flower01&&a.fruit01==b.fruit01&&a.trees.size()==b.trees.size()
            &&std::equal(a.trees.begin(),a.trees.end(),b.trees.begin(),[](const auto& x,const auto& y){
                return x.ordinal==y.ordinal&&x.bornMinute==y.bornMinute&&x.remainingWood==y.remainingWood
                    &&x.capacity==y.capacity&&x.felledMinute==y.felledMinute&&x.generation==y.generation;
            });
    };
    int directViolations=0,tokenViolations=0;
    // Same real sources through the existing direct execution helper. Unknown
    // deliberately retains its prior inferred actual-material behavior.
    for(int lane:{0,1,2,3,4}){
        auto input=initial;
        auto resident=std::find_if(input.world.characters.begin(),input.world.characters.end(),
            [&](const Character& c){return c.id==actor;});
        assert(resident!=input.world.characters.end());
        auto decision=issued.civilization;
        decision.resourceNode=lane==0||lane==4?woodSource:fiberSource;
        decision.material=lane==0||lane==3?MaterialKind::Wood:lane==2?MaterialKind::Unknown:MaterialKind::Fiber;
        if(lane==4) input.world.minute=1064; // last valid minute; actual wood timestamp must not change
        auto* node=findCivilizationResource(input.world,decision.resourceNode);
        assert(node);
        const auto before=*node;
        GridPos access{};
        assert(resolveCivilizationResourceAccessGridPosition(input.world,node->id,access)
            &&coreGroundTraversable(input.world,access));
        const int held=resident->civilization.inventory.count(ItemKind::RawMaterial,node->material);
        const double skill=resident->civilization.gatheringSkill;
        const auto result=executeCivilizationDecisionAtPosition(input.world,*resident,decision,access);
        const int credit=resident->civilization.inventory.count(ItemKind::RawMaterial,node->material)-held;
        if(lane<3){
            assert(result.executed&&result.success&&result.event.material==node->material
                &&result.event.quantity==3&&node->quantity==before.quantity-3&&credit==3);
        }else if(result.executed||result.success||credit!=0||!sameStock(before,*node)
                 ||resident->civilization.gatheringSkill!=skill) ++directViolations;
    }
    const auto receiptCount=[&](const Character& c,ResourceNodeId id,MaterialKind material,int at){
        return std::count_if(c.memory.entries.begin(),c.memory.entries.end(),[&](const auto& memory){
            return al1_test::isReceipt(memory,actor,id,material,at);
        });
    };
    // Matched Wood, mismatched Wood->Fiber, matched Fiber, and inverse
    // mismatched Fiber->Wood. The inverse uses the same unexpired deadline,
    // so a wrong debit would also stamp the original wood's ecology minute.
    for(int mode:{0,1})for(int lane:{0,1,2,3,4}){
        if(mode==0&&lane==4)continue; // remote explicit-ACK control only
        auto input=initial;
        auto& r=input.runtime.at(actor);auto& pending=r.pendingContext;
        const auto requested=lane==2||lane==3?MaterialKind::Fiber:MaterialKind::Wood;
        const auto source=lane==0||lane==3?woodSource:fiberSource;
        pending.civilization.resourceNode=source;
        pending.civilization.material=requested;
        pending.gatherGoal.material=requested;
        if(lane==3) input.world.minute=1064;
        assert(!contextActionExpired(pending,input.world.minute));
        GridPos access{};
        assert(resolveCivilizationResourceAccessGridPosition(input.world,source,access)
            &&coreGroundTraversable(input.world,access));
        pending.targetPos=access;r.navigationHasTarget=true;r.navigationTarget=access;
        r.navigationArrivalRadius=1;r.navigationRouteFailed=false;r.navigationRouteIndex=0;
        if(lane==4){
            r.navigationArrived=false;
            assert(!contextActionNearTarget(r.pos,access,1)
                &&buildCoreGroundRoute(input.world,r.pos,access,1,r.navigationRoute));
        }else {r.pos=access;r.navigationArrived=true;r.navigationRoute.clear();}
        const auto* n=findCivilizationResourceNodeSpatial(input.world,source);
        assert(n);const auto before=*n;
        const auto resident=std::find_if(input.world.characters.begin(),input.world.characters.end(),
            [&](const Character& c){return c.id==actor;});
        assert(resident!=input.world.characters.end());
        const int held=resident->civilization.inventory.count(ItemKind::RawMaterial,before.material);
        const int heldRequested=resident->civilization.inventory.count(ItemKind::RawMaterial,requested);
        const double skill=resident->civilization.gatheringSkill;
        const auto tool=inspectGatherTool(resident->civilization.inventory,requested);
        assert(heldRequested<pending.gatherGoal.targetQuantity);
        const auto successes=receiptCount(*resident,source,requested,input.world.minute);
        const auto frozen=al1_test::bytes(input);
        SimulationStateSnapshot decoded;std::string error;
        assert(decodeSimulationSnapshot(frozen,decoded,&error));
        Simulation live(42);
        assert(live.restoreSnapshot(decoded,&error)&&al1_test::bytes(live.captureSnapshot())==frozen);
        live.setExternalPhysicalExecution(mode!=0);
        const bool ack=mode!=0?live.completeExternalContextAction(actor,issued.token,r.pos):false;
        if(mode==0) live.step();
        const auto after=live.captureSnapshot();
        const auto& out=after.runtime.at(actor).pendingContext;
        const auto& person=al1_test::resident(live,actor);
        const auto& actual=al1_test::resource(live,source);
        const int credit=person.civilization.inventory.count(ItemKind::RawMaterial,before.material)-held;
        const int requestedCredit=person.civilization.inventory.count(ItemKind::RawMaterial,requested)-heldRequested;
        const auto newTool=inspectGatherTool(person.civilization.inventory,requested);
        const auto newSuccesses=receiptCount(person,source,requested,input.world.minute)-successes;
        int failures=0;
        for(const auto& event:live.logs()) if(event.find("AL1_CORE_GATHER_FAILURE actor=")!=std::string::npos
             &&al1_test::number(event,"actor")==actor&&al1_test::number(event,"pending_token")==issued.token
             &&al1_test::number(event,"source")==source&&al1_test::field(event,"cause")=="unspecified") ++failures;
        const bool sameTool=tool.available==newTool.available&&tool.artifactId==newTool.artifactId
            &&tool.durabilityBefore==newTool.durabilityBefore;
        const bool remote=lane==4;
        const bool matched=lane==0||lane==2;
        if(matched){
            assert((mode==0||ack)&&before.quantity-actual.quantity==3&&credit==3&&requestedCredit==3
                &&newSuccesses==1&&failures==0&&out.token!=issued.token);
        }else{
            // A native minute still advances EVERY resource's ecology clock
            // after the action, even when no harvest occurred. Compare with
            // that same real ecology transition, not a frozen pre-tick stamp.
            // Direct/explicit ACK must preserve the exact pre-action source.
            const auto expectedSource=[&]{
                if(mode!=0) return before;
                auto ecology=input.world;
                ecology.minute=after.world.minute;
                advanceNaturalEcology(ecology);
                const auto* expected=findCivilizationResourceNodeSpatial(ecology,source);
                assert(expected);
                return *expected;
            }();
            const bool noWrongPayment=sameStock(expectedSource,actual)&&credit==0&&requestedCredit==0
                &&newSuccesses==0&&person.civilization.gatheringSkill==skill&&sameTool;
            if(remote){
                assert(!ack&&noWrongPayment&&out.token==issued.token&&failures==0);
            }else{
                if(ack||!noWrongPayment||failures!=1||out.token==issued.token) ++tokenViolations;
                // Any existing legitimate failed-goal replacement must retain
                // its original predicate and target a matching real source.
                if(out.gatherGoal.active()){
                    const auto* next=findCivilizationResourceNodeSpatial(live.world(),out.civilization.resourceNode);
                    assert(next&&next->material==requested&&out.gatherGoal.goalId==issued.gatherGoal.goalId
                        &&out.gatherGoal.previousToken==issued.token&&out.gatherGoal.expiresMinute==issued.gatherGoal.expiresMinute);
                }
            }
        }
        const auto saved=al1_test::bytes(after);
        if(mode!=0) assert(!live.completeExternalContextAction(actor,issued.token,r.pos)
            &&al1_test::bytes(live.captureSnapshot())==saved);
        Simulation again(42);
        assert(decodeSimulationSnapshot(saved,decoded,&error)&&again.restoreSnapshot(decoded,&error));
        assert(al1_test::bytes(again.captureSnapshot())==saved);
        again.setExternalPhysicalExecution(mode!=0);live.step();again.step();
        assert(al1_test::bytes(live.captureSnapshot())==al1_test::bytes(again.captureSnapshot()));
    }
    std::cout<<"explicit Gather material mismatch direct violations "<<directViolations
        <<"/2 token violations "<<tokenViolations<<"/4 confirmed positive direct3 token4 remote1"<<std::endl;
    return directViolations+tokenViolations;
}
} // namespace

int main()
{
    survivalInterruptResumesSameGoal();
    partialGatherContinuesOriginalGoal();
    partialGatherContinuesOriginalGoal(true);
    partialWaterGatherChecksRemainingCapacity(false,false);
    partialWaterGatherChecksRemainingCapacity(true,false);
    partialWaterGatherChecksRemainingCapacity(true,true);
    competitionReplan(true,false);
    competitionReplan(false,false);
    competitionReplan(false,true);
    // Controlled contention regression, explicitly NOT natural acceptance:
    // start with a genuinely issued natural goal, then place a competing
    // worker at its target and execute a real Core harvest in the fixture.
    // Core must encounter failure, remember it, keep
    // the same predicate and issue/physically complete a reachable alternative.
    Simulation sim(874213954ULL);
    sim.setupNewGame();
    PendingContextActionObservation original;
    for(int tick=0;tick<14*1440 &&!original.active;++tick){
        sim.step();
        for(const auto& actor:sim.world().characters){
            const auto pending=sim.observePendingContextAction(actor.id);
            if(!pending.gatherGoal.active() ||maximumResidentNeed(actor)>0.65
               ||pending.material==MaterialKind::Water)
                continue;
            const auto sensed=observeLocalResourceProximity(
                sim.world(),actor.id,pending.targetPos,ResidentLocalPerceptionMaxRadius);
            for(const auto& other:sensed.nearbyResources){
                if(other.material!=pending.material ||other.nodeId==pending.resourceNode)
                    continue;
                GridPos access{};
                std::vector<GridPos> route;
                if(resolveCivilizationResourceAccessGridPosition(sim.world(),other.nodeId,access)
                   &&buildCoreGroundRoute(sim.world(),pending.targetPos,access,1,route)){
                    original=pending;
                    break;
                }
            }
            if(original.active) break;
        }
    }
    assert(original.active);
    auto fixture=sim.captureSnapshot();
    auto competitor=std::find_if(fixture.world.characters.begin(),fixture.world.characters.end(),
        [&](const Character& c){return c.id!=original.actor &&c.alive;});
    assert(competitor!=fixture.world.characters.end());
    fixture.runtime.at(competitor->id).pos=original.targetPos;
    CivilizationUtilityDecision preceding;
    preceding.intent=CivilizationIntent::Gather;
    preceding.resourceNode=original.resourceNode;
    preceding.material=original.material;
    preceding.quantity=al1_test::resource(sim,original.resourceNode).quantity;
    const auto drained=executeCivilizationDecisionAtPosition(
        fixture.world,*competitor,preceding,original.targetPos);
    assert(drained.executed &&drained.success &&drained.event.quantity>0);
    std::string error;
    const bool restored=sim.restoreSnapshot(fixture,&error);
    if(!restored) std::cerr<<error<<"\n";
    assert(restored);
    PendingContextActionObservation alternative;
    for(int tick=0;tick<120 &&!alternative.active;++tick){
        sim.step();
        const auto p=sim.observePendingContextAction(original.actor);
        if(p.active &&p.gatherGoal.previousToken==original.token) alternative=p;
    }
    assert(alternative.active &&alternative.resourceNode!=original.resourceNode);
    assert(alternative.gatherGoal.goalId==original.gatherGoal.goalId
        &&alternative.gatherGoal.targetQuantity==original.gatherGoal.targetQuantity
        &&alternative.gatherGoal.attempt==2);
    const auto failure=buildResidentResourceOutcomeIndex(
        al1_test::resident(sim,original.actor),sim.world().minute).find(
            original.resourceNode,"Civilization:Gather:"+std::string(materialName(original.material)));
    assert(failure.hasEvidence &&!failure.succeeded
        &&failure.reason==ResidentResourceOutcomeReason::SourceUnavailable);
    const int held=al1_test::resident(sim,original.actor).civilization.inventory.count(
        ItemKind::RawMaterial,original.material);
    const int stock=al1_test::resource(sim,alternative.resourceNode).quantity;
    // Controlled deadline boundary: even a fresh recovery token must not
    // harvest past its original goal's deadline, through either executor.
    auto expired=sim.captureSnapshot();
    expired.runtime.at(original.actor).pendingContext.gatherGoal.expiresMinute=
        expired.world.minute;
    for(bool external:{false,true}){
        expired.world.externalPhysicalExecution=external;
        Simulation overdue(1);
        assert(overdue.restoreSnapshot(expired,&error));
        const auto memoryCount=al1_test::resident(overdue,original.actor).memory.entries.size();
        if(external)
            assert(!overdue.completeExternalContextAction(original.actor,
                alternative.token,alternative.targetPos));
        else overdue.step();
        assert(!overdue.observePendingContextAction(original.actor).active);
        assert(al1_test::resident(overdue,original.actor).civilization.inventory.count(
            ItemKind::RawMaterial,original.material)==held);
        assert(al1_test::resource(overdue,alternative.resourceNode).quantity==stock);
        const auto& afterMemory=al1_test::resident(overdue,original.actor).memory.entries;
        assert(afterMemory.size()==memoryCount+1);
        ResidentGatherAssessment expiry;
        assert(readResidentGatherAssessment(afterMemory.back(),original.actor,
            overdue.world().minute,expiry));
        assert(expiry.cause==GatherAssessmentCause::DeadlineInsufficient
            &&!expiry.actualFailure &&!expiry.resumable);
        bool reported=false;
        for(const auto& event:overdue.logs())
            if(event.find("AL1_CORE_GOAL_RESULT actor=")!=std::string::npos
               &&al1_test::number(event,"pending_token")==alternative.token
               &&al1_test::field(event,"outcome")=="expired") reported=true;
        assert(reported);
    }
    bool finished=false;
    for(int tick=0;tick<120 &&!finished;++tick){
        sim.step();
        for(const auto& event:sim.logs())
            if(event.find("AL1_CORE_GATHER_RESULT actor=")!=std::string::npos
               &&al1_test::number(event,"pending_token")==alternative.token)
                finished=true;
    }
    assert(finished);
    assert(al1_test::resident(sim,original.actor).civilization.inventory.count(
        ItemKind::RawMaterial,original.material)>held);
    assert(al1_test::resource(sim,alternative.resourceNode).quantity<stock);
    std::cout<<"AL1_CONTROLLED_EXHAUSTION_RECOVERY actor="<<original.actor
        <<" goal_id="<<original.gatherGoal.goalId
        <<" failed_token="<<original.token<<" recovery_token="<<alternative.token
        <<" failed_source="<<original.resourceNode<<" alternative="<<alternative.resourceNode
        <<" physical_completion=1 natural_failure_acceptance=NOT_PROVEN\n";
    assert(explicitGatherMaterialOwnership()==0);
}
