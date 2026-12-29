#include <iostream>
#include <string>

#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/CoreNavigation.h"
#include "lifelens/ResidentCognitiveTeachingPreference.h"

using namespace lifelens;

#define CHECK(expr) do { \
    if(!(expr)){ \
        std::cerr<<"CHECK failed: " #expr<<" line "<<__LINE__<<'\n'; \
        return false; \
    } \
} while(false)

enum class TeachingCustody { None, Teacher, Learner, Unrelated };

// Consume a genuine ordinary teaching token at its existing deadline.
// Native, external ticking and direct external acknowledgement must agree.
static bool expiredLessonOwnsOnlyItsApproach(
    const SimulationStateSnapshot& issued,CharacterId teacher,CharacterId pupil)
{
    for(int mode=0;mode<3;++mode)for(int arm=0;arm<4;++arm){
        auto state=issued;
        auto& rt=state.runtime.at(teacher);
        const auto token=rt.pendingContext.token;
        CHECK(token &&rt.pendingContext.kind==ContextActionKind::KnowledgeTeaching
            &&rt.pendingContext.knowledgeTeachingTechnique!=TechniqueId::None);
        state.world.minute=rt.pendingContext.issuedMinute
            +contextActionTimeoutMinutes(rt.pendingContext.kind);
        rt.navigationHasTarget=true;
        rt.navigationArrived=false;
        rt.navigationTarget=arm==1?GridPos{0,3}:rt.pendingContext.targetPos;
        rt.navigationArrivalRadius=arm==2?0:1;
        rt.navigationRoute={arm==1?GridPos{0,1}:rt.pendingContext.targetPos};
        rt.navigationRouteIndex=0;
        if(arm==3){
            rt.goal=Goal::Drink;rt.plan={{ActionType::EmergencyUse,0,4}};rt.actionIndex=0;
        }
        Simulation sim(22);std::string error;
        CHECK(sim.restoreSnapshot(state,&error));
        sim.setExternalPhysicalExecution(mode!=0);
        int lessons=0;
        sim.onCoreContextOutcome([&](const auto& e){
            if(e.kind==ContextActionKind::KnowledgeTeaching)++lessons;
        });
        if(mode==2){
            CHECK(!sim.completeExternalContextAction(teacher,token,rt.pos));
            CHECK(!sim.completeExternalContextAction(teacher,token,rt.pos));
        }else sim.step();
        auto end=sim.captureSnapshot();const auto& remaining=end.runtime.at(teacher);
        CHECK(!remaining.pendingContext.active() &&lessons==0);
        CHECK(remaining.navigationHasTarget==(arm!=0));
        if(arm!=0){
            CHECK(remaining.navigationArrivalRadius==rt.navigationArrivalRadius);
            CHECK(sameGridPos(remaining.navigationTarget,rt.navigationTarget));
            CHECK(remaining.navigationRoute.size()==1
                &&sameGridPos(remaining.navigationRoute[0],rt.navigationRoute[0]));
        }
        if(arm==3)CHECK(remaining.goal==Goal::Drink &&remaining.plan.size()==1
            &&remaining.plan[0].type==ActionType::EmergencyUse &&remaining.plan[0].remainingTicks==4);
        CHECK(cognitiveCharacter(sim.world(),pupil)->civilization.knowledge.level(
            TechniqueId::SharpFlake)==KnowledgeLevel::Unknown);
    }
    return true;
}

