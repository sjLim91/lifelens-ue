#include <iostream>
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
