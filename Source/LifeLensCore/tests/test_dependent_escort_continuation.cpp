#include <cassert>
#include <iostream>
#include <vector>
#include "lifelens/Simulation.h"
#include "lifelens/CivilizationDecision.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/CoreNavigation.h"
#include "LegacySnapshotCombinations.h"
using namespace lifelens;
#define CHECK(x) do {if(!(x)){std::cerr<<__LINE__<<": "<<#x<<"\n";return 1;}}while(false)
static Character* findCharacter(Simulation& s,CharacterId id){
    for(auto& c:s.world().characters)if(c.id==id)return &c;
    return nullptr;
}
int main(){
    Simulation escorted(50505);
    escorted.setupNewGame();
    SimulationStateSnapshot escortedSnapshot=escorted.captureSnapshot();
    CHECK(escortedSnapshot.world.characters.size()>=2);
    const CharacterId escortParent=escortedSnapshot.world.characters[0].id;
    const CharacterId escortOtherParent=escortedSnapshot.world.characters[1].id;

    for(auto& resident:escortedSnapshot.world.characters){
        resident.needs={0.05,0.05,0.05,0.05,0.05};
        if(resident.id!=escortParent) resident.alive=false;
    }

    const GridPos escortHome=escortedSnapshot.runtime[escortParent].pos;
    GridPos sanitationTarget{};
    bool foundSanitationTarget=false;
    for(int radius=4;
        radius<=std::min(12,SettlementServiceRadiusGrid)
            && !foundSanitationTarget;
        ++radius){
        const GridPos candidates[4]={
            {escortHome.x+radius,escortHome.y},
            {escortHome.x-radius,escortHome.y},
            {escortHome.x,escortHome.y+radius},
            {escortHome.x,escortHome.y-radius}
        };
        for(const GridPos candidate:candidates){
            std::vector<GridPos> route;
            if(coreGroundTraversable(escortedSnapshot.world,candidate)
               && buildCoreGroundRoute(
                    escortedSnapshot.world,
                    escortHome,candidate,0,route)
               && route.size()>=2){
                sanitationTarget=candidate;
                foundSanitationTarget=true;
                break;
            }
        }
    }
    CHECK(foundSanitationTarget);

    PrimitiveSanitationSite childPit;
    childPit.id=7001;
    childPit.kind=PrimitiveSanitationSiteKind::DugPit;
    childPit.pos=sanitationTarget;
    childPit.establishedBy=escortParent;
    childPit.establishedMinute=escortedSnapshot.world.minute;
    childPit.active=true;
    childPit.improvementWork=DugSanitationPitWorkRequired;
    childPit.improvedBy=escortParent;
    childPit.improvedMinute=escortedSnapshot.world.minute;
    escortedSnapshot.world.primitiveSanitationSites.clear();
    escortedSnapshot.world.primitiveSanitationSites.push_back(childPit);

    Character escortedChild;
    escortedChild.id=7002;
    escortedChild.name="EscortedBaby";
    escortedChild.sex=Sex::Female;
    escortedChild.alive=true;
    escortedChild.hasBirthMinute=true;
    escortedChild.birthMinute=escortedSnapshot.world.minute;
    escortedChild.lifeStage=LifeStage::Baby;
    escortedChild.parentIds={escortParent,escortOtherParent};
    escortedChild.civilization.character=escortedChild.id;
    escortedChild.needs={0.01,0.01,0.01,0.99,0.01};
    escortedChild.development.attachment=0.90;
    escortedChild.development.confidence=0.80;
    escortedChild.development.socialSkill=0.20;
    escortedChild.development.emotionalSecurity=0.90;
    escortedChild.development.health=1.0;
    applyLifeStageProfile(escortedChild,LifeStage::Baby);
    escortedSnapshot.world.characters.push_back(escortedChild);

    SimulationRuntimeSnapshot escortedChildRuntime;
    escortedChildRuntime.pos=escortHome;
    escortedSnapshot.runtime.emplace(
        escortedChild.id,escortedChildRuntime);
    CHECK(escortedSnapshot.genealogy.registerBirth(
        escortedChild.id,escortParent,escortOtherParent));

    auto& escortToChild=escortedSnapshot.relationships.getOrCreate(
        escortParent,escortedChild.id);
    escortToChild.affection=0.95;
    escortToChild.commitment=0.95;
    escortToChild.comfort=0.95;
    auto& childToEscort=escortedSnapshot.relationships.getOrCreate(
        escortedChild.id,escortParent);
    childToEscort.affection=0.95;
    childToEscort.comfort=0.95;


    // A caregiver may already stand at the pit while their dependent is on
    // the adjacent contact cell. The real paid use needs a return only when
    // it actually displaced the child from that original position.
    GridPos adjacentOrigin{};
    bool foundAdjacent=false;
    for(const GridPos delta:{GridPos{1,0},GridPos{-1,0},GridPos{0,1},GridPos{0,-1}}){
        const GridPos spot{escortHome.x+delta.x,escortHome.y+delta.y};
        std::vector<GridPos> route;
        if(!coreGroundTraversable(escortedSnapshot.world,spot)
           || !buildCoreGroundRoute(escortedSnapshot.world,escortHome,spot,0,route)) continue;
        adjacentOrigin=spot;
        foundAdjacent=true;
        break;
    }
    CHECK(foundAdjacent);
    for(const bool sameOrigin:{false,true}){
        auto fixture=escortedSnapshot;
        const auto origin=sameOrigin?escortHome:adjacentOrigin;
        fixture.runtime.at(escortedChild.id).pos=origin;
        fixture.world.primitiveSanitationSites.front().pos=escortHome;
        Simulation nearPit(50505),restoredNearPit(1);
        CHECK(nearPit.restoreSnapshot(fixture));
        nearPit.step();
        auto paid=nearPit.captureSnapshot();
        const auto& actor=paid.runtime.at(escortParent);
        CHECK(paid.world.primitiveSanitationSites.front().useCount==1);
        CHECK(sameGridPos(paid.runtime.at(escortedChild.id).pos,escortHome));
        CHECK(actor.dependentEscort.active()==!sameOrigin);
        CHECK(sameOrigin || (actor.dependentEscort.returning
            && actor.dependentEscort.child==escortedChild.id
            && sameGridPos(actor.dependentEscort.origin,origin)));
        std::vector<std::uint8_t> bytes,reopened;
        SimulationStateSnapshot restored;
        CHECK(encodeSimulationSnapshot(paid,bytes));
        CHECK(decodeSimulationSnapshot(bytes,restored)&&restoredNearPit.restoreSnapshot(restored));
        for(int i=0;i<12;++i){
            nearPit.step();restoredNearPit.step();
            CHECK(encodeSimulationSnapshot(nearPit.captureSnapshot(),bytes));
            CHECK(encodeSimulationSnapshot(restoredNearPit.captureSnapshot(),reopened));
            CHECK(bytes==reopened);
        }
        const auto after=nearPit.captureSnapshot();
        CHECK(!after.runtime.at(escortParent).dependentEscort.active());
        CHECK(sameGridPos(after.runtime.at(escortedChild.id).pos,origin));
        CHECK(after.world.primitiveSanitationSites.front().useCount==1);
    }

    // A timed rest cannot remain active after a real toilet pickup, even on
    // the pickup tick when the child has not moved from the rest position.
    // Otherwise the native state simultaneously owns rest and physical
    // custody, which the unchanged snapshot contract correctly rejects.
    auto restingPickup=escortedSnapshot;
    for(auto& resident:restingPickup.world.characters){
        if(resident.id==escortedChild.id){
            resident.needs.sleep=0.995;
            resident.needs.bladder=0.96;
        }
    }
    auto& restingRuntime=restingPickup.runtime.at(escortedChild.id);
    restingRuntime.dependentRest={escortParent,escortHome,
        restingPickup.world.minute-1,120};
    Simulation restingEscort(50505), restingReplay(50505);
    CHECK(restingEscort.restoreSnapshot(restingPickup));
    {
        std::vector<std::uint8_t> legacyRest;
        CHECK(encodeSimulationSnapshot(restingEscort.captureSnapshot(),legacyRest));
        CHECK(checkLegacySnapshotCombinations(legacyRest));
    }
    CHECK(restingEscort.captureSnapshot().runtime.at(escortedChild.id).dependentRest.active());
    bool pickedUpRestingChild=false;
    bool returnedRestingChild=false;
    std::vector<std::uint8_t> wakeBytes,wakeReplayBytes;
    for(int i=0;i<90&&!returnedRestingChild;++i){
        restingEscort.step();
        if(pickedUpRestingChild) restingReplay.step();
        const auto state=restingEscort.captureSnapshot();
        const auto& adult=state.runtime.at(escortParent);
        const auto& child=state.runtime.at(escortedChild.id);
        CHECK(encodeSimulationSnapshot(state,wakeBytes));
        if(pickedUpRestingChild){
            CHECK(encodeSimulationSnapshot(restingReplay.captureSnapshot(),wakeReplayBytes));
            CHECK(wakeBytes==wakeReplayBytes);
        }
        if(adult.dependentEscort.active()){
            CHECK(adult.dependentEscort.child==escortedChild.id);
            CHECK(!child.dependentRest.active());
            CHECK(sameGridPos(child.pos,adult.pos));
            if(!pickedUpRestingChild){
                CHECK(sameGridPos(child.pos,escortHome));
                SimulationStateSnapshot restored;
                CHECK(decodeSimulationSnapshot(wakeBytes,restored));
                CHECK(restingReplay.restoreSnapshot(restored));
                pickedUpRestingChild=true;
            }
        }else if(pickedUpRestingChild){
            CHECK(sameGridPos(child.pos,escortHome));
            CHECK(state.world.primitiveSanitationSites.front().useCount==1);
            returnedRestingChild=true;
        }
    }
    CHECK(pickedUpRestingChild &&returnedRestingChild);

    // ToiletAssist also permits a school-age Child. Unlike a Baby, this
    // Child may immediately plan its own urgent toilet trip. That independent
    // movement must not separate the pair after genuine Core pickup.
    auto schoolAge=escortedSnapshot;
    for(auto& resident:schoolAge.world.characters){
        if(resident.id!=escortedChild.id) continue;
        resident.birthMinute=schoolAge.world.minute-7*LifeMinutesPerYear;
        resident.lifeStage=LifeStage::Child;
        applyLifeStageProfile(resident,resident.lifeStage);
    }
    Simulation schoolAgeEscort(50505);
    CHECK(schoolAgeEscort.restoreSnapshot(schoolAge));
    bool carriedSchoolAge=false;
    bool returnedSchoolAge=false;
    SimulationStateSnapshot movingSchoolAge;
    std::vector<std::uint8_t> schoolAgeBytes,schoolAgeReplayedBytes;
    Simulation schoolAgeReplay(50505);
    for(int i=0;i<90 &&!returnedSchoolAge;++i){
        schoolAgeEscort.step();
        if(carriedSchoolAge) schoolAgeReplay.step();
        const auto snapshot=schoolAgeEscort.captureSnapshot();
        const auto& caregiver=snapshot.runtime.at(escortParent);
        const auto& child=snapshot.runtime.at(escortedChild.id);
        CHECK(encodeSimulationSnapshot(snapshot,schoolAgeBytes));
        if(carriedSchoolAge){
            CHECK(encodeSimulationSnapshot(schoolAgeReplay.captureSnapshot(),
                schoolAgeReplayedBytes));
            CHECK(schoolAgeBytes==schoolAgeReplayedBytes);
        }
        if(caregiver.dependentEscort.active()){
            CHECK(caregiver.dependentEscort.child==escortedChild.id);
            CHECK(sameGridPos(caregiver.pos,child.pos));
            if(!caregiver.dependentEscort.returning &&!sameGridPos(caregiver.pos,escortHome))
                movingSchoolAge=snapshot;
            if(!carriedSchoolAge){
                SimulationStateSnapshot restoredSchoolAge;
                CHECK(decodeSimulationSnapshot(schoolAgeBytes,restoredSchoolAge));
                CHECK(schoolAgeReplay.restoreSnapshot(restoredSchoolAge));
                carriedSchoolAge=true;
            }
        }else if(carriedSchoolAge){
            CHECK(sameGridPos(caregiver.pos,escortHome));
            CHECK(sameGridPos(caregiver.pos,child.pos));
            CHECK(snapshot.world.primitiveSanitationSites.front().useCount==1);
            returnedSchoolAge=true;
        }
    }
    CHECK(carriedSchoolAge &&returnedSchoolAge);

    // Two truly admitted actions may compete before contact. After the child
    // physically uses the pit, low pressure cannot justify a second use.
    auto independentRelief=schoolAge;
    independentRelief.runtime.at(escortedChild.id).pos=sanitationTarget;
    RelationshipBook independentRelations;
    for(const auto& r:independentRelief.relationships.all()){
        if(r.from==escortedChild.id && r.to==escortParent) continue;
        independentRelations.getOrCreate(r.from,r.to)=r;
    }
    independentRelief.relationships=std::move(independentRelations);
    for(auto& resident:independentRelief.world.characters){
        if(resident.id!=escortedChild.id){
            resident.needs={0.023,0.023,0.023,0.023,0.023};
            continue;
        }
        resident.needs={0.01,0.01,0.01,0.45,0.01};
        resident.development.attachment=0.98;
        resident.development.confidence=0.98;
        resident.development.socialSkill=0.98;
        resident.development.learningSupport=0.98;
        resident.development.disciplineInternalization=0.98;
        resident.development.emotionalSecurity=0.98;
    }
    Simulation independentChild(50505), independentReloaded(50505);
    CHECK(independentChild.restoreSnapshot(independentRelief));
    independentChild.step();
    const auto originallyAdmitted=independentChild.observePendingContextAction(escortParent);
    CHECK(originallyAdmitted.active && originallyAdmitted.parentingAction==ParentingAction::ToiletAssist);
    CHECK(independentChild.captureSnapshot().world.primitiveSanitationSites.front().useCount==0);
    CHECK(encodeSimulationSnapshot(independentChild.captureSnapshot(),schoolAgeBytes));
    SimulationStateSnapshot issued;
    CHECK(decodeSimulationSnapshot(schoolAgeBytes,issued));
    CHECK(independentReloaded.restoreSnapshot(issued));
    int assistanceReceipts=0;
    independentChild.onCoreContextOutcome([&](const CoreContextOutcomeEvent& r){
        if(r.actor==escortParent && r.target==escortedChild.id && r.token==originallyAdmitted.token
           && r.code==CoreContextOutcomeCode::ParentingPerformed) ++assistanceReceipts;
    });
    for(int i=0;i<30;++i){
        independentChild.step();
        independentReloaded.step();
        const auto state=independentChild.captureSnapshot();
        CHECK(encodeSimulationSnapshot(state,schoolAgeBytes));
        CHECK(encodeSimulationSnapshot(independentReloaded.captureSnapshot(),schoolAgeReplayedBytes));
        CHECK(schoolAgeBytes==schoolAgeReplayedBytes);
        if(i==0){
            CHECK(state.world.primitiveSanitationSites.front().useCount==1);
            CHECK(findCharacter(independentChild,escortedChild.id)->needs.bladder<0.05);
        }
        CHECK(state.world.primitiveSanitationSites.front().useCount==1);
        CHECK(state.world.environmentalResidues.all().size()==1);
        CHECK(state.world.environmentalResidues.all().front().amount<=1.0);
        CHECK(!state.runtime.at(escortParent).dependentEscort.active());
    }
    CHECK(assistanceReceipts==0);

    // A school-age child can settle their own toilet while an as-yet
    // unclaimed aid request is queued. Retiring that request owns only its
    // approach-to-child radius 1; another destination or plan stays payable.
    for(bool externalActor:{false,true}) for(int lane=0;lane<4;++lane){
        auto before=issued;
        auto& parent=before.runtime.at(escortParent);
        auto& aid=parent.pendingContext;
        CHECK(aid.active()&&aid.parentingAction==ParentingAction::ToiletAssist
              &&aid.sanitationSiteId==0&&!parent.dependentEscort.active());
        aid.hasSpatialTarget=true;
        aid.targetPos=before.runtime.at(escortedChild.id).pos;
        parent.navigationHasTarget=true;parent.navigationArrived=false;
        parent.navigationRouteFailed=false;parent.navigationRouteIndex=0;
        std::vector<GridPos> towardChild;
        CHECK(buildCoreGroundRoute(before.world,parent.pos,aid.targetPos,0,towardChild));
        CHECK(towardChild.size()>=3);
        parent.navigationTarget=lane==1?towardChild[towardChild.size()-2]:aid.targetPos;
        parent.navigationArrivalRadius=lane==2?0:1;
        parent.plan.clear();parent.actionIndex=0;parent.announced=false;
        if(lane==3){
            parent.goal=Goal::Drink;
            parent.plan={{ActionType::EmergencyUse,0,emergencyUseDurationTicks(Goal::Drink)}};
        }
        parent.navigationRoute.clear();
        CHECK(buildCoreGroundRoute(before.world,parent.pos,parent.navigationTarget,
            parent.navigationArrivalRadius,parent.navigationRoute));
        // In native execution settle the child first so arbitration is
        // visible before the caregiver can legitimately advance another plan.
        if(!externalActor){
            const auto it=std::find_if(before.world.characters.begin(),before.world.characters.end(),
                [&](const auto& person){return person.id==escortedChild.id;});
            CHECK(it!=before.world.characters.end());
            std::rotate(before.world.characters.begin(),it,it+1);
        }
        Simulation direct(50505), restored(50505);
        CHECK(direct.restoreSnapshot(before));
        CHECK(encodeSimulationSnapshot(direct.captureSnapshot(),schoolAgeBytes));
        SimulationStateSnapshot reload;
        CHECK(decodeSimulationSnapshot(schoolAgeBytes,reload)&&restored.restoreSnapshot(reload));
        direct.setExternalPhysicalExecution(externalActor);
        restored.setExternalPhysicalExecution(externalActor);
        SimulationStateSnapshot settled;
        int completions=0;
        direct.onEvent([&](const std::string& text){
            if(text.find("left sanitation residue id=")!=std::string::npos){
                ++completions;settled=direct.captureSnapshot();
            }
        });
        direct.step();restored.step();
        CHECK(completions==1);
        const auto after=direct.captureSnapshot();
        const auto& owner=settled.runtime.at(escortParent);
        CHECK(after.world.primitiveSanitationSites.front().useCount==1);
        CHECK(after.world.environmentalResidues.all().size()==1);
        CHECK(!owner.pendingContext.active()&&!owner.dependentEscort.active());
        CHECK(owner.navigationHasTarget==(lane!=0));
        if(lane!=0){
            CHECK(sameGridPos(owner.navigationTarget,parent.navigationTarget));
            CHECK(owner.navigationArrivalRadius==parent.navigationArrivalRadius);
            CHECK(owner.navigationRoute.size()==parent.navigationRoute.size());
            for(std::size_t n=0;n<parent.navigationRoute.size();++n)
                CHECK(sameGridPos(owner.navigationRoute[n],parent.navigationRoute[n]));
        }
        CHECK(encodeSimulationSnapshot(after,schoolAgeBytes));
        CHECK(encodeSimulationSnapshot(restored.captureSnapshot(),schoolAgeReplayedBytes));
        CHECK(schoolAgeBytes==schoolAgeReplayedBytes);
    }


    // Keep a real in-flight handoff but put its receiver at the simulated
    // age boundary. The daily clock step (not this fixture) must age the Child.
    const auto alignToTeenBoundary=[&](SimulationStateSnapshot& fixture){
        const int shift=719-fixture.world.minute;
        fixture.world.minute+=shift;
        auto& actor=fixture.runtime.at(escortParent);
        actor.pendingContext.issuedMinute+=shift;
        if(actor.dependentEscort.active()) actor.dependentEscort.startedMinute+=shift;
        for(auto& resident:fixture.world.characters)
            if(resident.id==escortedChild.id) resident.birthMinute=720-13*LifeMinutesPerYear;
    };
    auto birthday=movingSchoolAge;
    CHECK(birthday.runtime.at(escortParent).dependentEscort.active());
    alignToTeenBoundary(birthday);
    Simulation agingEscort(50505), agingReplay(50505);
    CHECK(agingEscort.restoreSnapshot(birthday));
    agingEscort.step();
    const auto boundary=agingEscort.captureSnapshot();
    CHECK(boundary.world.minute==720);
    CHECK(findCharacter(agingEscort,escortedChild.id)->lifeStage==LifeStage::Teen);
    CHECK(boundary.runtime.at(escortParent).dependentEscort.active());
    CHECK(!boundary.runtime.at(escortParent).dependentEscort.returning);
    CHECK(encodeSimulationSnapshot(boundary,schoolAgeBytes));
    SimulationStateSnapshot decodedBirthday;
    CHECK(decodeSimulationSnapshot(schoolAgeBytes,decodedBirthday));
    CHECK(agingReplay.restoreSnapshot(decodedBirthday));
    bool releasedTeen=false;
    const auto distanceToSite=[&](GridPos pos){
        return std::abs(pos.x-sanitationTarget.x)+std::abs(pos.y-sanitationTarget.y);
    };
    for(int i=0;i<90&&!releasedTeen;++i){
        const int previousDistance=distanceToSite(agingEscort.captureSnapshot().runtime.at(escortParent).pos);
        agingEscort.step();
        agingReplay.step();
        const auto snapshot=agingEscort.captureSnapshot();
        CHECK(encodeSimulationSnapshot(snapshot,schoolAgeBytes));
        CHECK(encodeSimulationSnapshot(agingReplay.captureSnapshot(),schoolAgeReplayedBytes));
        CHECK(schoolAgeBytes==schoolAgeReplayedBytes);
        const auto& actor=snapshot.runtime.at(escortParent);
        const auto& child=snapshot.runtime.at(escortedChild.id);
        CHECK(sameGridPos(actor.pos,child.pos));
        CHECK(snapshot.world.primitiveSanitationSites.front().useCount==0);
        if(i==0) CHECK(distanceToSite(actor.pos)>=previousDistance);
        if(actor.dependentEscort.active()){
            CHECK(actor.dependentEscort.returning);
        }else{
            CHECK(!actor.pendingContext.active());
            CHECK(sameGridPos(child.pos,escortHome));
            releasedTeen=true;
        }
    }
    CHECK(releasedTeen);
    bool teenResumedOwnMovement=false;
    for(int i=0;i<30&&!teenResumedOwnMovement;++i){
        agingEscort.step();
        const auto state=agingEscort.captureSnapshot();
        CHECK(!state.runtime.at(escortParent).dependentEscort.active());
        teenResumedOwnMovement=!sameGridPos(state.runtime.at(escortedChild.id).pos,escortHome);
    }
    CHECK(teenResumedOwnMovement);

    // Also preserve a real, already-admitted pre-pickup approach across the
    // same birthday. It must be cancelled without taking physical custody.
    auto pendingBirthday=schoolAge;
    pendingBirthday.runtime.at(escortedChild.id).pos=sanitationTarget;
    pendingBirthday.world.primitiveSanitationSites.front().pos=escortHome;
    Simulation birthdayApproach(50505);
    CHECK(birthdayApproach.restoreSnapshot(pendingBirthday));
    bool approachingTeen=false;
    for(int i=0;i<90&&!approachingTeen;++i){
        birthdayApproach.step();
        const auto state=birthdayApproach.captureSnapshot();
        const auto& actor=state.runtime.at(escortParent);
        const auto& child=state.runtime.at(escortedChild.id);
        if(actor.pendingContext.kind==ContextActionKind::Parenting
           &&actor.pendingContext.parentingAction==ParentingAction::ToiletAssist
           &&actor.pendingContext.sanitationSiteId==0 &&!actor.dependentEscort.active()
           &&std::max(std::abs(actor.pos.x-child.pos.x),std::abs(actor.pos.y-child.pos.y))>=2){
            pendingBirthday=state;
            approachingTeen=true;
        }
    }
    CHECK(approachingTeen);
    alignToTeenBoundary(pendingBirthday);
    CHECK(birthdayApproach.restoreSnapshot(pendingBirthday));
    birthdayApproach.step();
    CHECK(findCharacter(birthdayApproach,escortedChild.id)->lifeStage==LifeStage::Teen);
    CHECK(birthdayApproach.captureSnapshot().runtime.at(escortParent).pendingContext.active());
    birthdayApproach.step();
    const auto stale=birthdayApproach.captureSnapshot();
    CHECK(!stale.runtime.at(escortParent).pendingContext.active());
    CHECK(!stale.runtime.at(escortParent).dependentEscort.active());
    CHECK(stale.world.primitiveSanitationSites.front().useCount==0);

    // A real queued ToiletAssist can reach the receiver with one minute
    // remaining or at the exact expiry boundary. Only the former may pick up.
    // Stage the same valid contact in both arms; do not fabricate a new token.
    const auto admittedApproach=pendingBirthday.runtime.at(escortParent).pendingContext;
    CHECK(admittedApproach.active()&&admittedApproach.sanitationSiteId==0);
    const int parentingDeadline=contextActionTimeoutMinutes(ContextActionKind::Parenting);
    constexpr int contactMinute=719;
    const auto roundTrip=[&](const SimulationStateSnapshot& fixture,
                             Simulation& direct,Simulation& replay){
        SimulationStateSnapshot decoded;
        return direct.restoreSnapshot(fixture)
            &&encodeSimulationSnapshot(direct.captureSnapshot(),schoolAgeBytes)
            &&decodeSimulationSnapshot(schoolAgeBytes,decoded)
            &&replay.restoreSnapshot(decoded);
    };
    const auto sameBytes=[&](Simulation& direct,Simulation& replay){
        return encodeSimulationSnapshot(direct.captureSnapshot(),schoolAgeBytes)
            &&encodeSimulationSnapshot(replay.captureSnapshot(),schoolAgeReplayedBytes)
            &&schoolAgeBytes==schoolAgeReplayedBytes;
    };
    for(const bool expiredAtContact:{false,true}){
        auto fixture=schoolAge;
        fixture.world.minute=contactMinute;
        fixture.nextContextActionToken=pendingBirthday.nextContextActionToken;
        auto& actor=fixture.runtime.at(escortParent);
        actor.pendingContext=admittedApproach;
        actor.pendingContext.issuedMinute=contactMinute-parentingDeadline
            +(expiredAtContact?0:1);
        actor.pendingContext.targetPos=escortHome;
        CHECK(!actor.dependentEscort.active());
        const auto token=actor.pendingContext.token;
        CHECK(contextActionExpired(actor.pendingContext,contactMinute)==expiredAtContact);
        Simulation contact(50505),contactReplay(50505);
        CHECK(roundTrip(fixture,contact,contactReplay));
        CHECK(contact.observePendingContextAction(escortParent).active!=expiredAtContact);
        contact.step();
        contactReplay.step();
        CHECK(sameBytes(contact,contactReplay));
        const auto atReceiver=contact.captureSnapshot();
        const auto& actual=atReceiver.runtime.at(escortParent);
        CHECK(atReceiver.world.minute==contactMinute+1);
        CHECK(atReceiver.world.primitiveSanitationSites.front().useCount==0);
        if(expiredAtContact){
            CHECK(!actual.pendingContext.active()&&!actual.dependentEscort.active());
            CHECK(sameGridPos(actual.pos,escortHome));
            CHECK(sameGridPos(atReceiver.runtime.at(escortedChild.id).pos,escortHome));
        }else{
            CHECK(actual.dependentEscort.child==escortedChild.id);
            CHECK(actual.pendingContext.token==token);
            CHECK(actual.pendingContext.issuedMinute==contactMinute);
            bool finished=false;
            for(int i=0;i<30&&!finished;++i){
                contact.step();
                contactReplay.step();
                CHECK(sameBytes(contact,contactReplay));
                const auto observed=contact.captureSnapshot();
                const auto& holder=observed.runtime.at(escortParent);
                const auto& child=observed.runtime.at(escortedChild.id);
                CHECK(sameGridPos(holder.pos,child.pos));
                finished=!holder.dependentEscort.active();
                if(finished){
                    CHECK(sameGridPos(holder.pos,escortHome));
                    CHECK(observed.world.primitiveSanitationSites.front().useCount==1);
                }
            }
            CHECK(finished);
        }
    }

    // Ownership itself is not a pending action. An expired outward leg must
    // switch to safe return; already returning after real use must continue.
    auto preexistingReturn=movingSchoolAge;
    Simulation aboard(50505);
    CHECK(aboard.restoreSnapshot(preexistingReturn));
    for(int i=0;i<30&&!preexistingReturn.runtime.at(escortParent).dependentEscort.returning;++i){
        aboard.step();
        preexistingReturn=aboard.captureSnapshot();
    }
    CHECK(preexistingReturn.runtime.at(escortParent).dependentEscort.returning);
    CHECK(preexistingReturn.world.primitiveSanitationSites.front().useCount==1);
    for(const bool alreadyReturning:{false,true}){
        auto fixture=alreadyReturning?preexistingReturn:movingSchoolAge;
        fixture.world.minute=contactMinute;
        auto& old=fixture.runtime.at(escortParent);
        old.pendingContext.issuedMinute=contactMinute-parentingDeadline;
        old.dependentEscort.startedMinute=old.pendingContext.issuedMinute;
        CHECK(old.dependentEscort.child==escortedChild.id);
        const auto expiredToken=old.pendingContext.token;
        const auto start=old.pos;
        CHECK(contextActionExpired(old.pendingContext,contactMinute));
        Simulation timed(50505),timedReplay(50505);
        CHECK(roundTrip(fixture,timed,timedReplay));
        CHECK(!timed.observePendingContextAction(escortParent).active);
        int returnEvents=0;
        timed.onEvent([&](const std::string& event){
            if(event.find("safely from assisted sanitation care")!=std::string::npos) ++returnEvents;
        });
        bool finished=false;
        for(int i=0;i<30&&!finished;++i){
            timed.step();
            timedReplay.step();
            CHECK(sameBytes(timed,timedReplay));
            const auto observed=timed.captureSnapshot();
            const auto& holder=observed.runtime.at(escortParent);
            const auto& child=observed.runtime.at(escortedChild.id);
            CHECK(observed.world.primitiveSanitationSites.front().useCount==(alreadyReturning?1u:0u));
            CHECK(sameGridPos(holder.pos,child.pos));
            finished=!holder.dependentEscort.active();
            if(finished){
                CHECK(!holder.pendingContext.active()&&sameGridPos(holder.pos,escortHome));
            }else{
                CHECK(holder.dependentEscort.returning);
                if(alreadyReturning){
                    CHECK(holder.pendingContext.token==expiredToken);
                }else if(i==0){
                    CHECK(sameGridPos(holder.pos,start));
                    CHECK(holder.pendingContext.active()&&holder.pendingContext.token!=expiredToken);
                }
            }
        }
        CHECK(finished&&returnEvents==1);
    }

    // Deactivate the actual site after the first outbound steps. Returning
    // from an interrupted trip must release the dependent without a site use.
    CHECK(movingSchoolAge.runtime.at(escortParent).dependentEscort.active());
    movingSchoolAge.world.primitiveSanitationSites.front().active=false;
    Simulation schoolAgeAbort(50505);
    CHECK(schoolAgeAbort.restoreSnapshot(movingSchoolAge));
    for(int i=0;i<90 &&schoolAgeAbort.captureSnapshot().runtime.at(escortParent).dependentEscort.active();++i){
        schoolAgeAbort.step();
        const auto snapshot=schoolAgeAbort.captureSnapshot();
        CHECK(encodeSimulationSnapshot(snapshot,schoolAgeBytes));
    }
    const auto abortedSchoolAge=schoolAgeAbort.captureSnapshot();
    CHECK(!abortedSchoolAge.runtime.at(escortParent).dependentEscort.active());
    CHECK(sameGridPos(abortedSchoolAge.runtime.at(escortParent).pos,escortHome));
    CHECK(abortedSchoolAge.world.primitiveSanitationSites.front().useCount==0);

    // No absent holder may freeze the Child after a normal release. Only
    // this control disables the caregiver before observing independent work.
    auto independentSchoolAge=schoolAgeEscort.captureSnapshot();
    for(auto& resident:independentSchoolAge.world.characters){
        if(resident.id==escortParent) resident.alive=false;
        if(resident.id==escortedChild.id) resident.needs.bladder=0.99;
    }
    Simulation schoolAgeFree(50505);
    CHECK(schoolAgeFree.restoreSnapshot(independentSchoolAge));
    GridPos freeChildPosition=independentSchoolAge.runtime.at(escortedChild.id).pos;
    bool freeMovement=false;
    for(int i=0;i<20 &&!freeMovement;++i){
        schoolAgeFree.step();
        GridPos actual{};
        CHECK(schoolAgeFree.runtimePosition(escortedChild.id,actual));
        freeMovement=!sameGridPos(actual,freeChildPosition);
    }
    CHECK(freeMovement);

    // A rejected straight step on this real bank creates a cached detour
    // for the older Child's own toilet plan, before any caregiver is free.
    auto approach=schoolAge;
    approach.world.minute=501;
    approach.world.wildlifeEnabled=false;
    approach.world.wildlifePopulations.clear();
    approach.world.characters.front().alive=false;
    const GridPos ownOrigin{-50,-1088};
    const GridPos ownSite{-45,-1088};
    approach.runtime.at(escortParent).pos=ownOrigin;
    approach.runtime.at(escortedChild.id).pos=ownOrigin;
    approach.world.primitiveSanitationSites.front().pos=ownSite;
    Simulation ownDetour(50505);
    CHECK(ownDetour.restoreSnapshot(approach));
    SimulationStateSnapshot cachedDetour;
    for(int i=0;i<12;++i){
        ownDetour.step();
        const auto state=ownDetour.captureSnapshot();
        const auto& runtime=state.runtime.at(escortedChild.id);
        if(runtime.goal==Goal::UseToilet
           &&runtime.navigationRoute.size()>runtime.navigationRouteIndex+1){
            cachedDetour=state;
            break;
        }
    }
    CHECK(cachedDetour.world.minute==507);
    auto available=cachedDetour;
    const auto& oldChild=cachedDetour.runtime.at(escortedChild.id);
    CHECK(oldChild.navigationHasTarget &&sameGridPos(oldChild.navigationTarget,ownSite));
    available.world.characters.front().alive=true;
    available.runtime.at(escortParent).pos=oldChild.pos;
    Simulation detourEscort(50505);
    CHECK(detourEscort.restoreSnapshot(available));

    // The ordinary caregiver scheduler picks up the same Child and takes a
    // physical route; positions and the child's existing goal are not forced.
    const GridPos carrierTerminal{-45,-1089};
    SimulationStateSnapshot displaced;
    for(int i=0;i<60;++i){
        detourEscort.step();
        const auto state=detourEscort.captureSnapshot();
        const auto& caregiver=state.runtime.at(escortParent);
        if(caregiver.dependentEscort.active() &&!caregiver.dependentEscort.returning
           &&sameGridPos(caregiver.pos,carrierTerminal)){
            displaced=state;
            break;
        }
    }
    CHECK(displaced.world.minute==521);
    auto& carried=displaced.runtime.at(escortedChild.id);
    auto& holder=displaced.runtime.at(escortParent);
    CHECK(sameGridPos(carried.pos,holder.pos));
    CHECK(carried.goal==oldChild.goal);
    CHECK(carried.navigationHasTarget &&sameGridPos(carried.navigationTarget,ownSite));
    CHECK(carried.navigationRoute.empty());

    const int terminalClockShift=719-displaced.world.minute;
    displaced.world.minute+=terminalClockShift;
    holder.dependentEscort.startedMinute+=terminalClockShift;
    holder.pendingContext.issuedMinute+=terminalClockShift;
    for(auto& resident:displaced.world.characters){
        if(resident.id==escortParent){
            resident.hasBirthMinute=true;
            resident.birthMinute=-111*LifeMinutesPerYear;
        }
        if(resident.id==escortedChild.id) resident.birthMinute+=terminalClockShift;
    }
    const auto cachedNextIndex=oldChild.navigationRouteIndex+1;
    CHECK(cachedNextIndex<oldChild.navigationRoute.size());
    const GridPos legacyNext=oldChild.navigationRoute[cachedNextIndex];
    CHECK(std::max(std::abs(legacyNext.x-carrierTerminal.x),
        std::abs(legacyNext.y-carrierTerminal.y))==3);

    // Old valid in-flight saves can already contain the pre-carry route.
    // Preserve that route in a separate compatibility control, then let
    // real noon death release custody. Both restored and continuous paths
    // must re-derive physical steps while keeping the child's existing goal.
    for(const bool legacyRoute:{false,true}){
        auto beforeTerminal=displaced;
        if(legacyRoute){
            auto& savedRoute=beforeTerminal.runtime.at(escortedChild.id);
            savedRoute.navigationRoute=oldChild.navigationRoute;
            savedRoute.navigationRouteIndex=cachedNextIndex;
        }
        Simulation terminal(50505),terminalReplay(50505);
        CHECK(terminal.restoreSnapshot(beforeTerminal));
        CHECK(encodeSimulationSnapshot(terminal.captureSnapshot(),schoolAgeBytes));
        SimulationStateSnapshot restoredTerminal;
        CHECK(decodeSimulationSnapshot(schoolAgeBytes,restoredTerminal));
        CHECK(terminalReplay.restoreSnapshot(restoredTerminal));
        GridPos last=carrierTerminal;
        bool reachedOwnSite=false;
        for(int i=0;i<12;++i){
            terminal.step();
            terminalReplay.step();
            const auto state=terminal.captureSnapshot();
            CHECK(!findCharacter(terminal,escortParent)->alive);
            CHECK(!state.runtime.at(escortParent).dependentEscort.active());
            const auto& remaining=state.runtime.at(escortedChild.id);
            CHECK(std::max(std::abs(remaining.pos.x-last.x),
                std::abs(remaining.pos.y-last.y))<=1);
            last=remaining.pos;
            reachedOwnSite|=sameGridPos(last,ownSite);
            CHECK(encodeSimulationSnapshot(state,schoolAgeBytes));
            CHECK(encodeSimulationSnapshot(terminalReplay.captureSnapshot(),schoolAgeReplayedBytes));
            CHECK(schoolAgeBytes==schoolAgeReplayedBytes);
        }
        CHECK(reachedOwnSite);
    }

    // A valid older save may have been written after the carrier already
    // died, leaving no custody marker from which restore can infer that a
    // cached route is stale. Recreate its route cache on the actual released
    // state, and exercise the normal movement tick, not the restore path.
    Simulation alreadyReleased(50505);
    CHECK(alreadyReleased.restoreSnapshot(displaced));
    alreadyReleased.step();
    const auto released=alreadyReleased.captureSnapshot();
    CHECK(released.world.minute==720);
    CHECK(!findCharacter(alreadyReleased,escortParent)->alive);
    for(const auto& entry:released.runtime)
        CHECK(!entry.second.dependentEscort.active());
    const GridPos cardinalNeighbour{carrierTerminal.x-1,carrierTerminal.y};
    CHECK(coreGroundTraversable(released.world,cardinalNeighbour));
    for(const int lane:{0,1,2}){
        auto input=released;
        auto& child=input.runtime.at(escortedChild.id);
        CHECK(sameGridPos(child.pos,carrierTerminal));
        child.navigationRoute=oldChild.navigationRoute;
        child.navigationRouteIndex=cachedNextIndex;
        if(lane==1) child.navigationRoute[cachedNextIndex]=cardinalNeighbour;
        if(lane==2) child.navigationRoute[cachedNextIndex]=carrierTerminal;
        CHECK(encodeSimulationSnapshot(input,schoolAgeBytes));
        const auto before=schoolAgeBytes;
        CHECK(decodeSimulationSnapshot(before,input));
        Simulation continued(50505),replay(50505);
        CHECK(continued.restoreSnapshot(input) &&replay.restoreSnapshot(input));
        CHECK(encodeSimulationSnapshot(continued.captureSnapshot(),schoolAgeBytes));
        CHECK(schoolAgeBytes==before);
        continued.step();
        replay.step();
        const auto after=continued.captureSnapshot();
        const auto& runtime=after.runtime.at(escortedChild.id);
        CHECK(after.world.minute==721);
        CHECK(runtime.goal==oldChild.goal);
        CHECK(runtime.navigationHasTarget &&sameGridPos(runtime.navigationTarget,ownSite));
        CHECK(runtime.navigationArrivalRadius==oldChild.navigationArrivalRadius);
        CHECK(!runtime.pendingContext.active());
        const GridPos expected=lane==0?ownSite:lane==1?cardinalNeighbour:carrierTerminal;
        CHECK(sameGridPos(runtime.pos,expected));
        if(lane!=0) CHECK(runtime.navigationRouteIndex==cachedNextIndex+1);
        CHECK(encodeSimulationSnapshot(after,schoolAgeBytes));
        CHECK(encodeSimulationSnapshot(replay.captureSnapshot(),schoolAgeReplayedBytes));
        CHECK(schoolAgeBytes==schoolAgeReplayedBytes);
    }

    CHECK(escorted.restoreSnapshot(escortedSnapshot));
    bool pickedUp=false;
    for(int i=0;i<120 &&!pickedUp;++i){
        escorted.step();
        pickedUp=escorted.captureSnapshot().runtime.at(escortParent).dependentEscort.active();
    }
    CHECK(pickedUp);
    CHECK(escorted.world().primitiveSanitationSites.front().useCount==0);
    const auto outboundPose=escorted.observeResidentPresentation(escortParent);
    CHECK(outboundPose.active &&outboundPose.kind==PresentationActionKind::Parenting);
    CHECK(outboundPose.parentingAction==ParentingAction::ToiletAssist);
    CHECK(!outboundPose.dependentEscortReturning);
    const auto outbound=escorted.captureSnapshot();
    // A legacy site token without physical custody must reacquire the child.
    // Saving while the adult crosses their cell cannot create a second history.
    for(const int offset:{-3,0,3}){
        auto input=outbound;
        auto& carrier=input.runtime.at(escortParent);
        carrier.dependentEscort.clear();
        carrier.pos.x+=offset;
        Simulation live(50505);
        CHECK(live.restoreSnapshot(input));
        bool used=false,pickedUp=false;
        for(int i=0;i<32;++i){
            const auto old=live.captureSnapshot();
            const auto& before=old.runtime.at(escortParent);
            const auto originalChild=old.runtime.at(escortedChild.id).pos;
            std::vector<std::uint8_t> saved,direct,replayed;
            SimulationStateSnapshot decoded;
            CHECK(encodeSimulationSnapshot(old,saved));
            CHECK(decodeSimulationSnapshot(saved,decoded));
            Simulation resumed(50505);
            CHECK(resumed.restoreSnapshot(decoded));
            CHECK(encodeSimulationSnapshot(resumed.captureSnapshot(),replayed));
            CHECK(saved==replayed);
            live.step();resumed.step();
            const auto next=live.captureSnapshot();
            const auto& carrierNext=next.runtime.at(escortParent);
            if(!before.dependentEscort.active()){
                const auto childNext=next.runtime.at(escortedChild.id).pos;
                if(carrierNext.dependentEscort.child==escortedChild.id)
                    CHECK(contextActionNearTarget(carrierNext.pos,originalChild,1));
                else CHECK(sameGridPos(childNext,originalChild));
            }
            pickedUp|=carrierNext.dependentEscort.child==escortedChild.id;
            used|=next.world.primitiveSanitationSites.front().useCount==1;
            CHECK(next.world.primitiveSanitationSites.front().useCount<=1);
            CHECK(encodeSimulationSnapshot(next,direct));
            CHECK(encodeSimulationSnapshot(resumed.captureSnapshot(),replayed));
            CHECK(direct==replayed);
        }
        CHECK(pickedUp &&used);
    }
    // Real close contact must use the same living caregiver role as settlement.
    // Only the original token counts; another relative may independently act.
    for(int role=0;role<4;++role){
        auto input=outbound;
        auto& carrier=input.runtime.at(escortParent);
        carrier.dependentEscort.clear();carrier.pos.x-=3;
        const auto token=carrier.pendingContext.token;
        const CharacterId thirdAdult=input.world.characters.at(2).id;
        const CharacterId firstParent=role==3?escortParent:escortOtherParent;
        input.households=HouseholdBook{};
        input.genealogy=GenealogyBook{};
        const bool authorized=role==0 ||role==1; // same household / orphan
        for(auto& person:input.world.characters){
            if(person.id==escortedChild.id){
                person.parentIds={firstParent,thirdAdult};
                if(role==3) person.alive=false;
            }
            if(person.id==escortOtherParent ||person.id==thirdAdult)
                person.alive=role!=1;
        }
        CHECK(input.genealogy.registerBirth(escortedChild.id,firstParent,thirdAdult));
        if(role==0) CHECK(input.households.create(998,{escortParent,escortedChild.id},0,0.0));
        Simulation live(50505);CHECK(live.restoreSnapshot(input));
        bool owned=false,paid=false;
        for(int i=0;i<32;++i){
            const auto old=live.captureSnapshot();
            if(old.runtime.at(escortParent).pendingContext.token!=token) break;
            live.step();const auto after=live.captureSnapshot();
            const auto& now=after.runtime.at(escortParent);
            owned|=now.dependentEscort.child==escortedChild.id;
            if(old.runtime.at(escortParent).dependentEscort.child==escortedChild.id
               &&after.world.primitiveSanitationSites.front().useCount
                   >old.world.primitiveSanitationSites.front().useCount) paid=true;
        }
        CHECK(owned==authorized);
        CHECK(paid==authorized);
    }

    // The formerly mistaken same-cell restore must not let the remaining
    // site-bearing legacy token move a deceased or unrelated dependent.
    // A different eligible parent may act, but never through this token.
    for(const bool deceased:{false,true}){
        auto input=outbound;
        auto& carrier=input.runtime.at(escortParent);
        carrier.dependentEscort.clear();
        carrier.pos=input.runtime.at(escortedChild.id).pos;
        const auto token=carrier.pendingContext.token;
        const CharacterId thirdAdult=input.world.characters.at(2).id;
        const CharacterId parent=deceased?escortParent:escortOtherParent;
        input.households=HouseholdBook{};
        input.genealogy=GenealogyBook{};
        for(auto& c:input.world.characters){
            if(c.id==escortedChild.id){
                c.parentIds={parent,thirdAdult};
                c.alive=!deceased;
            }
            if(c.id==escortOtherParent ||c.id==thirdAdult)c.alive=!deceased;
        }
        CHECK(input.genealogy.registerBirth(escortedChild.id,parent,thirdAdult));
        std::vector<std::uint8_t> stored,reopened;
        SimulationStateSnapshot decoded;
        Simulation live(50505),repeat(50505);
        CHECK(encodeSimulationSnapshot(input,stored));
        CHECK(decodeSimulationSnapshot(stored,decoded));
        CHECK(live.restoreSnapshot(decoded)&&repeat.restoreSnapshot(decoded));
        CHECK(!live.captureSnapshot().runtime.at(escortParent).dependentEscort.active());
        const auto anotherOwner=[&](const SimulationStateSnapshot& snapshot){
            return std::any_of(snapshot.runtime.begin(),snapshot.runtime.end(),
                [&](const auto& e){return e.first!=escortParent
                    &&e.second.dependentEscort.child==escortedChild.id;});
        };
        bool ended=false;
        for(int i=0;i<12;++i){
            const auto before=live.captureSnapshot();
            if(before.runtime.at(escortParent).pendingContext.token!=token){
                ended=true;
                break;
            }
            live.step();repeat.step();
            const auto after=live.captureSnapshot();
            CHECK(!after.runtime.at(escortParent).dependentEscort.active());
            if(!anotherOwner(before)&&!anotherOwner(after)){
                CHECK(sameGridPos(before.runtime.at(escortedChild.id).pos,
                                  after.runtime.at(escortedChild.id).pos));
                CHECK(before.world.primitiveSanitationSites.front().useCount==
                      after.world.primitiveSanitationSites.front().useCount);
            }
            CHECK(encodeSimulationSnapshot(after,stored));
            CHECK(encodeSimulationSnapshot(repeat.captureSnapshot(),reopened));
            CHECK(stored==reopened);
            ended|=after.runtime.at(escortParent).pendingContext.token!=token;
        }
        CHECK(ended);
    }

    // A real critical need interrupts outbound care, but never its escort obligation.
    findCharacter(escorted,escortParent)->needs.thirst=0.99;
    escorted.step();
    auto interrupted=escorted.captureSnapshot();
    CHECK(interrupted.runtime.at(escortParent).dependentEscort.active());
    CHECK(interrupted.runtime.at(escortParent).dependentEscort.returning);
    CHECK(interrupted.runtime.at(escortParent).pos.x==interrupted.runtime.at(escortedChild.id).pos.x);
    CHECK(interrupted.runtime.at(escortParent).pos.y==interrupted.runtime.at(escortedChild.id).pos.y);
    std::vector<std::uint8_t> bytes;
    CHECK(encodeSimulationSnapshot(interrupted,bytes));
    SimulationStateSnapshot decoded;
    CHECK(decodeSimulationSnapshot(bytes,decoded));
    CHECK(decoded.runtime.at(escortParent).dependentEscort.child==escortedChild.id);
    Simulation resumed(50505);
    CHECK(resumed.restoreSnapshot(decoded));
    // After survival work ends, the saved obligation resumes before ordinary planning.
    auto relieved=resumed.captureSnapshot();
    for(auto& adult:relieved.world.characters)adult.needs={0.02,0.02,0.02,0.02,0.02};
    auto& r=relieved.runtime.at(escortParent);
    r.pendingContext.clear();r.plan.clear();r.actionIndex=0;r.goal=Goal::Idle;
    r.navigationRoute.clear();r.navigationRouteIndex=0;
    r.navigationHasTarget=false;r.navigationRouteFailed=false;
    CHECK(resumed.restoreSnapshot(relieved));
    bool returned=false;
    for(int i=0;i<180 &&!returned;++i){
        GridPos before{},parent{},child{};
        CHECK(resumed.runtimePosition(escortParent,before));
        resumed.step();
        CHECK(resumed.runtimePosition(escortParent,parent));
        CHECK(resumed.runtimePosition(escortedChild.id,child));
        CHECK(parent.x==child.x &&parent.y==child.y);
        CHECK(std::abs(parent.x-before.x)+std::abs(parent.y-before.y)<=1);
        returned=!resumed.captureSnapshot().runtime.at(escortParent).dependentEscort.active();
    }
    CHECK(returned);
    GridPos returnedChild{};
    CHECK(resumed.runtimePosition(escortedChild.id,returnedChild));
    CHECK(returnedChild.x==escortHome.x &&returnedChild.y==escortHome.y);
    CHECK(resumed.world().primitiveSanitationSites.front().useCount==0);
    // Normal assistance still uses the site exactly once and persists the return.
    Simulation normal(50505);CHECK(normal.restoreSnapshot(escortedSnapshot));
    bool used=false;
    for(int i=0;i<180 &&!used;++i){
        normal.step();
        used=normal.world().primitiveSanitationSites.front().useCount==1;
    }
    CHECK(used);
    auto returning=normal.captureSnapshot();
    CHECK(returning.runtime.at(escortParent).dependentEscort.active());
    CHECK(returning.runtime.at(escortParent).dependentEscort.returning);
    const auto returnPose=normal.observeResidentPresentation(escortParent);
    CHECK(returnPose.active &&returnPose.kind==PresentationActionKind::Parenting);
    CHECK(returnPose.phase==PresentationActionPhase::Moving &&returnPose.dependentEscortReturning);
    CHECK(returnPose.targetResidentId==escortedChild.id);
    CHECK(returnPose.hasTargetGrid &&sameGridPos(returnPose.targetGrid,escortHome));
    CHECK(returnPose.contextActionToken==returning.runtime.at(escortParent).pendingContext.token);
    // Controlled idle resume: take the genuine post-sanitation escort and
    // remove only its queued work, as when an interruption has just finished.
    // An ordinary urgent Sleep value must not license new discretionary work.
    auto ready=returning;
    ready.world.minute+=((15-ready.world.minute%15)%15);
    auto& waiting=ready.runtime.at(escortParent);
    waiting.pendingContext.clear();waiting.plan.clear();waiting.actionIndex=0;
    waiting.goal=Goal::Idle;waiting.navigationRoute.clear();waiting.navigationRouteIndex=0;
    waiting.navigationHasTarget=false;waiting.navigationArrived=false;waiting.navigationRouteFailed=false;
    waiting.penaltyUntilMinute=ready.world.minute;
    for(auto& c:ready.world.characters){
        if(c.id==escortParent)c.needs={.04,.04,.74,.04,.04};
        if(c.id==escortedChild.id)c.needs.thirst=.96;
    }
    CHECK(!sameGridPos(waiting.pos,escortHome));
    CHECK(sameGridPos(waiting.pos,ready.runtime.at(escortedChild.id).pos));
    Simulation priority(50505),priorityReplay(50505);
    CHECK(priority.restoreSnapshot(ready));
    priority.step();
    auto mid=priority.captureSnapshot();
    const auto& leg=mid.runtime.at(escortParent).pendingContext;
    CHECK(leg.active()&&leg.kind==ContextActionKind::Parenting
          &&leg.parentingAction==ParentingAction::ToiletAssist
          &&leg.parentingTarget==escortedChild.id&&leg.civilization.quantity==2
          &&sameGridPos(leg.targetPos,escortHome));
    CHECK(encodeSimulationSnapshot(mid,bytes));
    CHECK(decodeSimulationSnapshot(bytes,decoded));
    CHECK(priorityReplay.restoreSnapshot(decoded));
    GridPos before{};
    CHECK(priority.runtimePosition(escortParent,before));
    int groundSteps=0;
    for(int i=0;i<100&&priority.captureSnapshot().runtime.at(escortParent).dependentEscort.active();++i){
        priority.step();priorityReplay.step();
        GridPos pos{},childPos{};
        CHECK(priority.runtimePosition(escortParent,pos));
        CHECK(priority.runtimePosition(escortedChild.id,childPos));
        CHECK(sameGridPos(pos,childPos));
        const int displacement=std::abs(pos.x-before.x)+std::abs(pos.y-before.y);
        CHECK(displacement<=1);
        groundSteps+=displacement;before=pos;
    }
    CHECK(!priority.captureSnapshot().runtime.at(escortParent).dependentEscort.active());
    CHECK(groundSteps>0&&sameGridPos(before,escortHome));
    CHECK(!priority.observeResidentPresentation(escortParent).dependentEscortReturning);
    CHECK(priority.world().primitiveSanitationSites.front().useCount==1);
    std::vector<std::uint8_t> replayBytes;
    CHECK(encodeSimulationSnapshot(priority.captureSnapshot(),bytes));
    CHECK(encodeSimulationSnapshot(priorityReplay.captureSnapshot(),replayBytes));
    CHECK(bytes==replayBytes);

    // Hard caregiver crisis from the same physically returning state:
    // carried water must be consumed by the genuine Drink, before resuming.
    auto crisis=ready;
    for(auto& c:crisis.world.characters)if(c.id==escortParent){
        c.needs={.04,.99,.04,.04,.04};
        c.civilization.inventory=Inventory{};
        c.civilization.inventory.add({ItemKind::SimpleContainer,MaterialKind::Unknown,1,.7,1});
        c.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Water,1,.7,1});
        CHECK(portableWaterCount(c.civilization.inventory)==1);
    }
    Simulation thirstFirst(50505);CHECK(thirstFirst.restoreSnapshot(crisis));
    thirstFirst.step();
    auto crisisAfter=thirstFirst.captureSnapshot();
    CHECK(crisisAfter.runtime.at(escortParent).dependentEscort.active());
    CHECK(crisisAfter.runtime.at(escortParent).pendingContext.kind!=ContextActionKind::Parenting);
    CHECK(!thirstFirst.observeResidentPresentation(escortParent).dependentEscortReturning);
    for(int i=0;i<24&&portableWaterCount(findCharacter(thirstFirst,escortParent)->civilization.inventory)>0;++i)
        thirstFirst.step();
    CHECK(portableWaterCount(findCharacter(thirstFirst,escortParent)->civilization.inventory)==0);
    CHECK(findCharacter(thirstFirst,escortParent)->needs.thirst<.80);

    // Keep the genuine custody state and start both residents at a real
    // bank. One remaining unit belongs to the carrier. A second can serve
    // a thirsty dependent exactly once without ending the return obligation.
    for(int units:{1,2,3}){
        auto bank=crisis;
        ResourceNodeId source=0;
        for(auto& node:bank.world.resourceNodes){
            if(node.material!=MaterialKind::Water)continue;
            node.quantity=0;
            GridPos access{};
            if(source || !resolveCivilizationResourceAccessGridPosition(bank.world,node.id,access))continue;
            source=node.id;
            node.quantity=units;
            bank.runtime.at(escortParent).pos=bank.runtime.at(escortedChild.id).pos=access;
        }
        CHECK(source!=0);
        for(auto& person:bank.world.characters){
            if(person.id==escortParent)person.civilization.inventory=Inventory{};
            if(person.id==escortedChild.id)person.needs.thirst=.96;
        }
        Simulation pair(50505),restored(50505);
        CHECK(pair.restoreSnapshot(bank));
        bool paid=false;
        for(int step=0;step<12 && !paid;++step){
            pair.step();
            for(const auto& node:pair.world().resourceNodes){
                if(node.id!=source || node.quantity==units)continue;
                CHECK(node.quantity==std::max(0,units-2));
                CHECK((findCharacter(pair,escortedChild.id)->needs.thirst<.7)==(units>1));
                paid=true;
            }
        }
        CHECK(paid);
        CHECK(pair.captureSnapshot().runtime.at(escortParent).dependentEscort.active());
        CHECK(encodeSimulationSnapshot(pair.captureSnapshot(),bytes));
        CHECK(decodeSimulationSnapshot(bytes,decoded) && restored.restoreSnapshot(decoded));
        pair.step();restored.step();
        for(const auto& node:pair.world().resourceNodes)
            if(node.id==source)CHECK(node.quantity==std::max(0,units-2));
        CHECK(encodeSimulationSnapshot(pair.captureSnapshot(),bytes));
        CHECK(encodeSimulationSnapshot(restored.captureSnapshot(),replayBytes));
        CHECK(bytes==replayBytes);
    }

    CHECK(encodeSimulationSnapshot(returning,bytes));
    CHECK(decodeSimulationSnapshot(bytes,decoded));
    Simulation returnCopy(50505);CHECK(returnCopy.restoreSnapshot(decoded));
    const auto pending=returnCopy.observePendingContextAction(escortParent);
    CHECK(pending.active);
    returnCopy.setExternalPhysicalExecution(true);
    const auto bladder=findCharacter(returnCopy,escortedChild.id)->needs.bladder;
    CHECK(returnCopy.completeExternalContextAction(escortParent,pending.token,escortHome));
    CHECK(!returnCopy.completeExternalContextAction(escortParent,pending.token,escortHome));
    CHECK(returnCopy.world().primitiveSanitationSites.front().useCount==1);
    CHECK(findCharacter(returnCopy,escortedChild.id)->needs.bladder==bladder);
    CHECK(!returnCopy.captureSnapshot().runtime.at(escortParent).dependentEscort.active());
    // Site invalidation becomes a physical return with no invented assistance.
    Simulation invalid(50505);CHECK(invalid.restoreSnapshot(outbound));
    invalid.world().primitiveSanitationSites.front().active=false;
    CHECK(encodeSimulationSnapshot(invalid.captureSnapshot(),bytes));
    for(int i=0;i<180 &&invalid.captureSnapshot().runtime.at(escortParent).dependentEscort.active();++i)
        invalid.step();
    CHECK(!invalid.captureSnapshot().runtime.at(escortParent).dependentEscort.active());
    CHECK(invalid.world().primitiveSanitationSites.front().useCount==0);
    // The same closed site and original escort token: only actual arrival by
    // both participants can leave a first-hand rejection. Neither case pays for care.
    for(const bool reached:{false,true}){
        auto interruptedLeg=outbound;
        auto& site=interruptedLeg.world.primitiveSanitationSites.front();
        site.active=false;
        auto& adult=interruptedLeg.runtime.at(escortParent);
        auto& dependent=interruptedLeg.runtime.at(escortedChild.id);
        const auto token=adult.pendingContext.token;
        CHECK(token &&adult.dependentEscort.site==site.id);
        CHECK(!sameGridPos(adult.pos,site.pos));
        if(reached) adult.pos=dependent.pos=site.pos;
        Simulation leg(50505);CHECK(leg.restoreSnapshot(interruptedLeg));
        std::vector<CoreContextOutcomeEvent> outcomes;
        leg.onCoreContextOutcome([&](const CoreContextOutcomeEvent& e){
            if(e.token==token) outcomes.push_back(e);
        });
        for(int i=0;i<180 &&leg.captureSnapshot().runtime.at(escortParent).dependentEscort.active();++i)
            leg.step();
        CHECK(outcomes.size()==(reached?1u:0u));
        if(reached){
            CHECK(outcomes[0].code==CoreContextOutcomeCode::ParentingRejected);
            CHECK(outcomes[0].actor==escortParent &&outcomes[0].target==escortedChild.id);
        }
        const auto returned=leg.captureSnapshot();
        CHECK(!returned.runtime.at(escortParent).dependentEscort.active());
        CHECK(sameGridPos(returned.runtime.at(escortedChild.id).pos,escortHome));
        CHECK(returned.world.primitiveSanitationSites.front().useCount==0);
    }
    // A separated legacy return token is not physical custody. Neither the native
    // step nor an ACK for the right token and destination can move the child.
    for(const int offset:{-8,1,3}){
        auto separated=returning;
        auto& parent=separated.runtime.at(escortParent);
        parent.dependentEscort.clear();
        parent.pos.x=separated.runtime.at(escortedChild.id).pos.x+offset;
        const auto childBefore=separated.runtime.at(escortedChild.id).pos;
        const auto issued=parent.pendingContext;
        CHECK(encodeSimulationSnapshot(separated,bytes));
        SimulationStateSnapshot split; CHECK(decodeSimulationSnapshot(bytes,split));
        for(const bool external:{false,true}){
            Simulation trial(50505); CHECK(trial.restoreSnapshot(split));
            CHECK(!trial.captureSnapshot().runtime.at(escortParent).dependentEscort.active());
            trial.setExternalPhysicalExecution(external);
            if(external){
                CHECK(!trial.completeExternalContextAction(escortParent,issued.token,issued.targetPos));
            }else trial.step();
            const auto after=trial.captureSnapshot();
            CHECK(sameGridPos(after.runtime.at(escortedChild.id).pos,childBefore));
            CHECK(after.runtime.at(escortParent).pendingContext.token!=issued.token);
            CHECK(!after.runtime.at(escortParent).dependentEscort.active());
            CHECK(after.world.primitiveSanitationSites.front().useCount==
                  separated.world.primitiveSanitationSites.front().useCount);
            Simulation replay(50505);
            SimulationStateSnapshot afterDecode;
            CHECK(encodeSimulationSnapshot(after,bytes));CHECK(decodeSimulationSnapshot(bytes,afterDecode));
            CHECK(replay.restoreSnapshot(afterDecode));CHECK(encodeSimulationSnapshot(replay.captureSnapshot(),replayBytes));
            CHECK(bytes==replayBytes);
        }
    }
    // Legacy in-flight return payloads upgrade to the dedicated state on load.
    auto legacy=returning;
    legacy.runtime.at(escortParent).dependentEscort.clear();
    CHECK(encodeSimulationSnapshot(legacy,bytes));
    CHECK(decodeSimulationSnapshot(bytes,decoded));
    Simulation upgraded(50505);CHECK(upgraded.restoreSnapshot(decoded));
    CHECK(upgraded.captureSnapshot().runtime.at(escortParent).dependentEscort.active());
    CHECK(upgraded.captureSnapshot().runtime.at(escortParent).dependentEscort.returning);
    // No historical escort is invented at a distance. Two co-located legacy
    // claims keep exactly the previous lower-actor-ID tie break.
    {
        auto remote=decoded;
        ++remote.runtime.at(escortParent).pos.x;
        Simulation copy(50505);CHECK(copy.restoreSnapshot(remote));
        CHECK(!copy.captureSnapshot().runtime.at(escortParent).dependentEscort.active());
        auto pair=decoded;
        for(auto& c:pair.world.characters)if(c.id==escortOtherParent)c.alive=true;
        auto& rival=pair.runtime.at(escortOtherParent);
        rival.pos=pair.runtime.at(escortedChild.id).pos;
        rival.pendingContext=pair.runtime.at(escortParent).pendingContext;
        rival.pendingContext.token=pair.nextContextActionToken++;
        CHECK(copy.restoreSnapshot(pair));
        const auto state=copy.captureSnapshot();
        CHECK(state.runtime.at(std::min(escortParent,escortOtherParent)).dependentEscort.child==escortedChild.id);
        CHECK(!state.runtime.at(std::max(escortParent,escortOtherParent)).dependentEscort.active());

        // Legacy arbitration must compare the same contact and eligibility
        // prerequisites for both claimants before applying the old ID tiebreak.
        const CharacterId low=std::min(escortParent,escortOtherParent);
        const CharacterId high=std::max(escortParent,escortOtherParent);
        const CharacterId kid=escortedChild.id;
        auto who=[&](const SimulationStateSnapshot& input,CharacterId expected){
            std::vector<std::uint8_t> stored,reopened;
            SimulationStateSnapshot inputDecoded;
            Simulation test(50505),repeat(50505);
            if(!encodeSimulationSnapshot(input,stored)
               ||!decodeSimulationSnapshot(stored,inputDecoded)
               ||!test.restoreSnapshot(inputDecoded)
               ||!repeat.restoreSnapshot(inputDecoded))return false;
            const auto before=test.captureSnapshot();
            const auto& lowState=before.runtime.at(low).dependentEscort;
            const auto& highState=before.runtime.at(high).dependentEscort;
            if(lowState.child!=(expected==low?kid:0)
               ||highState.child!=(expected==high?kid:0))return false;
            if(!encodeSimulationSnapshot(before,stored)
               ||!encodeSimulationSnapshot(repeat.captureSnapshot(),reopened)
               ||stored!=reopened)return false;
            SimulationStateSnapshot saved;
            if(!decodeSimulationSnapshot(stored,saved))return false;
            return true;
        };

        for(const int lane:{0,1,2,3}){
            auto input=pair;
            if(lane==1)input.runtime.at(low).pos.x+=8;
            if(lane==2)for(auto& c:input.world.characters)
                if(c.id==low)c.alive=false;
            if(lane==3)input.runtime.at(low).pendingContext.clear();
            const CharacterId expected=lane==0?low:high;
            CHECK(who(input,expected));
            Simulation trial(50505),repeat(50505);
            std::vector<std::uint8_t> stored,reopened;
            SimulationStateSnapshot reopenedInput;
            CHECK(encodeSimulationSnapshot(input,stored));
            CHECK(decodeSimulationSnapshot(stored,reopenedInput));
            CHECK(trial.restoreSnapshot(reopenedInput)&&repeat.restoreSnapshot(reopenedInput));
            const GridPos start=reopenedInput.runtime.at(kid).pos;
            for(int t=0;t<6;++t){
                trial.step();repeat.step();
                const auto after=trial.captureSnapshot();
                CHECK(sameGridPos(after.runtime.at(expected).pos,after.runtime.at(kid).pos));
                CHECK(after.world.primitiveSanitationSites.front().useCount
                      ==input.world.primitiveSanitationSites.front().useCount);
                CHECK(encodeSimulationSnapshot(after,stored));
                CHECK(encodeSimulationSnapshot(repeat.captureSnapshot(),reopened));
                CHECK(stored==reopened);
            }
            CHECK(!sameGridPos(trial.captureSnapshot().runtime.at(kid).pos,start));
        }

        // Real recorded custody wins regardless of which ID happens to be lower.
        auto explicitOwner=pair;
        explicitOwner.runtime.at(high).dependentEscort=
            returning.runtime.at(escortParent).dependentEscort;
        CHECK(who(explicitOwner,high));
        std::vector<std::uint8_t> explicitBytes,explicitRestored;
        SimulationStateSnapshot explicitDecoded;
        Simulation explicitReplay(50505);
        CHECK(encodeSimulationSnapshot(explicitOwner,explicitBytes));
        CHECK(decodeSimulationSnapshot(explicitBytes,explicitDecoded));
        CHECK(explicitReplay.restoreSnapshot(explicitDecoded));
        CHECK(encodeSimulationSnapshot(explicitReplay.captureSnapshot(),explicitRestored));
        CHECK(explicitBytes==explicitRestored);

        // Removing an invalid lower claimant must not make the formerly
        // blocked higher claimant manufacture a structurally invalid record.
        // Preserve the existing unknown-site and explicitly recorded rest
        // inputs, rather than overwriting or inventing either state.
        for(const int boundary:{0,1,2}){
            auto input=pair;
            input.runtime.at(low).pos.x+=8;
            if(boundary==0)input.world.primitiveSanitationSites.clear();
            if(boundary==1){
                auto& child=input.runtime.at(kid);
                child.goal=Goal::Idle;
                child.plan.clear();
                child.pendingContext.clear();
                child.actionIndex=0;
                child.dependentRest={high,child.pos,input.world.minute-1,120};
            }
            if(boundary==2){
                input.runtime.at(low).pendingContext.parentingTarget=low;
                input.runtime.at(high).pendingContext.clear();
            }
            CHECK(who(input,0));
            std::vector<std::uint8_t> stored,reopened;
            SimulationStateSnapshot inputDecoded;
            Simulation preserved(50505);
            CHECK(encodeSimulationSnapshot(input,stored));
            CHECK(decodeSimulationSnapshot(stored,inputDecoded));
            CHECK(preserved.restoreSnapshot(inputDecoded));
            CHECK(encodeSimulationSnapshot(preserved.captureSnapshot(),reopened));
            CHECK(stored==reopened);
            Simulation sameInput(50505);
            CHECK(sameInput.restoreSnapshot(inputDecoded));
            for(int i=0;i<6;++i){
                preserved.step();sameInput.step();
                CHECK(encodeSimulationSnapshot(preserved.captureSnapshot(),stored));
                CHECK(encodeSimulationSnapshot(sameInput.captureSnapshot(),reopened));
                CHECK(stored==reopened);
            }
        }

        // Role qualification must be read from the input world, household and
        // genealogy, not from this Simulation's pre-existing or reset state.
        std::vector<CharacterId> otherFounders;
        for(const auto& c:pair.world.characters)
            if(c.id!=low &&c.id!=high &&c.id!=kid)otherFounders.push_back(c.id);
        CHECK(otherFounders.size()>=2);
        const auto third=otherFounders[0],fourth=otherFounders[1];
        for(const int role:{0,1,2,3,4,5,6}){
            auto input=pair;
            input.households=HouseholdBook{};
            input.genealogy=GenealogyBook{};
            CHECK(input.genealogy.registerBirth(kid,high,third));
            for(auto& c:input.world.characters){
                if(c.id==kid){c.parentIds={high,third};c.alive=role!=6;}
                if(c.id==low){
                    c.alive=true;
                    if(role==3)c.parentIds={high,third};
                    if(role==4)c.parentIds={high,fourth};
                }
                if(c.id==high){
                    c.alive=role!=5;
                    if(role==2)c.parentIds={low,fourth};
                }
                if(c.id==third)c.alive=false;
                if(c.id==fourth)c.alive=false;
            }
            if(role==1)CHECK(input.households.create(8001,{low,kid}));
            if(role==2)CHECK(input.genealogy.registerBirth(high,low,fourth));
            if(role==3)CHECK(input.genealogy.registerBirth(low,high,third));
            if(role==4)CHECK(input.genealogy.registerBirth(low,high,fourth));
            // unrelated living parent; household; grandparent; sibling;
            // half-sibling; community orphan; deceased dependent.
            CHECK(who(input,role==0?high:role==6?0:low));
        }

    }
    // Survival preemption also preserves a return already underway.
    findCharacter(upgraded,escortParent)->needs.thirst=0.99;
    upgraded.step();
    CHECK(upgraded.captureSnapshot().runtime.at(escortParent).dependentEscort.active());
    CHECK(upgraded.captureSnapshot().runtime.at(escortParent).dependentEscort.returning);
    // Give a second living caregiver work issued before the first pickup.
    // A site-bearing variant models a legacy in-flight token with no escort.
    for(const int phase:{0,1,2}){
        auto contested=outbound;
        for(auto& c:contested.world.characters)
            if(c.id==escortOtherParent)c.alive=true;
        const auto parent=contested.runtime.at(escortParent);
        auto& rival=contested.runtime.at(escortOtherParent);
        const GridPos childAtPickup=contested.runtime.at(escortedChild.id).pos;
        rival.pos=phase==0 ? childAtPickup : sanitationTarget;
        rival.pendingContext=parent.pendingContext;
        rival.pendingContext.token=contested.nextContextActionToken++;
        const auto rivalToken=rival.pendingContext.token;
        rival.pendingContext.issuedMinute=contested.world.minute;
        rival.pendingContext.targetPos=phase==1 ? sanitationTarget : childAtPickup;
        if(phase==0){
            rival.pendingContext.sanitationSiteId=0;
            rival.pendingContext.civilization.hasFacilityTarget=false;
        }
        if(phase==2)rival.pendingContext.civilization.quantity=2;
        CHECK(parent.dependentEscort.active()&&!rival.dependentEscort.active());
        CHECK(encodeSimulationSnapshot(contested,bytes));
        CHECK(decodeSimulationSnapshot(bytes,decoded));

        Simulation native(50505);
        CHECK(native.restoreSnapshot(decoded));
        bool returnedWithOneUse=false;
        for(int i=0;i<180;++i){
            native.step();
            const auto state=native.captureSnapshot();
            const auto& owner=state.runtime.at(escortParent);
            const auto& other=state.runtime.at(escortOtherParent);
            const auto uses=state.world.primitiveSanitationSites.front().useCount;
            CHECK(uses<=1);
            if(i==0)CHECK(!other.pendingContext.active());
            CHECK(!other.dependentEscort.active());
            CHECK(sameGridPos(owner.pos,state.runtime.at(escortedChild.id).pos));
            if(!owner.dependentEscort.active()){
                CHECK(uses==1&&sameGridPos(owner.pos,escortHome));
                returnedWithOneUse=true;
                break;
            }
            CHECK(owner.dependentEscort.child==escortedChild.id);
            CHECK(encodeSimulationSnapshot(state,bytes));
        }
        CHECK(returnedWithOneUse);

        // A stale external return acknowledgment must not move the child.
        if(phase==2){
            Simulation external(50505);
            CHECK(external.restoreSnapshot(decoded));
            external.setExternalPhysicalExecution(true);
            CHECK(!external.completeExternalContextAction(
                escortOtherParent,rivalToken,childAtPickup));
            const auto rejected=external.captureSnapshot();
            CHECK(!rejected.runtime.at(escortOtherParent).pendingContext.active());
            CHECK(rejected.runtime.at(escortParent).dependentEscort.active());
            CHECK(sameGridPos(rejected.runtime.at(escortedChild.id).pos,childAtPickup));
            CHECK(rejected.world.primitiveSanitationSites.front().useCount==0);
        }
    }
    // A dependent has exactly one carrier in persisted truth.
    auto duplicate=returning;
    duplicate.runtime.at(escortOtherParent).dependentEscort=
        duplicate.runtime.at(escortParent).dependentEscort;
    duplicate.runtime.at(escortOtherParent).pos=duplicate.runtime.at(escortParent).pos;
    CHECK(!encodeSimulationSnapshot(duplicate,bytes));
    CHECK(!normal.restoreSnapshot(duplicate));
    CHECK(encodeSimulationSnapshot(returning,bytes));
    bytes.pop_back();
    decoded.world.minute=123;
    CHECK(!decodeSimulationSnapshot(bytes,decoded));
    CHECK(decoded.world.minute==123);
    // The real noon life cycle may kill the carrier after this minute's
    // movement. The checkpoint at that SAME boundary must release custody,
    // not delay a living child's access to other caregivers by a tick.
    auto duringRealDeath=interrupted;
    duringRealDeath.world.minute=719;
    for(auto& adult:duringRealDeath.world.characters)if(adult.id==escortParent){
        adult.hasBirthMinute=true;
        adult.birthMinute=-111*LifeMinutesPerYear;
        adult.needs.thirst=.99;
    }
    Simulation naturalDeath(50505);
    CHECK(naturalDeath.restoreSnapshot(duringRealDeath));
    CHECK(naturalDeath.captureSnapshot().runtime.at(escortParent).dependentEscort.active());
    CHECK(findCharacter(naturalDeath,escortParent)->alive);
    naturalDeath.step();
    CHECK(naturalDeath.world().minute==720);
    CHECK(!findCharacter(naturalDeath,escortParent)->alive);
    CHECK(findCharacter(naturalDeath,escortedChild.id)->alive);
    CHECK(!naturalDeath.captureSnapshot().runtime.at(escortParent).dependentEscort.active());
    CHECK(!naturalDeath.observePendingContextAction(escortParent).active);
    CHECK(encodeSimulationSnapshot(naturalDeath.captureSnapshot(),bytes));
    CHECK(decodeSimulationSnapshot(bytes,decoded));
    Simulation deathReplay(50505);
    CHECK(deathReplay.restoreSnapshot(decoded));
    CHECK(!deathReplay.captureSnapshot().runtime.at(escortParent).dependentEscort.active());

    // Use an actual deprivation death of the dependent at a noon boundary,
    // not a snapshot with the dead flag already set. Keep both the ordinary
    // return and the original thirst-interrupted, self-survival branch.
    for(const int phase:{0,1,2}){
        auto receiverDeath=phase==0 ? returning : (phase==1 ? ready : interrupted);
        int minute=719;
        for(int day=0;day<365;++day){
            if(deterministicHealthRoll(50505,escortedChild.id,day,0x4845414c54484450ULL)<.01){
                minute=day*LifeMinutesPerDay+719;
                break;
            }
        }
        const int shift=minute-receiverDeath.world.minute;
        auto& holder=receiverDeath.runtime.at(escortParent);
        if(holder.pendingContext.active())holder.pendingContext.issuedMinute+=shift;
        if(phase==0){
            CHECK(holder.pendingContext.active());
            CHECK(holder.pendingContext.civilization.quantity==2);
            holder.plan.clear();
            holder.actionIndex=0;
        }
        holder.dependentEscort.startedMinute+=shift;
        receiverDeath.world.minute=minute;
        for(auto& resident:receiverDeath.world.characters){
            if(phase==1&&resident.id==escortParent)resident.needs.thirst=.86;
            if(resident.id==escortedChild.id){
                resident.birthMinute+=shift;
                resident.genetics.healthPotential=.5;
                resident.lifeCondition.physicalHealth=1.0;
                resident.needs={1.,1.,.5,.5,.5};
            }
        }
        Simulation receiver(50505);
        CHECK(receiver.restoreSnapshot(receiverDeath));
        CHECK(receiver.captureSnapshot().runtime.at(escortParent).dependentEscort.active());
        receiver.step();
        const auto state=receiver.captureSnapshot();
        const auto& survived=state.runtime.at(escortParent);
        CHECK(state.world.minute==minute+1);
        CHECK(findCharacter(receiver,escortParent)->alive);
        CHECK(!findCharacter(receiver,escortedChild.id)->alive);
        CHECK(findCharacter(receiver,escortedChild.id)->lifeHistory.back().type==LifeEventType::Death);
        CHECK(findCharacter(receiver,escortedChild.id)->lifeHistory.back().value==static_cast<int>(DeathCause::Deprivation));
        CHECK(!survived.dependentEscort.active());
        CHECK(!survived.pendingContext.active());
        if(phase==0)CHECK(!survived.navigationHasTarget);
        if(phase==2){
            CHECK(survived.goal==Goal::Drink);
            CHECK(survived.actionIndex<survived.plan.size());
            CHECK(survived.plan[survived.actionIndex].type==ActionType::EmergencyUse);
            CHECK(survived.navigationHasTarget);
        }
        CHECK(receiver.world().primitiveSanitationSites.front().useCount==(phase==2?0:1));
        CHECK(encodeSimulationSnapshot(state,bytes));
        CHECK(decodeSimulationSnapshot(bytes,decoded));
        Simulation replay(50505);
        CHECK(replay.restoreSnapshot(decoded));
        CHECK(!replay.captureSnapshot().runtime.at(escortParent).dependentEscort.active());
        CHECK(!replay.captureSnapshot().runtime.at(escortParent).pendingContext.active());
        CHECK(encodeSimulationSnapshot(replay.captureSnapshot(),replayBytes));
        CHECK(bytes==replayBytes);
    }

    // A dead caregiver leaves the child at its actual last position for community care.
    auto bereaved=interrupted;
    for(auto& adult:bereaved.world.characters)if(adult.id==escortParent)adult.alive=false;
    Simulation death(50505);CHECK(death.restoreSnapshot(bereaved));
    GridPos last{};CHECK(death.runtimePosition(escortedChild.id,last));
    death.step();
    GridPos after{};CHECK(death.runtimePosition(escortedChild.id,after));
    CHECK(after.x==last.x &&after.y==last.y);
    CHECK(!death.captureSnapshot().runtime.at(escortParent).dependentEscort.active());
    auto lostChild=interrupted;
    for(auto& child:lostChild.world.characters)if(child.id==escortedChild.id)child.alive=false;
    Simulation childDeath(50505);CHECK(childDeath.restoreSnapshot(lostChild));
    childDeath.step();
    CHECK(!childDeath.captureSnapshot().runtime.at(escortParent).dependentEscort.active());
}
