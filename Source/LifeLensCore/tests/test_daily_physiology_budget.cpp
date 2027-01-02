#include <cassert>
#include <cmath>
#include <iostream>
#include <string>
#include <vector>

#include "lifelens/PhysiologyBalance.h"
#include "lifelens/Planner.h"
#include "lifelens/PrimitiveSanitation.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationRuleset.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

namespace {

bool containsLog(const std::vector<std::string>& logs,const std::string& token)
{
    for(const auto& line:logs){
        if(line.find(token)!=std::string::npos) return true;
    }
    return false;
}

}

// Persisted physiology is the input to the P07 basal-metabolism/hunger
// derivation. Needs::decay multiplies hunger/thirst/bladder decay by the
// character's metabolism multiplier every Core minute, so a zero or negative
// persisted multiplier freezes or inverts hunger forever. Restore must reject
// such physiology state instead of accepting it into a live world.
static void checkPersistedPhysiologyBounds()
{
    Simulation base(4242117,0,CurrentWorldGenerationVersion);
    base.setupNewGame();
    const SimulationStateSnapshot valid=base.captureSnapshot();

    const auto encodeDecode=[&](const SimulationStateSnapshot& state){
        std::vector<std::uint8_t> bytes;
        std::string error;
        assert(encodeSimulationSnapshot(state,bytes,&error) && error.empty());
        SimulationStateSnapshot decoded;
        assert(decodeSimulationSnapshot(bytes,decoded,&error) && error.empty());
        return decoded;
    };
    const auto encoded=[](const Simulation& simulation){
        std::vector<std::uint8_t> bytes;
        std::string error;
        assert(encodeSimulationSnapshot(
            simulation.captureSnapshot(),bytes,&error) && error.empty());
        return bytes;
    };
    const auto rejectsRestore=[&](const SimulationStateSnapshot& bad){
        const SimulationStateSnapshot decoded=encodeDecode(bad);
        Simulation target(4242118,0,CurrentWorldGenerationVersion);
        target.setupNewGame();
        const auto before=encoded(target);
        std::string error;
        assert(!target.restoreSnapshot(decoded,&error));
        assert(!error.empty());
        // A rejected restore leaves the existing world byte-identical.
        assert(encoded(target)==before);
    };

    SimulationStateSnapshot negativeMetabolism=valid;
    negativeMetabolism.world.characters.front().metabolism=-1.0;
    rejectsRestore(negativeMetabolism);

    SimulationStateSnapshot zeroMetabolism=valid;
    zeroMetabolism.world.characters.front().metabolism=0.0;
    rejectsRestore(zeroMetabolism);

    SimulationStateSnapshot zeroBaseMetabolism=valid;
    zeroBaseMetabolism.world.characters.front().baseMetabolism=0.0;
    rejectsRestore(zeroBaseMetabolism);

    SimulationStateSnapshot negativeSleepTendency=valid;
    negativeSleepTendency.world.characters.front().sleepTendency=-0.5;
    rejectsRestore(negativeSleepTendency);

    SimulationStateSnapshot highHunger=valid;
    highHunger.world.characters.front().needs.hunger=1.5;
    rejectsRestore(highHunger);

    SimulationStateSnapshot negativeThirst=valid;
    negativeThirst.world.characters.front().needs.thirst=-0.25;
    rejectsRestore(negativeThirst);

    // Inclusive boundaries of the existing physiology ranges stay valid.
    SimulationStateSnapshot boundaries=valid;
    boundaries.world.characters.front().needs={0.0,1.0,0.0,1.0,0.0};
    boundaries.world.characters.front().baseMetabolism=0.82;
    boundaries.world.characters.front().metabolism=0.82;
    boundaries.world.characters.front().baseSleepTendency=0.0;
    boundaries.world.characters.front().sleepTendency=0.0;
    Simulation boundaryTarget(4242119,0,CurrentWorldGenerationVersion);
    std::string error;
    assert(boundaryTarget.restoreSnapshot(encodeDecode(boundaries),&error)
        && error.empty());

    // The untouched production snapshot still restores and derives hunger.
    Simulation live(4242120,0,CurrentWorldGenerationVersion);
    assert(live.restoreSnapshot(encodeDecode(valid),&error) && error.empty());
    const double hungerBefore=live.world().characters.front().needs.hunger;
    live.step();
    assert(live.world().characters.front().needs.hunger>hungerBefore);
    std::cout<<"persisted physiology bounds PASS\n";
}

