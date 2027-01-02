#include <algorithm>
#include <iostream>
#include <limits>
#include <string>
#include <vector>

#include "lifelens/PostpartumRecovery.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;
#define CHECK(condition) do { if(!(condition)){     std::cerr<<"CHECK failed at "<<__LINE__<<": "<<#condition<<"\n";return 1; } } while(false)

static const Character* findResident(const World& world,CharacterId id)
{
    for(const auto& actor:world.characters)if(actor.id==id)return &actor;
    return nullptr;
}

// Replay the same real birth with query-equivalent parent membership in
// either order. The birth receipt, rather than vector ordering, identifies
// who can feed without carried provisions in current saves.
static int checkNursingBirthAuthority(const SimulationStateSnapshot& captured)
{
    auto initial=captured;
    const BirthRecord receipt=initial.births.all().front();
    const auto contact=initial.runtime.at(receipt.parentA).pos;
    const auto* actualParent=findResident(initial.world,receipt.parentA);
    const auto* actualBaby=findResident(initial.world,receipt.childId);
    CHECK(actualParent &&actualBaby);
    Character undeclared=*actualBaby;
    undeclared.parentIds={receipt.parentB};
    CHECK(!nursingCareAvailable(initial.births,*actualParent,undeclared,receipt.birthMinute));
    CHECK(!nursingCareAvailable(initial.births,*actualParent,*actualBaby,receipt.birthMinute-1));
    initial.world.storageSites.clear();
    initial.ruleset.needs.hungerPerMinute=initial.ruleset.needs.thirstPerMinute=0.0;
    initial.ruleset.needs.sleepPerMinute=initial.ruleset.needs.bladderPerMinute=0.0;
    initial.ruleset.needs.hygienePerMinute=0.0;
    for(auto& actor:initial.world.characters){
        actor.alive=actor.id==receipt.parentA ||actor.id==receipt.parentB ||actor.id==receipt.childId;
        actor.needs={.04,.04,.04,.04,.04};
        actor.health={};actor.civilization.inventory=Inventory{};
        if(actor.id==receipt.childId){
            CHECK(actor.lifeStage==LifeStage::Baby &&actor.parentIds.size()==2);
            actor.needs.hunger=.96; actor.needs.thirst=.80;
            actor.development.health=1.0;actor.development.stress=0.0;actor.emotion={};
        }
        auto& runtime=initial.runtime.at(actor.id);
        runtime=SimulationRuntimeSnapshot{};
        runtime.pos=contact;runtime.penaltyUntilMinute=receipt.birthMinute+60;
    }
    for(int lane=0;lane<3;++lane){
        // Legacy records without a BirthBook keep their historical order
        // fallback, so a previous save can continue its ordinary feeding.
        auto input=initial;
        if(lane!=0)for(auto& actor:input.world.characters)
            if(actor.id==receipt.childId)std::reverse(actor.parentIds.begin(),actor.parentIds.end());
        if(lane==2)input.births=BirthBook{};
        std::string error;
        std::vector<std::uint8_t> saved,reference;
        CHECK(encodeSimulationSnapshot(input,saved,&error));
        SimulationStateSnapshot restored;
        CHECK(decodeSimulationSnapshot(saved,restored,&error));
        for(int reprise=0;reprise<2;++reprise){
            Simulation live(restored.world.seed,restored.world.populationSeed,
                restored.world.generationVersion,restored.ruleset);
            CHECK(live.restoreSnapshot(restored,&error));
            int feeds=0;CharacterId feeder=0;
            live.onCoreContextOutcome([&](const CoreContextOutcomeEvent& outcome){
                if(outcome.target!=receipt.childId || outcome.code!=CoreContextOutcomeCode::ParentingPerformed
                   ||live.observePendingContextAction(outcome.actor).parentingAction!=ParentingAction::Feed)return;
                ++feeds;feeder=outcome.actor;
            });
            for(int elapsed=0;elapsed<8&&!feeds;++elapsed)live.step();
            const CharacterId expected=lane==2?receipt.parentB:receipt.parentA;
            const auto* serving=findResident(live.world(),expected);
            const auto* child=findResident(live.world(),receipt.childId);
            const auto* other=findResident(live.world(),expected==receipt.parentA?receipt.parentB:receipt.parentA);
            CHECK(feeds==1 &&feeder==expected);
            CHECK(serving &&other &&child);
            CHECK(child->needs.hunger<.40 &&child->needs.thirst<.40);
            CHECK(serving->needs.hunger>other->needs.hunger &&serving->needs.thirst>other->needs.thirst);
            CHECK(serving->civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==0);
            CHECK(portableWaterCount(serving->civilization.inventory)==0);
            std::vector<std::uint8_t> after;
            CHECK(encodeSimulationSnapshot(live.captureSnapshot(),after,&error));
            if(reprise==0)reference=after;
            else CHECK(after==reference);
        }
    }
    return 0;
}

