#include <algorithm>
#include <cstdint>
#include <cstring>
#include <iostream>
#include "lifelens/UtilityAI.h"
#include "lifelens/Planner.h"

static std::uint64_t utilityCurveBits(double value){
    std::uint64_t bits=0;
    std::memcpy(&bits,&value,sizeof(bits));
    return bits;
}

// C01/A-1: UtilityAI scoring must use the repository's fixed binary64 pow
// (Emscripten 3.1.69 musl evaluation) instead of the platform std::pow.
// Native glibc and WASM musl pow differ by 1 ulp for a small fraction of
// inputs (measured 14,072/20,000,000 for pow(x, 4.0)), so goal scores could
// otherwise diverge between Native and the public Web build.
static bool checkUtilityCurveDeterministicPow(){
    // Known pow(x, 4.0) inputs where Native glibc std::pow and musl differ by
    // 1 ulp. Expected bits are the musl evaluation (deterministicPow).
    struct KnownCase{double need;std::uint64_t expectedBits;};
    const KnownCase known[]={
        {0.17665096950196707,0x3f4fe8b84764a36aULL},
        {0.30951140122876181,0x3f82cb74bfd16472ULL},
        {0.24723999864437488,0x3f6e9c3017c1bf9cULL},
        {0.19315020173639677,0x3f56cdaf0eb33078ULL},
    };
    for(const KnownCase& c:known){
        const double actual=lifelens::utilityCurve(c.need);
        if(utilityCurveBits(actual)!=c.expectedBits){
            std::cerr<<"utilityCurve("<<c.need<<") bits 0x"<<std::hex
                     <<utilityCurveBits(actual)<<" != deterministic pow 0x"
                     <<c.expectedBits<<std::dec<<"\n";
            return false;
        }
    }
    const double exponents[]={4.0,3.0,1.5};
    const double needs[]={0.0,0.17665096950196707,0.41688161614372277,0.70,1.0,1.25};
    for(double exponent:exponents){
        lifelens::UtilityAIRuleset rules=lifelens::DefaultSimulationRuleset.utilityAI;
        rules.needExponent=exponent;
        for(double need:needs){
            const double clamped=std::clamp(need,0.0,1.0);
            const double base=lifelens::terrain_detail::deterministicPow(clamped,exponent);
            const double urgent=clamped>=rules.urgentThreshold
                ? (clamped-rules.urgentThreshold)*rules.urgentSlope
                : 0.0;
            if(utilityCurveBits(lifelens::utilityCurve(need,rules))!=utilityCurveBits(base+urgent)){
                std::cerr<<"utilityCurve need="<<need<<" exponent="<<exponent
                         <<" does not match deterministicPow\n";
                return false;
            }
        }
    }
    // Deterministic sweep over [0, 1.25], including the clamp range. With the
    // old std::pow, glibc diverged on roughly 0.07% of inputs (~175 cases).
    std::uint64_t state=0x9E3779B97F4A7C15ULL;
    const int samples=250000;
    for(int i=0;i<samples;++i){
        state=state*6364136223846793005ULL+1442695040888963407ULL;
        const double need=static_cast<double>(state>>11)*(1.25/9007199254740992.0);
        const double exponent=exponents[i%3];
        lifelens::UtilityAIRuleset rules=lifelens::DefaultSimulationRuleset.utilityAI;
        rules.needExponent=exponent;
        const double clamped=std::clamp(need,0.0,1.0);
        const double base=lifelens::terrain_detail::deterministicPow(clamped,exponent);
        const double urgent=clamped>=rules.urgentThreshold
            ? (clamped-rules.urgentThreshold)*rules.urgentSlope
            : 0.0;
        if(utilityCurveBits(lifelens::utilityCurve(need,rules))!=utilityCurveBits(base+urgent)){
            std::cerr<<"utilityCurve sweep mismatch at sample "<<i
                     <<" need="<<need<<" exponent="<<exponent<<"\n";
            return false;
        }
    }
    return true;
}

static bool checkSleepUrgentWakeThreshold(){
    lifelens::Character character;

    // Merely entering the ordinary urgent band must not wake someone whose
    // fatigue is materially worse. This is the anti-thrash side of the
    // relative-dominance contract.
    character.needs={0.72,0.72,0.95,0.72,0.10};
    if(lifelens::sleepInterruptedByUrgentNeed(character)) return false;

    // Below the wake threshold never interrupts, even when fatigue is already
    // relatively low.
    character.needs={0.71,0.10,0.60,0.10,0.10};
    if(lifelens::sleepInterruptedByUrgentNeed(character)) return false;

    // At/above the wake threshold, the competing need interrupts only when it
    // also exceeds current fatigue by the shared dominance margin.
    character.needs={0.72,0.10,0.60,0.10,0.10};
    if(!lifelens::sleepInterruptedByUrgentNeed(character)) return false;

    character.needs={0.10,0.72,0.60,0.10,0.10};
    if(!lifelens::sleepInterruptedByUrgentNeed(character)) return false;

    character.needs={0.10,0.10,0.60,0.72,0.10};
    if(!lifelens::sleepInterruptedByUrgentNeed(character)) return false;

    // Exactly equal to fatigue + margin is intentionally stable; a genuine
    // dominance, not a tie, is required to tear down the sleep session.
    character.needs={0.72,0.10,0.67,0.10,0.10};
    if(lifelens::sleepInterruptedByUrgentNeed(character)) return false;
    character.needs.hunger=0.721;
    return lifelens::sleepInterruptedByUrgentNeed(character);
}

