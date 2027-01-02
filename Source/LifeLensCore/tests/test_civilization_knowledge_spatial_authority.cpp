#include <algorithm>
#include <cstdint>
#include <iostream>
#include <string>
#include <utility>

#include "lifelens/CivilizationKnowledgeTransmission.h"
#include "lifelens/Simulation.h"
#include "lifelens/CoreNavigation.h"
#include "lifelens/ResidentMind.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/PrimitiveFireProgression.h"
#include "lifelens/ResidentCivilizationOutcomeLearning.h"

using namespace lifelens;

#define CHECK(expr) do { \
    if(!(expr)) { \
        std::cerr << "CHECK failed: " #expr << " at line " << __LINE__ << '\n'; \
        return 1; \
    } \
} while(false)

static int testAmbientCraftWitness()
{
    constexpr int minute=480;
    constexpr TechniqueId technique=TechniqueId::SharpFlake;
    constexpr auto crafted=CivilizationEventType::Crafted;
    // Pick a seed with a positive existing witness roll. No receipt is inserted.
    WorldSeed seed=1;
    while(seed<64 && deterministicKnowledgeUnit(seed+7919ULL,
          civilizationTechniqueFactId(seed,1,technique,minute,crafted),1,2,minute/15)>=.48)
        ++seed;
    CHECK(seed<64);
    auto rules=DefaultSimulationRuleset;
    rules.needs.hungerPerMinute=rules.needs.thirstPerMinute=rules.needs.sleepPerMinute=0;
    rules.needs.bladderPerMinute=rules.needs.hygienePerMinute=0;
    Simulation setup(seed,0,CurrentWorldGenerationVersion,rules);
    setup.setupNewGame();
    auto checkpoint=setup.captureSnapshot();
    auto& maker=checkpoint.world.characters[0];
    auto& learner=checkpoint.world.characters[1];
    CHECK(maker.id==1 && learner.id==2 && checkpoint.world.minute==minute);
    maker.civilization.knowledge.learn(technique,KnowledgeLevel::Reproducible,.8);
    maker.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Flint,2,.55,1});
    maker.needs=learner.needs={.02,.02,.02,.02,.02};
    learner.personality.curiosity=learner.personality.sociability=.95;
    learner.civilization.inventory=Inventory{};

    auto& makerRuntime=checkpoint.runtime.at(maker.id);
    const GridPos craftPosition=makerRuntime.pos;
    auto& pending=makerRuntime.pendingContext;
    pending.clear();
    pending.token=checkpoint.nextContextActionToken++;
    pending.kind=ContextActionKind::Civilization;
    pending.issuedMinute=minute;
    pending.civilization.intent=CivilizationIntent::Craft;
    pending.civilization.technique=technique;
    pending.civilization.material=MaterialKind::Flint;

    GridPos midpoint{},edge{};
    bool found=false;
    for(const auto direction:{GridPos{1,0},GridPos{-1,0},GridPos{0,1},GridPos{0,-1}}){
        midpoint={craftPosition.x+direction.x,craftPosition.y+direction.y};
        edge={midpoint.x+direction.x,midpoint.y+direction.y};
        if(coreGroundTraversable(checkpoint.world,midpoint)
           && coreGroundTraversable(checkpoint.world,edge)
           && residentHasLineOfSight(checkpoint.world,edge,craftPosition)){
            found=true;
            break;
        }
    }
    CHECK(found);
    enum class View { SameCell, OpenAtEdge, BlockedAtEdge };
    for(const auto view:{View::SameCell,View::OpenAtEdge,View::BlockedAtEdge}){
        auto input=checkpoint;
        const auto observerPosition=view==View::SameCell ? craftPosition : edge;
        const bool sees=view!=View::BlockedAtEdge;
        input.runtime.at(learner.id).pos=observerPosition;
        if(!sees){
            ConstructedFacility shelter;
            shelter.id=771903; shelter.kind=FacilityKind::Shelter; shelter.pos=midpoint;
            shelter.active=true; shelter.state=FacilityState::Operational; shelter.durability=1;
            shelter.initiatedBy=shelter.lastWorkedBy=maker.id;
            shelter.startedMinute=shelter.completedMinute=0;
            const auto spec=facilityConstructionSpec(shelter.kind);
            shelter.requiredWork=shelter.constructionWork=spec.requiredWork;
            shelter.requirements=spec.requirements;
            for(auto& requirement:shelter.requirements) requirement.delivered=requirement.required;
            input.world.facilities.push_back(shelter);
        }
        CHECK(residentHasLineOfSight(input.world,observerPosition,craftPosition)==sees);
        const auto factId=civilizationTechniqueFactId(seed,maker.id,technique,minute,crafted);
        CHECK(!input.socialKnowledge.findReceipt(learner.id,factId));
        CHECK(!learner.civilization.knowledge.knowsAtLeast(technique,KnowledgeLevel::Observed));

        std::string error;
        std::vector<std::uint8_t> initial,beforeRestore,afterRestore;
        SimulationStateSnapshot decoded;
        CHECK(encodeSimulationSnapshot(input,initial,&error));
        CHECK(decodeSimulationSnapshot(initial,decoded,&error));
        Simulation sim(1,0,CurrentWorldGenerationVersion,rules);
        Simulation restored(1,0,CurrentWorldGenerationVersion,rules);
        CHECK(sim.restoreSnapshot(decoded,&error));
        CHECK(restored.restoreSnapshot(decoded,&error));
        sim.step();
        restored.step();
        CHECK(encodeSimulationSnapshot(sim.captureSnapshot(),beforeRestore,&error));
        CHECK(encodeSimulationSnapshot(restored.captureSnapshot(),afterRestore,&error));
        CHECK(beforeRestore==afterRestore);
        const auto& actualMaker=sim.world().characters[0];
        CHECK(actualMaker.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Flint)==0);
        CHECK(actualMaker.civilization.inventory.count(ItemKind::SharpFlake,MaterialKind::Flint)==1);
        CHECK(sim.socialKnowledge().findReceipt(maker.id,factId)!=nullptr);
        const auto* receipt=sim.socialKnowledge().findReceipt(learner.id,factId);
        CHECK((receipt!=nullptr)==sees);
        CHECK(!receipt || receipt->source==MemorySource::DirectWitness);
        CHECK(sim.world().characters[1].civilization.knowledge.knowsAtLeast(
              technique,KnowledgeLevel::Observed)==sees);
    }
    // The maker acts before the infant this tick; only already-settled caregiver
    // contact starts dependent sleep. An unpaid plan is not a sleeping child.
    const auto factId=civilizationTechniqueFactId(seed,maker.id,technique,minute+1,crafted);
    CharacterId babyId=5;
    while(babyId<45 && deterministicKnowledgeUnit(seed+7919ULL,factId,maker.id,babyId,minute/15)>=.45)
        ++babyId;
    CHECK(babyId<45);
    enum class Rest { Pending, Asleep, ActuallyWoke };
    for(auto state:{Rest::Pending,Rest::Asleep,Rest::ActuallyWoke}){
        const bool settled=state!=Rest::Pending;
        const bool sleeping=state==Rest::Asleep;
        auto input=checkpoint;
        Character baby;baby.id=babyId;baby.name="RestWitness";baby.hasBirthMinute=true;
        baby.birthMinute=minute;baby.lifeStage=LifeStage::Baby;baby.parentIds={learner.id,input.world.characters[2].id};
        baby.civilization.character=baby.id;baby.needs={.03,.03,.85,.03,.03};baby.development.health=1;
        applyLifeStageProfile(baby,baby.lifeStage);
        baby.personality.curiosity=baby.personality.sociability=.95;
        input.world.characters.push_back(baby);
        CHECK(input.genealogy.registerBirth(baby.id,learner.id,input.world.characters[2].id));
        input.runtime[baby.id].pos=edge;
        auto& carer=input.runtime.at(learner.id);
        carer.pos=edge;carer.plan.clear();carer.actionIndex=0;
        auto& care=carer.pendingContext;care.clear();care.token=input.nextContextActionToken++;
        care.issuedMinute=minute;care.kind=ContextActionKind::Parenting;
        care.parentingAction=ParentingAction::PutToSleep;care.parentingTarget=baby.id;
        care.hasSpatialTarget=true;care.targetPos=edge;
        Simulation live(seed,0,CurrentWorldGenerationVersion,rules);
        CHECK(live.restoreSnapshot(input));live.setExternalPhysicalExecution(true);
        if(settled) CHECK(live.completeExternalContextAction(learner.id,care.token,edge));
        CHECK(live.captureSnapshot().runtime.at(baby.id).dependentRest.active()==settled);
        if(state==Rest::ActuallyWoke) live.world().characters.back().needs.thirst=1;
        // Preserve the issued craft until the next minute instead of inventing
        // a previous rest start. Contact is paid; the following tick accrues sleep.
        live.step();
        auto start=live.captureSnapshot();
        CHECK(start.runtime.at(baby.id).dependentRest.active()==sleeping);
        CHECK(!live.socialKnowledge().findReceipt(baby.id,factId));
        const auto remaining=start.runtime.at(baby.id).dependentRest.remainingMinutes;
        const auto fatigue=start.world.characters.back().needs.sleep;
        live.setExternalPhysicalExecution(false);live.step();
        CHECK(live.socialKnowledge().findReceipt(maker.id,factId));
        const auto* seen=live.socialKnowledge().findReceipt(baby.id,factId);
        CHECK((seen!=nullptr)==!sleeping);
        CHECK(!seen || seen->source==MemorySource::DirectWitness);
        const auto end=live.captureSnapshot();
        CHECK(end.world.characters.back().civilization.knowledge.knowsAtLeast(technique,KnowledgeLevel::Observed)==!sleeping);
        if(sleeping){
            CHECK(end.runtime.at(baby.id).dependentRest.remainingMinutes==remaining-1);
            CHECK(end.world.characters.back().needs.sleep<fatigue);
        }
    }
    return 0;
}

