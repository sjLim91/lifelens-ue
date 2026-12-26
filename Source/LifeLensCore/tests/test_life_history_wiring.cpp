#include <iostream>
#include <random>
#include <vector>
#include "lifelens/LifeHistoryWiring.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
using namespace lifelens;

static int fail(const char* m){ std::cerr << m << '\n'; return 1; }

// Both the native noon death path and the tracked helper must distinguish
// losing a loved partner from the transition to actual spouse widowhood.
static int checkPartnerLossHistory()
{
    Simulation origin(40404);origin.setupNewGame();
    const auto base=origin.captureSnapshot();
    for(const auto stage:{RomanceStage::Dating,RomanceStage::Engaged,
                          RomanceStage::Married,RomanceStage::Separated}){
        auto s=base;s.world.minute=719;
        auto& deceased=s.world.characters.at(0);auto& survivor=s.world.characters.at(1);
        const CharacterId a=deceased.id,b=survivor.id;
        deceased.lifeStage=LifeStage::Elderly;deceased.hasBirthMinute=true;
        deceased.birthMinute=720-110*LifeMinutesPerYear; // existing deterministic age boundary
        survivor.hasBirthMinute=true;survivor.birthMinute=720-27*LifeMinutesPerYear;
        if(!s.romances.startDating(a,b,a,400))return fail("dating control");
        if(stage!=RomanceStage::Dating&&!s.romances.engage(a,b,450))return fail("engaged control");
        const bool married=stage==RomanceStage::Married||stage==RomanceStage::Separated;
        if(married&&!s.romances.marry(a,b,500))return fail("married control");
        if(stage==RomanceStage::Separated&&!s.romances.separate(a,b,600))return fail("separated control");
        const auto correct=[&](const Character& person,const RomanceBook& book){
            const auto* latest=book.findLatest(a,b);
            const auto* loss=latestLifeEvent(person.lifeHistory,LifeEventType::Bereavement);
            const auto* widow=latestLifeEvent(person.lifeHistory,LifeEventType::PartnerWidowed);
            return latest&&latest->stage==(married?RomanceStage::Widowed:RomanceStage::FormerPartners)
                &&latest->endedMinute==720&&loss&&loss->minute==720
                &&loss->relatedCharacters==std::vector<CharacterId>{a}
                &&countLifeEvents(person.lifeHistory,LifeEventType::PartnerWidowed)==(married?1u:0u)
                &&(!widow||(widow->minute==720&&widow->relatedCharacters==std::vector<CharacterId>{a}));
        };
        std::vector<std::uint8_t> before;
        SimulationStateSnapshot decoded;
        if(!encodeSimulationSnapshot(s,before)||!decodeSimulationSnapshot(before,decoded))return fail("source codec");
        Simulation native(1),replay(1);
        if(!native.restoreSnapshot(s)||!replay.restoreSnapshot(decoded))return fail("native source restore");
        native.step();replay.step();
        const auto after=native.captureSnapshot();
        const bool nativeCorrect=!after.world.characters[0].alive&&after.world.characters[0].deathMinute==720
            &&correct(after.world.characters[1],after.romances);
        std::vector<std::uint8_t> forward,resumed;
        if(!encodeSimulationSnapshot(after,forward)||!encodeSimulationSnapshot(replay.captureSnapshot(),resumed)
           ||forward!=resumed)return fail("post-death deterministic save");
        std::vector<Character*> residents{&deceased,&survivor};
        if(!applyDeathTracked(deceased,720,DeathCause::AgeRelated,residents,s.relationships,s.romances).died)
            return fail("tracked death");
        if(!nativeCorrect||!correct(survivor,s.romances))return fail("widowhood is restricted to loss of a spouse");
    }
    return 0;
}

