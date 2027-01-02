#include <iostream>
#include <vector>

#include "lifelens/GenerationContinuity.h"

using namespace lifelens;

#define CHECK(expr) do { \
    if(!(expr)) { \
        std::cerr << "CHECK failed: " #expr << " at line " << __LINE__ << '\n'; \
        return 1; \
    } \
} while(false)

static Character makeResident(CharacterId id,LifeStage stage,double reproductive=1.0)
{
    Character c;
    c.id=id;
    c.name="Resident";
    c.lifeStage=stage;
    c.lifeCondition.reproductivePotential=reproductive;
    c.alive=true;
    return c;
}

int main()
{
    GenealogyBook genealogy;
    PregnancyBook pregnancies;

    // Formal New Game starts as a viable founding cohort rather than pretending
    // that an uncreated second generation already exists.
    Character a=makeResident(1,LifeStage::Adult);
    Character b=makeResident(2,LifeStage::Adult);
    Character c=makeResident(3,LifeStage::Adult);
    Character d=makeResident(4,LifeStage::Adult);
    std::vector<Character*> founders={&a,&b,&c,&d};
    auto founding=assessGenerationContinuity(founders,genealogy,pregnancies);
    CHECK(founding.status==ContinuityStatus::Founding);
    CHECK(founding.population.living==4);
    CHECK(founding.reproductiveAdults==4);
    CHECK(founding.maxGenerationDepth==0);
    CHECK(founding.nextGenerationAbsent);
    CHECK(!founding.atRisk());

    // A child creates a real next generation and moves the society into transition.
    Character child=makeResident(10,LifeStage::Child,0.0);
    CHECK(genealogy.registerBirth(child.id,a.id,b.id));
    std::vector<Character*> withChild={&a,&b,&c,&d,&child};
    auto transitioning=assessGenerationContinuity(withChild,genealogy,pregnancies);
    CHECK(transitioning.status==ContinuityStatus::Transitioning);
    CHECK(transitioning.population.livingMinors==1);
    CHECK(transitioning.livingWithParents==1);
    CHECK(transitioning.maxGenerationDepth==1);
    CHECK(!transitioning.nextGenerationAbsent);
    CHECK(transitioning.continuityScore>founding.continuityScore);

    // A grandchild proves that the society has crossed into a persistent
    // multi-generation lineage.
    child.lifeStage=LifeStage::YoungAdult;
    child.lifeCondition.reproductivePotential=1.0;
    Character partner=makeResident(11,LifeStage::YoungAdult);
    Character grandchild=makeResident(20,LifeStage::Baby,0.0);
    CHECK(genealogy.registerBirth(grandchild.id,child.id,partner.id));
    std::vector<Character*> multi={&a,&b,&c,&d,&child,&partner,&grandchild};
    auto stable=assessGenerationContinuity(multi,genealogy,pregnancies);
    CHECK(stable.status==ContinuityStatus::Stable);
    CHECK(stable.maxGenerationDepth==2);
    CHECK(stable.population.livingAdults>=2);
    CHECK(stable.continuityScore>transitioning.continuityScore);

    // Living people can still be at risk if no viable reproductive base or
    // younger cohort remains.
    Character elderA=makeResident(30,LifeStage::Elderly,0.0);
    Character elderB=makeResident(31,LifeStage::Elderly,0.0);
    GenealogyBook isolatedGenealogy;
    PregnancyBook noPregnancies;
    std::vector<Character*> agingOut={&elderA,&elderB};
    auto risk=assessGenerationContinuity(agingOut,isolatedGenealogy,noPregnancies);
    CHECK(risk.status==ContinuityStatus::AtRisk);
    CHECK(risk.reproductiveBaseLow);
    CHECK(risk.nextGenerationAbsent);
    CHECK(risk.atRisk());

    // An active pregnancy is a future-cohort signal, even before birth.
    Character parentA=makeResident(40,LifeStage::Adult,1.0);
    Character parentB=makeResident(41,LifeStage::Adult,1.0);
    PregnancyBook expecting;
    CHECK(expecting.start(parentA.id,parentB.id,100)!=nullptr);
    std::vector<Character*> expectingResidents={&parentA,&parentB};
    auto expectingReport=assessGenerationContinuity(expectingResidents,isolatedGenealogy,expecting);
    CHECK(expectingReport.status==ContinuityStatus::Transitioning);
    CHECK(expectingReport.activePregnancies==1);
    CHECK(!expectingReport.nextGenerationAbsent);

    // No living residents is an explicit terminal continuity state.
    elderA.alive=false;
    elderB.alive=false;
    auto extinct=assessGenerationContinuity(agingOut,isolatedGenealogy,noPregnancies);
    CHECK(extinct.status==ContinuityStatus::Extinct);
    CHECK(extinct.population.living==0);
    CHECK(extinct.continuityScore==0.0);
    CHECK(extinct.atRisk());

    // C2 long-run reliability: continuity must retain exact lineage depth well
    // beyond the old 16-generation reporting cap.
    GenealogyBook deepGenealogy;
    constexpr int DeepGenerations=64;
    CharacterId lineageParent=1000;
    for(int generation=1;generation<=DeepGenerations;++generation){
        const CharacterId child=1000+static_cast<CharacterId>(generation);
        const CharacterId sideParent=5000+static_cast<CharacterId>(generation);
        CHECK(deepGenealogy.registerBirth(
            child,lineageParent,sideParent));
        lineageParent=child;
    }
    Character deepDescendant=
        makeResident(lineageParent,LifeStage::Adult,1.0);
    std::vector<Character*> deepResidents={&deepDescendant};
    const auto deepReport=assessGenerationContinuity(
        deepResidents,deepGenealogy,noPregnancies);
    CHECK(deepReport.maxGenerationDepth==DeepGenerations);
    CHECK(!deepReport.lineageCycleDetected);

    // Malformed imported genealogy must never hang long-run analysis.
    GenealogyBook cyclic;
    CHECK(cyclic.registerBirth(2,1,101));
    CHECK(cyclic.registerBirth(1,2,102));
    const GenerationDepthIndex cyclicIndex=
        buildGenerationDepthIndex(cyclic);
    CHECK(cyclicIndex.cycleDetected);
    Character cyclicResident=makeResident(2,LifeStage::Adult,1.0);
    std::vector<Character*> cyclicResidents={&cyclicResident};
    const auto cyclicReport=assessGenerationContinuity(
        cyclicResidents,cyclic,noPregnancies);
    CHECK(cyclicReport.lineageCycleDetected);

    // Next-generation evidence must come from living people. Recording dead
    // parents of an aging, non-reproductive cohort must not erase AtRisk.
    Character orphanA=makeResident(70,LifeStage::Elderly,0.0);
    Character orphanB=makeResident(71,LifeStage::Elderly,0.0);
    std::vector<Character*> orphans={&orphanA,&orphanB};
    GenealogyBook deadParents;
    CHECK(deadParents.registerBirth(orphanA.id,60,61));
    CHECK(deadParents.registerBirth(orphanB.id,60,61));
    const auto orphanReport=assessGenerationContinuity(orphans,deadParents,noPregnancies);
    CHECK(orphanReport.livingWithParents==0);
    CHECK(orphanReport.nextGenerationAbsent);
    CHECK(orphanReport.reproductiveBaseLow);
    CHECK(orphanReport.status==ContinuityStatus::AtRisk);
    CHECK(orphanReport.atRisk());
    const auto unrecordedOrphans=assessGenerationContinuity(
        orphans,GenealogyBook{},noPregnancies);
    CHECK(orphanReport.status==unrecordedOrphans.status);
    // Only the recorded lineage depth remains in the score; dead parents
    // must not add a next-generation credit.
    const double lineageOnlyScore=0.30*1.0+0.25*0.0+0.30*0.0+0.15*0.5;
    CHECK(orphanReport.continuityScore==lineageOnlyScore);

    // A living child with a living parent still counts as a next generation.
    Character parentA2=makeResident(72,LifeStage::Adult,1.0);
    Character parentB2=makeResident(76,LifeStage::Adult,1.0);
    Character minor=makeResident(73,LifeStage::Child,0.0);
    CHECK(deadParents.registerBirth(minor.id,parentA2.id,77));
    std::vector<Character*> livingLine={&parentA2,&parentB2,&minor};
    const auto livingLineReport=assessGenerationContinuity(
        livingLine,deadParents,noPregnancies);
    CHECK(livingLineReport.livingWithParents==1);
    CHECK(!livingLineReport.nextGenerationAbsent);
    CHECK(livingLineReport.status==ContinuityStatus::Transitioning);

    // A second-generation adult cohort with only dead parents has already
    // crossed the founding generation, but no next generation has arrived.
    Character secondGenA=makeResident(74,LifeStage::Adult,1.0);
    Character secondGenB=makeResident(75,LifeStage::Adult,1.0);
    std::vector<Character*> secondGeneration={&secondGenA,&secondGenB};
    GenealogyBook secondGenerationLineage;
    CHECK(secondGenerationLineage.registerBirth(secondGenA.id,80,81));
    CHECK(secondGenerationLineage.registerBirth(secondGenB.id,80,81));
    const auto secondGenerationReport=assessGenerationContinuity(
        secondGeneration,secondGenerationLineage,noPregnancies);
    CHECK(secondGenerationReport.livingWithParents==0);
    CHECK(secondGenerationReport.nextGenerationAbsent);
    CHECK(secondGenerationReport.status==ContinuityStatus::Transitioning);
    CHECK(!secondGenerationReport.atRisk());

    return 0;
}