static bool runTeachingWindowScenario(
    bool nearEnough,
    bool boundaryMinute,
    bool busyTeacher=false,
    TeachingCustody custody=TeachingCustody::None, bool alternative=false,
    bool custodyAfterIssue=false, bool lateRest=false)
{
    Simulation sim(818181);
    sim.setupNewGame();
    SimulationStateSnapshot snapshot=sim.captureSnapshot();
    CHECK(snapshot.world.characters.size()>=2);

    const CharacterId teacherId=snapshot.world.characters[0].id;
    const CharacterId learnerId=snapshot.world.characters[1].id;
    const auto alternateId=alternative?snapshot.world.characters.at(2).id:CharacterId{};

    for(Character& resident:snapshot.world.characters){
        resident.needs={0.05,0.05,0.05,0.05,0.05};
        resident.civilization.character=resident.id;
        if(resident.id!=learnerId && resident.id!=alternateId){
            resident.civilization.knowledge.learn(
                TechniqueId::SharpFlake,
                KnowledgeLevel::Reproducible,
                0.90);
        }
    }
    snapshot.world.characters[0].civilization.knowledge.learn(
        TechniqueId::SharpFlake,
        KnowledgeLevel::Mastered,
        0.99);

    for(auto& [id,runtime]:snapshot.runtime){
        runtime.goal=Goal::Idle;
        runtime.plan.clear();
        runtime.pendingContext.clear();
        runtime.penaltyUntilMinute=0;
        runtime.navigationRoute.clear();
        runtime.navigationRouteIndex=0;
        runtime.navigationHasTarget=false;
        runtime.navigationArrived=false;
        runtime.navigationRouteFailed=false;
    }

    snapshot.runtime[teacherId].pos=lateRest?GridPos{-8,0}:GridPos{0,0};
    if(busyTeacher){
        snapshot.runtime[teacherId].plan.push_back(
            {ActionType::Idle,0,120});
    }
    snapshot.runtime[learnerId].pos=
        nearEnough
            ? GridPos{1,0}
            : GridPos{SettlementServiceRadiusGrid*3,0};
    snapshot.world.minute=
        boundaryMinute
            ? KnowledgeTeachingDecisionIntervalMinutes-1
            : KnowledgeTeachingDecisionIntervalMinutes-2;

    if(alternative)snapshot.runtime.at(alternateId).pos={1,0};
    CharacterId carrier=0;
    constexpr CharacterId childId=7002;
    constexpr SanitationSiteId siteId=7001;
    const GridPos returnOrigin{0,3};
    if(custody!=TeachingCustody::None){
        carrier=custody==TeachingCustody::Teacher
            ?teacherId:(custody==TeachingCustody::Learner?learnerId:snapshot.world.characters.at(2).id);
        const auto otherParent=carrier==learnerId?teacherId:learnerId;
        auto& carry=snapshot.runtime.at(carrier);
        const auto contact=custody==TeachingCustody::Teacher
            ?GridPos{0,0}:(custody==TeachingCustody::Learner?GridPos{1,0}:GridPos{5,0});
        carry.pos=contact;
        // The early resume gate waits; the next ordinary planning boundary
        // can resume custody before discretionary work.
        for(auto& resident:snapshot.world.characters)
            if(resident.id==carrier)resident.needs.sleep=0.74;
        Character child;
        child.id=childId;
        child.name="Carried child";
        child.alive=true;
        child.hasBirthMinute=true;
        child.birthMinute=snapshot.world.minute;
        child.parentIds={carrier,otherParent};
        child.civilization.character=childId;
        // In the new learner-custody control use an actual infant; setting
        // metabolism alone does not set the age stage. Keep the older
        // teacher/unrelated control inputs unchanged.
        if(custody==TeachingCustody::Learner)child.lifeStage=LifeStage::Baby;
        applyLifeStageProfile(child,LifeStage::Baby);
        child.needs={0.05,0.05,0.05,0.05,0.05};
        snapshot.world.characters.push_back(child);
        snapshot.runtime[childId].pos=contact;
        CHECK(snapshot.genealogy.registerBirth(childId,carrier,otherParent));
        PrimitiveSanitationSite site;
        site.id=siteId;
        site.pos=contact;
        site.establishedBy=carrier;
        site.establishedMinute=snapshot.world.minute;
        snapshot.world.primitiveSanitationSites.push_back(site);
        snapshot.runtime.at(carrier).dependentEscort=
            {childId,returnOrigin,siteId,snapshot.world.minute,true};
    }

    // Exercise a real lesson issued while the learner was free, then restore
    // it with a newly acquired, genuine dependent-return obligation.
    const auto deferredEscort=custodyAfterIssue
        ?snapshot.runtime.at(learnerId).dependentEscort:DependentEscortState{};
    if(custodyAfterIssue)snapshot.runtime.at(learnerId).dependentEscort.clear();
    std::string error;
    CHECK(sim.restoreSnapshot(snapshot,&error));
    CHECK(error.empty());

    if(custody==TeachingCustody::Learner){
        CHECK(cognitiveCharacter(sim.world(),childId)->lifeStage==LifeStage::Baby);
        CHECK(!societyCanLearnTechnique(*cognitiveCharacter(sim.world(),childId)));
        CHECK(societyCanLearnTechnique(*cognitiveCharacter(sim.world(),learnerId)));
    }
    Character* teacher=nullptr;
    Character* learner=nullptr;
    for(Character& resident:sim.world().characters){
        if(resident.id==teacherId) teacher=&resident;
        if(resident.id==learnerId) learner=&resident;
    }
    CHECK(teacher!=nullptr);
    CHECK(learner!=nullptr);

    Relationship& learnerToTeacher=
        sim.relationships().getOrCreate(learnerId,teacherId);
    learnerToTeacher.trust=1.0;
    learnerToTeacher.respect=1.0;
    learnerToTeacher.familiarity=1.0;
    learnerToTeacher.comfort=1.0;

    if(alternative){
        auto& trust=sim.relationships().getOrCreate(alternateId,teacherId);
        trust.trust=trust.respect=trust.familiarity=trust.comfort=1;
    }
    CHECK(registerTechniqueOrigin(
        sim.socialKnowledge(),
        *teacher,
        TechniqueId::SharpFlake,
        sim.world().minute,
        CivilizationEventType::Crafted,
        sim.world().seed)!=nullptr);

    sim.step();

    const PendingContextActionObservation pending=
        sim.observePendingContextAction(teacherId);
    if(lateRest){
        // The original travel and class token are issued by Core, not injected.
        // Only fatigue changes after admission. No forced sleep, route, or ACK.
        CHECK(pending.active &&pending.targetResident==learnerId
            &&pending.technique==TechniqueId::SharpFlake);
        learner->needs.sleep=.96;
        std::vector<CoreContextOutcomeEvent> attempts;
        sim.onCoreContextOutcome([&](const auto& e){
            if(e.kind==ContextActionKind::KnowledgeTeaching &&e.token==pending.token)attempts.push_back(e);
        });
        bool replayed=false, closed=false;
        for(int minute=0;minute<30 &&!closed;++minute){
            const auto before=sim.captureSnapshot();
            const auto& pupil=before.runtime.at(learnerId);
            const bool resting=pupil.goal==Goal::Sleep &&pupil.announced &&pupil.navigationArrived
                &&pupil.actionIndex<pupil.plan.size()
                &&pupil.plan[pupil.actionIndex].type==ActionType::EmergencyUse;
            const double sleepBefore=cognitiveCharacter(sim.world(),learnerId)->needs.sleep;
            if(resting &&!replayed){
                std::vector<std::uint8_t> bytes;SimulationStateSnapshot copy;
                CHECK(encodeSimulationSnapshot(before,bytes,&error));
                CHECK(decodeSimulationSnapshot(bytes,copy,&error));
                CHECK(sim.restoreSnapshot(copy,&error));replayed=true;
                Simulation remote(22);CHECK(remote.restoreSnapshot(copy,&error));
                remote.setExternalPhysicalExecution(true);
                int remoteReceipts=0;remote.onCoreContextOutcome([&](const auto&){++remoteReceipts;});
                CHECK(!contextActionNearTarget(copy.runtime.at(teacherId).pos,pupil.pos,1));
                CHECK(!remote.completeExternalContextAction(teacherId,pending.token,pupil.pos));
                CHECK(remoteReceipts==0 &&remote.observePendingContextAction(teacherId).token==pending.token);
            }
            sim.step();
            const auto after=sim.captureSnapshot();
            if(after.runtime.at(teacherId).pendingContext.token!=pending.token){
                closed=true;
                CHECK(resting &&replayed);
                CHECK(contextActionNearTarget(after.runtime.at(teacherId).pos,
                    after.runtime.at(learnerId).pos,1));
                const auto* student=cognitiveCharacter(sim.world(),learnerId);
                CHECK(student->needs.sleep<sleepBefore);
                CHECK(attempts.size()==1 &&attempts[0].code==CoreContextOutcomeCode::TeachingRejected
                    &&attempts[0].actor==teacherId &&attempts[0].target==learnerId);
                const auto tokenKey="core-context-token:"+std::to_string(pending.token);
                const auto tokenMemories=[&](CharacterId id){
                    int count=0;for(const auto& m:cognitiveCharacter(sim.world(),id)->memory.entries)
                        if(m.where==tokenKey &&m.sourceCharacter==id &&m.witnessed)++count;
                    return count;
                };
                CHECK(tokenMemories(teacherId)==1 &&tokenMemories(learnerId)==0);
                // As with a failed awake lesson, the teacher finished the
                // physical attempt. Do not leave that resident's old approach
                // open or immediately spin up another task at the same minute.
                const auto& teacherState=after.runtime.at(teacherId);
                CHECK(teacherState.goal==Goal::Idle &&teacherState.plan.size()==1
                    &&teacherState.plan.front().type==ActionType::Idle
                    &&!teacherState.navigationHasTarget);
                CHECK(after.runtime.at(teacherId).socialCooldownUntilMinute==attempts.front().minute+20);
                CHECK(student->civilization.knowledge.level(TechniqueId::SharpFlake)
                    ==KnowledgeLevel::Unknown);
                sim.setExternalPhysicalExecution(true);
                CHECK(!sim.completeExternalContextAction(teacherId,pending.token,
                    after.runtime.at(teacherId).pos));
                CHECK(attempts.size()==1 &&tokenMemories(teacherId)==1);
            }
        }
        CHECK(closed);
        return true;
    }
    if(custodyAfterIssue){
        CHECK(pending.active &&pending.kind==ContextActionKind::KnowledgeTeaching);
        CHECK(pending.targetResident==learnerId &&deferredEscort.active());
        auto interrupted=sim.captureSnapshot();
        CHECK(expiredLessonOwnsOnlyItsApproach(interrupted,teacherId,learnerId));
        CHECK(!interrupted.runtime.at(learnerId).dependentEscort.active());
        interrupted.runtime.at(learnerId).dependentEscort=deferredEscort;
        interrupted.runtime.at(learnerId).dependentEscort.startedMinute=interrupted.world.minute;
        CHECK(sim.restoreSnapshot(interrupted,&error));
        Simulation external(22);
        CHECK(external.restoreSnapshot(interrupted,&error));
        external.setExternalPhysicalExecution(true);
        int externalLessons=0;
        external.onCoreContextOutcome([&](const auto& event){
            if(event.kind==ContextActionKind::KnowledgeTeaching)++externalLessons;
        });
        CHECK(!external.completeExternalContextAction(teacherId,pending.token,{0,0}));
        CHECK(!external.completeExternalContextAction(teacherId,pending.token,{0,0}));
        CHECK(externalLessons==0);
        // The teacher's original lesson approached within one cell. A path to
        // the very same tile at radius zero belongs to a different movement.
        for(bool externalMode:{false,true}){
            for(int radius:{0,1}){
                auto routed=interrupted;
                auto& rt=routed.runtime.at(teacherId);
                rt.navigationHasTarget=true;
                rt.navigationTarget=rt.pendingContext.targetPos;
                rt.navigationArrivalRadius=radius;
                rt.navigationRoute={rt.navigationTarget};
                rt.navigationRouteIndex=0;
                rt.navigationArrived=false;
                Simulation independent(22);
                CHECK(independent.restoreSnapshot(routed,&error));
                if(externalMode){
                    independent.setExternalPhysicalExecution(true);
                    CHECK(!independent.completeExternalContextAction(
                        teacherId,pending.token,rt.pos));
                }else independent.step();
                const auto result=independent.captureSnapshot();
                const auto& teacherRuntime=result.runtime.at(teacherId);
                CHECK(teacherRuntime.pendingContext.token!=pending.token);
                CHECK(teacherRuntime.navigationHasTarget==(radius==0));
                if(radius==0){
                    CHECK(teacherRuntime.navigationArrivalRadius==0);
                    CHECK(sameGridPos(teacherRuntime.navigationTarget,rt.navigationTarget));
                    CHECK(teacherRuntime.navigationRoute.size()==1);
                    CHECK(sameGridPos(teacherRuntime.navigationRoute[0],rt.navigationTarget));
                }
                CHECK(result.runtime.at(learnerId).dependentEscort.child==childId);
                CHECK(cognitiveCharacter(independent.world(),learnerId)
                    ->civilization.knowledge.level(TechniqueId::SharpFlake)==KnowledgeLevel::Unknown);
            }
        }
        CHECK(cognitiveCharacter(external.world(),learnerId)->civilization.knowledge.level(
            TechniqueId::SharpFlake)==KnowledgeLevel::Unknown);
        // No teaching attempt, understanding failure, or observation by a
        // caregiver already committed to returning a child at settlement.
        std::vector<CoreContextOutcomeEvent> lessons;
        sim.onCoreContextOutcome([&](const auto& event){
            if(event.kind==ContextActionKind::KnowledgeTeaching)lessons.push_back(event);
        });
        sim.step();
        const auto after=sim.captureSnapshot();
        CHECK(lessons.empty());
        CHECK(after.runtime.at(teacherId).pendingContext.token!=pending.token);
        CHECK(!after.runtime.at(teacherId).navigationHasTarget);
        CHECK(cognitiveCharacter(sim.world(),learnerId)->civilization.knowledge.level(
            TechniqueId::SharpFlake)==KnowledgeLevel::Unknown);
        CHECK(after.runtime.at(learnerId).dependentEscort.child==childId);
        CHECK(sameGridPos(after.runtime.at(learnerId).pos,after.runtime.at(childId).pos));
        sim.setExternalPhysicalExecution(true);
        CHECK(!sim.completeExternalContextAction(teacherId,pending.token,{0,0}));
        CHECK(lessons.empty());
        return true;
    }
    if(custody==TeachingCustody::Teacher || custody==TeachingCustody::Learner){
        // Both participants need a discretionary slot for a formal lesson;
        // mere proximity during a compulsory return trip is not one.
        if(alternative){
            CHECK(pending.active && pending.kind==ContextActionKind::KnowledgeTeaching);
            CHECK(pending.targetResident==alternateId);
        }else if(custody==TeachingCustody::Teacher){
            CHECK(!pending.active);
        }else{
            CHECK(!pending.active || pending.kind!=ContextActionKind::KnowledgeTeaching);
        }
        CHECK(sim.captureSnapshot().runtime.at(carrier).dependentEscort.active());
        std::vector<CoreContextOutcomeEvent> lessons;
        sim.onCoreContextOutcome([&](const auto& event){
            if(event.kind==ContextActionKind::KnowledgeTeaching)lessons.push_back(event);
        });
        sim.step();
        const auto after=sim.captureSnapshot();
        const auto& returnLeg=after.runtime.at(carrier).pendingContext;
        CHECK(returnLeg.kind==ContextActionKind::Parenting);
        CHECK(returnLeg.parentingAction==ParentingAction::ToiletAssist);
        CHECK(returnLeg.parentingTarget==childId);
        CHECK(returnLeg.civilization.quantity==2);
        CHECK(sameGridPos(returnLeg.targetPos,returnOrigin));
        CHECK(sameGridPos(after.runtime.at(carrier).pos,after.runtime.at(childId).pos));
        CHECK(sim.world().primitiveSanitationSites.back().useCount==0);
        CHECK(learner->civilization.knowledge.level(TechniqueId::SharpFlake)==KnowledgeLevel::Unknown);
        if(alternative){
            CHECK(lessons.size()==1 && lessons[0].actor==teacherId &&
                lessons[0].target==alternateId && lessons[0].token==pending.token);
            const auto result=lessons[0].code;
            CHECK(result==CoreContextOutcomeCode::TeachingAdvanced ||
                result==CoreContextOutcomeCode::TeachingComprehensionFailed ||
                result==CoreContextOutcomeCode::TeachingClarityFailed);
            const auto level=cognitiveCharacter(sim.world(),alternateId)->civilization.knowledge.level(
                TechniqueId::SharpFlake);
            const auto expected=result==CoreContextOutcomeCode::TeachingAdvanced
                ?KnowledgeLevel::Hypothesized
                :(result==CoreContextOutcomeCode::TeachingComprehensionFailed
                    ?KnowledgeLevel::Observed:KnowledgeLevel::Unknown);
            CHECK(level==expected);
            CHECK(!sim.completeExternalContextAction(teacherId,pending.token,{0,0}));
            CHECK(lessons.size()==1);
        }else{
            CHECK(lessons.empty());
        }
    }else if(boundaryMinute && nearEnough && !busyTeacher){
        CHECK(pending.active);
        CHECK(pending.kind==ContextActionKind::KnowledgeTeaching);
        CHECK(pending.targetResident==learnerId);
        CHECK(pending.technique==TechniqueId::SharpFlake);
        // The selection alone was not a lesson. Only the Core's physical
        // completion can report actual learning or a real learning failure.
        std::vector<CoreContextOutcomeEvent> evidence;
        sim.onCoreContextOutcome([&](const CoreContextOutcomeEvent& event){
            evidence.push_back(event);
        });
        sim.setExternalPhysicalExecution(true);
        CHECK(sim.completeExternalContextAction(
            teacherId,pending.token,{0,0}));
        CHECK(evidence.size()==1);
        CHECK(evidence.front().actor==teacherId);
        CHECK(evidence.front().target==learnerId);
        CHECK(evidence.front().token==pending.token);
        CHECK(evidence.front().kind==ContextActionKind::KnowledgeTeaching);
        CHECK(coreContextOutcomeActualSuccess(evidence.front().code)
              ||coreContextOutcomeActualFailure(evidence.front().code));
        CHECK(!sim.completeExternalContextAction(
            teacherId,pending.token,{0,0}));
        CHECK(evidence.size()==1);
    }else{
        CHECK(
            !pending.active
            || pending.kind!=ContextActionKind::KnowledgeTeaching);
    }
    return true;
}

