#include <cstddef>
#include <iostream>
#include <string>
#include "lifelens/LifeStage.h"
#include "lifelens/FamilyProgression.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/CoreNavigation.h"
#include "lifelens/CivilizationSpatial.h"
#include "lifelens/Simulation.h"
using namespace lifelens;
#define CHECK(x) do { if(!(x)){ std::cerr << "check failed line " << __LINE__ << '\n'; return 1; } } while(false)
static Character* findCharacter(Simulation& sim, CharacterId id){ for(auto& c:sim.world().characters) if(c.id==id) return &c; return nullptr; }
// Issue a real token while the adult is eligible, then let the normal
// noon lifecycle tick change only the first caregiver to Elderly.
static int checkTimedRestCaregiverLifecycleEligibility(){
    for(int lane=0;lane<3;++lane){
        Simulation source(707070,0,4);
        source.setupNewGame();
        auto state=source.captureSnapshot();
        state.world.minute=FamilyProgressionDecisionMinuteOfDay-30;
        const auto first=state.world.characters[0].id;
        const auto second=state.world.characters[1].id;
        const auto caregiver=lane==2?state.world.characters[2].id:first;
        const auto contact=state.runtime.at(caregiver).pos;
        for(auto& resident:state.world.characters){
            resident.alive=resident.id==caregiver;
            resident.needs={.03,.03,.03,.03,.03};
            resident.health={};
            if(resident.id!=caregiver) continue;
            resident.hasBirthMinute=true;
            resident.birthMinute=FamilyProgressionDecisionMinuteOfDay
                -(lane==0?65:64)*LifeMinutesPerYear;
            resident.lifeStage=LifeStage::MiddleAge;
            applyLifeStageProfile(resident,resident.lifeStage);
        }
        Character baby;
        baby.id=9091; baby.name="CareEligibilityBaby";
        baby.hasBirthMinute=true; baby.birthMinute=state.world.minute;
        baby.lifeStage=LifeStage::Baby; baby.parentIds={first,second};
        baby.civilization.character=baby.id;
        baby.needs={.05,.05,.99,.05,.05}; baby.development.health=1;
        applyLifeStageProfile(baby,baby.lifeStage);
        state.world.characters.push_back(baby);
        SimulationRuntimeSnapshot infantRuntime; infantRuntime.pos=contact;
        state.runtime.emplace(baby.id,infantRuntime);
        CHECK(state.genealogy.registerBirth(baby.id,first,second));
        std::string error;
        CHECK(source.restoreSnapshot(state,&error));
        source.setExternalPhysicalExecution(true);
        source.step();
        const auto pending=source.observePendingContextAction(caregiver);
        CHECK(pending.active && pending.targetResident==baby.id
            && pending.parentingAction==ParentingAction::PutToSleep);
        source.runMinutes(FamilyProgressionDecisionMinuteOfDay-source.world().minute);
        auto* const aged=findCharacter(source,caregiver);
        CHECK(aged && aged->alive
            && aged->lifeStage==(lane==0?LifeStage::Elderly:LifeStage::MiddleAge));
        CHECK(source.observePendingContextAction(caregiver).token==pending.token);
        std::vector<std::uint8_t> heldBytes;
        CHECK(encodeSimulationSnapshot(source.captureSnapshot(),heldBytes,&error));
        SimulationStateSnapshot held;
        CHECK(decodeSimulationSnapshot(heldBytes,held,&error));

        std::vector<std::uint8_t> reference;
        // Check exactly-once completion, no forbidden side effects and
        // save/restore determinism from the same real held token.
        for(int repeat=0;repeat<2;++repeat){
            Simulation resolved(707070,0,4);
            CHECK(resolved.restoreSnapshot(held,&error));
            resolved.setExternalPhysicalExecution(true);
            auto* const carer=findCharacter(resolved,caregiver);
            auto* const child=findCharacter(resolved,baby.id);
            CHECK(carer && child);
            const auto* const bond=resolved.relationships().find(baby.id,caregiver);
            if(lane==0) CHECK(!bond); // Aged-out first family care has no reverse bond yet.
            const auto priorFatigue=carer->needs.sleep;
            const auto priorAttachment=child->development.attachment;
            const auto priorSleep=child->needs.sleep;
            int performed=0,rejected=0;
            resolved.onCoreContextOutcome([&](const CoreContextOutcomeEvent& receipt){
                if(receipt.actor!=caregiver || receipt.target!=baby.id
                   || receipt.token!=pending.token) return;
                performed+=receipt.code==CoreContextOutcomeCode::ParentingPerformed;
                rejected+=receipt.code==CoreContextOutcomeCode::ParentingRejected;
            });
            const bool allowed=lane!=0;
            CHECK(resolved.completeExternalContextAction(caregiver,pending.token,contact)==allowed);
            CHECK(!resolved.observePendingContextAction(caregiver).active);
            CHECK(!resolved.completeExternalContextAction(caregiver,pending.token,contact));
            const auto after=resolved.captureSnapshot();
            CHECK(after.runtime.at(baby.id).dependentRest.active()==allowed);
            CHECK(performed==(allowed?1:0) && rejected==(allowed?0:1));
            CHECK(child->needs.sleep==priorSleep);
            if(!allowed){
                CHECK(carer->needs.sleep==priorFatigue);
                CHECK(child->development.attachment==priorAttachment);
                CHECK(!resolved.relationships().find(baby.id,caregiver));
            }else{
                CHECK(carer->needs.sleep>priorFatigue);
                CHECK(child->development.attachment>priorAttachment);
            }
            std::vector<std::uint8_t> afterBytes;
            CHECK(encodeSimulationSnapshot(after,afterBytes,&error));
            SimulationStateSnapshot reloaded;
            CHECK(decodeSimulationSnapshot(afterBytes,reloaded,&error));
            Simulation verify(707070,0,4);
            CHECK(verify.restoreSnapshot(reloaded,&error));
            if(repeat==0)reference=afterBytes;
            else CHECK(afterBytes==reference);
        }
    }
    return 0;
}