// The observer is processed before the maker. Measure actual sleep recovery or
// an actual wake at the demonstration, not merely a plan to go to bed.
static int testCraftSightRequiresAwakeObserver()
{
    constexpr WorldSeed seed=1;
    constexpr auto technique=TechniqueId::SharpFlake;
    constexpr int minute=481;
    const auto fact= civilizationTechniqueFactId(seed,2,technique,minute,
        CivilizationEventType::Crafted);
    auto rules=DefaultSimulationRuleset;
    rules.needs.hungerPerMinute=rules.needs.thirstPerMinute=rules.needs.sleepPerMinute=0;
    rules.needs.bladderPerMinute=rules.needs.hygienePerMinute=0;
    Simulation origin(seed,0,CurrentWorldGenerationVersion,rules);
    origin.setupNewGame();
    auto initial=origin.captureSnapshot();
    auto& world=initial.world;
    auto& observer=world.characters[0];
    auto& maker=world.characters[1];
    CHECK(observer.id==1 && maker.id==2);
    for(std::size_t i=2;i<world.characters.size();++i)world.characters[i].alive=false;
    const auto bedPos=initial.runtime.at(observer.id).pos;
    GridPos craftPos{};bool located=false;
    for(auto d:{GridPos{1,0},GridPos{0,1},GridPos{-1,0},GridPos{0,-1}}){
        craftPos={bedPos.x+d.x,bedPos.y+d.y};
        if(coreGroundTraversable(world,craftPos)&&residentHasLineOfSight(world,bedPos,craftPos)){
            located=true;break;
        }
    }
    CHECK(located);
    auto& makerRuntime=initial.runtime.at(maker.id);
    makerRuntime.pos=craftPos;
    makerRuntime.plan={{ActionType::Idle,0,30}};
    world.facilities.clear();world.objects.clear();
    observer.needs={.01,.01,1.0,.01,.01};
    observer.personality.curiosity=observer.personality.sociability=.95;
    maker.needs={.02,.02,.02,.02,.02};
    ConstructedFacility bed;
    bed.id=498821;bed.kind=FacilityKind::SleepingPlace;bed.pos=bedPos;
    bed.active=true;bed.state=FacilityState::Operational;bed.durability=1;
    bed.initiatedBy=bed.lastWorkedBy=observer.id;bed.startedMinute=bed.completedMinute=0;
    const auto spec=facilityConstructionSpec(bed.kind);
    bed.requiredWork=bed.constructionWork=spec.requiredWork;bed.requirements=spec.requirements;
    for(auto& r:bed.requirements)r.delivered=r.required;
    world.facilities.push_back(bed);

    CHECK(origin.restoreSnapshot(initial));origin.step();
    auto checkpoint=origin.captureSnapshot();
    CHECK(checkpoint.world.minute==minute && checkpoint.world.characters[0].needs.sleep<1.0);
    CHECK(origin.observeResidentPresentation(1).physicalGoal==Goal::Sleep);
    auto& paidMaker=checkpoint.world.characters[1];
    paidMaker.civilization.knowledge.learn(technique,KnowledgeLevel::Reproducible,.8);
    paidMaker.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Flint,2,.55,1});
    auto& work=checkpoint.runtime.at(2);
    work.plan.clear();work.actionIndex=0;
    auto& order=work.pendingContext;
    order.clear();order.token=checkpoint.nextContextActionToken++;
    order.kind=ContextActionKind::Civilization;order.issuedMinute=minute;
    order.civilization.intent=CivilizationIntent::Craft;
    order.civilization.technique=technique;order.civilization.material=MaterialKind::Flint;
    enum class State { Idle, Wakes, WalksToBed, Sleeping };
    for(const auto state:{State::Idle,State::Wakes,State::WalksToBed,State::Sleeping}){
        auto input=checkpoint;
        auto& r=input.runtime.at(1);
        if(state==State::Idle){
            input.world.characters[0].needs.sleep=.04;
            r.goal=Goal::Idle;r.plan={{ActionType::Idle,0,40}};r.actionIndex=0;
        }else if(state==State::Wakes){
            input.world.characters[0].needs.sleep=.6;
            input.world.characters[0].needs.thirst=1;
        }else if(state==State::WalksToBed){
            SmartObject otherBed;
            otherBed.id=884431;otherBed.kind=ObjectKind::Bed;
            std::vector<GridPos> route;
            bool found=false;
            for(auto d:{GridPos{1,0},GridPos{0,1},GridPos{-1,0},GridPos{0,-1}}){
                otherBed.pos={bedPos.x+4*d.x,bedPos.y+4*d.y};
                if(buildCoreGroundRoute(input.world,bedPos,otherBed.pos,0,route)&&route.size()>=4){found=true;break;}
            }
            CHECK(found);
            input.world.objects.push_back(otherBed);
            r.plan={{ActionType::MoveTo,otherBed.id,4},{ActionType::Use,otherBed.id,10}};
            r.goal=Goal::Sleep;r.actionIndex=0;r.announced=false;
            r.navigationHasTarget=false;r.navigationArrived=false;r.navigationRoute.clear();r.navigationRouteIndex=0;
        }
        std::string error;std::vector<std::uint8_t> frozen,out,reopened;
        SimulationStateSnapshot decoded;
        CHECK(encodeSimulationSnapshot(input,frozen,&error)&&decodeSimulationSnapshot(frozen,decoded,&error));
        Simulation live(1,0,CurrentWorldGenerationVersion,rules),replay(1,0,CurrentWorldGenerationVersion,rules);
        CHECK(live.restoreSnapshot(decoded,&error)&&replay.restoreSnapshot(decoded,&error));
        CHECK(!live.socialKnowledge().findReceipt(1,fact));
        const auto need=live.world().characters[0].needs.sleep;
        live.step();replay.step();
        CHECK(encodeSimulationSnapshot(live.captureSnapshot(),out,&error));
        CHECK(encodeSimulationSnapshot(replay.captureSnapshot(),reopened,&error)&&out==reopened);
        const auto present=live.observeResidentPresentation(1);
        if(state==State::Sleeping){
            CHECK(present.physicalGoal==Goal::Sleep&&present.phase==PresentationActionPhase::Interacting);
            CHECK(live.world().characters[0].needs.sleep<need);
        }else if(state==State::WalksToBed){
            CHECK(present.physicalGoal==Goal::Sleep&&present.phase==PresentationActionPhase::Moving);
        }else CHECK(present.physicalGoal!=Goal::Sleep);
        CHECK(live.world().characters[1].civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Flint)==0);
        CHECK(live.world().characters[1].civilization.inventory.count(ItemKind::SharpFlake,MaterialKind::Flint)==1);
        CHECK(live.socialKnowledge().findReceipt(2,fact));
        const auto receipt=live.socialKnowledge().findReceipt(1,fact);
        const bool shouldSee=state!=State::Sleeping;
        CHECK((receipt!=nullptr)==shouldSee);
        CHECK(!receipt||receipt->source==MemorySource::DirectWitness);
        CHECK(live.world().characters[0].civilization.knowledge.knowsAtLeast(technique,KnowledgeLevel::Observed)==shouldSee);
    }
    return 0;
}

