#include <iostream>

#include "lifelens/Aging.h"
#include "lifelens/Pregnancy.h"

using namespace lifelens;

#define CHECK(expr) do { \
    if(!(expr)) { \
        std::cerr << "CHECK failed: " #expr << " at line " << __LINE__ << '\n'; \
        return 1; \
    } \
} while(false)

static Character makeCharacter(CharacterId id,int ageYears,int childCount=0)
{
    Character c;
    c.id=id;
    c.name="Resident";
    c.hasBirthMinute=true;
    c.birthMinute=0;
    c.lifeStage=lifeStageForAgeYears(ageYears);
    c.genetics.healthPotential=0.70;
    for(int i=0;i<childCount;++i) c.childrenIds.push_back(1000+i);
    return c;
}

static Relationship strongBond(CharacterId from,CharacterId to)
{
    Relationship r;
    r.from=from;
    r.to=to;
    r.affection=0.90;
    r.trust=0.90;
    r.commitment=0.90;
    r.comfort=0.85;
    return r;
}

static PregnancyContext readyContext()
{
    PregnancyContext c;
    c.gestationalIntent=0.95;
    c.partnerIntent=0.95;
    c.lifeSituation=0.90;
    c.householdCondition=0.90;
    c.financialReadiness=0.85;
    c.externalStress=0.02;
    return c;
}