// A real Feed token survives a move of its child before settlement. The
// original waypoint can fail after the pair has already reached actual contact.
static int checkNursingAtCurrentCell(){
    Simulation sampler(20202,0,4);
    sampler.setupNewGame();
    auto state=sampler.captureSnapshot();
    state.world.minute=480;
    const auto caregiver=state.world.characters.front().id;
    const auto otherParent=state.world.characters.at(1).id;
    const auto contact=state.runtime.at(caregiver).pos;
    for(auto& actor:state.world.characters){
        actor.alive=actor.id==caregiver;
        actor.needs={.03,.03,.03,.03,.03};
        actor.civilization.inventory={};
    }
    Character infant;
    infant.id=9094;infant.name="CurrentContactInfant";
    infant.hasBirthMinute=true;infant.birthMinute=480;
    infant.lifeStage=LifeStage::Baby;infant.parentIds={caregiver,otherParent};
    infant.civilization.character=infant.id;infant.needs={.30,.98,.03,.03,.03};
    infant.development.health=1;
    applyLifeStageProfile(infant,infant.lifeStage);
    state.world.characters.push_back(infant);
    SimulationRuntimeSnapshot infantRuntime;infantRuntime.pos=contact;
    state.runtime.emplace(infant.id,infantRuntime);
    CHECK(state.genealogy.registerBirth(infant.id,caregiver,otherParent));
    CHECK(sampler.restoreSnapshot(state));
    sampler.setExternalPhysicalExecution(true);
    sampler.step(); // Real native scheduler issues Feed; do not forge receipt.
    auto issued=sampler.captureSnapshot();
    const auto token=issued.runtime.at(caregiver).pendingContext.token;
    CHECK(token!=0);
    CHECK(issued.runtime.at(caregiver).pendingContext.parentingAction==ParentingAction::Feed);
    CHECK(issued.runtime.at(caregiver).pendingContext.parentingTarget==infant.id);
    issued.world.externalPhysicalExecution=false;
    // Expiry retires this actually issued Feed, not a different physical trip.
    // Only navigation ownership varies; no nurse time, food or water is awarded.
    for(int mode: {0,1,2}) for(int owner: {0,1,2,3,4,5}){
        auto fixture=issued;
        auto& r=fixture.runtime.at(caregiver);
        const GridPos oldCell={contact.x+3,contact.y};
        const GridPos childCell={contact.x+2,contact.y};
        const GridPos otherCell={contact.x,contact.y+3};
        fixture.runtime.at(infant.id).pos=childCell;
        r.pendingContext.hasSpatialTarget=true;r.pendingContext.targetPos=oldCell;
        r.navigationTarget=owner==0?oldCell:(owner==1?childCell:(owner==2?otherCell:oldCell));
        r.navigationArrivalRadius=owner==3?0:1;
        r.navigationHasTarget=true;r.navigationRoute={{contact.x,contact.y+1}};
        if(owner==4){r.goal=Goal::Drink;r.plan={{ActionType::EmergencyUse,0,3}};r.actionIndex=0;}
        if(owner==5){
            PrimitiveSanitationSite site;
            site.id=7991;site.kind=PrimitiveSanitationSiteKind::DugPit;
            site.pos=childCell;site.active=true;site.establishedBy=caregiver;
            site.improvementWork=DugSanitationPitWorkRequired;site.improvedBy=caregiver;
            site.establishedMinute=480;site.improvedMinute=480;
            fixture.world.primitiveSanitationSites.push_back(site);
            r.dependentEscort={infant.id,oldCell,site.id,r.pendingContext.issuedMinute,true};
            fixture.runtime.at(infant.id).pos=r.pos;
        }
        fixture.world.minute=r.pendingContext.issuedMinute+contextActionTimeoutMinutes(r.pendingContext.kind);
        fixture.world.externalPhysicalExecution=mode!=0;
        std::vector<std::uint8_t> input;
        SimulationStateSnapshot restored;
        std::string error;
        if(owner==5){
            // The persistence contract cannot admit a Feed for a caregiver
            // who already owns a sanitation escort. Do not invent a live case.
            CHECK(!encodeSimulationSnapshot(fixture,input,&error));
            CHECK(error=="invalid dependent escort state");
            continue;
        }
        CHECK(encodeSimulationSnapshot(fixture,input,&error));
        CHECK(decodeSimulationSnapshot(input,restored,&error));
        Simulation replay(20202,0,4);
        CHECK(replay.restoreSnapshot(restored,&error));
        replay.setExternalPhysicalExecution(mode!=0); // Host execution mode is not save data.
        const auto thirstBefore=findCharacter(replay,infant.id)->needs.thirst;
        const auto foodsBefore=findCharacter(replay,caregiver)->civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::PlantFood);

        int paid=0;
        replay.onCoreContextOutcome([&](const CoreContextOutcomeEvent& e){
            if(e.token==token&&e.actor==caregiver&&e.code==CoreContextOutcomeCode::ParentingPerformed)++paid;
        });
        if(mode==2)CHECK(!replay.completeExternalContextAction(caregiver,token,otherCell));
        else replay.step();
        const auto snap=replay.captureSnapshot();
        const auto& out=snap.runtime.at(caregiver);
        CHECK(!out.pendingContext.active() && paid==0);
        CHECK(findCharacter(replay,infant.id)->needs.thirst>=thirstBefore);
        CHECK(findCharacter(replay,caregiver)->civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==foodsBefore);
        const bool independent=owner>=2;
        if(out.navigationHasTarget!=independent)std::cerr<<"Feed expiry mode="<<mode<<" owner="<<owner<<" target="<<out.navigationHasTarget<<" expected="<<independent<<"\n";
        CHECK(out.navigationHasTarget==independent);
        CHECK(sameGridPos(out.pos,r.pos) &&sameGridPos(snap.runtime.at(infant.id).pos,childCell));
        CHECK(out.navigationRoute.size()==(independent?1U:0U));
        if(independent){
            CHECK(sameGridPos(out.navigationTarget,r.navigationTarget));
            CHECK(out.navigationArrivalRadius==r.navigationArrivalRadius);
            CHECK(sameGridPos(out.navigationRoute.front(),r.navigationRoute.front()));
        }
        if(owner==4)CHECK(out.goal==Goal::Drink &&out.plan.size()==1 &&out.plan.front().type==ActionType::EmergencyUse);
        CHECK(!replay.completeExternalContextAction(caregiver,token,otherCell));
        std::vector<std::uint8_t> saved,left,right;
        CHECK(encodeSimulationSnapshot(snap,saved,&error));
        CHECK(decodeSimulationSnapshot(saved,restored,&error));
        Simulation rejoined(20202,0,4); CHECK(rejoined.restoreSnapshot(restored,&error));
        rejoined.setExternalPhysicalExecution(mode!=0);
        replay.step();rejoined.step();
        CHECK(encodeSimulationSnapshot(replay.captureSnapshot(),left,&error));
        CHECK(encodeSimulationSnapshot(rejoined.captureSnapshot(),right,&error) &&left==right);
    }
    std::vector<std::uint8_t> controlResult;
    for(int lane:{0,1,2,3,4,5}){
        auto fixture=issued;
        auto& runtime=fixture.runtime.at(caregiver);
        const GridPos stale={contact.x+7,contact.y+7};
        if(lane!=0){
            runtime.pendingContext.targetPos=stale;
            runtime.pendingContext.hasSpatialTarget=true;
            runtime.navigationHasTarget=true;
            runtime.navigationTarget=stale;
            runtime.navigationArrivalRadius=1;
            runtime.navigationRouteFailed=true;
        }
        // Invalid nursing authority must not gain Feed or its new contact path.
        if(lane==2)fixture.world.characters.back().parentIds={otherParent,caregiver};
        // Adjacent (but not same-cell) is not admitted by this narrow refresh.
        if(lane==3)fixture.runtime.at(infant.id).pos={contact.x+1,contact.y};
        if(lane==4){
            auto& caregiverState=fixture.world.characters.front();
            caregiverState.needs.thirst=.99;
            caregiverState.civilization.inventory.add({ItemKind::SimpleContainer,MaterialKind::Unknown,1,.7,1});
            caregiverState.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Water,1,.7,1});
        }
        if(lane==5){
            // A different real owner must not lose its physical custody guard.
            auto& owner=fixture.runtime.at(otherParent);
            owner.pos=contact;
            fixture.world.characters.at(1).alive=true;
            fixture.world.characters.at(1).needs.thirst=.99;
            PrimitiveSanitationSite site;
            site.id=7001;site.kind=PrimitiveSanitationSiteKind::DugPit;
            site.pos={contact.x+3,contact.y+3};
            site.establishedBy=otherParent;site.establishedMinute=480;
            site.active=true;site.improvementWork=DugSanitationPitWorkRequired;
            site.improvedBy=otherParent;site.improvedMinute=480;
            fixture.world.primitiveSanitationSites.push_back(site);
            owner.dependentEscort={infant.id,contact,site.id,480,false};
        }
        std::vector<std::uint8_t> input;
        SimulationStateSnapshot restored;
        CHECK(encodeSimulationSnapshot(fixture,input));
        CHECK(decodeSimulationSnapshot(input,restored));
        Simulation replay(20202,0,4);
        CHECK(replay.restoreSnapshot(restored));
        const auto initialThirst=findCharacter(replay,infant.id)->needs.thirst;
        const auto initialMotherThirst=findCharacter(replay,caregiver)->needs.thirst;
        int performed=0,rejected=0;
        replay.onCoreContextOutcome([&](const CoreContextOutcomeEvent& e){
            if(e.actor==caregiver&&e.target==infant.id&&e.token==token){
                performed+=e.code==CoreContextOutcomeCode::ParentingPerformed;
                rejected+=e.code==CoreContextOutcomeCode::ParentingRejected;
            }
        });
        replay.step();
        auto* const child=findCharacter(replay,infant.id);
        auto* const mother=findCharacter(replay,caregiver);
        CHECK(!replay.captureSnapshot().runtime.at(caregiver).pendingContext.active());
        if(lane<2){
            if(performed!=1 || rejected!=0)
                std::cerr << "nursing lane " << lane << " performed=" << performed << " rejected=" << rejected << "\n";
            CHECK(performed==1 && rejected==0);
            CHECK(child->needs.thirst<initialThirst-.30);
            CHECK(mother->needs.thirst>initialMotherThirst+.02);
            CHECK(portableWaterCount(mother->civilization.inventory)==0);
            std::vector<std::uint8_t> stateAfter;
            CHECK(encodeSimulationSnapshot(replay.captureSnapshot(),stateAfter));
            if(lane==0)controlResult=stateAfter;
            else CHECK(controlResult==stateAfter);
        }else{
            CHECK(performed==0);
            CHECK(child->needs.thirst>=initialThirst);
            if(lane==4){
                const auto after=replay.captureSnapshot();
                CHECK(after.runtime.at(caregiver).goal==Goal::Drink);
            }
        }
    }
    return 0;
}

