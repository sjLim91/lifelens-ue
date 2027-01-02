#pragma once

#include <algorithm>
#include <cmath>

#include "Genetics.h"
#include "Personality.h"

namespace lifelens {

// Disposition values are normalized [0,1]. A non-finite value is unknown, so
// it maps to the neutral 0.5 instead of a range bound: std::min(1.0,NaN)
// returns 1.0 and std::max(0.0,NaN) returns 0.0, which would silently turn
// an invalid disposition into the most (or least) favorable value.
inline double clampDisposition(double value)
{
    if(!std::isfinite(value)) return 0.5;
    return std::max(0.0,std::min(1.0,value));
}

// Named resident traits are an authoritative Core read model derived from
// persistent Core personality/genetic state. They are deliberately not stored
// as a second mutable authority, so Save/Load cannot desynchronize them from
// the underlying resident state.
struct TraitProfile {
    double resilience=0.5;
    double creativity=0.5;
    double discipline=0.5;
    double compassion=0.5;
    double adaptability=0.5;
    double boldness=0.5;
    double perseverance=0.5;
    double resourcefulness=0.5;
};

// Preferences use the same rule: explicit named Core semantics, deterministic
// from persistent resident state, and presentation only consumes the result.
struct PreferenceProfile {
    double socializing=0.5;
    double solitude=0.5;
    double exploration=0.5;
    double crafting=0.5;
    double gathering=0.5;
    double comfort=0.5;
    double novelty=0.5;
    double order=0.5;
};

inline TraitProfile deriveTraitProfile(
    const Personality& personality,
    const GeneticsProfile& genetics)
{
    // Every field is a bounded disposition weight: bound each input before
    // weighting. An out-of-range stored field must not contribute more than
    // its coefficient to these convex combinations.
    const auto bounded=[](double value){ return clampDisposition(value); };
    TraitProfile profile;
    profile.resilience=clampDisposition(
        bounded(personality.emotionalStability)*0.42+
        bounded(personality.adaptability)*0.33+
        bounded(genetics.healthPotential)*0.25);
    profile.creativity=clampDisposition(
        bounded(personality.openness)*0.40+
        bounded(personality.curiosity)*0.35+
        bounded(genetics.learningPotential)*0.25);
    profile.discipline=clampDisposition(
        bounded(personality.conscientiousness)*0.45+
        bounded(personality.orderliness)*0.30+
        bounded(personality.patience)*0.25);
    profile.compassion=clampDisposition(
        bounded(personality.empathy)*0.55+
        bounded(personality.agreeableness)*0.30+
        (1.0-bounded(personality.impulsiveness))*0.15);
    profile.adaptability=clampDisposition(
        bounded(personality.adaptability)*0.55+
        bounded(personality.openness)*0.25+
        bounded(personality.emotionalStability)*0.20);
    profile.boldness=clampDisposition(
        bounded(personality.riskTolerance)*0.50+
        (1.0-bounded(personality.introversion))*0.30+
        bounded(personality.ambition)*0.20);
    profile.perseverance=clampDisposition(
        bounded(personality.patience)*0.45+
        bounded(personality.conscientiousness)*0.35+
        bounded(personality.ambition)*0.20);
    profile.resourcefulness=clampDisposition(
        bounded(personality.adaptability)*0.35+
        bounded(personality.curiosity)*0.30+
        bounded(personality.openness)*0.20+
        bounded(genetics.learningPotential)*0.15);
    return profile;
}

inline PreferenceProfile derivePreferenceProfile(
    const Personality& personality,
    const GeneticsProfile& genetics)
{
    const auto bounded=[](double value){ return clampDisposition(value); };
    PreferenceProfile profile;
    profile.socializing=clampDisposition(
        bounded(personality.sociability)*0.45+
        bounded(personality.agreeableness)*0.25+
        bounded(personality.empathy)*0.20+
        (1.0-bounded(personality.introversion))*0.10);
    profile.solitude=clampDisposition(
        bounded(personality.introversion)*0.55+
        bounded(personality.emotionalStability)*0.25+
        bounded(personality.patience)*0.20);
    profile.exploration=clampDisposition(
        bounded(personality.curiosity)*0.35+
        bounded(personality.openness)*0.30+
        bounded(personality.riskTolerance)*0.20+
        bounded(personality.adaptability)*0.15);
    profile.crafting=clampDisposition(
        bounded(personality.conscientiousness)*0.35+
        bounded(personality.openness)*0.25+
        bounded(personality.patience)*0.25+
        bounded(personality.orderliness)*0.15);
    profile.gathering=clampDisposition(
        bounded(personality.patience)*0.30+
        bounded(personality.adaptability)*0.25+
        bounded(personality.conscientiousness)*0.25+
        bounded(genetics.healthPotential)*0.20);
    profile.comfort=clampDisposition(
        (1.0-bounded(personality.riskTolerance))*0.40+
        bounded(personality.orderliness)*0.30+
        bounded(personality.emotionalStability)*0.30);
    profile.novelty=clampDisposition(
        bounded(personality.openness)*0.50+
        bounded(personality.curiosity)*0.35+
        bounded(personality.adaptability)*0.15);
    profile.order=clampDisposition(
        bounded(personality.orderliness)*0.50+
        bounded(personality.conscientiousness)*0.30+
        bounded(personality.patience)*0.20);
    return profile;
}

inline bool validTraitProfile(const TraitProfile& profile)
{
    const auto valid=[](double value){ return value>=0.0 && value<=1.0; };
    return valid(profile.resilience)
        && valid(profile.creativity)
        && valid(profile.discipline)
        && valid(profile.compassion)
        && valid(profile.adaptability)
        && valid(profile.boldness)
        && valid(profile.perseverance)
        && valid(profile.resourcefulness);
}

inline bool validPreferenceProfile(const PreferenceProfile& profile)
{
    const auto valid=[](double value){ return value>=0.0 && value<=1.0; };
    return valid(profile.socializing)
        && valid(profile.solitude)
        && valid(profile.exploration)
        && valid(profile.crafting)
        && valid(profile.gathering)
        && valid(profile.comfort)
        && valid(profile.novelty)
        && valid(profile.order);
}

} // namespace lifelens