int main()
{
    checkPersistedPhysiologyBounds();
    constexpr double MinutesPerDay=24.0*60.0;
    const NeedsRuleset& needs=DefaultSimulationRuleset.needs;
    const PhysiologyBalance& balance=DefaultPhysiologyBalance;

    const double mealsPerDay=
        needs.hungerPerMinute*MinutesPerDay
        /balance.primitiveEatHungerRelief;
    const double drinksPerDay=
        needs.thirstPerMinute*MinutesPerDay
        /balance.primitiveDrinkThirstRelief;
    const double toiletRelief=
        balance.primitiveToiletBladderReliefPerMinute
        *static_cast<double>(balance.primitiveToiletMinutes);
    const double toiletsPerDay=
        needs.bladderPerMinute*MinutesPerDay/toiletRelief;
    const double hygieneBurdenPerOutdoorToilet=
        balance.primitiveToiletHygieneBurdenPerMinute
            *static_cast<double>(balance.primitiveToiletMinutes)
        +balance.outdoorToiletCompletionHygieneBurden;
    const double primitiveWashRelief=
        balance.primitiveWashHygieneReliefPerMinute
        *static_cast<double>(balance.primitiveWashMinutes);
    const double washesPerDay=
        (
            needs.hygienePerMinute*MinutesPerDay
            +toiletsPerDay*hygieneBurdenPerOutdoorToilet
        )/primitiveWashRelief;
    const double waterUsesPerDay=drinksPerDay+washesPerDay;

    // Primitive founders should have enough day left for relationships,
    // learning and civilization instead of spending all waking time on Needs.
    assert(mealsPerDay>=3.0 && mealsPerDay<=4.5);
    assert(drinksPerDay>=3.5 && drinksPerDay<=5.0);
    assert(toiletsPerDay>=3.5 && toiletsPerDay<=5.0);
    assert(washesPerDay>=1.5 && washesPerDay<=2.5);
    assert(waterUsesPerDay<=7.0);

    // An average adult can maintain neutral-weather fatigue with roughly one
    // long primitive night's sleep. High sleep tendency remains a real reason
    // to value bedding rather than making ground sleep universally sufficient.
    const double outdoorHoursPerDay=
        needs.sleepPerMinute*MinutesPerDay
        /balance.outdoorSleepRecoveryPerMinute/60.0;
    const double highTendencySleepingPlaceHours=
        needs.sleepPerMinute*1.20*MinutesPerDay
        /balance.sleepingPlaceRecoveryBasePerMinute/60.0;
    assert(outdoorHoursPerDay>=8.0 && outdoorHoursPerDay<=9.0);
    assert(highTendencySleepingPlaceHours<=8.5);

    // Severe fatigue must be able to reach the rested target inside the
    // configured 10-hour primitive sleep cap under neutral conditions.
    const double netOutdoorRecovery=
        balance.outdoorSleepRecoveryPerMinute-needs.sleepPerMinute;
    assert(netOutdoorRecovery>0.0);
    const double severeRecoveryMinutes=
        (1.0-RestedSleepNeedTarget)/netOutdoorRecovery;
    assert(severeRecoveryMinutes<=MaximumSleepSessionMinutes);

    // Forecast and elapsed Core minutes must account for the same current
    // fatigue pressure. Freeze the gross recovery and illness/injury states
    // so routes, changing weather and emergency waking are not confounders.
    Character healthySleeper;
    healthySleeper.lifeStage=LifeStage::Adult;
    healthySleeper.sleepTendency=1.0;
    healthySleeper.needs.sleep=0.58;
    Character injuredSleeper=healthySleeper;
    injuredSleeper.health.injurySeverity=0.62;
    const double stableGross=balance.shelterSleepRecoveryBasePerMinute;
    const auto simulateFatigue=[&](Character subject,int minutes) {
        for(int minute=0;minute<minutes;++minute){
            subject.needs.decay(needs,subject.metabolism,subject.sleepTendency);
            subject.needs.apply(healthNeedsPressurePerMinute(subject.health));
            subject.needs.apply({0.0,0.0,-stableGross,0.0,0.0});
        }
        return subject.needs.sleep;
    };
    const int healthyMinutes=sleepDurationMinutesForNeed(healthySleeper,stableGross);
    const int injuredMinutes=sleepDurationMinutesForNeed(injuredSleeper,stableGross);
    assert(healthyMinutes==210);
    assert(injuredMinutes>healthyMinutes);
    assert(simulateFatigue(healthySleeper,healthyMinutes)<=RestedSleepNeedTarget+1e-12);
    assert(simulateFatigue(injuredSleeper,injuredMinutes)<=RestedSleepNeedTarget+1e-12);
    assert(simulateFatigue(injuredSleeper,injuredMinutes-1)>RestedSleepNeedTarget);
    assert(sleepDurationWithoutConcurrentHealthPressure(
        injuredSleeper,stableGross,needs)==healthyMinutes);
    for(const LifeStage preservedStage:{LifeStage::Baby,LifeStage::Toddler,
                                      LifeStage::Child,LifeStage::Teen}){
        Character preserved=injuredSleeper;
        preserved.lifeStage=preservedStage;
        assert(sleepDurationMinutesForNeed(preserved,stableGross)==healthyMinutes);
    }
    const double currentAccrual=needs.sleepPerMinute
        +healthNeedsPressurePerMinute(injuredSleeper.health).sleep;
    assert(sleepDurationMinutesForNeed(injuredSleeper,currentAccrual)
        ==MaximumSleepSessionMinutes);
    assert(sleepDurationMinutesForNeed(injuredSleeper,currentAccrual*0.5)
        ==MaximumSleepSessionMinutes);
    injuredSleeper.needs.sleep=RestedSleepNeedTarget;
    assert(sleepDurationMinutesForNeed(injuredSleeper,stableGross)
        ==MinimumSleepSessionMinutes);

    assert(balance.shelterSleepRecoveryBasePerMinute
        >=balance.outdoorSleepRecoveryPerMinute);
    assert(balance.shelterSleepRecoveryBasePerMinute
        >=balance.sleepingPlaceRecoveryBasePerMinute);
    assert(balance.smartObjectSleepRecoveryPerMinute
        >=balance.sleepingPlaceRecoveryBasePerMinute);

    const double smartWashRelief=
        -facilityUseEffectPerTick(Goal::Wash).hygiene
        *static_cast<double>(facilityUseDurationTicks(Goal::Wash));
    assert(smartWashRelief>primitiveWashRelief);

    // The production NEW GAME path must prove that actual sleep infrastructure
    // plus weather protection can reach the rested target inside the 10-hour
    // cap. Exposed outdoor sleep intentionally remains weather-sensitive; the
    // neutral outdoor budget is enforced by the arithmetic contract above.
    SimulationRuleset sleepRules=DefaultSimulationRuleset;
    sleepRules.needs.hungerPerMinute=0.0;
    sleepRules.needs.thirstPerMinute=0.0;
    sleepRules.needs.bladderPerMinute=0.0;
    sleepRules.needs.hygienePerMinute=0.0;

    Simulation sleepSimulation(
        4242001,0,CurrentWorldGenerationVersion,sleepRules);
    sleepSimulation.setupNewGame();
    sleepSimulation.world().characters.resize(1);
    Character& sleeper=sleepSimulation.world().characters.front();
    sleeper.needs={0.05,0.05,1.0,0.05,0.05};

    GridPos sleepPosition{};
    assert(sleepSimulation.runtimePosition(sleeper.id,sleepPosition));
    ConstructedFacility shelter;
    shelter.id=99002;
    shelter.kind=FacilityKind::Shelter;
    shelter.state=FacilityState::Operational;
    shelter.pos=sleepPosition;
    shelter.initiatedBy=sleeper.id;
    shelter.lastWorkedBy=sleeper.id;
    shelter.startedMinute=sleepSimulation.world().minute;
    shelter.completedMinute=sleepSimulation.world().minute;
    shelter.constructionWork=1.0;
    shelter.requiredWork=1.0;
    shelter.durability=1.0;
    shelter.active=true;
    sleepSimulation.world().facilities.push_back(shelter);

    const std::string sleepCompletion=
        sleeper.name+" completed Sleep via emergency fallback";

    for(int minute=0;
        minute<=MaximumSleepSessionMinutes+30
        && !containsLog(sleepSimulation.logs(),sleepCompletion);
        ++minute){
        sleepSimulation.step();
    }
    assert(containsLog(sleepSimulation.logs(),sleepCompletion));
    assert(sleeper.needs.sleep<=RestedSleepNeedTarget+0.01);

    // Headless execution must honor an actual DugPit instead of moving to the
    // site and then applying the dirtier emergency-outdoor result anyway.
    SimulationRuleset isolatedRules=DefaultSimulationRuleset;
    isolatedRules.needs.hungerPerMinute=0.0;
    isolatedRules.needs.thirstPerMinute=0.0;
    isolatedRules.needs.sleepPerMinute=0.0;
    isolatedRules.needs.bladderPerMinute=0.0;
    isolatedRules.needs.hygienePerMinute=0.0;

    Simulation simulation(
        981001,0,CurrentWorldGenerationVersion,isolatedRules);
    simulation.setupNewGame();
    simulation.world().characters.resize(1);

    Character& actor=simulation.world().characters.front();
    const CharacterId actorId=actor.id;
    actor.needs={0.01,0.01,0.01,0.95,0.20};

    GridPos actorPosition{};
    assert(simulation.runtimePosition(actorId,actorPosition));

    PrimitiveSanitationSite pit;
    pit.id=99001;
    pit.kind=PrimitiveSanitationSiteKind::DugPit;
    pit.pos=actorPosition;
    pit.establishedBy=actorId;
    pit.establishedMinute=simulation.world().minute;
    pit.active=true;
    pit.improvementWork=DugSanitationPitWorkRequired;
    pit.improvedBy=actorId;
    pit.improvedMinute=simulation.world().minute;
    assert(validPrimitiveSanitationSite(pit));
    simulation.world().primitiveSanitationSites.push_back(pit);

    const double hygieneBefore=actor.needs.hygiene;
    for(int minute=0;minute<20
        && !containsLog(
            simulation.logs(),
            actor.name+" completed UseToilet via sanitation site");
        ++minute){
        simulation.step();
    }

    assert(containsLog(
        simulation.logs(),
        actor.name+" completed UseToilet via sanitation site"));
    const PrimitiveSanitationSite* used=findPrimitiveSanitationSite(
        simulation.world().primitiveSanitationSites,pit.id);
    assert(used!=nullptr);
    assert(used->useCount==1);
    assert(actor.needs.bladder<0.80);

    const double expectedPitBurden=
        primitiveSanitationUseEffectPerTick(
            PrimitiveSanitationSiteKind::DugPit).hygiene
            *primitiveSanitationUseDurationTicks(
                PrimitiveSanitationSiteKind::DugPit)
        +primitiveSanitationHygieneBurden(
            PrimitiveSanitationSiteKind::DugPit);
    assert(expectedPitBurden<hygieneBurdenPerOutdoorToilet);
    assert(actor.needs.hygiene<hygieneBefore+0.03);

    std::cout
        <<"daily physiology budget PASS"
        <<" meals/day="<<mealsPerDay
        <<" drinks/day="<<drinksPerDay
        <<" toilets/day="<<toiletsPerDay
        <<" washes/day="<<washesPerDay
        <<" outdoor-sleep-hours/day="<<outdoorHoursPerDay
        <<"\n";
    return 0;
}