// Completing a real bath cannot settle a different caregiver's intake duty.
static int checkBathDoesNotCompleteCompetingFeed(){
    for(int lane=0;lane<3;++lane){
        Simulation sim(20202,0,4);
        sim.setupNewGame();
        auto fixture=sim.captureSnapshot();
        fixture.world.minute=480;
        const auto feeder=fixture.world.characters[0].id;
        const auto second=fixture.world.characters[1].id;
        for(auto& resident:fixture.world.characters){
            resident.alive=resident.id==feeder || resident.id==second;
            resident.needs={.03,.03,.03,.03,.03};
            resident.civilization.inventory={};
        }
        auto& stock=fixture.world.characters[1].civilization.inventory;
        stock.add({ItemKind::SimpleContainer,MaterialKind::Unknown,1,.7,1});
        if(lane==0) stock.add({ItemKind::RawMaterial,MaterialKind::Water,1,.7,1});
        if(lane==2) stock.add({ItemKind::RawMaterial,MaterialKind::PlantFood,1,.7,1});
        const GridPos childPos{-406,-438};
        const GridPos feederPos{-422,-438};
        const GridPos secondPos{-403,-438};
        std::vector<GridPos> route;
        CHECK(buildCoreGroundRoute(fixture.world,feederPos,childPos,1,route));
        CHECK(buildCoreGroundRoute(fixture.world,secondPos,childPos,1,route));
        fixture.runtime.at(feeder).pos=feederPos;
        fixture.runtime.at(second).pos=secondPos;

        Character child;
        child.id=9094;
        child.name="DistinctCareFixture";
        child.hasBirthMinute=true;
        child.birthMinute=480;
        child.lifeStage=LifeStage::Baby;
        child.parentIds={feeder,second};
        child.civilization.character=child.id;
        child.needs={.96,.03,.04,.03,1.0};
        child.development.health=1;
        applyLifeStageProfile(child,child.lifeStage);
        fixture.world.characters.push_back(child);
        SimulationRuntimeSnapshot childRuntime;
        childRuntime.pos=childPos;
        fixture.runtime.emplace(child.id,childRuntime);
        CHECK(fixture.genealogy.registerBirth(child.id,feeder,second));
        auto& relationship=fixture.relationships.getOrCreate(feeder,child.id);
        relationship.affection=relationship.commitment=relationship.comfort=1.0;
        CHECK(sim.restoreSnapshot(fixture));
        sim.step(); // Actual scheduler issues Feed, not a seeded token.
        const auto first=sim.observePendingContextAction(feeder);
        CHECK(first.active && first.parentingAction==ParentingAction::Feed);
        CHECK(first.targetResident==child.id);
        sim.runMinutes(5);
        const auto competing=sim.observePendingContextAction(second);
        CHECK(competing.active && competing.targetResident==child.id);
        CHECK(competing.parentingAction==(lane==0 ? ParentingAction::Bathe
            : lane==2 ? ParentingAction::Feed : ParentingAction::PutToSleep));
        CHECK(sim.observePendingContextAction(feeder).token==first.token);
        const auto pair=sim.captureSnapshot();
        CHECK(!pair.runtime.at(feeder).dependentEscort.active()
            && !pair.runtime.at(second).dependentEscort.active());
        std::vector<std::uint8_t> pairBytes;
        CHECK(encodeSimulationSnapshot(pair,pairBytes));
        SimulationStateSnapshot decoded;
        CHECK(decodeSimulationSnapshot(pairBytes,decoded));
        for(int replay=0;replay<2;++replay){
            Simulation restored(20202,0,4);
            if(replay) CHECK(restored.restoreSnapshot(decoded));
            auto& run=replay ? restored : sim;
            int firstSuccess=0, secondSuccess=0;
            run.onCoreContextOutcome([&](const CoreContextOutcomeEvent& event){
                if(event.target!=child.id || event.code!=CoreContextOutcomeCode::ParentingPerformed) return;
                if(event.actor==feeder && event.token==first.token) ++firstSuccess;
                if(event.actor==second && event.token==competing.token) ++secondSuccess;
            });
            const auto before=findCharacter(run,child.id)->needs;
            run.step();
            const auto after=findCharacter(run,child.id)->needs;
            const auto& secondStock=findCharacter(run,second)->civilization.inventory;
            CHECK(firstSuccess==0);
            if(lane==0){
                CHECK(secondSuccess==1 && portableWaterCount(secondStock)==0);
                CHECK(after.hygiene<before.hygiene && after.hunger>=before.hunger && after.thirst>=before.thirst);
                CHECK(run.observePendingContextAction(feeder).token==first.token);
            }else if(lane==1){
                CHECK(secondSuccess==0 && portableWaterCount(secondStock)==0);
                CHECK(after.hunger>=before.hunger && after.hygiene>=before.hygiene);
                CHECK(run.observePendingContextAction(feeder).token==first.token);
            }else{
                CHECK(secondSuccess==1 && after.hunger<before.hunger);
                CHECK(secondStock.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==0);
                CHECK(run.observePendingContextAction(feeder).token!=first.token);
            }

            bool paidNursing=false;
            for(int steps=0;steps<70 && firstSuccess==0;++steps){
                const auto caregiverBefore=findCharacter(run,feeder)->needs;
                const auto infantBefore=findCharacter(run,child.id)->needs;
                run.step();
                if(firstSuccess==1){
                    const auto caregiverAfter=findCharacter(run,feeder)->needs;
                    const auto infantAfter=findCharacter(run,child.id)->needs;
                    paidNursing=caregiverAfter.hunger>caregiverBefore.hunger+.010
                        && caregiverAfter.thirst>caregiverBefore.thirst+.015
                        && infantAfter.hunger<infantBefore.hunger-.50;
                }
            }
            if(lane!=2){
                CHECK(firstSuccess==1 && paidNursing);
                run.runMinutes(2);
                CHECK(firstSuccess==1);
            }else{
                CHECK(firstSuccess==0);
            }
            std::vector<std::uint8_t> end;
            CHECK(encodeSimulationSnapshot(run.captureSnapshot(),end));
            if(!replay) pairBytes=std::move(end);
            else CHECK(pairBytes==end);
        }
    }
    return 0;
}

// Real contact hydrates the child independently of its unpaid self Drink.
static int checkPaidWaterDoesNotConsumeAFinishedThirstTwice(){
    constexpr std::uint64_t seed=4242001;
    constexpr ResourceNodeId sourceId=5164221979614067707ULL;
    constexpr CharacterId childId=9094;
    constexpr GridPos childStart{-952,-624},bank{-947,-624};
    for(double thirst:{0.44,0.64}){
        Simulation sim(seed,0,4);
        sim.setupNewGame();
        auto fixture=sim.captureSnapshot();
        fixture.world.minute=480;
        const auto caregiver=fixture.world.characters[0].id;
        const auto otherParent=fixture.world.characters[1].id;
        Inventory unusedWater;
        bool foundSource=false;
        for(auto& n:fixture.world.resourceNodes){
            if(n.material!=MaterialKind::Water) continue;
            const int keep=n.id==sourceId?3:0;
            if(n.id==sourceId){
                foundSource=true;
                GridPos access{};
                CHECK(resolveCivilizationResourceAccessGridPosition(fixture.world,n.id,access));
                CHECK(sameGridPos(access,bank));
            }
            const int discard=n.quantity-keep;
            CHECK(discard>=0 && n.harvest(discard,unusedWater)==discard);
        }
        CHECK(foundSource);
        for(auto& c:fixture.world.characters){
            c.alive=c.id==caregiver;
            c.needs={.02,.02,.02,.02,.02};
            c.civilization.inventory={};
        }
        auto& bag=fixture.world.characters[0].civilization.inventory;
        bag.add({ItemKind::SimpleContainer,MaterialKind::Clay,1,.7,1});
        bag.add({ItemKind::RawMaterial,MaterialKind::Water,1,.7,1});
        fixture.runtime.at(caregiver).pos={-952,-627};
        Character child;
        child.id=childId;child.name="IndependentDrinkFixture";child.sex=Sex::Female;
        child.hasBirthMinute=true;child.birthMinute=480-7*LifeMinutesPerYear;
        child.lifeStage=LifeStage::Child;child.parentIds={caregiver,otherParent};
        child.civilization.character=childId;child.needs={.01,thirst,.01,.01,.01};
        child.development.health=1;applyLifeStageProfile(child,child.lifeStage);
        fixture.world.characters.push_back(child);
        SimulationRuntimeSnapshot runtime;runtime.pos=childStart;
        fixture.runtime.emplace(childId,runtime);
        CHECK(fixture.genealogy.registerBirth(childId,caregiver,otherParent));
        auto& bond=fixture.relationships.getOrCreate(caregiver,childId);
        bond.affection=bond.commitment=bond.comfort=1;
        CHECK(sim.restoreSnapshot(fixture));
        const auto sourceQuantity=[&](const Simulation& world){
            for(const auto& n:world.world().resourceNodes)
                if(n.id==sourceId) return n.quantity;
            return -1;
        };
        sim.step();
        CHECK(sim.captureSnapshot().runtime.at(childId).goal==Goal::Drink);
        const auto feed=sim.observePendingContextAction(caregiver);
        CHECK(feed.active && feed.parentingAction==ParentingAction::Feed && feed.targetResident==childId);
        sim.runMinutes(2);
        auto* actor=findCharacter(sim,caregiver);
        auto* dependent=findCharacter(sim,childId);
        CHECK(portableWaterCount(actor->civilization.inventory)==0);
        CHECK(simpleContainerCount(actor->civilization.inventory)==1);
        CHECK(sourceQuantity(sim)==3 && dependent->needs.thirst<thirst-.4);
        const bool stillNeedsWater=thirst==.64;
        CHECK((sim.captureSnapshot().runtime.at(childId).goal==Goal::Drink)==stillNeedsWater);
        std::vector<std::uint8_t> persisted;
        CHECK(encodeSimulationSnapshot(sim.captureSnapshot(),persisted));
        SimulationStateSnapshot loaded;
        CHECK(decodeSimulationSnapshot(persisted,loaded));
        Simulation replay(seed,0,4);
        CHECK(replay.restoreSnapshot(loaded));
        sim.runMinutes(10);replay.runMinutes(10);
        CHECK(sourceQuantity(sim)==(stillNeedsWater?2:3));
        std::vector<std::uint8_t> a,b;
        CHECK(encodeSimulationSnapshot(sim.captureSnapshot(),a));
        CHECK(encodeSimulationSnapshot(replay.captureSnapshot(),b) && a==b);
    }
    return 0;
}