static int testFirePitPreparationDoesNotDemonstrateFireMaking()
{
    constexpr int minute=480;
    constexpr CharacterId makerId=1, observerId=2;
    constexpr auto technique=TechniqueId::FireMaking;
    WorldSeed seed=0;
    GridPos position{};
    SimulationStateSnapshot checkpoint;
    // Make a legitimate nearby observer eligible for the existing witness
    // roll and select an ordinary dry setting, without seeding a receipt.
    for(WorldSeed candidate=1;candidate<64;++candidate){
        const auto fact=civilizationTechniqueFactId(
            candidate,makerId,technique,minute,CivilizationEventType::Crafted);
        if(deterministicKnowledgeUnit(candidate+7919ULL,fact,makerId,
               observerId,minute/15)>=.45) continue;
        Simulation setup(candidate);
        setup.setupNewGame();
        auto state=setup.captureSnapshot();
        const auto site=choosePrimitiveFirePitSite(
            state.world,makerId,state.runtime.at(makerId).pos);
        if(!site.available || !coreGroundTraversable(state.world,site.pos)
           || !residentHasLineOfSight(state.world,site.pos,site.pos)
           || deriveDynamicEnvironment(state.world.genesisIdentity(),
                chunkCoordForGrid(site.pos),minute).precipitationIntensity01>=.65){
            continue;
        }
        seed=candidate;
        position=site.pos;
        checkpoint=std::move(state);
        break;
    }
    CHECK(seed!=0 && checkpoint.world.minute==minute);
    auto& maker=checkpoint.world.characters[0];
    auto& observer=checkpoint.world.characters[1];
    CHECK(maker.id==makerId && observer.id==observerId);
    maker.civilization.knowledge.learn(technique,KnowledgeLevel::Reproducible,.8);
    maker.civilization.inventory=Inventory{};
    maker.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Stone,5,.5,1});
    maker.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Wood,4,.5,1});
    observer.personality.curiosity=observer.personality.sociability=.95;
    checkpoint.runtime.at(makerId).pos=position;
    checkpoint.runtime.at(observerId).pos=position;
    const auto factId=civilizationTechniqueFactId(
        seed,makerId,technique,minute,CivilizationEventType::Crafted);
    CHECK(!checkpoint.socialKnowledge.findFact(factId));
    CHECK(!observer.civilization.knowledge.knowsAtLeast(technique,KnowledgeLevel::Observed));
    const auto stock=[](const Character& c,MaterialKind material){
        return c.civilization.inventory.count(ItemKind::RawMaterial,material);
    };
    enum class Scenario { Ignite, Plan, Stone, Wood, Fuel };
    bool evidenceCorrect=true;
    for(const auto scenario:{Scenario::Ignite,Scenario::Plan,Scenario::Stone,
                              Scenario::Wood,Scenario::Fuel}){
        auto input=checkpoint;
        auto& resident=input.world.characters[0];
        const bool ignite=scenario==Scenario::Ignite;
        const bool plan=scenario==Scenario::Plan;
        const bool fuel=scenario==Scenario::Fuel;
        const auto facilityId=nextFacilityId(input.world.facilities);
        if(!plan){
            auto* pit=establishPrimitiveFirePitProject(input.world,resident,position);
            CHECK(pit && pit->id==facilityId && !pit->lit);
            if(ignite||fuel){
                CHECK(deliverFacilityMaterial(*pit,resident.civilization.inventory,
                    MaterialKind::Stone,5)==5);
                CHECK(deliverFacilityMaterial(*pit,resident.civilization.inventory,
                    MaterialKind::Wood,2)==2);
                CHECK(workOnPrimitiveFirePit(input.world,resident,facilityId,30).completed);
                CHECK(pit->active && !pit->lit && pit->fuelUnits==0 && pit->lastFireMinute==-1);
                if(ignite) CHECK(fuelPrimitiveFirePit(input.world,resident,facilityId,2)==2);
            }
        }
        auto& pending=input.runtime.at(makerId).pendingContext;
        pending.clear();
        const auto token=input.nextContextActionToken++;
        pending.token=token;
        pending.kind=ContextActionKind::Civilization;
        pending.issuedMinute=minute;
        pending.hasSpatialTarget=true;
        pending.targetPos=position;
        auto& order=pending.civilization;
        order.intent=CivilizationIntent::Craft;
        order.technique=technique;
        order.facility=plan ? 0 : facilityId;
        order.facilityKind=FacilityKind::FirePit;
        order.facilityAction=ignite ? FacilityBuildAction::Ignite
            : plan ? FacilityBuildAction::Plan
            : fuel ? FacilityBuildAction::Fuel : FacilityBuildAction::DeliverMaterial;
        order.hasFacilityTarget=true;
        order.facilityTargetPos=position;
        order.item=ItemKind::RawMaterial;
        order.material=(ignite||plan) ? MaterialKind::Unknown
            : scenario==Scenario::Stone ? MaterialKind::Stone : MaterialKind::Wood;
        order.quantity=(ignite||plan) ? 0 : 2;
        const std::string actionKey=civilizationActionExperienceKey(order);

        Simulation sim(1);
        std::string error;
        CHECK(sim.restoreSnapshot(input,&error));
        sim.setExternalPhysicalExecution(true);
        CHECK(sim.completeExternalContextAction(makerId,token,position));
        CHECK(!sim.observePendingContextAction(makerId).active);
        CHECK(!sim.completeExternalContextAction(makerId,token,position));
        const auto& actualMaker=sim.world().characters[0];
        const auto* actualPit=primitiveFirePitProject(sim.world());
        CHECK(actualPit && actualPit->id==facilityId);
        CHECK(std::count_if(actualMaker.memory.entries.begin(),actualMaker.memory.entries.end(),
            [&](const auto& memory){
                return memory.minute==minute && memory.sourceCharacter==makerId
                    && memory.tags.size()==3 && memory.tags[0]=="action_experience"
                    && memory.tags[1]==actionKey && memory.tags[2]=="success";
            })==1);

        CHECK(actualPit->lit==ignite);
        CHECK(actualPit->lastFireMinute==(ignite ? minute : -1));
        CHECK(actualPit->fuelUnits==((ignite||fuel) ? 2 : 0));
        if(ignite||fuel){
            CHECK(actualPit->active && facilityMaterialsComplete(*actualPit));
            CHECK(stock(actualMaker,MaterialKind::Stone)==0);
            CHECK(stock(actualMaker,MaterialKind::Wood)==0);
        }else{
            CHECK(!actualPit->active);
            CHECK(actualPit->state==(plan ? FacilityState::Planned : FacilityState::UnderConstruction));
            CHECK(facilityMissingMaterial(*actualPit,MaterialKind::Stone)==
                (scenario==Scenario::Stone ? 3 : 5));
            CHECK(facilityMissingMaterial(*actualPit,MaterialKind::Wood)==
                (scenario==Scenario::Wood ? 0 : 2));
            CHECK(stock(actualMaker,MaterialKind::Stone)==(scenario==Scenario::Stone ? 3 : 5));
            CHECK(stock(actualMaker,MaterialKind::Wood)==(scenario==Scenario::Wood ? 2 : 4));
        }
        const auto* witness=sim.socialKnowledge().findReceipt(observerId,factId);
        const bool factFound=sim.socialKnowledge().findFact(factId)!=nullptr;
        const bool originFound=sim.socialKnowledge().findReceipt(makerId,factId)!=nullptr;
        const bool observerLearned=sim.world().characters[1].civilization.knowledge.knowsAtLeast(
            technique,KnowledgeLevel::Observed);
        const bool correct=factFound==ignite && originFound==ignite
            && (witness!=nullptr)==ignite && observerLearned==ignite
            && (!witness || witness->source==MemorySource::DirectWitness);
        if(!correct){
            std::cerr << "FirePit demonstration mismatch: " << actionKey << ' '
                      << materialName(order.material) << " fact=" << factFound
                      << " origin=" << originFound << " witness=" << (witness!=nullptr)
                      << " learned=" << observerLearned << '\n';
            evidenceCorrect=false;
        }
    }
    CHECK(evidenceCorrect);
    return 0;
}