int main()
{
    constexpr int birthMinute=1252080;
    constexpr int conceptionMinute=848880;
    constexpr auto minimum=PostpartumRecoveryRules::minimumRecoveryMinutes;
    constexpr auto maximum=PostpartumRecoveryRules::maximumRecoveryMinutes;
    static_assert(birthMinute-conceptionMinute==PregnancyGestationMinutes);
    static_assert(minimum>=PregnancyMinutePerDay && maximum>minimum);

    // Reconstruct the observed v4 same-minute birth boundary with the exact
    // seed, actor IDs, and true gestation start, without replaying 1.25M minutes
    // or calling this fixture a new autonomous birth observation.
    Simulation sim(874213954,0,CurrentWorldGenerationVersion);
    sim.setupNewGame();
    const auto* parent=findResident(sim.world(),4);
    const auto* otherParent=findResident(sim.world(),2);
    CHECK(parent!=nullptr&&parent->sex==Sex::Female);
    CHECK(otherParent!=nullptr&&otherParent->sex==Sex::Male);
    CHECK(!observePostpartumRecovery(sim.births(),*parent,sim.world().minute).blocksConception());
    CHECK(sim.pregnancies().start(4,2,conceptionMinute)!=nullptr);
    sim.world().minute=birthMinute-1;
    CHECK(!observePostpartumRecovery(sim.births(),*parent,sim.world().minute).blocksConception());
    sim.step();
    CHECK(sim.world().minute==birthMinute);
    CHECK(sim.births().all().size()==1);
    const BirthRecord receipt=sim.births().all().front();
    CHECK(receipt.parentA==4&&receipt.parentB==2&&receipt.birthMinute==birthMinute);
    CHECK(sim.pregnancies().activeFor(4)==nullptr);
    parent=findResident(sim.world(),4);
    otherParent=findResident(sim.world(),2);
    CHECK(parent!=nullptr&&otherParent!=nullptr);
    const auto sameMinute=observePostpartumRecovery(sim.births(),*parent,birthMinute);
    CHECK(sameMinute.blocksConception()&&sameMinute.phase==PostpartumRecoveryPhase::MinimumRecovery);
    CHECK(sameMinute.sourceChildId==receipt.childId&&sameMinute.birthMinute==birthMinute);
    CHECK(sameMinute.elapsedMinutes==0);
    CHECK(!observePostpartumRecovery(sim.births(),*otherParent,birthMinute).blocksConception());

    std::vector<std::uint8_t> bytes,roundTripBytes;
    std::string error;
    const auto captured=sim.captureSnapshot();
    CHECK(checkNursingBirthAuthority(captured)==0);
    CHECK(encodeSimulationSnapshot(captured,bytes,&error));
    SimulationStateSnapshot decoded;
    CHECK(decodeSimulationSnapshot(bytes,decoded,&error));
    CHECK(encodeSimulationSnapshot(decoded,roundTripBytes,&error)&&roundTripBytes==bytes);
    Simulation resumed(874213954,0,CurrentWorldGenerationVersion);
    CHECK(resumed.restoreSnapshot(decoded,&error));
    const auto* restored=findResident(resumed.world(),4);
    CHECK(restored!=nullptr);
    CHECK(observePostpartumRecovery(resumed.births(),*restored,resumed.world().minute).blocksConception());
    CHECK(observePostpartumRecovery(resumed.births(),*restored,resumed.world().minute).sourceChildId==receipt.childId);
    CHECK(resumed.births().all().size()==1&&resumed.pregnancies().activeFor(4)==nullptr);

    // Change only actual living-world facts after the verified saved receipt.
    // Recovery is not a property of the current union/household or child.
    for(auto& child:resumed.world().characters)if(child.id==receipt.childId)child.alive=false;
    for(auto& partner:resumed.world().characters)if(partner.id==2)partner.alive=false;
    resumed.romances()=RomanceBook{};
    CHECK(observePostpartumRecovery(resumed.births(),*restored,birthMinute+minimum-1).blocksConception());

    Character rested=*restored;
    rested.needs={};rested.health={};
    const auto ready=observePostpartumRecovery(resumed.births(),rested,birthMinute+minimum);
    CHECK(!ready.blocksConception()&&ready.phase==PostpartumRecoveryPhase::Recovered);
    Character strained=rested;
    strained.needs.thirst=DefaultPostpartumRecoveryRules.urgentNeedThreshold;
    const auto thirsty=observePostpartumRecovery(resumed.births(),strained,birthMinute+minimum);
    CHECK(thirsty.blocksConception()&&thirsty.urgentThirst&&!thirsty.acuteHealth);
    strained.needs={};
    strained.health.illnessSeverity=0.23;
    const auto ill=observePostpartumRecovery(resumed.births(),strained,birthMinute+maximum-1);
    CHECK(ill.blocksConception()&&ill.acuteHealth&&!ill.urgentThirst);
    const auto outside=observePostpartumRecovery(resumed.births(),strained,birthMinute+maximum);
    CHECK(!outside.blocksConception()&&outside.phase==PostpartumRecoveryPhase::Recovered);
    CHECK(resumed.pregnancies().activeFor(4)==nullptr); // release never starts a pregnancy

    // validSimulationRuleset accepts urgentThreshold on [0,1] inclusive, and the
    // other Core urgent checks use that configured value directly. The recovery
    // view must honor the boundary value 0.0 instead of silently replacing it.
    SimulationRuleset zeroThresholdRuleset=DefaultSimulationRuleset;
    zeroThresholdRuleset.utilityAI.urgentThreshold=0.0;
    CHECK(validSimulationRuleset(zeroThresholdRuleset));
    const auto zeroThreshold=observePostpartumRecovery(resumed.births(),rested,
        birthMinute+minimum,PostpartumRecoveryRules{zeroThresholdRuleset.utilityAI.urgentThreshold});
    CHECK(zeroThreshold.blocksConception()&&zeroThreshold.phase==PostpartumRecoveryPhase::NeedsSupport);
    CHECK(zeroThreshold.urgentHunger&&zeroThreshold.urgentThirst&&zeroThreshold.urgentSleep);
    // A valid interior threshold is honored exactly at its boundary.
    Character boundary=rested;
    boundary.needs.sleep=0.25;
    const auto atThreshold=observePostpartumRecovery(resumed.births(),boundary,birthMinute+minimum,
        PostpartumRecoveryRules{0.25});
    CHECK(atThreshold.blocksConception()&&atThreshold.urgentSleep);
    const auto aboveThreshold=observePostpartumRecovery(resumed.births(),boundary,birthMinute+minimum,
        PostpartumRecoveryRules{0.251});
    CHECK(!aboveThreshold.blocksConception()&&aboveThreshold.phase==PostpartumRecoveryPhase::Recovered);
    // Out-of-domain direct-call thresholds still fall back to the default.
    for(const double invalid:{-0.1,1.01,std::numeric_limits<double>::quiet_NaN()}){
        const auto fallback=observePostpartumRecovery(resumed.births(),rested,birthMinute+minimum,
            PostpartumRecoveryRules{invalid});
        CHECK(!fallback.blocksConception()&&fallback.phase==PostpartumRecoveryPhase::Recovered);
    }

    BirthBook messy;
    CHECK(messy.add({901,4,2,birthMinute,0}));
    CHECK(messy.add({902,4,2,birthMinute-100,0}));
    CHECK(messy.add({903,4,2,birthMinute+100,0})); // future relative to query
    CHECK(messy.add({904,4,2,-1,0}));
    CHECK(messy.add({900,4,2,birthMinute,0})); // same minute stable tie
    CHECK(messy.add({905,1,4,birthMinute,0})); // actor 4 is not gestational
    const auto latest=observePostpartumRecovery(messy,rested,birthMinute);
    CHECK(latest.sourceChildId==900&&latest.elapsedMinutes==0&&latest.ignoredInvalidReceipt);
    BirthBook futureOnly;
    CHECK(futureOnly.add({903,4,2,birthMinute+100,0}));
    const auto future=observePostpartumRecovery(futureOnly,rested,birthMinute);
    CHECK(future.phase==PostpartumRecoveryPhase::NoBirthReceipt&&future.ignoredInvalidReceipt);

    // An ended pregnancy without a successful birth (e.g. termination) is
    // not a surrogate birth receipt.
    PregnancyBook ended;
    CHECK(ended.start(4,2,birthMinute-100)!=nullptr);
    CHECK(ended.terminate(4,birthMinute));
    CHECK(!observePostpartumRecovery(BirthBook{},rested,birthMinute).blocksConception());
    std::cout<<"A08 postpartum: m"<<birthMinute<<" gestational 4; receipt, byte round trip, "
        <<"one-day floor, current needs/illness, finite window, and no forced conception passed\n";
}
