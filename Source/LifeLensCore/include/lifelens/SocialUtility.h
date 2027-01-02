#pragma once

#include <algorithm>
#include <array>
#include <cstddef>
#include <cstdint>
#include <string>

#include "CivilizationDecision.h"
#include "CoreNavigation.h"
#include "Relationship.h"
#include "TraitsPreferences.h"
#include "UtilityAI.h"

namespace lifelens {

enum class SocialIntent {
    None,
    Approach,
    Avoid,
    Repair,
    Comfort,
    // Appended: a local decision interaction, not a generic relationship effect.
    FamilyPlanning
};

inline const char* socialIntentName(SocialIntent intent) {
    switch (intent) {
        case SocialIntent::Approach: return "Approach";
        case SocialIntent::Avoid: return "Avoid";
        case SocialIntent::Repair: return "Repair";
        case SocialIntent::Comfort: return "Comfort";
        case SocialIntent::FamilyPlanning: return "FamilyPlanning";
        default: return "None";
    }
}

struct SocialUtilityDecision {
    SocialIntent intent = SocialIntent::None;
    CharacterId target = 0;
    double utility = 0.0;
};

enum class UnifiedDecisionKind {
    Physical,
    Social,
    Civilization
};

struct UnifiedUtilityDecision {
    UnifiedDecisionKind kind = UnifiedDecisionKind::Physical;
    Goal physicalGoal = Goal::Idle;
    SocialUtilityDecision social;
    CivilizationUtilityDecision civilization;
    double utility = 0.0;
};

inline double socialClamp01(double value) {
    return std::max(0.0, std::min(1.0, value));
}

inline constexpr double SocialFirstContactFamiliarityHorizon=0.12;
inline constexpr double SocialFirstContactBondHorizon=0.10;

inline double firstContactInitiative(
    const Relationship* relation,
    const TraitProfile& traits,
    const PreferenceProfile& preferences)
{
    const double familiarity=relation ? relation->familiarity : 0.0;
    const double bond=relation ? relation->socialBond() : 0.0;
    const double familiarityProgress=std::max(
        familiarity/SocialFirstContactFamiliarityHorizon,
        bond/SocialFirstContactBondHorizon);
    const double unfamiliarity=socialClamp01(1.0-familiarityProgress);

    // First contact is personality-driven, not a global social bonus. Curious,
    // sociable and bold residents can initiate with unfamiliar people; a
    // solitude-preferring resident gets little or no boost. As a relationship
    // forms, ordinary bond/trust/memory terms replace this bootstrap signal.
    const double initiative=std::max(
        0.0,
        0.06*preferences.socializing
        +0.04*preferences.novelty
        +0.03*traits.boldness
        -0.04*preferences.solitude);
    return unfamiliarity*initiative;
}

inline double beliefSignal(
    const Character& character,
    CharacterId target,
    const std::string& proposition) {

    const BeliefRecord* belief = character.beliefs.find(target, proposition);
    if (!belief) return 0.0;
    return belief->stance * belief->confidence;
}

inline double taggedMemoryScore(
    const Character& character,
    int currentMinute,
    CharacterId target,
    const std::string& tag) {

    double best = 0.0;
    for (const auto& memory : character.memory.entries) {
        if (memory.who != target) continue;
        if (std::find(memory.tags.begin(), memory.tags.end(), tag) == memory.tags.end()) continue;
        best = std::max(best, memory.recallScore(currentMinute, target, {tag}));
    }
    return best;
}

inline const Character* findCharacter(const World& world, CharacterId id) {
    for (const auto& character : world.characters) {
        if (character.id == id) return &character;
    }
    return nullptr;
}

inline double scoreApproachIntent(
    const World& world,
    const Character& self,
    CharacterId target,
    const RelationshipBook& relationships) {

    const Relationship* relation = relationships.find(self.id, target);
    const double bond = relation ? relation->socialBond() : 0.0;
    const double trust = relation ? relation->trust : 0.0;
    const double affection = relation ? relation->affection : 0.0;
    const double fear = relation ? relation->fear : 0.0;
    const double conflict = relation ? relation->conflict : 0.0;
    const double grudge = relation ? relation->grudge : 0.0;

    const TraitProfile traits = deriveTraitProfile(self.personality, self.genetics);
    const PreferenceProfile preferences = derivePreferenceProfile(self.personality, self.genetics);
    const double positiveMemory = taggedMemoryScore(self, world.minute, target, "positive");
    const double negativeMemory = taggedMemoryScore(self, world.minute, target, "negative");
    const double friendlyBelief = std::max(0.0, beliefSignal(self, target, "is_friendly"));
    const double trustworthyBelief = beliefSignal(self, target, "is_trustworthy");

    double score =
        0.02 +
        0.12 * preferences.socializing +
        0.04 * preferences.exploration +
        0.02 * (1.0 - preferences.solitude) +
        0.01 * traits.compassion +
        firstContactInitiative(relation, traits, preferences) +
        0.22 * bond +
        0.10 * trust +
        0.08 * affection +
        0.08 * positiveMemory +
        0.07 * friendlyBelief +
        0.05 * std::max(0.0, trustworthyBelief) -
        0.24 * fear -
        0.18 * conflict -
        0.15 * grudge -
        0.08 * negativeMemory -
        0.08 * std::max(0.0, -trustworthyBelief);

    return socialClamp01(score);
}

inline double scoreAvoidIntent(
    const World& world,
    const Character& self,
    CharacterId target,
    const RelationshipBook& relationships) {

    const Relationship* relation = relationships.find(self.id, target);
    const double fear = relation ? relation->fear : 0.0;
    const double conflict = relation ? relation->conflict : 0.0;
    const double grudge = relation ? relation->grudge : 0.0;
    const double negativeMemory = taggedMemoryScore(self, world.minute, target, "negative");
    const double trustworthyBelief = beliefSignal(self, target, "is_trustworthy");
    const double safeBelief = beliefSignal(self, target, "is_safe");
    const TraitProfile traits = deriveTraitProfile(self.personality, self.genetics);
    const PreferenceProfile preferences = derivePreferenceProfile(self.personality, self.genetics);

    double score =
        0.30 * fear +
        0.22 * conflict +
        0.18 * grudge +
        0.12 * negativeMemory +
        0.13 * std::max(0.0, -trustworthyBelief) +
        0.10 * std::max(0.0, -safeBelief) +
        0.08 * self.emotion.fear +
        0.07 * self.emotion.anxiety +
        0.05 * self.emotion.anger;

    const double caution =
        0.85 +
        0.14 * preferences.comfort +
        0.08 * preferences.solitude +
        0.13 * (1.0 - traits.boldness);

    return socialClamp01(score * caution);
}

inline double scoreRepairIntent(
    const Character& self,
    CharacterId target,
    const RelationshipBook& relationships) {

    const Relationship* relation = relationships.find(self.id, target);
    if (!relation || relation->conflict < 0.08) return 0.0;

    const double remainingBond =
        (relation->affection + relation->trust + relation->comfort) / 3.0;
    if (remainingBond < 0.08) return 0.0;

    const TraitProfile traits = deriveTraitProfile(self.personality, self.genetics);
    const PreferenceProfile preferences = derivePreferenceProfile(self.personality, self.genetics);
    const double score =
        0.25 * relation->conflict +
        0.12 * relation->affection +
        0.10 * relation->trust +
        0.08 * relation->comfort +
        0.27 * traits.compassion +
        0.09 * traits.perseverance +
        0.04 * preferences.socializing -
        0.12 * relation->grudge -
        0.12 * relation->fear -
        0.08 * self.emotion.anger;

    return socialClamp01(score);
}

inline double scoreComfortIntent(
    const Character& self,
    const Character& target,
    const RelationshipBook& relationships) {

    const double distress = std::max({
        target.emotion.sadness,
        target.emotion.grief,
        target.emotion.anxiety,
        target.emotion.fear,
        // Observable injury creates a real reason to offer comfort, but
        // compassion, relationship and survival competing utility still
        // decide whether the resident actually helps.
        0.72*target.health.injurySeverity
    });
    if (distress < 0.15) return 0.0;

    const Relationship* relation = relationships.find(self.id, target.id);
    const double bond = relation ? relation->socialBond() : 0.0;
    const double affection = relation ? relation->affection : 0.0;
    const double conflict = relation ? relation->conflict : 0.0;
    const double fear = relation ? relation->fear : 0.0;
    const TraitProfile traits = deriveTraitProfile(self.personality, self.genetics);
    const PreferenceProfile preferences = derivePreferenceProfile(self.personality, self.genetics);

    const double willingness =
        0.43 * traits.compassion +
        0.16 * bond +
        0.10 * affection +
        0.10 * preferences.socializing +
        0.05 * traits.resourcefulness -
        0.10 * conflict -
        0.08 * fear;

    return socialClamp01(distress * std::max(0.0, willingness));
}

inline SocialUtilityDecision chooseSocialUtilityDecision(
    const World& world,
    const Character& self,
    const RelationshipBook& relationships) {

    SocialUtilityDecision best;
    // Do not let a deceased actor initiate social contact, nor let a deceased
    // candidate win the global ranking and suppress a reachable living target.
    if (!self.alive) return best;

    for (const auto& candidate : world.characters) {
        if (candidate.id == self.id || !candidate.alive) continue;

        const std::array<std::pair<SocialIntent, double>, 4> scores = {{
            {SocialIntent::Approach, scoreApproachIntent(world, self, candidate.id, relationships)},
            {SocialIntent::Avoid, scoreAvoidIntent(world, self, candidate.id, relationships)},
            {SocialIntent::Repair, scoreRepairIntent(self, candidate.id, relationships)},
            {SocialIntent::Comfort, scoreComfortIntent(self, candidate, relationships)}
        }};

        for (const auto& entry : scores) {
            if (entry.second > best.utility) {
                best.intent = entry.first;
                best.target = candidate.id;
                best.utility = entry.second;
            }
        }
    }

    return best;
}

inline double civilizationDispositionAffinity(
    CivilizationIntent intent,
    const TraitProfile& traits,
    const PreferenceProfile& preferences) {

    switch (intent) {
        case CivilizationIntent::Hunt:
        case CivilizationIntent::Gather:
            return socialClamp01(
                0.50 * preferences.gathering +
                0.25 * traits.resourcefulness +
                0.25 * traits.perseverance);
        case CivilizationIntent::Store:
            return socialClamp01(
                0.45 * preferences.order +
                0.20 * preferences.comfort +
                0.35 * traits.discipline);
        case CivilizationIntent::Retrieve:
            return socialClamp01(
                0.30 * preferences.order +
                0.30 * preferences.comfort +
                0.25 * traits.resourcefulness +
                0.15 * traits.discipline);
        case CivilizationIntent::Explore:
            return socialClamp01(
                0.38 * preferences.exploration +
                0.22 * preferences.novelty +
                0.20 * traits.resourcefulness +
                0.12 * traits.boldness +
                0.08 * traits.perseverance);
        case CivilizationIntent::Experiment:
            return socialClamp01(
                0.30 * preferences.exploration +
                0.30 * preferences.novelty +
                0.25 * traits.creativity +
                0.15 * traits.boldness);
        case CivilizationIntent::Craft:
            return socialClamp01(
                0.40 * preferences.crafting +
                0.20 * preferences.order +
                0.20 * traits.creativity +
                0.20 * traits.discipline);
        case CivilizationIntent::None:
        default:
            return 0.5;
    }
}

inline double civilizationCandidateDispositionAffinity(
    const Character& self,
    const CivilizationUtilityDecision& candidate,
    const TraitProfile& traits,
    const PreferenceProfile& preferences)
{
    if(candidate.intent!=CivilizationIntent::Craft){
        return civilizationDispositionAffinity(
            candidate.intent,traits,preferences);
    }

    // "Craft" covers very different kinds of work. A farmer, a maintainer and
    // an experimental toolmaker should not receive the same personality bias.
    if(candidate.technique==TechniqueId::Cultivation){
        const double experience=civilizationTechniqueExperience01(
            self,TechniqueId::Cultivation);
        return socialClamp01(
            0.26*preferences.gathering
            +0.22*traits.perseverance
            +0.18*traits.discipline
            +0.14*traits.adaptability
            +0.10*preferences.crafting
            +0.10*experience);
    }

    if(candidate.facilityAction==FacilityBuildAction::Improve
       || candidate.facilityAction==FacilityBuildAction::Repair
       || candidate.facilityAction==FacilityBuildAction::DeliverMaterial
       || candidate.facilityAction==FacilityBuildAction::Work
       || candidate.facilityAction==FacilityBuildAction::Plan){
        return socialClamp01(
            0.32*preferences.order
            +0.24*preferences.crafting
            +0.22*traits.discipline
            +0.14*traits.perseverance
            +0.08*traits.resourcefulness);
    }

    if(candidate.technique==TechniqueId::FireMaking
       || candidate.technique==TechniqueId::CopperSmelting){
        return socialClamp01(
            0.30*preferences.crafting
            +0.22*preferences.novelty
            +0.20*traits.creativity
            +0.16*traits.boldness
            +0.12*traits.discipline);
    }

    return civilizationDispositionAffinity(
        candidate.intent,traits,preferences);
}

inline CivilizationUtilityDecision applyCivilizationDispositionBias(
    const Character& self,
    CivilizationUtilityDecision candidate) {

    if (candidate.intent == CivilizationIntent::None || candidate.utility <= 0.0) return candidate;
    const TraitProfile traits = deriveTraitProfile(self.personality, self.genetics);
    const PreferenceProfile preferences = derivePreferenceProfile(self.personality, self.genetics);
    const double affinity=civilizationCandidateDispositionAffinity(
        self,candidate,traits,preferences);
    const bool specializedCraft=
        candidate.intent==CivilizationIntent::Craft
        && (
            candidate.technique==TechniqueId::Cultivation
            || candidate.technique==TechniqueId::FireMaking
            || candidate.technique==TechniqueId::CopperSmelting
            || candidate.facilityAction==FacilityBuildAction::Improve
            || candidate.facilityAction==FacilityBuildAction::Repair
            || candidate.facilityAction==FacilityBuildAction::DeliverMaterial
            || candidate.facilityAction==FacilityBuildAction::Work
            || candidate.facilityAction==FacilityBuildAction::Plan
        );
    const double multiplier=specializedCraft
        ? 0.84+0.32*affinity
        : 0.90+0.20*affinity;
    candidate.utility = socialClamp01(candidate.utility * multiplier);
    return candidate;
}

inline bool societyCoordinationMatchesCivilizationDecision(
    const SocietyCoordinationDirective& directive,
    const CivilizationUtilityDecision& candidate)
{
    switch(directive.task){
        case SocietyCoordinationTask::ProvisionFood:
            return candidate.material==MaterialKind::PlantFood
                && (candidate.intent==CivilizationIntent::Gather
                    || candidate.intent==CivilizationIntent::Retrieve
                    || candidate.intent==CivilizationIntent::Explore);
        case SocietyCoordinationTask::ProvisionWater:
            return candidate.material==MaterialKind::Water
                && (candidate.intent==CivilizationIntent::Gather
                    || candidate.intent==CivilizationIntent::Retrieve
                    || candidate.intent==CivilizationIntent::Explore);
        case SocietyCoordinationTask::MaterialSupply:
            return candidate.material==directive.material
                && (candidate.intent==CivilizationIntent::Gather
                    || candidate.intent==CivilizationIntent::Retrieve
                    || candidate.intent==CivilizationIntent::Explore);
        case SocietyCoordinationTask::ToolProduction:
            return candidate.intent==CivilizationIntent::Craft
                && candidate.technique!=TechniqueId::None
                && candidate.facilityAction==FacilityBuildAction::None
                && candidate.technique!=TechniqueId::Cultivation
                && candidate.technique!=TechniqueId::CopperSmelting
                && candidate.technique!=TechniqueId::TinSmelting
                && candidate.technique!=TechniqueId::BronzeAlloying;
        case SocietyCoordinationTask::Cultivation:
            return candidate.technique==TechniqueId::Cultivation;
        case SocietyCoordinationTask::Metallurgy:
            return candidate.technique==TechniqueId::CopperSmelting
                || candidate.technique==TechniqueId::TinSmelting
                || candidate.technique==TechniqueId::BronzeAlloying
                || candidate.technique==TechniqueId::BronzeAxe
                || candidate.technique==TechniqueId::BronzePick;
        case SocietyCoordinationTask::SharedStorage:
            return candidate.intent==CivilizationIntent::Store;
        case SocietyCoordinationTask::Inquiry:
            return candidate.intent==CivilizationIntent::Experiment;
        case SocietyCoordinationTask::Education:
        case SocietyCoordinationTask::Care:
        case SocietyCoordinationTask::None:
        default:
            return false;
    }
}

inline CivilizationUtilityDecision applySocietyCoordinationBias(
    const World& world,
    const Character& self,
    CivilizationUtilityDecision candidate,
    const SocialKnowledgeBook* socialKnowledge,
    const HouseholdBook* households)
{
    if(candidate.intent==CivilizationIntent::None
       || candidate.utility<=0.0
       || socialKnowledge==nullptr){
        return candidate;
    }

    const SocietyCoordinationDirective directive=
        observeSocietyCoordinationDirective(
            world,*socialKnowledge,self,households);
    double adjustment=0.0;

    bool protectedStoreReserve=false;
    if(candidate.material!=MaterialKind::Unknown
       && (candidate.intent==CivilizationIntent::Store
           || candidate.intent==CivilizationIntent::Retrieve)){
        const SocietyResourceDisposition disposition=
            observeSocietyResourceDisposition(
                self,candidate.material,*socialKnowledge,households);
        if(candidate.intent==CivilizationIntent::Store){
            if(disposition==SocietyResourceDisposition::SharedSurplus){
                adjustment+=0.11;
            }else if(disposition==SocietyResourceDisposition::HouseholdReserve){
                // Household continuity outranks commons participation.
                adjustment-=0.18;
                protectedStoreReserve=true;
            }else if(disposition==SocietyResourceDisposition::PersonalReserve){
                adjustment-=0.20;
                protectedStoreReserve=true;
            }
        }else if(candidate.intent==CivilizationIntent::Retrieve){
            if(disposition==SocietyResourceDisposition::PersonalReserve
               || disposition==SocietyResourceDisposition::HouseholdReserve){
                adjustment+=0.05;
            }
        }
    }

    // Do not let a StorageCommons membership override personal/household
    // reserves. Institution coordination applies only after protected stock.
    if(!protectedStoreReserve
       && societyCoordinationMatchesCivilizationDecision(
            directive,candidate)){
        adjustment+=0.05+0.08*directive.priority01;
        if(directive.institutionBacked) adjustment+=0.035;
    }

    candidate.utility=socialClamp01(candidate.utility+adjustment);
    return candidate;
}

inline CivilizationUtilityDecision chooseDispositionAwareCivilizationDecisionAtPosition(
    const World& world,
    const Character& self,
    GridPos authoritativePosition,
    const SettlementPopulation* population=nullptr,
    const SocialKnowledgeBook* socialKnowledge=nullptr,
    const HouseholdBook* households=nullptr) {

    CivilizationUtilityDecision best;
    if (self.id == 0 || self.civilization.character != self.id) return best;

    // Settlement planning/repair/delivery/work owns its own capacity and Need
    // authority. When that lane is active, preserve the pre-C5 competition
    // contract so specialization cannot make unrelated gather/explore work
    // leapfrog a required bed/shelter/work-surface action.
    CivilizationUtilityDecision craft=
        applyTechnologyAdoptionUtility(
            world,self,
            bestCraftDecisionAtPosition(
                world,self,authoritativePosition,population));
    const bool settlementAuthorityActive=
        craft.intent==CivilizationIntent::Craft
        && craft.facilityAction!=FacilityBuildAction::None;

    const auto applyOptionalSocietyBias=
        [&](CivilizationUtilityDecision candidate){
            candidate=applyCivilizationDispositionBias(self,candidate);
            if(settlementAuthorityActive) return candidate;
            candidate=applySocietyRoleAndDemandUtility(
                world,self,candidate);
            return applySocietyCoordinationBias(
                world,self,candidate,socialKnowledge,households);
        };

    considerCivilizationDecision(
        best,
        applyOptionalSocietyBias(
            bestExperimentDecisionAtPosition(
                world,self,authoritativePosition,population)));
    considerCivilizationDecision(
        best,applyOptionalSocietyBias(craft));
    considerCivilizationDecision(
        best,
        applyOptionalSocietyBias(
            bestRetrieveDecisionAtPosition(
                world,self,authoritativePosition)));
    considerCivilizationDecision(
        best,
        applyOptionalSocietyBias(
            bestStoreDecisionAtPosition(
                world,self,authoritativePosition)));
    considerCivilizationDecision(
        best,
        applyOptionalSocietyBias(
            bestResourceExplorationDecisionAtPosition(
                world,self,authoritativePosition)));
    considerCivilizationDecision(
        best,
        applyOptionalSocietyBias(
            bestGatherDecisionAtPosition(
                world,self,authoritativePosition,population)));
    return best;
}

inline CivilizationUtilityDecision chooseDispositionAwareCivilizationDecision(
    const World& world,
    const Character& self) {
    return chooseDispositionAwareCivilizationDecisionAtPosition(
        world,self,civilizationSanitationReferencePosition(world));
}

inline std::pair<Goal, double> bestPhysicalUtility(
    const World& world,
    const Character& self) {

    const std::array<Goal, 6> goals = {
        Goal::Eat,
        Goal::Drink,
        Goal::Sleep,
        Goal::UseToilet,
        Goal::Wash,
        Goal::Idle
    };

    Goal bestGoal = Goal::Idle;
    double bestScore = -1.0;
    for (const Goal goal : goals) {
        const double score = scoreGoal(world, self, goal);
        if (score > bestScore) {
            bestGoal = goal;
            bestScore = score;
        }
    }
    return {bestGoal, bestScore};
}

inline double maximumResidentNeed(const Character& self)
{
    return std::max({
        self.needs.hunger,
        self.needs.thirst,
        self.needs.sleep,
        self.needs.bladder,
        self.needs.hygiene
    });
}

inline constexpr double UrgentSurvivalProvisionThreshold = 0.74;
inline constexpr double CriticalSurvivalPreemptThreshold = 0.90;
inline constexpr int UrgentSurvivalKnownResourceRadiusGrid =
    WorldChunkSpanGridCells * 6;

// Chebyshev distance over the full valid GridPos range. The int subtraction
// and std::abs form overflows when a gap exceeds INT_MAX (e.g. actor 0 and
// node INT_MIN), turning a distant resource into a negative or wrapped
// "nearby" distance. Widen first so the real 2^31-cell gap stays finite.
inline std::int64_t urgentSurvivalChebyshevDistance(GridPos a,GridPos b)
{
    const std::int64_t dx=
        static_cast<std::int64_t>(a.x)-static_cast<std::int64_t>(b.x);
    const std::int64_t dy=
        static_cast<std::int64_t>(a.y)-static_cast<std::int64_t>(b.y);
    return std::max(dx<0?-dx:dx,dy<0?-dy:dy);
}


// Ordinary civilization yields to urgent survival pressure. The one exception
// is acquiring a missing provision required to satisfy that survival pressure:
// if hunger/thirst is already critical and there is no carried PlantFood/Water,
// a real matching ResourceNode may be gathered. This is still an authoritative
// Civilization::Gather action; it does not synthesize food/water or unlock the
// rest of civilization while the resident is in crisis.
// Compatibility name retained because tests/callers already use it. The
// decision now means "obtain an urgent provision": first from settlement
// storage, then from a natural resource node. No food/water is synthesized.
inline CivilizationUtilityDecision urgentSurvivalProvisionDecisionAtPosition(
    const World& world,
    const Character& self,
    GridPos authoritativePosition,
    bool applyFirsthandSourceLearning=true)
{
    const auto provisionDecision =
        [&](Goal goal, MaterialKind material, double need) {
            CivilizationUtilityDecision result;
            if (need < UrgentSurvivalProvisionThreshold) return result;
            const int carried=material==MaterialKind::Water
                ? portableWaterCount(self.civilization.inventory)
                : self.civilization.inventory.count(
                    ItemKind::RawMaterial,material);
            if (carried>0) return result;

            // A settlement reserve is useful only if the resident can reach
            // that settlement-local stock. Remote stock must never suppress
            // local survival acquisition or create repeated impossible trips.
            const StorageSite* nearestStorage=nullptr;
            int nearestStorageDistance=SettlementServiceRadiusGrid+1;
            int nearestStorageUnits=0;
            for (const StorageSite& storage:world.storageSites) {
                if(!settlementStorageServesPosition(
                        storage,authoritativePosition)){
                    continue;
                }
                const int stored=material==MaterialKind::Water
                    ? retrievableProvisionWaterUnits(
                        storage.inventory,self.civilization.inventory,2)
                    : storage.inventory.count(
                        ItemKind::RawMaterial,material);
                if(stored<=0) continue;

                const int distance=manhattan(
                    storage.pos,authoritativePosition);
                if(nearestStorage==nullptr
                   || distance<nearestStorageDistance
                   || (distance==nearestStorageDistance
                       && storage.id<nearestStorage->id)){
                    // Distance alone does not establish a usable provision:
                    // water can separate nearby cells into disconnected banks.
                    std::vector<GridPos> route;
                    if(!buildCoreGroundRoute(
                            world,authoritativePosition,storage.pos,1,route)) continue;
                    nearestStorage=&storage;
                    nearestStorageDistance=distance;
                    nearestStorageUnits=stored;
                }
            }
            if(nearestStorage!=nullptr){
                result.intent=CivilizationIntent::Retrieve;
                result.utility=socialClamp01(0.84+0.16*need);
                result.storage=nearestStorage->id;
                result.material=material;
                result.item=ItemKind::RawMaterial;
                result.quantity=std::min(nearestStorageUnits,2);
                return result;
            }

            // A known live freshwater source is already a Physical
            // Drink/Wash affordance. Do not replace that real direct use with
            // a Civilization Explore. Explore for Water only when no known
            // live natural source exists.
            if(material==MaterialKind::Water
               && liveNaturalWaterSourceAvailable(world)){
                return result;
            }

            // Known natural food stays local. Pick the nearest reachable
            // interaction point. Re-selecting an inaccessible nearby node
            // otherwise starves every other action after each route failure.
            if(material!=MaterialKind::Water){
                const ResourceNode* nearestNode=nullptr;
                std::int64_t nearestNodeDistance=
                    static_cast<std::int64_t>(UrgentSurvivalKnownResourceRadiusGrid)+1;
                std::size_t nearestNodeRouteSteps=0;
                for (const ResourceNode& node:world.resourceNodes) {
                    if(node.id==0 || node.quantity<=0
                       || node.material!=material){
                        continue;
                    }
                    const GridPos nodePos=
                        civilizationDecisionResourcePosition(world,node);
                    const std::int64_t distance=
                        urgentSurvivalChebyshevDistance(nodePos,authoritativePosition);
                    if(distance>UrgentSurvivalKnownResourceRadiusGrid) continue;
                    if(nearestNode==nullptr
                       || distance<nearestNodeDistance
                       || (distance==nearestNodeDistance
                           && node.id<nearestNode->id)){
                        GridPos access{};
                        std::vector<GridPos> route;
                        if(!resolveCivilizationResourceAccessGridPosition(
                                world,node.id,access)
                           || !buildCoreGroundRoute(
                                world,authoritativePosition,access,1,route)) continue;
                        nearestNode=&node;
                        nearestNodeDistance=distance;
                        nearestNodeRouteSteps=route.size();
                    }
                }
                // Compare the effort to reach real prey with known plant food.
                // Nearby safe stock remains preferred; hunting is not gated
                // on every plant node in the entire world being exhausted.
                auto hunt=bestHuntDecisionAtPosition(world,self,authoritativePosition);
                if(hunt.intent==CivilizationIntent::Hunt){
                    const auto* animal=findSubsistenceAnimal(world,hunt.resourceNode);
                    const int huntDistance=animal
                        ?manhattan(authoritativePosition,animal->position):1000000;
                    if(nearestNode==nullptr ||huntDistance+3<nearestNodeDistance){
                        hunt.utility=socialClamp01(0.80+0.20*need);
                        return hunt;
                    }
                }
                // AL-1: this is ALREADY the resident's legitimate urgent
                // Food Gather goal, not an optional competing AI. Once Core
                // has identified the nearest REACHABLE source, let firsthand
                // completed Gather outcomes distinguish equally accessible
                // real sources. A short <=2-cell detour is the hard bound;
                // survival Retrieve/Hunt, bodily urgency and Core navigation
                // authority remain untouched. No memory => exact old choice.
                if(nearestNode!=nullptr &&applyFirsthandSourceLearning
                   &&material==MaterialKind::PlantFood){
                    const auto outcomes=buildResidentResourceOutcomeIndex(
                        self,world.minute);
                    if(!outcomes.entries.empty()){
                        const std::string key="Civilization:Gather:PlantFood";
                        const auto nearestExperience=outcomes.find(
                            nearestNode->id,key);
                        double bestScore=nearestExperience.utilityAdjustment;
                        for(const ResourceNode& node:world.resourceNodes){
                            if(node.id==0 ||node.quantity<=0
                               ||node.material!=material
                               ||node.id==nearestNode->id) continue;
                            const GridPos nodePos=
                                civilizationDecisionResourcePosition(world,node);
                            const std::int64_t distance=
                                urgentSurvivalChebyshevDistance(nodePos,authoritativePosition);
                            if(distance>nearestNodeDistance+2
                               ||distance>UrgentSurvivalKnownResourceRadiusGrid)
                                continue;
                            const auto experience=outcomes.find(node.id,key);
                            const double score=experience.utilityAdjustment
                                -0.025*static_cast<double>(
                                    distance-nearestNodeDistance);
                            if(score<=bestScore+1e-12) continue;
                            GridPos access{};
                            std::vector<GridPos> route;
                            if(!resolveCivilizationResourceAccessGridPosition(
                                   world,node.id,access)
                               ||!buildCoreGroundRoute(
                                   world,authoritativePosition,access,1,route))
                                continue;
                            // Coordinate distance is only a cheap screen.
                            // The existing two-cell survival detour budget
                            // must cover actual walked Core route steps.
                            if(route.size()>nearestNodeRouteSteps+2) continue;
                            nearestNode=&node;
                            bestScore=score;
                        }
                    }
                }
                if(nearestNode!=nullptr){
                    result.intent=CivilizationIntent::Gather;
                    // This resident has no carried provision. One real unit
                    // is the prerequisite for their selected Eat/Drink goal.
                    result.gatherGoalTarget=1;
                    if(material==MaterialKind::PlantFood)
                        result.gatherHungerAtSelection=socialClamp01(need);
                    result.utility=socialClamp01(0.80+0.20*need);
                    result.resourceNode=nearestNode->id;
                    result.material=material;
                    result.item=ItemKind::RawMaterial;
                    result.quantity=2+static_cast<int>(
                        2.0*clampCivilization01(
                            self.civilization.gatheringSkill));
                    return result;
                }
            }

            // Known provision is exhausted. Ordinary need-driven exploration
            // stays local, but critical hunger/thirst expands beyond a dense
            // already-explored envelope instead of yielding to toilet/Idle.
            const ResourceExplorationOpportunity opportunity=
                need>=CriticalSurvivalPreemptThreshold
                    ? chooseCriticalResourceExplorationOpportunity(
                        world,self.id,material,authoritativePosition)
                    : chooseResourceExplorationOpportunity(
                        world,self.id,material,authoritativePosition);
            if(opportunity.available){
                result.intent=CivilizationIntent::Explore;
                result.utility=socialClamp01(0.82+0.18*need);
                result.material=material;
                result.item=ItemKind::RawMaterial;
            }
            return result;
        };

    const CivilizationUtilityDecision hunger=provisionDecision(
        Goal::Eat,MaterialKind::PlantFood,self.needs.hunger);
    const CivilizationUtilityDecision thirst=provisionDecision(
        Goal::Drink,
        MaterialKind::Water,
        provisionNeedForMaterial(self,MaterialKind::Water));

    // Thirst wins exact ties because the production thirst decay is steeper.
    if(thirst.intent!=CivilizationIntent::None
       && (hunger.intent==CivilizationIntent::None
           || thirst.utility>hunger.utility+1e-12
           || std::abs(thirst.utility-hunger.utility)<=1e-12)){
        return thirst;
    }
    return hunger;
}

// Compatibility wrapper retained for callers/tests that do not own a runtime
// position. Production scheduling uses the authoritative resident position.
inline CivilizationUtilityDecision urgentSurvivalProvisionGatherDecision(
    const World& world,
    const Character& self)
{
    // Compatibility-only wrapper for callers/tests that do not own an
    // authoritative runtime position. Preserve the historical "first
    // settlement stockpile" reference when available; production scheduling
    // always calls urgentSurvivalProvisionDecisionAtPosition() with the actual
    // resident position.
    const GridPos reference=!world.storageSites.empty()
        ? world.storageSites.front().pos
        : civilizationSanitationReferencePosition(world);
    return urgentSurvivalProvisionDecisionAtPosition(
        world,self,reference);
}

inline UnifiedUtilityDecision choosePhysicalSocialUtilityDecision(
    const World& world,
    const Character& self,
    const RelationshipBook& relationships,
    double minimumSocialUtility = 0.18)
{
    const auto physical=bestPhysicalUtility(world,self);
    const SocialUtilityDecision social=
        chooseSocialUtilityDecision(world,self,relationships);

    UnifiedUtilityDecision decision;
    decision.physicalGoal=physical.first;
    decision.social=social;

    if(social.intent!=SocialIntent::None
       && social.utility>=minimumSocialUtility
       && social.utility>physical.second*1.05){
        decision.kind=UnifiedDecisionKind::Social;
        decision.utility=social.utility;
    }else{
        decision.kind=UnifiedDecisionKind::Physical;
        decision.utility=physical.second;
    }
    return decision;
}

inline UnifiedUtilityDecision chooseUnifiedUtilityDecisionAtPosition(
    const World& world,
    const Character& self,
    const RelationshipBook& relationships,
    GridPos authoritativePosition,
    double minimumSocialUtility = 0.18,
    double minimumCivilizationUtility = 0.14,
    const SettlementPopulation* population=nullptr,
    const SocialKnowledgeBook* socialKnowledge=nullptr,
    const HouseholdBook* households=nullptr) {

    UnifiedUtilityDecision decision=
        choosePhysicalSocialUtilityDecision(
            world,self,relationships,minimumSocialUtility);

    const CivilizationUtilityDecision survivalProvision =
        urgentSurvivalProvisionDecisionAtPosition(
            world,self,authoritativePosition);

    // A missing critical provision is part of survival, not optional progress.
    // Prefer Retrieve/Gather from known supply; if none exists, allow a real
    // Explore context before the normal rule that urgent Needs suppresses
    // civilization. Trait/preference bias is intentionally skipped here.
    if (survivalProvision.intent != CivilizationIntent::None) {
        decision.kind = UnifiedDecisionKind::Civilization;
        decision.civilization = survivalProvision;
        decision.utility = survivalProvision.utility;
        return decision;
    }

    // Use the same work eligibility as the Core action issuer. An optional
    // work choice that cannot be issued must not hide an eligible physical
    // or social choice. The urgent provision path above is unchanged.
    if(!lifeStageProfile(self.lifeStage).canWork) return decision;

    // Regular civilization evaluation is materially more expensive than the
    // physical/social arbitration above (resource/facility/settlement scans).
    // It is only useful when it is actually allowed to compete.
    const CivilizationUtilityDecision civilization =
        chooseDispositionAwareCivilizationDecisionAtPosition(
            world,self,authoritativePosition,population,
            socialKnowledge,households);
    decision.civilization = civilization;

    // Survival is still dominant. Civilization competes only while all Needs
    // are below the urgent threshold, and must beat the existing winner by a
    // margin rather than constantly interrupting life/social behavior.
    if (maximumResidentNeed(self) < 0.74 &&
        civilization.intent != CivilizationIntent::None &&
        civilization.utility >= minimumCivilizationUtility &&
        civilization.utility > decision.utility * 1.08) {
        decision.kind = UnifiedDecisionKind::Civilization;
        decision.utility = civilization.utility;
    }

    return decision;
}

inline UnifiedUtilityDecision chooseUnifiedUtilityDecision(
    const World& world,
    const Character& self,
    const RelationshipBook& relationships,
    double minimumSocialUtility = 0.18,
    double minimumCivilizationUtility = 0.14) {
    return chooseUnifiedUtilityDecisionAtPosition(
        world,
        self,
        relationships,
        civilizationSanitationReferencePosition(world),
        minimumSocialUtility,
        minimumCivilizationUtility);
}

} // namespace lifelens

