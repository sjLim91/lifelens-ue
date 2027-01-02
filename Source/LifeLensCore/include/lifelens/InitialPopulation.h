#pragma once

#include <algorithm>
#include <array>
#include <random>
#include <string>
#include <vector>

#include "Aging.h"
#include "Character.h"
#include "FounderRandom.h"
#include "Genetics.h"

namespace lifelens {

inline double clampFounderValue(double value,double low,double high)
{
    return std::max(low,std::min(high,value));
}

template<class Draws=LegacyFounderRandom>
inline Character generateFounder(
    CharacterId id,
    const std::string& name,
    Sex sex,
    std::mt19937_64& rng,
    int currentMinute)
{
    Character founder;
    founder.id=id;
    founder.name=name;
    founder.sex=sex;
    using Normal=typename Draws::Normal;
    founder.personality=Personality::generate<Normal>(rng);
    founder.genetics=generateFounderGenetics<Normal>(rng);

    Normal needDistribution(0.20,0.07);
    auto need=[&](){ return clampFounderValue(needDistribution(rng),0.06,0.38); };
    founder.needs={need(),need(),need(),need(),need()};

    Normal bodyRate(1.0,0.08);
    founder.baseMetabolism=clampFounderValue(bodyRate(rng),0.82,1.18);
    founder.baseSleepTendency=clampFounderValue(bodyRate(rng),0.82,1.18);
    founder.metabolism=founder.baseMetabolism;
    founder.sleepTendency=founder.baseSleepTendency;

    // Civilization starts as personal capability, not globally unlocked recipes.
    // Skills are deterministic derivatives of the founder's own traits; all
    // technique knowledge remains Unknown at New Game.
    founder.civilization.character=id;
    founder.civilization.gatheringSkill=clampFounderValue(
        0.30+founder.personality.patience*0.24+founder.personality.adaptability*0.22+
        founder.personality.conscientiousness*0.14,0.18,0.90);
    founder.civilization.craftingSkill=clampFounderValue(
        0.24+founder.personality.openness*0.22+founder.personality.patience*0.22+
        founder.personality.conscientiousness*0.18,0.16,0.90);
    founder.civilization.learningSkill=clampFounderValue(
        0.24+founder.genetics.learningPotential*0.24+founder.personality.curiosity*0.22+
        founder.personality.openness*0.18,0.18,0.94);

    // Formal New Game founders start as independent adults. Keeping the birth
    // minute authoritative lets the existing Growth/Aging system advance them
    // naturally instead of storing a separate mutable age field.
    const int age=Draws::integer(rng,25,34);
    const int birthdayOffset=Draws::integer(rng,0,LifeMinutesPerYear-1);
    founder.hasBirthMinute=true;
    founder.birthMinute=currentMinute-(age*LifeMinutesPerYear)-birthdayOffset;
    founder.lifeStage=lifeStageForAgeYears(age);
    founder.lifeCondition=lifeConditionForAge(age,founder.genetics.healthPotential,0);
    founder.alive=true;
    founder.deathMinute=-1;
    return founder;
}

template<class Draws=LegacyFounderRandom>
inline std::vector<Character> generateInitialFounders(std::mt19937_64& rng,int currentMinute)
{
    // Keep the pool in Core for the first authoritative slice. A later
    // data-driven layer may replace the content source without changing the
    // deterministic founder-generation contract.
    std::vector<std::string> maleNames={
        "Minjun","Doyun","Seojun","Jiho","Hyunwoo","Taeyun",
        "Junho","Siwoo","Gunwoo","Joon","Minseok","Jaeho"
    };
    std::vector<std::string> femaleNames={
        "Seoyun","Hayun","Jia","Sua","Minseo","Yerin",
        "Chaewon","Naeun","Jiwon","Yuna","Soyeon","Eunji"
    };

    Draws::shuffle(maleNames,rng);
    Draws::shuffle(femaleNames,rng);

    std::vector<Character> founders;
    founders.reserve(4);
    founders.push_back(generateFounder<Draws>(1,maleNames[0],Sex::Male,rng,currentMinute));
    founders.push_back(generateFounder<Draws>(2,maleNames[1],Sex::Male,rng,currentMinute));
    founders.push_back(generateFounder<Draws>(3,femaleNames[0],Sex::Female,rng,currentMinute));
    founders.push_back(generateFounder<Draws>(4,femaleNames[1],Sex::Female,rng,currentMinute));
    return founders;
}

} // namespace lifelens
