#include <fstream>
#include <iostream>
#include <iterator>
#include <stdexcept>
#include "lifelens/Aging.h"
#include "lifelens/FamilyProgression.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;
using Bytes=std::vector<std::uint8_t>;

static void check(bool ok,const char* what){if(!ok)throw std::runtime_error(what);}
static Bytes bytes(const SimulationStateSnapshot& state){
    Bytes result;std::string error;
    if(!encodeSimulationSnapshot(state,result,&error))throw std::runtime_error(error);
    return result;
}
static SimulationStateSnapshot decode(const Bytes& input){
    SimulationStateSnapshot result;std::string error;
    if(!decodeSimulationSnapshot(input,result,&error))throw std::runtime_error(error);
    return result;
}
static bool eligible(const Character& mother,const Character& father,int now){
    Relationship a,b;
    a.trust=b.trust=a.affection=b.affection=a.commitment=b.commitment=1;
    PregnancyContext c;
    c.available=true;c.gestationalIntent=c.partnerIntent=c.lifeSituation=c.householdCondition=c.financialReadiness=1;
    return evaluatePregnancyAttempt(mother,father,autonomousReproductiveProfile(mother,now),
        autonomousReproductiveProfile(father,now),a,b,c).biologicallyEligible;
}
static bool needsSame(const Needs& a,const Needs& b){
    return a.hunger==b.hunger&&a.thirst==b.thirst&&a.sleep==b.sleep&&a.bladder==b.bladder&&a.hygiene==b.hygiene;
}
int main(int argc,char** argv) try {
    check(argc==3||argc==4,"usage: audit_a08_maturation <archived-AL2-start.bin> <0 baseline/1 candidate> [pre-transition.bin]");
    const std::string flag=argv[2];
    check(flag=="0"||flag=="1","invalid variant");
    const bool patched=flag=="1";
    std::ifstream archive(argv[1],std::ios::binary);check(static_cast<bool>(archive),"archive open failed");
    const Bytes historic{std::istreambuf_iterator<char>{archive},{}};
    auto start=decode(historic);
    const int day=std::max(1,start.world.minute/LifeMinutesPerDay+1);
    const int boundary=day*LifeMinutesPerDay+FamilyProgressionDecisionMinuteOfDay;
    start.world.minute=boundary-1;
    const auto f=std::find_if(start.world.characters.begin(),start.world.characters.end(),[](const auto& c){return c.alive&&c.sex==Sex::Female;});
    const auto m=std::find_if(start.world.characters.begin(),start.world.characters.end(),[](const auto& c){return c.alive&&c.sex==Sex::Male;});
    check(f!=start.world.characters.end()&&m!=start.world.characters.end(),"fixture requires alive sexes");
    const auto female=static_cast<std::size_t>(f-start.world.characters.begin());
    const auto male=static_cast<std::size_t>(m-start.world.characters.begin());
    for(const auto index:{female,male}){
        auto& actor=start.world.characters[index];
        actor.hasBirthMinute=true;actor.birthMinute=boundary-18*LifeMinutesPerYear;
        actor.lifeStage=LifeStage::Teen;
        applyLifeStageProfile(actor,actor.lifeStage);
        actor.lifeCondition=lifeConditionForAge(0,actor.genetics.healthPotential,0);
        advanceAging(actor,boundary-1);
        actor.lifeCondition.physicalHealth=.34;
        actor.health.injurySeverity=.32;
    }
    check(!eligible(*f,*m,boundary-1),"17-year-olds must be ineligible");
    const auto age17Bytes=bytes(start);auto direct=decode(age17Bytes);
    check(bytes(direct)==age17Bytes,"pre-transition save roundtrip differs");
    if(argc==4){
        std::ofstream out(argv[3],std::ios::binary);
        out.write(reinterpret_cast<const char*>(age17Bytes.data()),static_cast<std::streamsize>(age17Bytes.size()));
        check(static_cast<bool>(out),"write pre-transition save failed");
    }
    for(const auto index:{female,male}){
        auto& actor=direct.world.characters[index];const auto prior=actor;
        // Legitimate distinct nonzero values are never reinitialized also.
        auto low=prior;low.lifeCondition.reproductivePotential=.02;low.lifeCondition.workCapacity=.05;
        advanceAging(low,boundary);
        check(low.lifeCondition.reproductivePotential==.02&&low.lifeCondition.workCapacity==.05,"nonzero observed low capacity lost");
        const auto observed=advanceAging(actor,boundary);
        check(observed.ageYears==18&&actor.lifeStage==LifeStage::YoungAdult,"Teen does not become YoungAdult");
        check(actor.lifeCondition.reproductivePotential==(patched?1.:0.)&&actor.lifeCondition.workCapacity==(patched?.92:0.),
              "transition fertility/work violates configured expectation");
        check(actor.lifeCondition.physicalHealth==.34&&actor.health.injurySeverity==.32&&needsSame(actor.needs,prior.needs),
              "maturation changed injury, physical health or needs");
        check(actor.parentIds==prior.parentIds&&actor.childrenIds==prior.childrenIds&&direct.births.all().empty()==start.births.all().empty(),
              "maturation changed lineage");
        // A loss after crossing must survive even at the exact same timestamp.
        auto adultLoss=actor;adultLoss.lifeCondition.reproductivePotential=0;adultLoss.lifeCondition.workCapacity=0;
        const auto history=adultLoss.lifeHistory.size();
        advanceAging(adultLoss,boundary);
        check(adultLoss.lifeCondition.reproductivePotential==0&&adultLoss.lifeCondition.workCapacity==0
              &&adultLoss.lifeHistory.size()==history,"same-minute adult zero spuriously restored");
        auto olderStart=direct;
        olderStart.world.minute=boundary+4*LifeMinutesPerYear;
        olderStart.world.characters[index]=adultLoss;
        const auto adultLossBytes=bytes(olderStart);
        auto olderRestored=decode(adultLossBytes);
        check(bytes(olderRestored)==adultLossBytes,"adult-zero old save replay mismatch");
        auto& olderLoss=olderRestored.world.characters[index];
        advanceAging(olderLoss,boundary+4*LifeMinutesPerYear);
        check(olderLoss.lifeCondition.reproductivePotential==0&&olderLoss.lifeCondition.workCapacity==0,
              "older stored young adult zero spuriously restored");
        auto ambiguous=prior;
        advanceAging(ambiguous,boundary+12*LifeMinutesPerYear);
        check(ambiguous.lifeCondition.reproductivePotential==0&&ambiguous.lifeCondition.workCapacity==0,
              "ambiguous older stage mismatch was silently repaired");
    }
    check(eligible(direct.world.characters[female],direct.world.characters[male],boundary)==patched,
          "both-sex eligibility does not match actual maturity");
    auto once=bytes(direct);auto again=decode(once);
    check(bytes(again)==once,"mature save fails replay");
    // Same controlled age-17 snapshot also crosses through the actual native noon family/aging entry point.
    Simulation native(start.world.seed),replay(start.world.seed);
    std::string error;
    check(native.restoreSnapshot(start,&error),"native old input restore");
    check(replay.restoreSnapshot(decode(age17Bytes),&error),"native decoded input restore");
    native.step();replay.step();
    const auto live=native.captureSnapshot();
    check(live.world.minute==boundary,"native step did not reach authoritative noon");
    check(bytes(live)==bytes(replay.captureSnapshot()),"native byte replay differs");
    for(const auto i:{female,male}){
        const auto& actor=live.world.characters[i];
        check(actor.lifeStage==LifeStage::YoungAdult&&actor.lifeCondition.reproductivePotential==(patched?1.:0.)
              &&actor.lifeCondition.workCapacity==(patched?.92:0.),"native noon maturity differs from tested target");
        check(actor.parentIds==start.world.characters[i].parentIds&&actor.childrenIds==start.world.characters[i].childrenIds,
              "native maturity altered lineage");
    }
    std::cout<<"variant="<<flag<<" archived_bytes="<<historic.size()<<" snapshot_schema="<<start.version
        <<" native_two_residents=1 adult_transition=1 repro="<<live.world.characters[female].lifeCondition.reproductivePotential
        <<" work="<<live.world.characters[female].lifeCondition.workCapacity
        <<" eligible="<<patched<<" damage_preserved=1 needs_preserved=1 adult_loss_preserved=1 late_ambiguous_unmodified=1"
        <<" lineage_preserved=1 pre_and_post_save_replay=equal native_rng_replay=equal\n";
} catch(const std::exception& error){std::cerr<<error.what()<<'\n';return 1;}