int main(){
    CHECK(checkPaidWaterDoesNotConsumeAFinishedThirstTwice()==0);
    CHECK(checkBathDoesNotCompleteCompetingFeed()==0);
    CHECK(checkNursingAtCurrentCell()==0);
    CHECK(checkTimedRestCaregiverLifecycleEligibility()==0);
    Simulation sim(20202); sim.setupNewGame();
    SimulationStateSnapshot snapshot=sim.captureSnapshot();
    CHECK(snapshot.world.characters.size()>=3);
    const CharacterId parentA=snapshot.world.characters[0].id;
    const CharacterId parentB=snapshot.world.characters[2].id;
    const int secondCareMinute=snapshot.world.minute+30;
    for(auto& c:snapshot.world.characters) if(c.id==parentA || c.id==parentB) c.needs={0.05,0.05,0.05,0.05,0.05};
    snapshot.runtime[parentA].penaltyUntilMinute=secondCareMinute;
    snapshot.runtime[parentB].penaltyUntilMinute=secondCareMinute;
    Character child; child.id=99; child.name="ArbitrationBaby"; child.sex=Sex::Female;
    child.hasBirthMinute=true; child.birthMinute=snapshot.world.minute; child.lifeStage=LifeStage::Baby;
    child.parentIds={parentA,parentB}; child.civilization.character=child.id;
    child.needs={0.01,0.01,0.01,0.99,0.01}; child.development.attachment=0.90;
    child.development.confidence=0.80; child.development.socialSkill=0.20;
    child.development.emotionalSecurity=0.90; child.development.health=1.0;
    applyLifeStageProfile(child,LifeStage::Baby); snapshot.world.characters.push_back(child);
    SimulationRuntimeSnapshot childRuntime; childRuntime.pos=snapshot.runtime[parentB].pos;
    snapshot.runtime.emplace(child.id,childRuntime); CHECK(snapshot.genealogy.registerBirth(child.id,parentA,parentB));
    for(CharacterId parent:{parentA,parentB}){
        auto& a=snapshot.relationships.getOrCreate(parent,child.id); a.affection=0.95; a.commitment=0.95; a.comfort=0.95;
        auto& b=snapshot.relationships.getOrCreate(child.id,parent); b.affection=0.95; b.comfort=0.95;
    }
    std::string error; CHECK(sim.restoreSnapshot(snapshot,&error)); CHECK(error.empty()); sim.setExternalPhysicalExecution(true);
    sim.step();
    PendingContextActionObservation first; int count=0;
    for(CharacterId parent:{parentA,parentB}){ auto p=sim.observePendingContextAction(parent); if(p.active && p.kind==ContextActionKind::Parenting && p.targetResident==child.id){ ++count; first=p; } }
    CHECK(count==1); CHECK(first.active); CHECK(first.parentingAction==ParentingAction::ToiletAssist);
    sim.runMinutes(30);
    PendingContextActionObservation second; count=0;
    for(CharacterId parent:{parentA,parentB}){ auto p=sim.observePendingContextAction(parent); if(p.active && p.kind==ContextActionKind::Parenting && p.targetResident==child.id){ ++count; if(p.actor!=first.actor) second=p; } }
    CHECK(count==2); CHECK(second.active);
    GridPos childPos{}; CHECK(sim.runtimePosition(child.id,childPos));
    Character* childCharacter=findCharacter(sim,child.id); CHECK(childCharacter!=nullptr);
    const double bladderBefore=childCharacter->needs.bladder; const std::size_t residueBefore=sim.world().environmentalResidues.all().size();

    // Native travel on two real same-child obligations begins from different
    // distances. When the first caregiver performs the care, the second
    // has no pending task and must not save a route belonging to it.
    {
        auto fixture=sim.captureSnapshot();
        fixture.world.externalPhysicalExecution=false;
        fixture.world.primitiveSanitationSites.clear();
        const auto startFor=[&](int distance,GridPos& out)->bool{
            for(const GridPos d:{GridPos{1,0},GridPos{-1,0},GridPos{0,1},GridPos{0,-1}}){
                bool pass=true;
                for(int i=0;i<=distance;++i)
                    pass=pass && coreGroundTraversable(fixture.world,{childPos.x+i*d.x,childPos.y+i*d.y});
                if(pass){out={childPos.x+distance*d.x,childPos.y+distance*d.y};return true;}
            }
            return false;
        };
        CHECK(startFor(3,fixture.runtime.at(first.actor).pos));
        CHECK(startFor(8,fixture.runtime.at(second.actor).pos));
        std::vector<std::uint8_t> initial;
        CHECK(encodeSimulationSnapshot(fixture,initial,&error));
        SimulationStateSnapshot decoded;
        CHECK(decodeSimulationSnapshot(initial,decoded,&error));
        Simulation run(20202);
        CHECK(run.restoreSnapshot(decoded,&error));
        bool routeActive=false;
        int winner=0,loser=0;
        run.onCoreContextOutcome([&](const auto& event){
            if(event.code!=CoreContextOutcomeCode::ParentingPerformed ||event.target!=child.id)return;
            winner+=event.actor==first.actor &&event.token==first.token;
            loser+=event.actor==second.actor &&event.token==second.token;
        });
        for(int minutes=0;minutes<15 &&winner==0;++minutes){
            run.step();
            auto state=run.captureSnapshot();
            const auto& r=state.runtime.at(second.actor);
            routeActive=routeActive ||(r.pendingContext.token==second.token &&r.navigationHasTarget);
        }
        CHECK(routeActive && winner==1 && loser==0);
        const auto after=run.captureSnapshot();
        const auto& other=after.runtime.at(second.actor);
        CHECK(!other.pendingContext.active());
        if(other.navigationHasTarget)std::cerr<<"K02 care cancellation minute="<<after.world.minute<<" tokens="<<first.token<<","<<second.token
            <<" routeWasActive="<<routeActive<<" cancelledHasTarget="<<other.navigationHasTarget
            <<" winner="<<winner<<" loser="<<loser<<"\n";
        CHECK(!other.navigationHasTarget &&other.navigationRoute.empty() &&!other.navigationArrived);
        std::vector<std::uint8_t> stopped;
        CHECK(encodeSimulationSnapshot(after,stopped,&error));
        CHECK(decodeSimulationSnapshot(stopped,decoded,&error));
        Simulation restored(20202);
        CHECK(restored.restoreSnapshot(decoded,&error));
        run.step(); restored.step();
        std::vector<std::uint8_t> left,right;
        CHECK(encodeSimulationSnapshot(run.captureSnapshot(),left,&error));
        CHECK(encodeSimulationSnapshot(restored.captureSnapshot(),right,&error) &&left==right);
    }

    // Keep the two real same-child pending tokens. In a separate controlled
    // checkpoint, the first caregiver arrives for a bath without usable
    // water. A genuine rejection earns lived experience, not a new bond or
    // a successful-care cancellation of the other caregiver's token.
    {
        auto dryBath=sim.captureSnapshot();
        dryBath.relationships=RelationshipBook{};
        auto& source=dryBath.runtime.at(first.actor);
        source.pos=childPos;
        auto& request=source.pendingContext;
        request.parentingAction=ParentingAction::Bathe;
        request.sanitationSiteId=0;
        request.hasSpatialTarget=false;
        for(auto& resident:dryBath.world.characters)
            if(resident.id==first.actor) resident.civilization.inventory=Inventory{};
        std::vector<std::uint8_t> dryBytes;
        CHECK(encodeSimulationSnapshot(dryBath,dryBytes,&error));
        SimulationStateSnapshot decoded;
        CHECK(decodeSimulationSnapshot(dryBytes,decoded,&error));
        Simulation rejectedBath(20202);
        CHECK(rejectedBath.restoreSnapshot(decoded,&error));
        rejectedBath.setExternalPhysicalExecution(true);
        auto* const rejectedActor=findCharacter(rejectedBath,first.actor);
        auto* const rejectedChild=findCharacter(rejectedBath,child.id);
        CHECK(rejectedActor &&rejectedChild);
        CHECK(!rejectedBath.relationships().find(first.actor,child.id));
        CHECK(!rejectedBath.relationships().find(child.id,first.actor));
        const double beforeHygiene=rejectedChild->needs.hygiene;
        const double beforeAttachment=rejectedChild->development.attachment;
        const std::string tokenSource="core-context-token:"+std::to_string(first.token);
        const auto rejectionMemories=[&]{
            std::size_t count=0;
            for(const auto& memory:rejectedActor->memory.entries)
                if(memory.where==tokenSource &&memory.who==child.id
                   &&memory.sourceCharacter==first.actor
                   &&memory.source==MemorySource::DirectWitness &&memory.witnessed
                   &&memory.tags.size()==3 &&memory.tags[0]=="action_experience"
                   &&memory.tags[1]=="CoreContext:Parenting" &&memory.tags[2]=="failure") ++count;
            return count;
        };
        CHECK(rejectionMemories()==0);
        int rejectedReceipts=0, performedReceipts=0;
        rejectedBath.onCoreContextOutcome([&](const CoreContextOutcomeEvent& receipt){
            if(receipt.actor!=first.actor ||receipt.target!=child.id
               ||receipt.token!=first.token) return;
            rejectedReceipts+=receipt.code==CoreContextOutcomeCode::ParentingRejected;
            performedReceipts+=receipt.code==CoreContextOutcomeCode::ParentingPerformed;
        });
        CHECK(!rejectedBath.completeExternalContextAction(first.actor,first.token,childPos));
        CHECK(!rejectedBath.completeExternalContextAction(first.actor,first.token,childPos));
        CHECK(rejectedReceipts==1 &&performedReceipts==0 &&rejectionMemories()==1);
        CHECK(!rejectedBath.observePendingContextAction(first.actor).active);
        CHECK(rejectedBath.observePendingContextAction(second.actor).token==second.token);
        CHECK(rejectedChild->needs.hygiene==beforeHygiene);
        CHECK(rejectedChild->development.attachment==beforeAttachment);
        const bool actorBond=rejectedBath.relationships().find(first.actor,child.id)!=nullptr;
        const bool childBond=rejectedBath.relationships().find(child.id,first.actor)!=nullptr;
        if(actorBond ||childBond)
            std::cerr<<"no-water bath rejection created relationship records: "
                <<actorBond<<","<<childBond<<"; receipt/memory/sibling/hygiene controls passed\n";
        CHECK(!actorBond && !childBond);
    }

    // Finishing toilet care with a child not being carried is not a
    // completed feed. Another caregiver's paid feed remains available.
    {
        CHECK(second.parentingAction==ParentingAction::ToiletAssist);
        auto cross=sim.captureSnapshot();
        auto& incoming=cross.runtime.at(second.actor).pendingContext;
        incoming.parentingAction=ParentingAction::Feed;
        incoming.sanitationSiteId=0;
        incoming.hasSpatialTarget=false;
        auto& dependent=cross.world.characters.back();
        dependent.needs.hunger=0.8;
        dependent.parentIds={first.actor,second.actor};
        for(auto& c:cross.world.characters)
            if(c.id==second.actor){c.civilization.inventory=Inventory{}; c.civilization.inventory.add(
                {ItemKind::RawMaterial,MaterialKind::PlantFood,2});}
        {
            // Another caregiver cannot use this exception to ACK in custody,
            // even with a paid feed ready and actual physical contact.
            auto held=cross;
            auto& owner=held.runtime.at(first.actor);
            owner.pos=childPos;
            owner.pendingContext.clear(); // Transport survives interruption.
            PrimitiveSanitationSite site;
            site.id=7001;site.kind=PrimitiveSanitationSiteKind::DugPit;
            site.pos={childPos.x+3,childPos.y+3};
            site.establishedBy=first.actor;site.establishedMinute=held.world.minute;
            site.active=true;site.improvementWork=DugSanitationPitWorkRequired;
            site.improvedBy=first.actor;site.improvedMinute=held.world.minute;
            held.world.primitiveSanitationSites.push_back(site);
            owner.dependentEscort={child.id,childPos,site.id,held.world.minute,false};
            // A real native approach sets a navigation target even when already
            // in reach. Refusing the competing care must also retire that route.
            // No successful feed, food debit or loss of an unrelated destination.
            {
                auto physical=held;
                auto& incomingCare=physical.runtime.at(second.actor);
                incomingCare.pos=childPos;
                incomingCare.pendingContext.targetPos=childPos;
                incomingCare.pendingContext.hasSpatialTarget=true;
                physical.world.externalPhysicalExecution=false;
                Simulation native(20202);
                CHECK(native.restoreSnapshot(physical,&error));
                int received=0;
                native.onCoreContextOutcome([&](const CoreContextOutcomeEvent& e){
                    if(e.token==second.token &&e.code==CoreContextOutcomeCode::ParentingPerformed)
                        ++received;
                });
                native.step();
                const auto after=native.captureSnapshot();
                const auto& rejected=after.runtime.at(second.actor);
                CHECK(!rejected.pendingContext.active() &&received==0);
                CHECK(findCharacter(native,second.actor)->civilization.inventory.count(
                    ItemKind::RawMaterial,MaterialKind::PlantFood)==2);
                CHECK(!rejected.navigationHasTarget &&!rejected.navigationArrived
                    &&rejected.navigationRoute.empty());
                std::vector<std::uint8_t> saved,left,right;
                CHECK(encodeSimulationSnapshot(after,saved,&error));
                SimulationStateSnapshot checkpoint;
                CHECK(decodeSimulationSnapshot(saved,checkpoint,&error));
                Simulation restored(20202); CHECK(restored.restoreSnapshot(checkpoint,&error));
                native.step();restored.step();
                CHECK(encodeSimulationSnapshot(native.captureSnapshot(),left,&error));
                CHECK(encodeSimulationSnapshot(restored.captureSnapshot(),right,&error) && left==right);
            }
            Simulation blocked(20202);
            if(!blocked.restoreSnapshot(held,&error)){std::cerr<<error<<"\n";return 1;}
            blocked.setExternalPhysicalExecution(true);
            int receipts=0;
            blocked.onCoreContextOutcome([&](const CoreContextOutcomeEvent& e){
                if(e.token==second.token && e.code==CoreContextOutcomeCode::ParentingPerformed)
                    ++receipts;
            });
            CHECK(!blocked.completeExternalContextAction(second.actor,second.token,childPos));
            CHECK(receipts==0);
            CHECK(blocked.captureSnapshot().runtime.at(first.actor).dependentEscort.child==child.id);
            CHECK(findCharacter(blocked,child.id)->needs.hunger==0.8);
            CHECK(findCharacter(blocked,second.actor)->civilization.inventory.count(
                ItemKind::RawMaterial,MaterialKind::PlantFood)==2);
        }
        {
            // Preserve the existing arbitration behavior for all other pairs.
            auto other=cross;
            auto& unrelated=other.runtime.at(second.actor);
            unrelated.pendingContext.parentingAction=ParentingAction::Bathe;
            unrelated.navigationTarget={childPos.x+3,childPos.y};
            unrelated.navigationHasTarget=true;
            Simulation bath(20202);
            CHECK(bath.restoreSnapshot(other,&error));
            bath.setExternalPhysicalExecution(true);
            CHECK(bath.completeExternalContextAction(first.actor,first.token,childPos));
            CHECK(!bath.observePendingContextAction(second.actor).active);
            const auto after=bath.captureSnapshot();
            CHECK(after.runtime.at(second.actor).navigationHasTarget);
            CHECK(sameGridPos(after.runtime.at(second.actor).navigationTarget,unrelated.navigationTarget));
        }
        Simulation replay(20202);
        CHECK(replay.restoreSnapshot(cross,&error));
        replay.setExternalPhysicalExecution(true);
        CHECK(replay.completeExternalContextAction(first.actor,first.token,childPos));
        CHECK(replay.observePendingContextAction(second.actor).token==second.token);
        const auto beforeFood=findCharacter(replay,second.actor)->civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::PlantFood);
        CHECK(beforeFood==2);
        int receipts=0;
        replay.onCoreContextOutcome([&](const CoreContextOutcomeEvent& e){
            if(e.actor==second.actor && e.token==second.token
                && e.code==CoreContextOutcomeCode::ParentingPerformed) ++receipts;
        });
        CHECK(replay.completeExternalContextAction(second.actor,second.token,childPos));
        CHECK(!replay.completeExternalContextAction(second.actor,second.token,childPos));
        CHECK(receipts==1);
        CHECK(findCharacter(replay,child.id)->needs.hunger<0.8);
        CHECK(findCharacter(replay,second.actor)->civilization.inventory.count(
            ItemKind::RawMaterial,MaterialKind::PlantFood)==1);
    }
    CHECK(sim.completeExternalContextAction(first.actor,first.token,childPos));
    CHECK(childCharacter->needs.bladder<bladderBefore); CHECK(sim.world().environmentalResidues.all().size()==residueBefore+1);
    CHECK(!sim.observePendingContextAction(second.actor).active);
    CHECK(!sim.completeExternalContextAction(second.actor,second.token,childPos));
    CHECK(sim.world().environmentalResidues.all().size()==residueBefore+1);

    // Run the real context completion after a checkpoint already issued the
    // same Bath token. The gestational first parent could nurse, but nursing
    // is not a bath supply. Raw unpaired water is also not a physical supply.
    for(int supply=0;supply<3;++supply){
        auto bath=snapshot;
        const GridPos contact=bath.runtime[parentB].pos;
        bath.runtime[parentA].pos=contact;
        auto& pending=bath.runtime[parentA].pendingContext;
        const auto token=bath.nextContextActionToken++;
        pending.token=token;
        pending.kind=ContextActionKind::Parenting;
        pending.issuedMinute=bath.world.minute;
        pending.parentingTarget=child.id;
        pending.parentingAction=ParentingAction::Bathe;
        pending.parentingContext.waterAvailable=true;
        for(auto& resident:bath.world.characters){
            if(resident.id==child.id) resident.needs.hygiene=0.90;
            if(resident.id!=parentA) continue;
            resident.civilization.inventory=Inventory{};
            if(supply>=1) resident.civilization.inventory.add(
                {ItemKind::RawMaterial,MaterialKind::Water,1});
            if(supply==2) resident.civilization.inventory.add(
                {ItemKind::SimpleContainer,MaterialKind::Unknown,1});
        }
        Simulation bathing(20202);
        CHECK(bathing.restoreSnapshot(bath,&error));
        bathing.setExternalPhysicalExecution(true);
        Character* const carer=findCharacter(bathing,parentA);
        Character* const dependent=findCharacter(bathing,child.id);
        CHECK(carer &&dependent &&nursingCareAvailable(*carer,*dependent));
        const auto hygiene=dependent->needs.hygiene;
        const auto attachment=dependent->development.attachment;
        const auto fatigue=carer->needs.sleep;
        const auto* const parentBond=bathing.relationships().find(parentA,child.id);
        const auto* const childBond=bathing.relationships().find(child.id,parentA);
        CHECK(parentBond &&childBond);
        const auto adultTrust=parentBond->trust;
        const auto childTrust=childBond->trust;
        const bool performed=bathing.completeExternalContextAction(parentA,token,contact);
        std::cout<<"Bathe supply="<<supply<<" performed="<<performed
                 <<" hygiene="<<hygiene<<"->"<<dependent->needs.hygiene
                 <<" water="<<rawWaterUnitCount(carer->civilization.inventory)
                 <<" containers="<<simpleContainerCount(carer->civilization.inventory)<<'\n';
        CHECK(performed==(supply==2));
        if(supply==2){
            CHECK(dependent->needs.hygiene<hygiene);
            CHECK(dependent->development.attachment>attachment);
            CHECK(carer->needs.sleep>fatigue);
        }else{
            CHECK(dependent->needs.hygiene==hygiene);
            CHECK(dependent->development.attachment==attachment);
            CHECK(carer->needs.sleep==fatigue);
            CHECK(bathing.relationships().find(parentA,child.id)->trust==adultTrust);
            CHECK(bathing.relationships().find(child.id,parentA)->trust==childTrust);
        }
        CHECK(rawWaterUnitCount(carer->civilization.inventory)==(supply==1 ? 1 : 0));
        CHECK(simpleContainerCount(carer->civilization.inventory)==(supply==2 ? 1 : 0));
        const auto after=dependent->needs.hygiene;
        CHECK(!bathing.completeExternalContextAction(parentA,token,contact));
        CHECK(dependent->needs.hygiene==after);
        CHECK(parentingUtility(ParentingAction::Bathe,
            *carer,*dependent,*bathing.relationships().find(parentA,child.id),
            pending.parentingContext)<0.0);
    }

    // With real sanitation infrastructure, autonomous ToiletAssist is a
    // two-stage physical action: reach the child, then escort the dependent
    // through Core navigation to the site. The child must move continuously
    // with the caregiver; waste is deposited at the site rather than at home.
    Simulation escorted(50505);
    escorted.setupNewGame();
    SimulationStateSnapshot escortedSnapshot=escorted.captureSnapshot();
    CHECK(escortedSnapshot.world.characters.size()>=2);
    const CharacterId escortParent=escortedSnapshot.world.characters[0].id;
    const CharacterId escortOtherParent=escortedSnapshot.world.characters[1].id;

    for(auto& resident:escortedSnapshot.world.characters){
        resident.needs={0.05,0.05,0.05,0.05,0.05};
        if(resident.id!=escortParent) resident.alive=false;
    }

    const GridPos escortHome=escortedSnapshot.runtime[escortParent].pos;
    GridPos sanitationTarget{};
    bool foundSanitationTarget=false;
    for(int radius=4;
        radius<=std::min(12,SettlementServiceRadiusGrid)
            && !foundSanitationTarget;
        ++radius){
        const GridPos candidates[4]={
            {escortHome.x+radius,escortHome.y},
            {escortHome.x-radius,escortHome.y},
            {escortHome.x,escortHome.y+radius},
            {escortHome.x,escortHome.y-radius}
        };
        for(const GridPos candidate:candidates){
            std::vector<GridPos> route;
            if(coreGroundTraversable(escortedSnapshot.world,candidate)
               && buildCoreGroundRoute(
                    escortedSnapshot.world,
                    escortHome,candidate,0,route)
               && route.size()>=2){
                sanitationTarget=candidate;
                foundSanitationTarget=true;
                break;
            }
        }
    }
    CHECK(foundSanitationTarget);

    PrimitiveSanitationSite childPit;
    childPit.id=7001;
    childPit.kind=PrimitiveSanitationSiteKind::DugPit;
    childPit.pos=sanitationTarget;
    childPit.establishedBy=escortParent;
    childPit.establishedMinute=escortedSnapshot.world.minute;
    childPit.active=true;
    childPit.improvementWork=DugSanitationPitWorkRequired;
    childPit.improvedBy=escortParent;
    childPit.improvedMinute=escortedSnapshot.world.minute;
    escortedSnapshot.world.primitiveSanitationSites.clear();
    escortedSnapshot.world.primitiveSanitationSites.push_back(childPit);

    Character escortedChild;
    escortedChild.id=7002;
    escortedChild.name="EscortedBaby";
    escortedChild.sex=Sex::Female;
    escortedChild.alive=true;
    escortedChild.hasBirthMinute=true;
    escortedChild.birthMinute=escortedSnapshot.world.minute;
    escortedChild.lifeStage=LifeStage::Baby;
    escortedChild.parentIds={escortParent,escortOtherParent};
    escortedChild.civilization.character=escortedChild.id;
    escortedChild.needs={0.01,0.01,0.01,0.99,0.01};
    escortedChild.development.attachment=0.90;
    escortedChild.development.confidence=0.80;
    escortedChild.development.socialSkill=0.20;
    escortedChild.development.emotionalSecurity=0.90;
    escortedChild.development.health=1.0;
    applyLifeStageProfile(escortedChild,LifeStage::Baby);
    escortedSnapshot.world.characters.push_back(escortedChild);

    SimulationRuntimeSnapshot escortedChildRuntime;
    escortedChildRuntime.pos=escortHome;
    escortedSnapshot.runtime.emplace(
        escortedChild.id,escortedChildRuntime);
    CHECK(escortedSnapshot.genealogy.registerBirth(
        escortedChild.id,escortParent,escortOtherParent));

    auto& escortToChild=escortedSnapshot.relationships.getOrCreate(
        escortParent,escortedChild.id);
    escortToChild.affection=0.95;
    escortToChild.commitment=0.95;
    escortToChild.comfort=0.95;
    auto& childToEscort=escortedSnapshot.relationships.getOrCreate(
        escortedChild.id,escortParent);
    childToEscort.affection=0.95;
    childToEscort.comfort=0.95;

    // A pit can become inactive while the parent is traveling to it.
    // Reject stale care BEFORE changing a dependent's bladder Need, bonds,
    // positions or waste field. Previously the result was false but the
    // child had already received the toilet-care effect.
    {
        SimulationStateSnapshot staleCare=escortedSnapshot;
        CHECK(!staleCare.world.primitiveSanitationSites.empty());
        staleCare.world.primitiveSanitationSites.front().active=false;
        auto& stalePending=staleCare.runtime[escortParent].pendingContext;
        stalePending.token=staleCare.nextContextActionToken++;
        stalePending.kind=ContextActionKind::Parenting;
        stalePending.issuedMinute=staleCare.world.minute;
        stalePending.parentingTarget=escortedChild.id;
        stalePending.parentingAction=ParentingAction::ToiletAssist;
        stalePending.sanitationSiteId=childPit.id;
        stalePending.hasSpatialTarget=true;
        stalePending.targetPos=sanitationTarget;
        staleCare.runtime[escortParent].pos=sanitationTarget;
        staleCare.runtime[escortedChild.id].pos=sanitationTarget;

        for(int offsite:{0,1}){
            auto missingContact=staleCare;
            auto& displaced=missingContact.runtime.at(offsite==0?escortParent:escortedChild.id);
            displaced.pos={sanitationTarget.x+1,sanitationTarget.y};
            Simulation attempt(50505);CHECK(attempt.restoreSnapshot(missingContact));
            attempt.setExternalPhysicalExecution(true);
            int negative=0;
            attempt.onCoreContextOutcome([&](const CoreContextOutcomeEvent& e){
                if(e.token==stalePending.token) ++negative;
            });
            CHECK(!attempt.completeExternalContextAction(escortParent,stalePending.token,sanitationTarget));
            CHECK(negative==0);
        }
        Simulation rejectedCare(50505);
        std::string rejectionError;
        CHECK(rejectedCare.restoreSnapshot(staleCare,&rejectionError));
        CHECK(rejectionError.empty());
        rejectedCare.setExternalPhysicalExecution(true);
        const Character* rejectedChildBefore=
            findCharacter(rejectedCare,escortedChild.id);
        CHECK(rejectedChildBefore!=nullptr);
        const double bladderBeforeRejectedAttempt=
            rejectedChildBefore->needs.bladder;
        const double attachmentBeforeRejectedAttempt=
            rejectedChildBefore->development.attachment;
        const std::size_t residueBeforeRejectedAttempt=
            rejectedCare.world().environmentalResidues.all().size();
        std::vector<CoreContextOutcomeEvent> rejected;
        rejectedCare.onCoreContextOutcome([&](const CoreContextOutcomeEvent& e){ rejected.push_back(e); });
        // A wrong token and an unarrived report are not lived care failures.
        CHECK(!rejectedCare.completeExternalContextAction(escortParent,stalePending.token+1,sanitationTarget));
        CHECK(!rejectedCare.completeExternalContextAction(
            escortParent,stalePending.token,{sanitationTarget.x+8,sanitationTarget.y}));
        CHECK(rejected.empty());
        CHECK(!rejectedCare.completeExternalContextAction(
            escortParent,stalePending.token,sanitationTarget));
        CHECK(rejected.size()==1 &&rejected.front().token==stalePending.token
              &&rejected.front().actor==escortParent &&rejected.front().target==escortedChild.id
              &&rejected.front().code==CoreContextOutcomeCode::ParentingRejected);
        CHECK(!rejectedCare.completeExternalContextAction(escortParent,stalePending.token,sanitationTarget));
        CHECK(rejected.size()==1);
        const auto& actorMemory=findCharacter(rejectedCare,escortParent)->memory.entries;
        CHECK(std::count_if(actorMemory.begin(),actorMemory.end(),[&](const MemoryRecord& memory){
            return memory.source==MemorySource::DirectWitness &&memory.sourceCharacter==escortParent
                &&memory.who==escortedChild.id &&memory.where=="core-context-token:"+std::to_string(stalePending.token)
                &&memory.tags==std::vector<std::string>{"action_experience","CoreContext:Parenting","failure"};
        })==1);
        const Character* rejectedChildAfter=
            findCharacter(rejectedCare,escortedChild.id);
        CHECK(rejectedChildAfter!=nullptr);
        CHECK(rejectedChildAfter->needs.bladder==bladderBeforeRejectedAttempt);
        CHECK(rejectedChildAfter->development.attachment==attachmentBeforeRejectedAttempt);
        CHECK(rejectedCare.world().environmentalResidues.all().size()
            ==residueBeforeRejectedAttempt);
    }

    std::string escortedError;
    CHECK(escorted.restoreSnapshot(
        escortedSnapshot,&escortedError));
    CHECK(escortedError.empty());

    Character* liveEscortedChild=
        findCharacter(escorted,escortedChild.id);
    CHECK(liveEscortedChild!=nullptr);
    const double escortedBladderBefore=
        liveEscortedChild->needs.bladder;
    GridPos previousEscortedChildPos=escortHome;
    bool dependentMoved=false;
    bool assistedAtPit=false;

    for(int minute=0;minute<180 && !assistedAtPit;++minute){
        escorted.step();

        GridPos currentChildPos{};
        GridPos currentParentPos{};
        CHECK(escorted.runtimePosition(
            escortedChild.id,currentChildPos));
        CHECK(escorted.runtimePosition(
            escortParent,currentParentPos));

        const int dx=std::abs(
            currentChildPos.x-previousEscortedChildPos.x);
        const int dy=std::abs(
            currentChildPos.y-previousEscortedChildPos.y);
        CHECK(dx<=1 && dy<=1);

        if(currentChildPos.x!=escortHome.x
           || currentChildPos.y!=escortHome.y){
            dependentMoved=true;
            CHECK(currentChildPos.x==currentParentPos.x);
            CHECK(currentChildPos.y==currentParentPos.y);
        }
        previousEscortedChildPos=currentChildPos;

        assistedAtPit=
            liveEscortedChild->needs.bladder
                <escortedBladderBefore;
    }

    CHECK(dependentMoved);
    CHECK(assistedAtPit);
    GridPos finalEscortedChildPos{};
    GridPos finalEscortParentPos{};
    CHECK(escorted.runtimePosition(
        escortedChild.id,finalEscortedChildPos));
    CHECK(escorted.runtimePosition(
        escortParent,finalEscortParentPos));
    CHECK(finalEscortedChildPos.x==sanitationTarget.x);
    CHECK(finalEscortedChildPos.y==sanitationTarget.y);
    CHECK(finalEscortParentPos.x==sanitationTarget.x);
    CHECK(finalEscortParentPos.y==sanitationTarget.y);

    // Sanitation service finishes at the pit, but the dependent must not
    // remain there. A persisted escort phase walks them both back to pickup.
    CHECK(escorted.observePendingContextAction(escortParent).active);
    CHECK(escorted.captureSnapshot().runtime.at(escortParent)
          .pendingContext.civilization.quantity==2);
    const SimulationStateSnapshot duringReturn=escorted.captureSnapshot();
    Simulation resumedEscort(50505);
    CHECK(resumedEscort.restoreSnapshot(duringReturn,&escortedError));
    CHECK(escortedError.empty());
    bool homeReturned=false;
    for(int minute=0;minute<180 && !homeReturned;++minute){
        escorted.step();
        resumedEscort.step();
        GridPos parentPos{}, childPos{}, resumedParent{}, resumedChild{};
        CHECK(escorted.runtimePosition(escortParent,parentPos));
        CHECK(escorted.runtimePosition(escortedChild.id,childPos));
        CHECK(resumedEscort.runtimePosition(escortParent,resumedParent));
        CHECK(resumedEscort.runtimePosition(escortedChild.id,resumedChild));
        CHECK(parentPos.x==resumedParent.x && parentPos.y==resumedParent.y);
        CHECK(childPos.x==resumedChild.x && childPos.y==resumedChild.y);
        CHECK(std::abs(childPos.x-previousEscortedChildPos.x)<=1);
        CHECK(std::abs(childPos.y-previousEscortedChildPos.y)<=1);
        CHECK(childPos.x==parentPos.x && childPos.y==parentPos.y);
        previousEscortedChildPos=childPos;
        homeReturned=!escorted.observePendingContextAction(escortParent).active
            && childPos.x==escortHome.x && childPos.y==escortHome.y;
    }
    CHECK(homeReturned);
    CHECK(!resumedEscort.observePendingContextAction(escortParent).active);

    const PrimitiveSanitationSite* usedPit=
        findPrimitiveSanitationSite(
            escorted.world().primitiveSanitationSites,
            childPit.id);
    CHECK(usedPit!=nullptr);
    CHECK(usedPit->useCount==1);

    bool foundChildWasteAtPit=false;
    bool foundChildWasteAtHome=false;
    for(const auto& residue:escorted.world().environmentalResidues.all()){
        if(residue.kind!=EnvironmentalResidueKind::HumanWaste
           || residue.sourceCharacter!=escortedChild.id){
            continue;
        }
        if(residue.pos.x==sanitationTarget.x
           && residue.pos.y==sanitationTarget.y){
            foundChildWasteAtPit=true;
            CHECK(
                residue.radiusTiles
                ==primitiveSanitationResidueRadiusTiles(
                    PrimitiveSanitationSiteKind::DugPit));
        }
        if(residue.pos.x==escortHome.x
           && residue.pos.y==escortHome.y){
            foundChildWasteAtHome=true;
        }
    }
    CHECK(foundChildWasteAtPit);
    CHECK(!foundChildWasteAtHome);
    // If both biological parents are unavailable, a living adult in the same
    // household can provide temporary dependent care without rewriting genealogy.
    Simulation fallback(30303); fallback.setupNewGame();
    SimulationStateSnapshot orphanSnapshot=fallback.captureSnapshot();
    CHECK(orphanSnapshot.world.characters.size()>=4);
    const CharacterId deadParentA=orphanSnapshot.world.characters[0].id;
    const CharacterId householdCaregiver=orphanSnapshot.world.characters[1].id;
    const CharacterId deadParentB=orphanSnapshot.world.characters[2].id;
    const int orphanCareMinute=orphanSnapshot.world.minute;

    for(auto& resident:orphanSnapshot.world.characters){
        resident.needs={0.05,0.05,0.05,0.05,0.05};
        if(resident.id==deadParentA || resident.id==deadParentB){
            resident.alive=false;
        }
    }

    Character orphan;
    orphan.id=199;
    orphan.name="HouseholdCareBaby";
    orphan.sex=Sex::Male;
    orphan.hasBirthMinute=true;
    orphan.birthMinute=orphanCareMinute;
    orphan.lifeStage=LifeStage::Baby;
    orphan.parentIds={deadParentA,deadParentB};
    orphan.civilization.character=orphan.id;
    orphan.needs={0.01,0.01,0.01,0.96,0.01};
    orphan.development.attachment=0.55;
    orphan.development.confidence=0.45;
    orphan.development.socialSkill=0.15;
    orphan.development.emotionalSecurity=0.50;
    orphan.development.health=1.0;
    applyLifeStageProfile(orphan,LifeStage::Baby);
    orphanSnapshot.world.characters.push_back(orphan);

    SimulationRuntimeSnapshot orphanRuntime;
    orphanRuntime.pos=orphanSnapshot.runtime[householdCaregiver].pos;
    orphanSnapshot.runtime.emplace(orphan.id,orphanRuntime);
    CHECK(orphanSnapshot.genealogy.registerBirth(
        orphan.id,deadParentA,deadParentB));

    orphanSnapshot.households=HouseholdBook{};
    CHECK(orphanSnapshot.households.create(
        990,{householdCaregiver,orphan.id},0,0.0));

    auto& caregiverToOrphan=
        orphanSnapshot.relationships.getOrCreate(
            householdCaregiver,orphan.id);
    caregiverToOrphan.affection=0.80;
    caregiverToOrphan.commitment=0.78;
    caregiverToOrphan.comfort=0.82;
    auto& orphanToCaregiver=
        orphanSnapshot.relationships.getOrCreate(
            orphan.id,householdCaregiver);
    orphanToCaregiver.affection=0.70;
    orphanToCaregiver.comfort=0.76;

    std::string fallbackError;
    CHECK(fallback.restoreSnapshot(orphanSnapshot,&fallbackError));
    CHECK(fallbackError.empty());
    fallback.setExternalPhysicalExecution(true);
    fallback.step();

    const PendingContextActionObservation fallbackPending=
        fallback.observePendingContextAction(householdCaregiver);
    CHECK(fallbackPending.active);
    CHECK(fallbackPending.kind==ContextActionKind::Parenting);
    CHECK(fallbackPending.targetResident==orphan.id);
    CHECK(fallbackPending.parentingAction==ParentingAction::ToiletAssist);

    GridPos orphanPos{};
    CHECK(fallback.runtimePosition(orphan.id,orphanPos));
    Character* liveOrphan=findCharacter(fallback,orphan.id);
    CHECK(liveOrphan!=nullptr);
    const double orphanBladderBefore=liveOrphan->needs.bladder;
    CHECK(fallback.completeExternalContextAction(
        householdCaregiver,fallbackPending.token,orphanPos));
    CHECK(liveOrphan->needs.bladder<orphanBladderBefore);
    CHECK(liveOrphan->parentIds.size()==2);
    CHECK(liveOrphan->parentIds[0]==deadParentA);
    CHECK(liveOrphan->parentIds[1]==deadParentB);
    CHECK(fallback.genealogy().relationBetween(
        orphan.id,deadParentA)==KinshipType::Child);
    CHECK(fallback.genealogy().relationBetween(
        orphan.id,deadParentB)==KinshipType::Child);

    // A nuclear-household orphan can still receive community care when no
    // parent, co-resident adult, or close adult kin remains available.
    Simulation community(40404); community.setupNewGame();
    SimulationStateSnapshot communitySnapshot=community.captureSnapshot();
    CHECK(communitySnapshot.world.characters.size()>=4);
    const CharacterId communityDeadA=communitySnapshot.world.characters[0].id;
    const CharacterId communityAdultA=communitySnapshot.world.characters[1].id;
    const CharacterId communityDeadB=communitySnapshot.world.characters[2].id;
    const CharacterId communityAdultB=communitySnapshot.world.characters[3].id;

    for(auto& resident:communitySnapshot.world.characters){
        resident.needs={0.05,0.05,0.05,0.05,0.05};
        if(resident.id==communityDeadA || resident.id==communityDeadB){
            resident.alive=false;
        }
    }

    Character loneOrphan;
    loneOrphan.id=299;
    loneOrphan.name="CommunityCareBaby";
    loneOrphan.sex=Sex::Female;
    loneOrphan.hasBirthMinute=true;
    loneOrphan.birthMinute=communitySnapshot.world.minute;
    loneOrphan.lifeStage=LifeStage::Baby;
    loneOrphan.parentIds={communityDeadA,communityDeadB};
    loneOrphan.civilization.character=loneOrphan.id;
    loneOrphan.needs={0.01,0.01,0.01,0.97,0.01};
    loneOrphan.development.attachment=0.45;
    loneOrphan.development.confidence=0.40;
    loneOrphan.development.socialSkill=0.12;
    loneOrphan.development.emotionalSecurity=0.42;
    loneOrphan.development.health=1.0;
    applyLifeStageProfile(loneOrphan,LifeStage::Baby);
    communitySnapshot.world.characters.push_back(loneOrphan);

    SimulationRuntimeSnapshot loneRuntime;
    loneRuntime.pos=communitySnapshot.runtime[communityAdultA].pos;
    communitySnapshot.runtime.emplace(loneOrphan.id,loneRuntime);
    CHECK(communitySnapshot.genealogy.registerBirth(
        loneOrphan.id,communityDeadA,communityDeadB));

    communitySnapshot.households=HouseholdBook{};
    CHECK(communitySnapshot.households.create(
        991,{loneOrphan.id},0,0.0));

    for(CharacterId caregiverId:{communityAdultA,communityAdultB}){
        auto& toChild=communitySnapshot.relationships.getOrCreate(
            caregiverId,loneOrphan.id);
        toChild.affection=0.60;
        toChild.commitment=0.52;
        toChild.comfort=0.62;
        auto& fromChild=communitySnapshot.relationships.getOrCreate(
            loneOrphan.id,caregiverId);
        fromChild.affection=0.50;
        fromChild.comfort=0.55;
    }

    std::string communityError;
    CHECK(community.restoreSnapshot(communitySnapshot,&communityError));
    CHECK(communityError.empty());
    community.setExternalPhysicalExecution(true);
    community.step();

    PendingContextActionObservation communityPending;
    int communityCareCount=0;
    for(CharacterId caregiverId:{communityAdultA,communityAdultB}){
        const PendingContextActionObservation pending=
            community.observePendingContextAction(caregiverId);
        if(pending.active
           && pending.kind==ContextActionKind::Parenting
           && pending.targetResident==loneOrphan.id){
            ++communityCareCount;
            communityPending=pending;
        }
    }
    CHECK(communityCareCount==1);
    CHECK(communityPending.active);

    GridPos loneOrphanPos{};
    CHECK(community.runtimePosition(loneOrphan.id,loneOrphanPos));
    Character* liveLoneOrphan=findCharacter(community,loneOrphan.id);
    CHECK(liveLoneOrphan!=nullptr);
    const double loneBladderBefore=liveLoneOrphan->needs.bladder;
    CHECK(community.completeExternalContextAction(
        communityPending.actor,communityPending.token,loneOrphanPos));
    CHECK(liveLoneOrphan->needs.bladder<loneBladderBefore);
    CHECK(liveLoneOrphan->parentIds.size()==2);
    CHECK(community.genealogy().relationBetween(
        loneOrphan.id,communityDeadA)==KinshipType::Child);
    CHECK(community.genealogy().relationBetween(
        loneOrphan.id,communityDeadB)==KinshipType::Child);

    std::cout << "competing parenting arbitration passed\n"; return 0;
}