static bool runCognitiveTeachingPreferenceScenario(bool disconnected=false,bool movingIntoContact=false)
{
    Simulation sim(818188);
    sim.setupNewGame();
    auto snapshot=sim.captureSnapshot();
    CHECK(snapshot.world.characters.size()>=3);
    const CharacterId teacher=snapshot.world.characters[0].id;
    const CharacterId learnerA=snapshot.world.characters[1].id;
    const CharacterId learnerB=snapshot.world.characters[2].id;

    for(auto& resident:snapshot.world.characters){
        resident.needs={0.04,0.04,0.04,0.04,0.04};
        resident.civilization.character=resident.id;
        resident.civilization.knowledge=KnowledgeState{};
    }
    auto& source=snapshot.world.characters[0];
    source.civilization.knowledge.learn(
        TechniqueId::SharpFlake,KnowledgeLevel::Mastered,0.99);
    source.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::Flint,8,0.6,1.0
    });
    for(auto& entry:snapshot.runtime){
        auto& runtime=entry.second;
        runtime.goal=Goal::Idle;
        runtime.plan.clear();
        runtime.pendingContext.clear();
        runtime.penaltyUntilMinute=0;
        runtime.navigationRoute.clear();
        runtime.navigationRouteIndex=0;
        runtime.navigationHasTarget=false;
        runtime.navigationArrived=false;
        runtime.navigationRouteFailed=false;
    }
    snapshot.runtime[teacher].pos={0,0};
    snapshot.runtime[learnerA].pos={1,0};
    snapshot.runtime[learnerB].pos={movingIntoContact ? 5 : 2,0};
    if(disconnected){
        snapshot.runtime[teacher].pos={-498,-265};
        snapshot.runtime[learnerA].pos={-499,-265};
        snapshot.runtime[learnerB].pos={-494,-265};
        std::vector<GridPos> route;
        for(auto id:{teacher,learnerA,learnerB})
            CHECK(coreGroundTraversable(snapshot.world,snapshot.runtime[id].pos));
        CHECK(buildCoreGroundRoute(snapshot.world,snapshot.runtime[teacher].pos,
            snapshot.runtime[learnerA].pos,1,route));
        CHECK(!buildCoreGroundRoute(snapshot.world,snapshot.runtime[teacher].pos,
            snapshot.runtime[learnerB].pos,1,route));
    }
    for(std::size_t i=3;i<snapshot.world.characters.size();++i)
        snapshot.runtime[snapshot.world.characters[i].id].pos={
            SettlementServiceRadiusGrid*4,0};
    snapshot.world.minute=KnowledgeTeachingDecisionIntervalMinutes-1;
    for(const auto learner:{learnerA,learnerB}){
        auto& rel=snapshot.relationships.getOrCreate(learner,teacher);
        rel.trust=1.0;
        rel.respect=1.0;
        rel.familiarity=1.0;
        rel.comfort=1.0;
    }

    CHECK(sim.restoreSnapshot(snapshot));
    Character& liveTeacher=sim.world().characters.front();
    CHECK(registerTechniqueOrigin(
        sim.socialKnowledge(),liveTeacher,TechniqueId::SharpFlake,
        sim.world().minute,CivilizationEventType::Crafted,
        sim.world().seed)!=nullptr);
    snapshot=sim.captureSnapshot();

    Simulation baseline(818188);
    CHECK(baseline.restoreSnapshot(snapshot));
    baseline.step();
    const auto ordinary=baseline.observePendingContextAction(teacher);
    CHECK(ordinary.active);
    CHECK(ordinary.kind==ContextActionKind::KnowledgeTeaching);
    CHECK(ordinary.targetResident==learnerA ||
          ordinary.targetResident==learnerB);
    const CharacterId requested=(disconnected || movingIntoContact) ? learnerB
        : (ordinary.targetResident==learnerA ? learnerB : learnerA);

    Simulation chosen(818188);
    CHECK(chosen.restoreSnapshot(snapshot));
    const CognitiveRequest request=chosen.observeCognitiveRequest(
        teacher,CognitiveTriggerKind::Reflection);
    CognitiveProposal proposal;
    proposal.actor=teacher;
    proposal.intent=CognitiveIntentKind::TeachKnowledge;
    proposal.priority=1.0;
    proposal.targetResident=requested;
    proposal.rationale="teach existing knowledge when feasible";
    CHECK(chosen.acceptCognitiveProposal(
        request,proposal,"local-model-test","digest-test"));
    const auto& journal=chosen.acceptedCognitiveDecisions();
    CHECK(journal.size()==1);
    CHECK(residentCognitiveTeachingPreference(
        chosen.world(),journal,teacher,requested)>0.0);
    CHECK(residentCognitiveTeachingPreference(
        chosen.world(),journal,teacher,requested==learnerA ? learnerB : learnerA)==0.0);
    const auto saved=chosen.captureSnapshot();
    Simulation replay(818188);
    CHECK(replay.restoreSnapshot(saved));
    chosen.step();
    replay.step();
    const auto selected=chosen.observePendingContextAction(teacher);
    CHECK(selected.active);
    CHECK(selected.kind==ContextActionKind::KnowledgeTeaching);
    if(disconnected && selected.targetResident!=learnerA){
        std::cerr<<"Unreachable learner got the teaching action: "
                 <<selected.targetResident<<" (reachable: "<<learnerA<<")\n";
    }
    CHECK(selected.targetResident==(disconnected ? learnerA : requested));
    CHECK(selected.technique==TechniqueId::SharpFlake);
    CHECK(selected.token==replay.observePendingContextAction(teacher).token);
    CHECK(replay.observePendingContextAction(teacher).targetResident
        ==selected.targetResident);
    if(movingIntoContact){
        CHECK(selected.targetResident==learnerB);
        GridPos original{};
        CHECK(chosen.runtimePosition(teacher,original));
        CHECK((original.x==0 && original.y==0));
        const auto started=chosen.captureSnapshot();
        CHECK(contextActionNearTarget(original,{-1,0},1));
        CHECK(!contextActionNearTarget(original,{5,0},1));
        const auto before=started.runtime.at(teacher).pendingContext;
        CHECK(before.token==selected.token);
        CHECK(before.targetPos.x==5 && before.targetPos.y==0);

        // Same supported live target arrived in contact while the admitted
        // action still holds its old destination. This is a controlled
        // checkpoint, not a claimed spontaneous movement in a natural world.
        auto nearby=started;
        nearby.runtime.at(learnerB).pos={-1,0};
        CHECK(coreGroundTraversable(nearby.world,nearby.runtime.at(learnerB).pos));
        // Arrival alone does not make an occupied learner available to switch
        // a running lesson to a different tile. Keep the original token and
        // leave the learner's physiological activity to the normal scheduler.
        {
            auto occupied=nearby;
            auto& learnerRuntime=occupied.runtime.at(learnerB);
            learnerRuntime.goal=Goal::UseToilet;
            learnerRuntime.plan={{ActionType::EmergencyUse,0,2}};
            learnerRuntime.actionIndex=0;
            Simulation control(818188);
            CHECK(control.restoreSnapshot(occupied));
            std::vector<CoreContextOutcomeEvent> early;
            control.onCoreContextOutcome([&](const auto& e){
                if(e.token==selected.token)early.push_back(e);
            });
            control.step();
            const auto held=control.observePendingContextAction(teacher);
            CHECK(early.empty());
            CHECK(held.active && held.token==selected.token && held.targetResident==learnerB);
            CHECK(cognitiveCharacter(control.world(),learnerB)->civilization.knowledge.level(
                TechniqueId::SharpFlake)==KnowledgeLevel::Unknown);
        }
        CHECK(chosen.restoreSnapshot(nearby));
        Simulation continuation(818188);
        CHECK(continuation.restoreSnapshot(nearby));
        std::vector<CoreContextOutcomeEvent> contact;
        std::vector<CoreContextOutcomeEvent> resumed;
        chosen.onCoreContextOutcome([&](const auto& e){if(e.token==selected.token)contact.push_back(e);});
        continuation.onCoreContextOutcome([&](const auto& e){if(e.token==selected.token)resumed.push_back(e);});
        CHECK(cognitiveCharacter(chosen.world(),learnerB)->civilization.knowledge.level(
            TechniqueId::SharpFlake)==KnowledgeLevel::Unknown);
        chosen.step();
        continuation.step();
        GridPos after{};
        CHECK(chosen.runtimePosition(teacher,after));
        std::cout<<"same learner in contact; old target ("<<before.targetPos.x<<','<<before.targetPos.y
                 <<") teacher moved to ("<<after.x<<','<<after.y<<") events "<<contact.size()<<"\n";
        CHECK(after.x==original.x && after.y==original.y);
        CHECK(contact.size()==1 && resumed.size()==1);
        CHECK(contact[0].actor==teacher && contact[0].target==learnerB);
        CHECK(contact[0].code==CoreContextOutcomeCode::TeachingAdvanced);
        CHECK(contact[0].code==resumed[0].code && contact[0].minute==resumed[0].minute);
        CHECK(cognitiveCharacter(chosen.world(),learnerB)->civilization.knowledge.level(
            TechniqueId::SharpFlake)==KnowledgeLevel::Hypothesized);
        CHECK(cognitiveCharacter(chosen.world(),learnerA)->civilization.knowledge.level(
            TechniqueId::SharpFlake)==KnowledgeLevel::Unknown);
        const auto& completion=chosen.cognitiveCausalJournal().back().steps.back();
        CHECK(completion.token==selected.token && completion.target==learnerB && completion.attempted);
        CHECK(completion.result==CognitiveStepResult::Succeeded);
        CHECK(completion.resultMinute==contact[0].minute);
        CHECK(completion.reason=="teaching-advanced" && completion.learning.changed);
        std::cout<<"same-token learning advances at m"<<contact[0].minute
                 <<" with no extra movement\n";
        std::vector<std::uint8_t> a,b;
        CHECK(encodeSimulationSnapshot(chosen.captureSnapshot(),a));
        CHECK(encodeSimulationSnapshot(continuation.captureSnapshot(),b));
        CHECK(a==b);

        // The same arrangement when the intended learner is STILL away
        // must not earn teaching contact with the other nearby person.
        auto distant=started;
        distant.runtime.at(learnerB).pos={-5,0};
        CHECK(cognitiveCharacter(distant.world,learnerB)->civilization.knowledge.level(
            TechniqueId::SharpFlake)==KnowledgeLevel::Unknown);
        Simulation noContact(818188);
        CHECK(noContact.restoreSnapshot(distant));
        std::vector<CoreContextOutcomeEvent> notAttempted;
        noContact.onCoreContextOutcome([&](const auto& e){
            if(e.token==selected.token)notAttempted.push_back(e);
        });
        noContact.step();
        CHECK(notAttempted.empty());
        CHECK(noContact.cognitiveCausalJournal().back().steps.back().result
              ==CognitiveStepResult::Pending);
        return true;
    }
    if(disconnected){
        // A reachable fallback is ordinary Core work, not the model-selected
        // learner: it must not be attributed to that accepted intention.
        const auto& traces=chosen.cognitiveCausalJournal();
        CHECK(!traces.empty() && traces.back().accepted);
        CHECK(traces.back().origin.target==learnerB);
        CHECK(traces.back().steps.empty());
        const auto learnerLevel=[](const Simulation& sim,CharacterId id){
            return cognitiveCharacter(sim.world(),id)->civilization.knowledge.level(
                TechniqueId::SharpFlake);
        };
        CHECK(learnerLevel(chosen,learnerA)==KnowledgeLevel::Unknown);
        CHECK(learnerLevel(replay,learnerA)==KnowledgeLevel::Unknown);
        std::vector<CoreContextOutcomeEvent> evidence;
        std::vector<CoreContextOutcomeEvent> replayEvidence;
        chosen.onCoreContextOutcome([&](const auto& event){
            if(event.token==selected.token)evidence.push_back(event);
        });
        replay.onCoreContextOutcome([&](const auto& event){
            if(event.token==selected.token)replayEvidence.push_back(event);
        });
        for(int minute=0;minute<5 && evidence.empty();++minute){
            chosen.step();
            replay.step();
        }
        CHECK(evidence.size()==1 && replayEvidence.size()==1);
        CHECK(evidence.front().actor==teacher);
        CHECK(evidence.front().target==learnerA);
        CHECK(evidence.front().kind==ContextActionKind::KnowledgeTeaching);
        CHECK(evidence.front().code==CoreContextOutcomeCode::TeachingAdvanced);
        CHECK(learnerLevel(chosen,learnerA)==KnowledgeLevel::Hypothesized);
        CHECK(learnerLevel(replay,learnerA)==KnowledgeLevel::Hypothesized);
        CHECK(learnerLevel(chosen,learnerB)==KnowledgeLevel::Unknown);
        CHECK(evidence.front().code==replayEvidence.front().code);
        CHECK(evidence.front().target==replayEvidence.front().target);
        return true;
    }
    CHECK(selected.targetResident!=ordinary.targetResident);
    const auto& traces=chosen.cognitiveCausalJournal();
    CHECK(!traces.empty() &&traces.back().origin.actor==teacher &&traces.back().accepted);
    CHECK(!traces.back().steps.empty() &&traces.back().steps.back().token==selected.token);
    CHECK(traces.back().steps.back().source==CognitiveTraceSource::Preference);
    // Decision was not a fabricated knowledge transfer.
    const Character* target=cognitiveCharacter(
        chosen.world(),requested);
    CHECK(target!=nullptr);
    CHECK(!target->civilization.knowledge.knowsAtLeast(
        TechniqueId::SharpFlake,KnowledgeLevel::Reproducible));

    // A newer other goal suppresses the stale preferred teaching target.
    auto altered=journal;
    altered.front().intent=CognitiveIntentKind::ImproveFoodSecurity;
    altered.front().target=0;
    CHECK(residentCognitiveTeachingPreference(
        chosen.world(),altered,teacher,requested)==0.0);
    auto tooOld=journal;
    tooOld.front().minute=
        chosen.world().minute-ResidentAgencyGoalHorizonMinutes-1;
    CHECK(residentCognitiveTeachingPreference(
        chosen.world(),tooOld,teacher,requested)==0.0);
    return true;
}