int main()
{
    const LifeCondition young=lifeConditionForAge(25,0.70,0);
    const LifeCondition middle=lifeConditionForAge(55,0.70,0);
    const LifeCondition elderly=lifeConditionForAge(80,0.70,0);

    CHECK(young.energyCapacity>middle.energyCapacity);
    CHECK(middle.energyCapacity>elderly.energyCapacity);
    CHECK(young.movementCapacity>elderly.movementCapacity);
    CHECK(young.reproductivePotential>middle.reproductivePotential);
    CHECK(elderly.reproductivePotential==0.0);
    CHECK(elderly.appearanceAgeFactor>middle.appearanceAgeFactor);
    CHECK(elderly.familyRoleSalience>young.familyRoleSalience);

    const LifeCondition noChildren=lifeConditionForAge(55,0.70,0);
    const LifeCondition withChildren=lifeConditionForAge(55,0.70,3);
    CHECK(withChildren.lifeGoalFamilyFocus>noChildren.lifeGoalFamilyFocus);
    CHECK(withChildren.familyRoleSalience>noChildren.familyRoleSalience);

    Character resident=makeCharacter(1,25,2);
    resident.lifeCondition.physicalHealth=0.62; // prior illness/injury should not be healed by aging.
    const int age55Minute=55*LifeMinutesPerYear;
    AgingSnapshot aged=advanceAging(resident,age55Minute);
    CHECK(aged.ageYears==55);
    CHECK(resident.lifeStage==LifeStage::MiddleAge);
    CHECK(resident.lifeCondition.physicalHealth<=0.62);
    CHECK(resident.lifeCondition.energyCapacity<1.0);
    CHECK(resident.lifeCondition.reproductivePotential<1.0);
    CHECK(resident.lifeCondition.appearanceAgeFactor>0.0);
    CHECK(resident.lifeCondition.familyRoleSalience>=withChildren.familyRoleSalience-0.05);

    const double healthAt55=resident.lifeCondition.physicalHealth;
    const int age80Minute=80*LifeMinutesPerYear;
    advanceAging(resident,age80Minute);
    CHECK(resident.lifeStage==LifeStage::Elderly);
    CHECK(resident.lifeCondition.physicalHealth<=healthAt55);
    CHECK(resident.lifeCondition.reproductivePotential==0.0);
    CHECK(resident.lifeCondition.workCapacity<0.30);

    // The age-gated zero capacities are not lifelong impairments. Maturity
    // does not heal unrelated health or repair a later adult zero.
    for(const Sex sex:{Sex::Female,Sex::Male}){
        Character teenager=makeCharacter(5,17);
        teenager.sex=sex;
        teenager.lifeCondition=lifeConditionForAge(17,0.70,0);
        teenager.lifeCondition.physicalHealth=0.34;
        const int adultMinute=18*LifeMinutesPerYear;
        advanceAging(teenager,adultMinute-1);
        CHECK(teenager.lifeCondition.reproductivePotential==0.0);
        CHECK(teenager.lifeCondition.workCapacity==0.0);
        advanceAging(teenager,adultMinute);
        CHECK(teenager.lifeStage==LifeStage::YoungAdult);
        CHECK(teenager.lifeCondition.reproductivePotential==1.0);
        CHECK(teenager.lifeCondition.workCapacity==0.92);
        CHECK(teenager.lifeCondition.physicalHealth==0.34);
        teenager.lifeCondition.reproductivePotential=0.0;
        advanceAging(teenager,adultMinute);
        CHECK(teenager.lifeCondition.reproductivePotential==0.0);
    }

    // Missing birth information is not evidence that a known adult is an infant.
    // Keep recorded impairment and zero values; keep existing age/status gates.
    const auto sameCondition=[](const LifeCondition& a,const LifeCondition& b){
        return a.physicalHealth==b.physicalHealth &&a.energyCapacity==b.energyCapacity
            &&a.movementCapacity==b.movementCapacity &&a.reproductivePotential==b.reproductivePotential
            &&a.workCapacity==b.workCapacity &&a.appearanceAgeFactor==b.appearanceAgeFactor
            &&a.lifeGoalFamilyFocus==b.lifeGoalFamilyFocus &&a.familyRoleSalience==b.familyRoleSalience;
    };
    for(const int age:{18,25,55}){
        for(const int observedCondition:{0,1,2}){
            Character unknown=makeCharacter(30,age);
            unknown.hasBirthMinute=false;
            auto& condition=unknown.lifeCondition;
            condition=lifeConditionForAge(age,unknown.genetics.healthPotential);
            if(observedCondition!=0){
                condition.physicalHealth=.34;
                condition.workCapacity=observedCondition==2?0.:.42;
                condition.reproductivePotential=observedCondition==2?0.:.23;
            }
            const auto before=condition;
            const auto stage=unknown.lifeStage;
            const auto history=unknown.lifeHistory.size();
            const auto observed=observeAging(unknown,1234);
            CHECK(observed.stage==stage && sameCondition(observed.target,before));
            advanceAging(unknown,1234);
            advanceAging(unknown,1234+LifeMinutesPerDay);
            CHECK(!unknown.hasBirthMinute && unknown.lifeStage==stage);
            CHECK(unknown.lifeHistory.size()==history && sameCondition(unknown.lifeCondition,before));
        }
    }
    // Known ages, and unrelated unknown child/elder stages, retain the existing age/stage limits.
    for(const auto stage:{LifeStage::Baby,LifeStage::Toddler,LifeStage::Child,LifeStage::Teen,LifeStage::Elderly}){
        Character unknown=makeCharacter(31,25);
        unknown.hasBirthMinute=false;
        unknown.lifeStage=stage;
        const auto expected=lifeConditionForAge(0,unknown.genetics.healthPotential);
        CHECK(sameCondition(observeAging(unknown,1234).target,expected));
        advanceAging(unknown,1234);
        CHECK(unknown.lifeStage==stage);
        CHECK(unknown.lifeCondition.workCapacity==0. && unknown.lifeCondition.reproductivePotential==0.);
    }

    // Aging condition must materially feed into pregnancy probability, not just UI.
    Character gestational;
    gestational.id=10;
    Character partner;
    partner.id=11;
    gestational.lifeCondition=lifeConditionForAge(28,0.75,0);
    partner.lifeCondition=lifeConditionForAge(30,0.75,0);

    ReproductiveProfile gp;
    gp.ageYears=28;
    gp.health=0.95;
    gp.fertility=0.95;
    gp.canGestate=true;
    gp.canContributeGenetics=true;
    ReproductiveProfile pp;
    pp.ageYears=30;
    pp.health=0.95;
    pp.fertility=0.95;
    pp.canContributeGenetics=true;

    Relationship gToP=strongBond(gestational.id,partner.id);
    Relationship pToG=strongBond(partner.id,gestational.id);
    const PregnancyEvaluation youngEval=evaluatePregnancyAttempt(
        gestational,partner,gp,pp,gToP,pToG,readyContext());
    CHECK(youngEval.biologicallyEligible);
    CHECK(youngEval.conceptionProbability>0.0);

    // Same nominal profile but diminished lifetime reproductive condition lowers probability.
    Character reduced=gestational;
    reduced.lifeCondition.reproductivePotential=0.20;
    reduced.lifeCondition.physicalHealth=0.60;
    const PregnancyEvaluation reducedEval=evaluatePregnancyAttempt(
        reduced,partner,gp,pp,gToP,pToG,readyContext());
    CHECK(reducedEval.biologicallyEligible);
    CHECK(reducedEval.conceptionProbability<youngEval.conceptionProbability);

    Character noPotential=gestational;
    noPotential.lifeCondition.reproductivePotential=0.0;
    const PregnancyEvaluation ineligible=evaluatePregnancyAttempt(
        noPotential,partner,gp,pp,gToP,pToG,readyContext());
    CHECK(!ineligible.biologicallyEligible);
    CHECK(ineligible.conceptionProbability==0.0);

    return 0;
}
