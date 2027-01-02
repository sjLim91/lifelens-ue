#pragma once

#include <cmath>
#include <optional>

#include "AutonomousExperimentPlanner.h"

namespace lifelens {

// A read-only replan review for the SAME resident's existing experiment.
// Fresh Core context is required at every review; an earlier successful
// proposal is NEVER a Core action receipt or proof of completed work.
enum class AutonomousExperimentContinuationStatus {
    InvalidPreviousProposal,
    InvalidCurrentContext,
    DeadlineExpired,
    GoalAlreadySatisfied,
    NoSafeAlternative,
    PreviousAlternativeStillPreferred,
    ReplanToFreshAlternative
};

struct AutonomousExperimentContinuation {
    AutonomousExperimentContinuationStatus status=
        AutonomousExperimentContinuationStatus::InvalidCurrentContext;
    std::optional<AutonomousExperimentAlternative> currentBest;
    int reviewedMinute=-1;
    // No execute/commit authority: the native Core decision, action token,
    // inventory and physical validator remain authoritative.
};

inline bool sameAutonomousExperimentAlternative(
    const AutonomousExperimentAlternative& a,
    const AutonomousExperimentAlternative& b)
{
    return identicalAutonomousExperimentSteps(a.steps,b.steps)
        &&a.effortUnits==b.effortUnits
        &&std::isfinite(a.riskProxy)
        &&std::isfinite(a.preferenceScore)
        &&a.riskProxy==b.riskProxy
        &&a.preferenceScore==b.preferenceScore;
}

inline AutonomousExperimentContinuation reviewAutonomousExperimentContinuation(
    const World& world,const RelationshipBook& relationships,
    const CognitiveRequest& freshRequest,
    const AutonomousGoalCandidate& goal,
    const AutonomousExperimentOptions& priorOptions,
    const AutonomousExperimentAlternative& selectedBefore,
    const AutonomousExperimentBudget& budget={})
{
    AutonomousExperimentContinuation out;
    out.reviewedMinute=world.minute;
    if(!validAutonomousExperimentBudget(budget)) return out;
    // The prior selected plan must have actually been in the trusted
    // *candidate* receipt. Neither an arbitrary injected step nor a forged
    // improvement in risk/utility may be carried forward.
    if(priorOptions.status!=AutonomousExperimentStatus::CandidatesOnly
       ||priorOptions.actor==0 ||priorOptions.actor!=goal.actor
       ||priorOptions.contextFingerprint==0
       ||priorOptions.issuedWorldSeed!=world.seed
       ||priorOptions.issuedPopulationSeed!=world.populationSeed
       ||priorOptions.issuedGenerationVersion!=world.generationVersion
       ||priorOptions.minute<0
       ||priorOptions.minute>world.minute
       ||goal.createdMinute>priorOptions.minute
       ||goal.expiresMinute<priorOptions.minute
       ||std::none_of(priorOptions.alternatives.begin(),
            priorOptions.alternatives.end(),
            [&](const AutonomousExperimentAlternative& alternative){
                return sameAutonomousExperimentAlternative(
                    alternative,selectedBefore);
            })){
        out.status=AutonomousExperimentContinuationStatus::InvalidPreviousProposal;
        return out;
    }
    if(freshRequest.actor!=priorOptions.actor
       ||freshRequest.minute!=world.minute
       ||freshRequest.trigger==CognitiveTriggerKind::None){
        out.status=AutonomousExperimentContinuationStatus::InvalidCurrentContext;
        return out;
    }
    // A real Core-issued request (Simulation::observeCognitiveRequest) binds
    // its world/population/generation lineage in the request. Any supplied
    // lineage must match the CURRENT World; a bare buildCognitiveRequest view
    // omits it. The legacy context comparison used by compose rebuilds an
    // authoritative request without lineage fields, so verify and clear them
    // on this read-only copy (issued option lineage is taken from `world`).
    CognitiveRequest contextView=freshRequest;
    if(contextView.worldSeed!=0
       ||contextView.populationSeed!=0
       ||contextView.generationVersion!=0){
        if(contextView.worldSeed!=world.seed
           ||contextView.populationSeed!=world.populationSeed
           ||contextView.generationVersion!=world.generationVersion){
            out.status=AutonomousExperimentContinuationStatus::InvalidCurrentContext;
            return out;
        }
        contextView.worldSeed=0;
        contextView.populationSeed=0;
        contextView.generationVersion=0;
    }
    if(world.minute>goal.expiresMinute){
        out.status=AutonomousExperimentContinuationStatus::DeadlineExpired;
        return out;
    }
    // Goal validation binds createdMinute to the CURRENT Core request.
    // Renew only the context issue minute for this read-only query. The
    // original goal predicates, target and ABSOLUTE expiration survive;
    // no silent 24h deadline extension and no stale resident memories.
    auto reconsideredGoal=goal;
    reconsideredGoal.createdMinute=world.minute;
    const auto fresh=composeAutonomousExperimentOptions(
        world,relationships,contextView,reconsideredGoal,budget);
    if(fresh.status==AutonomousExperimentStatus::RejectedContext
       ||fresh.status==AutonomousExperimentStatus::RejectedGoal
       ||fresh.status==AutonomousExperimentStatus::InvalidBudget){
        out.status=AutonomousExperimentContinuationStatus::InvalidCurrentContext;
        return out;
    }
    if(fresh.status==AutonomousExperimentStatus::AlreadySatisfied){
        // It might have been satisfied by some OTHER action; this is not
        // evidence that the previously selected action succeeded.
        out.status=AutonomousExperimentContinuationStatus::GoalAlreadySatisfied;
        return out;
    }
    if(fresh.status!=AutonomousExperimentStatus::CandidatesOnly
       ||fresh.alternatives.empty()){
        out.status=AutonomousExperimentContinuationStatus::NoSafeAlternative;
        return out;
    }

    // Always re-evaluate from current Core truth; no old risk/effort score,
    // stale resource, target availability or personal belief is trusted.
    out.currentBest=fresh.alternatives.front();
    const bool stillTheBest=identicalAutonomousExperimentSteps(
        selectedBefore.steps,out.currentBest->steps);
    out.status=stillTheBest
        ?AutonomousExperimentContinuationStatus::PreviousAlternativeStillPreferred
        :AutonomousExperimentContinuationStatus::ReplanToFreshAlternative;
    return out;
}

} // namespace lifelens