static bool runAll()
{
    CHECK(contextActionTimeoutMinutes(
        ContextActionKind::KnowledgeTeaching)==3*60);

    Character teacher;
    teacher.id=1;
    teacher.alive=true;
    teacher.lifeStage=LifeStage::Adult;
    teacher.civilization.character=1;
    teacher.civilization.knowledge.learn(
        TechniqueId::SharpFlake,
        KnowledgeLevel::Mastered,
        0.99);

    Character learner;
    learner.id=2;
    learner.alive=true;
    learner.lifeStage=LifeStage::Adult;
    learner.civilization.character=2;
    learner.civilization.knowledge.learn(
        TechniqueId::SharpFlake,
        KnowledgeLevel::Understood,
        0.60);

    CHECK(!techniqueTeachingCanAdvance(
        teacher,learner,TechniqueId::SharpFlake));
    teacher.civilization.inventory.add({
        ItemKind::RawMaterial,
        MaterialKind::Flint,
        2,
        0.6,
        1.0
    });
    CHECK(techniqueTeachingCanAdvance(
        teacher,learner,TechniqueId::SharpFlake));

    // Exact six-hour boundary + local opportunity => teaching may start.
    CHECK(runTeachingWindowScenario(true,true));
    CHECK(runTeachingWindowScenario(true,true,false,TeachingCustody::None,false,false,true));
    CHECK(runTeachingWindowScenario(true,true,false,TeachingCustody::Unrelated));
    CHECK(runTeachingWindowScenario(true,true,false,TeachingCustody::Teacher));
    CHECK(runTeachingWindowScenario(true,true,false,TeachingCustody::Learner));
    CHECK(runTeachingWindowScenario(true,true,false,TeachingCustody::Learner,true));
    CHECK(runTeachingWindowScenario(true,true,false,TeachingCustody::Learner,false,true));

    // Same knowledge/social state but too far apart => no dedicated teaching
    // expedition is launched.
    CHECK(runTeachingWindowScenario(false,true));

    // Nearby residents still wait for the fixed six-hour decision boundary.
    CHECK(runTeachingWindowScenario(true,false));

    // Teaching must not erase an already active self-care/work plan.
    CHECK(runTeachingWindowScenario(true,true,true));
    CHECK(runCognitiveTeachingPreferenceScenario());
    CHECK(runCognitiveTeachingPreferenceScenario(true));
    CHECK(runCognitiveTeachingPreferenceScenario(false,true));

    std::cout
        <<"P0 teaching budget/local opportunity regression passed\n";
    return true;
}

int main()
{
    return runAll() ? 0 : 1;
}