int main()
{
    CHECK(testFirePitPreparationDoesNotDemonstrateFireMaking()==0);
    CHECK(testAmbientCraftWitness()==0);
    CHECK(testCraftSightRequiresAwakeObserver()==0);
    constexpr std::uint64_t seed=626262;
    Simulation sim(seed);
    sim.setupNewGame();
    sim.setExternalPhysicalExecution(true);

    CHECK(sim.world().characters.size()>=2);
    Character& teacher=sim.world().characters[0];
    Character& learner=sim.world().characters[1];
    for(std::size_t i=2;i<sim.world().characters.size();++i){
        sim.world().characters[i].alive=false;
    }

    // This test isolates spatial authority for knowledge teaching.
    // Keep survival Needs calm; critical hunger/thirst now correctly pre-empt
    // non-essential teaching in production scheduling.
    teacher.needs={0.10,0.10,0.10,0.10,0.10};
    learner.needs={0.10,0.10,0.10,0.10,0.10};
    teacher.civilization.knowledge.learn(
        TechniqueId::SharpFlake,KnowledgeLevel::Mastered,0.99);
    learner.civilization.knowledge.learn(
        TechniqueId::SharpFlake,KnowledgeLevel::Understood,0.72);
    learner.civilization.learningSkill=1.0;
    learner.personality.curiosity=1.0;
    learner.personality.openness=1.0;
    learner.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Flint,4,0.5,1.0});

    Relationship& learnerToTeacher=sim.relationships().getOrCreate(
        learner.id,teacher.id);
    learnerToTeacher.trust=1.0;
    learnerToTeacher.respect=1.0;
    learnerToTeacher.familiarity=1.0;
    learnerToTeacher.comfort=1.0;

    sim.world().minute=KnowledgeTeachingDecisionIntervalMinutes-1;
    const KnowledgeReceipt* origin=registerTechniqueOrigin(
        sim.socialKnowledge(),teacher,TechniqueId::SharpFlake,
        sim.world().minute,CivilizationEventType::Crafted,seed);
    CHECK(origin!=nullptr);
    const SocialFactId factId=origin->factId;
    CHECK(sim.socialKnowledge().findReceipt(learner.id,factId)==nullptr);

    sim.runMinutes(1);
    CHECK(sim.world().minute==KnowledgeTeachingDecisionIntervalMinutes);

    const PendingContextActionObservation pending=
        sim.observePendingContextAction(teacher.id);
    CHECK(pending.active);
    CHECK(pending.kind==ContextActionKind::KnowledgeTeaching);
    CHECK(pending.targetResident==learner.id);
    CHECK(pending.technique==TechniqueId::SharpFlake);
    CHECK(pending.token!=0);

    GridPos learnerPos{};
    CHECK(sim.runtimePosition(learner.id,learnerPos));

    CHECK(!sim.completeExternalContextAction(
        teacher.id,pending.token+1,learnerPos));
    CHECK(sim.observePendingContextAction(teacher.id).active);
    CHECK(sim.socialKnowledge().findReceipt(learner.id,factId)==nullptr);

    const GridPos farPos{learnerPos.x+8,learnerPos.y+8};
    CHECK(!sim.completeExternalContextAction(
        teacher.id,pending.token,farPos));
    CHECK(sim.observePendingContextAction(teacher.id).active);
    CHECK(sim.socialKnowledge().findReceipt(learner.id,factId)==nullptr);

    const SimulationStateSnapshot snapshot=sim.captureSnapshot();
    std::string error;
    Simulation restored(1);
    CHECK(restored.restoreSnapshot(snapshot,&error));
    CHECK(error.empty());
    const auto restoredPending=
        restored.observePendingContextAction(teacher.id);
    CHECK(restoredPending.active);
    CHECK(restoredPending.token==pending.token);
    CHECK(restoredPending.kind==ContextActionKind::KnowledgeTeaching);
    CHECK(restored.socialKnowledge().findReceipt(learner.id,factId)==nullptr);

    CHECK(sim.completeExternalContextAction(
        teacher.id,pending.token,learnerPos));
    CHECK(!sim.observePendingContextAction(teacher.id).active);
    CHECK(sim.socialKnowledge().findReceipt(learner.id,factId)!=nullptr);
    CHECK(sim.world().characters[1].civilization.knowledge.knowsAtLeast(
        TechniqueId::SharpFlake,KnowledgeLevel::Understood));

    std::cout << "civilization knowledge spatial teaching authority passed\n";
    return 0;
}