int main(){
    if(!checkUtilityCurveDeterministicPow()){
        std::cerr<<"utility curve must use deterministic binary64 pow\n"; return 12;
    }
    if(!checkSleepUrgentWakeThreshold()){
        std::cerr<<"sleep wake relative-dominance contract failed\n"; return 5;
    }
    lifelens::World w(42);
    lifelens::Character c; c.id=7; c.name="test"; c.needs={0.90,0.20,0.20,0.20,0.20};
    w.characters.push_back(c);
    w.objects.push_back({1,lifelens::ObjectKind::Fridge,{1,0},std::nullopt,{-0.1,0,0,0,0},5});
    w.objects.push_back({2,lifelens::ObjectKind::Sink,{0,1},std::nullopt,{0,-0.1,0,0,-0.1},5});
    w.objects.push_back({3,lifelens::ObjectKind::Bed,{2,0},std::nullopt,{0,0,-0.1,0,0},5});
    w.objects.push_back({4,lifelens::ObjectKind::Toilet,{0,2},std::nullopt,{0,0,0,-0.1,0},5});
    w.characters.front().civilization.inventory.add({
        lifelens::ItemKind::RawMaterial,
        lifelens::MaterialKind::PlantFood,
        1,0.5,1.0});
    if(lifelens::chooseGoal(w,w.characters.front())!=lifelens::Goal::Eat){
        std::cerr<<"expected Eat for hunger 0.9\n"; return 1;
    }
    if(!w.characters.front().civilization.inventory.remove(
        lifelens::ItemKind::RawMaterial,
        lifelens::MaterialKind::PlantFood,
        1)) return 4;
    for(auto& o:w.objects) o.reservedBy=999;
    if(lifelens::chooseGoal(w,w.characters.front())!=lifelens::Goal::Idle){
        std::cerr<<"expected Idle when every usable object is reserved\n"; return 2;
    }

    for(auto& o:w.objects) o.reservedBy.reset();
    lifelens::UtilityAIRuleset tuned=lifelens::DefaultSimulationRuleset.utilityAI;
    tuned.idleScore=10.0;
    tuned.secondChoiceProbability=0.0;
    if(lifelens::chooseGoal(w,w.characters.front(),tuned)!=lifelens::Goal::Idle){
        std::cerr<<"custom utility ruleset did not override goal scoring\n"; return 3;
    }

    // D-023: food availability alone must not script an immediate Eat.
    // With the same moderate Hunger and the same single carried provision,
    // resident disposition can make one person eat now while another preserves
    // the last unit. The emergency boundary still wins for survival.
    lifelens::UtilityAIRuleset autonomous=lifelens::DefaultSimulationRuleset.utilityAI;
    autonomous.secondChoiceProbability=0.0;

    lifelens::World foodChoiceWorld(424242);
    lifelens::Character eager;
    eager.id=31;
    eager.needs={0.45,0.05,0.05,0.05,0.05};
    eager.personality.impulsiveness=1.0;
    eager.personality.patience=0.0;
    eager.personality.conscientiousness=0.0;
    eager.personality.orderliness=0.0;
    eager.civilization.inventory.add({
        lifelens::ItemKind::RawMaterial,
        lifelens::MaterialKind::PlantFood,
        1,0.8,1.0});

    lifelens::Character saver=eager;
    saver.id=32;
    saver.personality.impulsiveness=0.0;
    saver.personality.patience=1.0;
    saver.personality.conscientiousness=1.0;
    saver.personality.orderliness=1.0;

    const double eagerEatScore=lifelens::scoreGoal(
        foodChoiceWorld,eager,lifelens::Goal::Eat,autonomous);
    const double saverEatScore=lifelens::scoreGoal(
        foodChoiceWorld,saver,lifelens::Goal::Eat,autonomous);
    if(!(eagerEatScore>autonomous.idleScore
         && saverEatScore<autonomous.idleScore)){
        std::cerr<<"moderate hunger must allow personality-driven eat timing\n";
        return 6;
    }
    if(lifelens::chooseGoal(foodChoiceWorld,eager,autonomous)
       !=lifelens::Goal::Eat){
        std::cerr<<"impulsive resident should choose Eat at moderate hunger\n";
        return 7;
    }
    if(lifelens::chooseGoal(foodChoiceWorld,saver,autonomous)
       !=lifelens::Goal::Idle){
        std::cerr<<"disciplined resident should be able to preserve last food\n";
        return 8;
    }

    lifelens::Character perishable=saver;
    perishable.id=33;
    perishable.civilization.inventory.agePlantFoodOneDay(0.70,0.01);
    if(perishable.civilization.inventory.averagePlantFoodFreshness()>=0.20){
        std::cerr<<"perishable-food setup did not create spoilage pressure\n";
        return 9;
    }
    if(lifelens::chooseGoal(foodChoiceWorld,perishable,autonomous)
       !=lifelens::Goal::Eat){
        std::cerr<<"near-spoilage food should weaken reserve discipline\n";
        return 10;
    }

    saver.needs.hunger=0.92;
    if(lifelens::chooseGoal(foodChoiceWorld,saver,autonomous)
       !=lifelens::Goal::Eat){
        std::cerr<<"critical hunger must override food-reserve discipline\n";
        return 11;
    }

    std::cout<<"test_utility PASS\n";
    return 0;
}
