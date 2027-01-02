#include <utility>
#include <cmath>
#include <iostream>

#include "lifelens/FamilyProgression.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

#define CHECK(expr) do { \
    if(!(expr)) { \
        std::cerr << "CHECK failed: " #expr << " at line " << __LINE__ << '\n'; \
        return 1; \
    } \
} while(false)

static Character* findCharacterById(Simulation& sim,CharacterId id)
{
    for(auto& character:sim.world().characters) if(character.id==id) return &character;
    return nullptr;
}

static Character* findCharacterById(SimulationStateSnapshot& snapshot,CharacterId id)
{
    for(auto& character:snapshot.world.characters) if(character.id==id) return &character;
    return nullptr;
}

static void setStrongBond(Relationship& relation)
{
    relation.affection=0.96;
    relation.trust=0.96;
    relation.respect=0.90;
    relation.comfort=0.96;
    relation.familiarity=0.98;
    relation.attraction=0.96;
    relation.romanticInterest=0.96;
    relation.sexualAttraction=0.92;
    relation.commitment=0.92;
    relation.conflict=0.0;
    relation.fear=0.0;
    relation.grudge=0.0;
}

int main()
{
    // The supported saved flag for an unknown birth timestamp must not make an
    // already adult resident acquire infant capacity ceilings at daily aging.
    {
        Simulation source(10101);
        source.setupNewGame();
        auto state=source.captureSnapshot();
        const auto id=state.world.characters.front().id;
        const auto noon=FamilyProgressionDecisionMinuteOfDay;
        state.world.minute=noon-1;
        auto* actor=findCharacterById(state,id);
        CHECK(actor && (actor->lifeStage==LifeStage::YoungAdult ||actor->lifeStage==LifeStage::Adult));
        CHECK(actor->hasBirthMinute);
        actor->hasBirthMinute=false;
        const int storedBirth=actor->birthMinute;
        const auto stage=actor->lifeStage;
        for(const int observedCondition:{0,1,2}){
            auto input=state;
            auto* resident=findCharacterById(input,id);
            auto& c=resident->lifeCondition;
            if(observedCondition!=0){
                c.physicalHealth=.34;
                c.reproductivePotential=observedCondition==2?0.:.23;
                c.workCapacity=observedCondition==2?0.:.42;
            }
            const auto condition=c;
            std::string error;
            std::vector<std::uint8_t> bytes;
            SimulationStateSnapshot decoded;
            CHECK(encodeSimulationSnapshot(input,bytes,&error));
            CHECK(decodeSimulationSnapshot(bytes,decoded,&error));
            Simulation live(10101), replay(10101);
            CHECK(live.restoreSnapshot(input,&error) && replay.restoreSnapshot(decoded,&error));
            live.step();replay.step();
            CHECK(live.world().minute==noon && replay.world().minute==noon);
            const auto* atNoon=findCharacterById(live,id);
            CHECK(atNoon && atNoon->alive);
            CHECK(!atNoon->hasBirthMinute && atNoon->birthMinute==storedBirth && atNoon->lifeStage==stage);
            const auto& after=atNoon->lifeCondition;
            CHECK(after.physicalHealth==condition.physicalHealth && after.workCapacity==condition.workCapacity);
            CHECK(after.reproductivePotential==condition.reproductivePotential && after.movementCapacity==condition.movementCapacity);
            CHECK(after.energyCapacity==condition.energyCapacity && after.appearanceAgeFactor==condition.appearanceAgeFactor);
            CHECK(after.lifeGoalFamilyFocus==condition.lifeGoalFamilyFocus && after.familyRoleSalience==condition.familyRoleSalience);
            std::vector<std::uint8_t> direct, same;
            CHECK(encodeSimulationSnapshot(live.captureSnapshot(),direct,&error));
            CHECK(encodeSimulationSnapshot(replay.captureSnapshot(),same,&error) && direct==same);
            CHECK(decodeSimulationSnapshot(direct,decoded,&error) && replay.restoreSnapshot(decoded,&error));
            live.step();replay.step();
            CHECK(encodeSimulationSnapshot(live.captureSnapshot(),direct,&error));
            CHECK(encodeSimulationSnapshot(replay.captureSnapshot(),same,&error) && direct==same);
        }
    }

    // Dead residents are quiescent: no Need decay and no runtime actions continue.
    {
        Simulation sim(10101);
        sim.setupNewGame();
        SimulationStateSnapshot snapshot=sim.captureSnapshot();
        const CharacterId id=snapshot.world.characters.front().id;
        Character* dead=findCharacterById(snapshot,id);
        CHECK(dead!=nullptr);
        dead->alive=false;
        dead->deathMinute=snapshot.world.minute;
        snapshot.runtime[id].goal=Goal::Sleep;
        snapshot.runtime[id].plan={{ActionType::Idle,0,10}};
        const Needs before=dead->needs;
        std::string error;
        CHECK(sim.restoreSnapshot(snapshot,&error));
        sim.runMinutes(20);
        Character* restored=findCharacterById(sim,id);
        CHECK(restored!=nullptr && !restored->alive);
        CHECK(restored->needs.hunger==before.hunger);
        CHECK(restored->needs.thirst==before.thirst);
        CHECK(restored->needs.sleep==before.sleep);
        CHECK(restored->needs.bladder==before.bladder);
        CHECK(restored->needs.hygiene==before.hygiene);
        const SimulationStateSnapshot after=sim.captureSnapshot();
        const auto runtimeIt=after.runtime.find(id);
        CHECK(runtimeIt!=after.runtime.end());
        CHECK(runtimeIt->second.plan.empty());
        CHECK(runtimeIt->second.goal==Goal::Idle);
        CHECK(!runtimeIt->second.socialActive);
    }

    // Babies/Toddlers do not run adult autonomous plans; parent care handles urgent Needs.
    {
        Simulation sim(20202);
        sim.setupNewGame();
        SimulationStateSnapshot snapshot=sim.captureSnapshot();
        const CharacterId parentA=snapshot.world.characters[0].id;
        const CharacterId parentB=snapshot.world.characters[2].id;
        Character child;
        child.id=99;
        child.name="RuntimeBaby";
        child.sex=Sex::Female;
        child.hasBirthMinute=true;
        child.birthMinute=snapshot.world.minute;
        child.lifeStage=LifeStage::Baby;
        child.parentIds={parentA,parentB};
        child.civilization.character=child.id;
        child.needs={0.05,0.05,0.96,0.05,0.05};
        child.development.attachment=0.65;
        child.development.confidence=0.55;
        child.development.socialSkill=0.20;
        child.development.emotionalSecurity=0.60;
        child.development.health=1.0;
        applyLifeStageProfile(child,LifeStage::Baby);
        snapshot.world.characters.push_back(child);
        SimulationRuntimeSnapshot childRuntime;
        childRuntime.pos=snapshot.runtime[parentB].pos;
        snapshot.runtime.emplace(child.id,childRuntime);
        snapshot.genealogy.registerBirth(child.id,parentA,parentB);
        setStrongBond(snapshot.relationships.getOrCreate(parentA,child.id));
        setStrongBond(snapshot.relationships.getOrCreate(child.id,parentA));
        setStrongBond(snapshot.relationships.getOrCreate(parentB,child.id));
        setStrongBond(snapshot.relationships.getOrCreate(child.id,parentB));

        std::string error;
        CHECK(sim.restoreSnapshot(snapshot,&error));
        int legalSleepReceipts=0;
        CharacterId caregiver=0;
        sim.onCoreContextOutcome([&](const auto& event){
            if(event.target!=child.id
               || event.code!=CoreContextOutcomeCode::ParentingPerformed
               || sim.observePendingContextAction(event.actor).parentingAction!=ParentingAction::PutToSleep)
                return;
            ++legalSleepReceipts;
            caregiver=event.actor;
        });

        sim.step();
        Character* cared=findCharacterById(sim,child.id);
        CHECK(cared!=nullptr && cared->alive);
        CHECK(legalSleepReceipts==1 && (caregiver==parentA || caregiver==parentB));
        // Contact starts a stationary activity, not an instant sleep credit.
        const double startDeficit=cared->needs.sleep;
        CHECK(startDeficit>=child.needs.sleep);
        const SimulationStateSnapshot after=sim.captureSnapshot();
        const auto& occupied=after.runtime.at(child.id);
        CHECK(occupied.plan.empty());
        CHECK(occupied.goal==Goal::Idle);
        CHECK(!occupied.socialActive);
        CHECK(occupied.dependentRest.active());
        CHECK(occupied.dependentRest.caregiver==caregiver);
        CHECK(occupied.dependentRest.startedMinute==snapshot.world.minute);
        CHECK(sameGridPos(occupied.pos,childRuntime.pos));
        const auto presentation=sim.observeResidentPresentation(child.id);
        CHECK(presentation.active && presentation.physicalGoal==Goal::Sleep);
        CHECK(presentation.phase==PresentationActionPhase::Interacting);
        CHECK(presentation.hasTargetGrid && sameGridPos(presentation.targetGrid,childRuntime.pos));

        sim.step();
        cared=findCharacterById(sim,child.id);
        CHECK(cared!=nullptr && cared->needs.sleep<startDeficit);
        CHECK(legalSleepReceipts==1);
        const auto elapsed=sim.captureSnapshot();
        const auto& ongoing=elapsed.runtime.at(child.id);
        CHECK(ongoing.dependentRest.active());
        CHECK(ongoing.dependentRest.remainingMinutes==occupied.dependentRest.remainingMinutes-1);
        CHECK(sameGridPos(ongoing.pos,occupied.pos));
        CHECK(ongoing.plan.empty());
        CHECK(ongoing.goal==Goal::Idle);
    }

    // An actual sleep action can outlive the end of direct care by one step.
    // Every observable minute must produce a valid checkpoint.
    for(const auto [beforeStage,afterStage]:{std::pair{LifeStage::Baby,LifeStage::Toddler},
                                            std::pair{LifeStage::Toddler,LifeStage::Child}}){
        const int noon=FamilyProgressionDecisionMinuteOfDay;
        Simulation sim(707070,0,4);sim.setupNewGame();
        auto state=sim.captureSnapshot();state.world.minute=noon-30;
        const auto parent=state.world.characters[0].id,other=state.world.characters[1].id;
        const auto pos=state.runtime.at(parent).pos;
        for(auto& person:state.world.characters){
            person.alive=person.id==parent;
            person.needs={.03,.03,.03,.03,.03};
            person.health={};
        }
        Character child;child.id=9092;child.name="RestBirthdayChild";
        child.parentIds={parent,other};child.civilization.character=child.id;
        child.hasBirthMinute=true;
        child.birthMinute=noon-lifeStageStartAgeYears(afterStage)*LifeMinutesPerYear;
        child.lifeStage=beforeStage;applyLifeStageProfile(child,beforeStage);
        child.development.health=1.;child.needs={.05,.05,.99,.05,.05};
        state.world.characters.push_back(child);
        SimulationRuntimeSnapshot restRuntime;restRuntime.pos=pos;
        state.runtime.emplace(child.id,restRuntime);
        CHECK(state.genealogy.registerBirth(child.id,parent,other));
        std::string error;
        CHECK(sim.restoreSnapshot(state,&error));
        sim.setExternalPhysicalExecution(true);sim.step();
        const auto offered=sim.observePendingContextAction(parent);
        CHECK(offered.active && offered.parentingAction==ParentingAction::PutToSleep
            && offered.targetResident==child.id);
        while(sim.world().minute<noon-1)sim.step();
        CHECK(findCharacterById(sim,child.id)->lifeStage==beforeStage);
        CHECK(sim.completeExternalContextAction(parent,offered.token,pos));
        const auto before=sim.captureSnapshot();
        const auto& begun=before.runtime.at(child.id).dependentRest;
        std::vector<std::uint8_t> pre,exact,following,replay;
        CHECK(before.world.minute==noon-1 && begun.active()
            && encodeSimulationSnapshot(before,pre,&error));

        sim.step();
        const auto boundary=sim.captureSnapshot();
        CHECK(boundary.world.minute==noon && findCharacterById(sim,child.id)->lifeStage==afterStage);
        const auto& rest=boundary.runtime.at(child.id).dependentRest;
        const bool keepRest=afterStage==LifeStage::Toddler;
        const bool exactAccepted=encodeSimulationSnapshot(boundary,exact,&error);
        const std::string exactError=error;
        sim.step();
        const auto after=sim.captureSnapshot();
        CHECK(after.world.minute==noon+1 && encodeSimulationSnapshot(after,following,&error));
        std::cout<<"A08_REST_AGE_SAVE stage="<<static_cast<int>(beforeStage)<<"->"
            <<static_cast<int>(afterStage)<<" pre="<<pre.size()<<" exact="<<exactAccepted
            <<" runtimeRest="<<rest.active()<<" following="<<following.size()
            <<" error="<<exactError<<std::endl;
        CHECK(exactAccepted && rest.active()==keepRest
            && sameGridPos(boundary.runtime.at(child.id).pos,pos));
        if(keepRest) CHECK(rest.startedMinute==begun.startedMinute
            && rest.remainingMinutes==begun.remainingMinutes && rest.caregiver==parent);
        else CHECK(!after.runtime.at(child.id).dependentRest.active());

        SimulationStateSnapshot imported;
        CHECK(decodeSimulationSnapshot(exact,imported,&error));
        Simulation fromExact(707070,0,4);
        CHECK(fromExact.restoreSnapshot(imported,&error));
        fromExact.setExternalPhysicalExecution(true);
        CHECK(encodeSimulationSnapshot(fromExact.captureSnapshot(),replay,&error) && replay==exact);
        fromExact.step();
        CHECK(encodeSimulationSnapshot(fromExact.captureSnapshot(),replay,&error) && replay==following);
    }

    // A caregiver who legitimately started rest is not a continuous
    // requirement for a child already sleeping in place.
    for(const int birthdayBeforeNoon:{0,40}){
        const int noon=FamilyProgressionDecisionMinuteOfDay;
        Simulation sim(707070,0,4);
        sim.setupNewGame();
        auto setup=sim.captureSnapshot();
        setup.world.minute=noon-30;
        const CharacterId caregiver=setup.world.characters[0].id;
        const CharacterId otherParent=setup.world.characters[1].id;
        const GridPos site=setup.runtime.at(caregiver).pos;
        for(auto& person:setup.world.characters){
            person.alive=person.id==caregiver;
            person.needs={.03,.03,.03,.03,.03};
            person.health={};
            if(person.alive){
                person.hasBirthMinute=true;
                person.birthMinute=noon-birthdayBeforeNoon-65*LifeMinutesPerYear;
                person.lifeStage=LifeStage::MiddleAge;
                applyLifeStageProfile(person,person.lifeStage);
            }
        }
        Character child;
        child.id=9091;
        child.name="RestBoundaryBaby";
        child.parentIds={caregiver,otherParent};
        child.civilization.character=child.id;
        child.hasBirthMinute=true;
        child.birthMinute=setup.world.minute;
        child.needs={.05,.05,.99,.05,.05};
        child.development.health=1.0;
        child.lifeStage=LifeStage::Baby;
        applyLifeStageProfile(child,child.lifeStage);
        setup.world.characters.push_back(child);
        SimulationRuntimeSnapshot childRuntime;
        childRuntime.pos=site;
        setup.runtime.emplace(child.id,childRuntime);
        CHECK(setup.genealogy.registerBirth(child.id,caregiver,otherParent));

        std::string error;
        CHECK(sim.restoreSnapshot(setup,&error));
        sim.setExternalPhysicalExecution(true);
        sim.step();
        const auto pending=sim.observePendingContextAction(caregiver);
        CHECK(pending.active && pending.targetResident==child.id
            && pending.parentingAction==ParentingAction::PutToSleep);
        while(sim.world().minute<noon-1) sim.step();
        CHECK(findCharacterById(sim,caregiver)->lifeStage==LifeStage::MiddleAge);
        CHECK(sim.completeExternalContextAction(caregiver,pending.token,site));
        const auto before=sim.captureSnapshot();
        const auto& begun=before.runtime.at(child.id).dependentRest;
        CHECK(begun.active() && begun.caregiver==caregiver && begun.startedMinute==noon-1);
        std::vector<std::uint8_t> beforeBytes;
        CHECK(encodeSimulationSnapshot(before,beforeBytes,&error));

        sim.step();
        const auto after=sim.captureSnapshot();
        const auto& continuing=after.runtime.at(child.id).dependentRest;
        CHECK(after.world.minute==noon && findCharacterById(sim,caregiver)->lifeStage==LifeStage::Elderly);
        CHECK(continuing.active() && continuing.startedMinute==begun.startedMinute
            && continuing.remainingMinutes==begun.remainingMinutes);
        CHECK(sim.observeResidentPresentation(child.id).physicalGoal==Goal::Sleep);
        std::vector<std::uint8_t> bytes;
        CHECK(encodeSimulationSnapshot(after,bytes,&error));
        SimulationStateSnapshot decoded;
        CHECK(decodeSimulationSnapshot(bytes,decoded,&error));
        Simulation fromBytes(707070,0,4),fromState(707070,0,4);
        CHECK(fromBytes.restoreSnapshot(decoded,&error));
        CHECK(fromState.restoreSnapshot(after,&error));
        fromBytes.setExternalPhysicalExecution(true);
        fromState.setExternalPhysicalExecution(true);
        std::vector<std::uint8_t> roundTrip;
        CHECK(encodeSimulationSnapshot(fromBytes.captureSnapshot(),roundTrip,&error)
            && roundTrip==bytes);

        for(int invalid=0;invalid<7;++invalid){
            auto change=after;
            auto* person=findCharacterById(change,caregiver);
            auto& rest=change.runtime.at(child.id).dependentRest;
            switch(invalid){
                case 0: person->hasBirthMinute=false; break;
                case 1: person->birthMinute-=2*LifeMinutesPerDay; break;
                case 2: person->lifeStage=LifeStage::Teen; break;
                case 3: rest.startedMinute=noon; break;
                case 4: rest.startedMinute=noon+1; break;
                case 5: rest.caregiver=child.id; break;
                case 6: rest.caregiver=child.id+1; break;
            }
            CHECK(!encodeSimulationSnapshot(change,roundTrip,&error)
                && error=="invalid dependent rest state" && roundTrip==bytes);
            CHECK(!fromState.restoreSnapshot(change,&error)
                && error=="invalid dependent rest state");
            CHECK(encodeSimulationSnapshot(fromState.captureSnapshot(),roundTrip,&error)
                && roundTrip==bytes);
        }
        for(int i=0;i<MaximumSleepSessionMinutes+2
              && sim.captureSnapshot().runtime.at(child.id).dependentRest.active();++i){
            sim.step();
            fromBytes.step();
            fromState.step();
        }
        CHECK(!sim.captureSnapshot().runtime.at(child.id).dependentRest.active());
        CHECK(!fromBytes.captureSnapshot().runtime.at(child.id).dependentRest.active());
        CHECK(!fromState.captureSnapshot().runtime.at(child.id).dependentRest.active());
        CHECK(sim.observeResidentPresentation(child.id).physicalGoal!=Goal::Sleep);
        std::vector<std::uint8_t> expected;
        CHECK(encodeSimulationSnapshot(sim.captureSnapshot(),expected,&error));
        CHECK(encodeSimulationSnapshot(fromBytes.captureSnapshot(),roundTrip,&error)
            && roundTrip==expected);
        CHECK(encodeSimulationSnapshot(fromState.captureSnapshot(),roundTrip,&error)
            && roundTrip==expected);
    }

    // Parent/child genealogy cannot enter autonomous romance even with extreme chemistry.
    {
        Simulation sim(30303);
        sim.setupNewGame();
        SimulationStateSnapshot snapshot=sim.captureSnapshot();
        CharacterId parent=snapshot.world.characters[0].id;
        CharacterId child=snapshot.world.characters[2].id;
        CharacterId otherParent=snapshot.world.characters[1].id;
        snapshot.genealogy.registerBirth(child,parent,otherParent);
        for(auto& resident:snapshot.world.characters){
            if(resident.id!=parent && resident.id!=child){
                resident.alive=false;
                resident.deathMinute=snapshot.world.minute;
            }
        }
        Character* parentCharacter=findCharacterById(snapshot,parent);
        Character* childCharacter=findCharacterById(snapshot,child);
        CHECK(parentCharacter!=nullptr && childCharacter!=nullptr);
        parentCharacter->lifeCondition.lifeGoalFamilyFocus=1.0;
        childCharacter->lifeCondition.lifeGoalFamilyFocus=1.0;
        setStrongBond(snapshot.relationships.getOrCreate(parent,child));
        setStrongBond(snapshot.relationships.getOrCreate(child,parent));
        snapshot.world.minute=FamilyProgressionDecisionMinuteOfDay-1;
        std::string error;
        CHECK(sim.restoreSnapshot(snapshot,&error));
        sim.step();
        CHECK(sim.romances().findActivePair(parent,child)==nullptr);
        CHECK(isRomanceProhibitedKinship(sim.genealogy().relationBetween(parent,child)));
    }

    // A birth inherits the gestational parent's authoritative runtime position.
    {
        Simulation sim(40404);
        sim.setupNewGame();
        SimulationStateSnapshot snapshot=sim.captureSnapshot();
        const CharacterId male=snapshot.world.characters[0].id;
        const CharacterId female=snapshot.world.characters[2].id;
        const GridPos expectedPosition=snapshot.runtime[female].pos;
        const double livingFatherJoy=findCharacterById(snapshot,male)->emotion.joy;
        snapshot.world.minute=PregnancyGestationMinutes-1;
        CHECK(snapshot.households.create(700,{male,female}));
        CHECK(snapshot.pregnancies.start(female,male,0)!=nullptr);
        std::string error;
        CHECK(sim.restoreSnapshot(snapshot,&error));
        sim.step();
        CHECK(sim.world().characters.size()==5);
        const BirthRecord& birth=sim.births().all().back();
        CHECK(findCharacterById(sim,male)->emotion.joy>livingFatherJoy);
        CHECK(sim.relationships().find(male,birth.childId) && sim.relationships().find(birth.childId,male));
        GridPos childPosition{};
        CHECK(sim.runtimePosition(birth.childId,childPosition));
        CHECK(childPosition.x==expectedPosition.x && childPosition.y==expectedPosition.y);
        Character* child=findCharacterById(sim,birth.childId);
        CHECK(child!=nullptr);
        CHECK(child->lifeStage==LifeStage::Baby);
        CHECK(std::abs(child->baseMetabolism-1.0)<1e-12);
        CHECK(std::abs(child->baseSleepTendency-1.0)<1e-12);
        CHECK(std::abs(child->metabolism-lifeStageProfile(LifeStage::Baby).metabolismMultiplier)<1e-12);
    }

    // A posthumous birth changes the family tree, not the social experience of
    // someone who died before the child existed. Existing history is retained.
    {
        Simulation sim(40404);
        sim.setupNewGame();
        auto before=sim.captureSnapshot();
        const auto father=before.world.characters[0].id;
        const auto other=before.world.characters[1].id;
        const auto mother=before.world.characters[2].id;
        before.world.minute=PregnancyGestationMinutes-1;
        CHECK(before.pregnancies.start(mother,father,0)!=nullptr);
        for(const auto id:{father,other}){
            auto* person=findCharacterById(before,id);
            person->alive=false;
            person->deathMinute=before.world.minute-1;
        }
        const double oldJoy=findCharacterById(before,father)->emotion.joy;
        const double oldTrust=0.78;
        before.relationships.getOrCreate(father,mother).trust=oldTrust;
        const double maternalJoy=findCharacterById(before,mother)->emotion.joy;
        CHECK(sim.restoreSnapshot(before));

        std::vector<std::uint8_t> initial;
        CHECK(encodeSimulationSnapshot(sim.captureSnapshot(),initial));
        Simulation replay(0);
        SimulationStateSnapshot restored;
        CHECK(decodeSimulationSnapshot(initial,restored) && replay.restoreSnapshot(restored));
        sim.step();
        replay.step();
        CHECK(sim.births().all().size()==1);
        const auto& birth=sim.births().all().front();
        const auto id=birth.childId;
        CHECK(birth.parentA==mother && birth.parentB==father);
        CHECK(sim.genealogy().isDirectParent(father,id));
        CHECK(containsCharacterId(findCharacterById(sim,father)->childrenIds,id));
        CHECK(sim.relationships().find(father,mother)->trust==oldTrust);
        CHECK(findCharacterById(sim,mother)->emotion.joy>maternalJoy);
        CHECK(findCharacterById(sim,father)->emotion.joy==oldJoy);
        CHECK(sim.relationships().find(mother,id) && sim.relationships().find(id,mother));
        for(const auto deceased:{father,other}){
            CHECK(!sim.relationships().find(deceased,id));
            CHECK(!sim.relationships().find(id,deceased));
        }
        std::vector<std::uint8_t> a,b;
        CHECK(encodeSimulationSnapshot(sim.captureSnapshot(),a));
        CHECK(encodeSimulationSnapshot(replay.captureSnapshot(),b) && a==b);
        CHECK(decodeSimulationSnapshot(a,restored) && replay.restoreSnapshot(restored));
        sim.step(); replay.step();
        CHECK(encodeSimulationSnapshot(sim.captureSnapshot(),a));
        CHECK(encodeSimulationSnapshot(replay.captureSnapshot(),b) && a==b);
    }

    // Daily natural death closes runtime, active gestational pregnancy and household membership.
    {
        Simulation sim(50505);
        sim.setupNewGame();
        SimulationStateSnapshot snapshot=sim.captureSnapshot();
        const CharacterId survivorId=snapshot.world.characters[0].id;
        const CharacterId deceasedId=snapshot.world.characters[2].id;
        Character* deceased=findCharacterById(snapshot,deceasedId);
        CHECK(deceased!=nullptr);
        snapshot.world.minute=FamilyProgressionDecisionMinuteOfDay-1;
        deceased->hasBirthMinute=true;
        deceased->birthMinute=snapshot.world.minute-111*LifeMinutesPerYear;
        deceased->lifeStage=LifeStage::Elderly;
        deceased->lifeCondition.physicalHealth=0.10;
        CHECK(snapshot.households.create(800,{survivorId,deceasedId}));
        CHECK(snapshot.pregnancies.start(deceasedId,survivorId,0)!=nullptr);
        snapshot.runtime[deceasedId].goal=Goal::Sleep;
        snapshot.runtime[deceasedId].plan={{ActionType::Idle,0,10}};

        std::string error;
        CHECK(sim.restoreSnapshot(snapshot,&error));
        sim.step();
        Character* dead=findCharacterById(sim,deceasedId);
        CHECK(dead!=nullptr && !dead->alive);
        CHECK(dead->deathMinute==FamilyProgressionDecisionMinuteOfDay);
        CHECK(sim.pregnancies().activeFor(deceasedId)==nullptr);
        CHECK(sim.households().householdOf(deceasedId)==nullptr);
        const Household* survivorHome=sim.households().householdOf(survivorId);
        CHECK(survivorHome!=nullptr && survivorHome->contains(survivorId));
        const SimulationStateSnapshot afterDeath=sim.captureSnapshot();
        CHECK(afterDeath.runtime.at(deceasedId).plan.empty());
        const Needs frozen=dead->needs;
        sim.runMinutes(20);
        CHECK(dead->needs.hunger==frozen.hunger);
        CHECK(dead->needs.thirst==frozen.thirst);
        CHECK(dead->needs.sleep==frozen.sleep);
        CHECK(dead->needs.bladder==frozen.bladder);
        CHECK(dead->needs.hygiene==frozen.hygiene);
    }

    return 0;
}