int main(){
    if(checkPartnerLossHistory())return 1;
    Character a,b;
    a.id=1; a.name="A"; a.lifeStage=LifeStage::Adult;
    b.id=2; b.name="B"; b.lifeStage=LifeStage::Adult;

    Relationship ab; ab.from=1; ab.to=2;
    Relationship ba; ba.from=2; ba.to=1;
    RomanceContext rc;
    RomanceBook romances;

    auto dating=applyDatingProposalTracked(a,b,ab,ba,rc,rc,romances,100,0.0,0.0);
    if(dating.result!=DatingProposalResult::Accepted) return fail("dating");
    if(!hasLifeEvent(a.lifeHistory,LifeEventType::DatingStarted) || !hasLifeEvent(b.lifeHistory,LifeEventType::DatingStarted)) return fail("dating history");

    MarriageContext mc; mc.mergeHouseholdsOnMarriage=false;
    auto engagement=applyEngagementProposalTracked(a,b,ab,ba,mc,mc,romances,200,0.0,0.0);
    if(engagement.result!=EngagementProposalResult::Accepted) return fail("engagement");
    if(!hasLifeEvent(a.lifeHistory,LifeEventType::Engaged)) return fail("engagement history");

    HouseholdBook households;
    auto marriage=applyMarriageDecisionTracked(a,b,ab,ba,mc,mc,romances,households,300,0,0,0.0,0.0,0.0);
    if(marriage.result!=MarriageDecisionResult::Married) return fail("marriage");
    if(!hasLifeEvent(a.lifeHistory,LifeEventType::Married) || !hasLifeEvent(b.lifeHistory,LifeEventType::Married)) return fail("marriage history");

    ReproductiveProfile ga; ga.canGestate=true; ga.health=1.0; ga.fertility=1.0; ga.ageYears=25;
    ReproductiveProfile gb; gb.canContributeGenetics=true; gb.health=1.0; gb.fertility=1.0; gb.ageYears=25;
    PregnancyContext pc; pc.gestationalIntent=1.0; pc.partnerIntent=1.0; pc.lifeSituation=1.0; pc.householdCondition=1.0; pc.financialReadiness=1.0;
    PregnancyBook pregnancies;
    auto conception=applyPregnancyAttemptTracked(a,b,ga,gb,ab,ba,pc,pregnancies,400,0.0,0.0);
    if(conception.result!=PregnancyAttemptResult::Conceived) return fail("pregnancy");
    if(!hasLifeEvent(a.lifeHistory,LifeEventType::PregnancyStarted)) return fail("pregnancy history");

    const PregnancyState* p=pregnancies.activeFor(a.id);
    if(p==nullptr) return fail("pregnancy state");
    BirthBook births;
    std::mt19937_64 rng(42);
    auto birth=performBirthTracked(a,b,3,"Child",pregnancies,households,births,rng,p->dueMinute);
    if(birth.result!=BirthResult::Success) return fail("birth");
    if(!hasLifeEvent(a.lifeHistory,LifeEventType::ChildBorn) || !hasLifeEvent(b.lifeHistory,LifeEventType::ChildBorn)) return fail("parent birth history");
    if(!hasLifeEvent(birth.child.lifeHistory,LifeEventType::Birth)) return fail("child birth history");

    RelationshipBook relationshipBook;
    auto& bToA=relationshipBook.getOrCreate(b.id,a.id);
    bToA.affection=bToA.trust=bToA.respect=bToA.comfort=bToA.familiarity=1.0;
    std::vector<Character*> residents={&a,&b};
    auto death=applyDeathTracked(a,1000,DeathCause::AgeRelated,residents,relationshipBook,romances);
    if(!death.died) return fail("death");
    if(!hasLifeEvent(a.lifeHistory,LifeEventType::Death)) return fail("death history");
    if(!hasLifeEvent(b.lifeHistory,LifeEventType::Bereavement)) return fail("bereavement history");
    if(!hasLifeEvent(b.lifeHistory,LifeEventType::PartnerWidowed)) return fail("widow history");

    if(countLifeEvents(a.lifeHistory,LifeEventType::ChildBorn)!=1) return fail("child born count");
    return 0;
}
