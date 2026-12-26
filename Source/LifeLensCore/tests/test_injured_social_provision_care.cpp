#include <cassert>
#include <string>

#include "lifelens/ResidentInjuryProvisionCare.h"
#include "lifelens/SocialUtility.h"
#include "lifelens/Simulation.h"
#include "lifelens/CoreNavigation.h"

using namespace lifelens;

static Character resident(CharacterId id)
{
    Character c;
    c.id=id;
    c.alive=true;
    c.civilization.character=id;
    c.lifeStage=LifeStage::Adult;
    c.needs={0.12,0.10,0.10,0.10,0.10};
    return c;
}

static void verifyActualGiftMemory(const Character& who,bool giver,
                                   const std::string& material)
{
    bool found=false;
    for(const auto& m:who.memory.entries){
        if(m.tags.size()!=3
           ||m.tags[0]!="injury_care_provision"
           ||m.tags[1]!=material) continue;
        found=true;
        assert(m.tags[2]==(giver?"given":"received"));
        assert(m.source==MemorySource::DirectWitness);
        assert(m.witnessed &&m.sourceCharacter==who.id);
    }
    assert(found);
}

// Structural vessels can support personal drinking, but only the existing
// ordinary container/water pair is transferable as an injury-care gift.
static void addNonTransferablePersonalWater(Character& resident)
{
    auto& stock=resident.civilization.inventory;
    PhysicalArtifact bowl;
    bowl.id=900;
    bowl.creator=resident.id;
    bowl.durability=0.9;
    bowl.design.parts.push_back({
        MaterialKind::Clay,ArtifactShape::Bowl,ArtifactJoint::Integral,3});
    stock.artifacts.push_back(bowl);
    stock.add({ItemKind::RawMaterial,MaterialKind::Water,2,0.5,1.0});
    assert(portableWaterCount(stock)==2);
    assert(stock.count(ItemKind::SimpleContainer,MaterialKind::Unknown,true)==0);
}

static void checkAdmissionUsesTransferableSupplies()
{
    Character helper=resident(51),patient=resident(52);
    patient.health.injurySeverity=0.60;
    patient.needs.hunger=0.60;
    patient.needs.thirst=0.80;
    addNonTransferablePersonalWater(helper);
    auto& source=helper.civilization.inventory;
    auto& target=patient.civilization.inventory;

    assert(provideInjuryRecoveryProvisions(helper,patient,480)
        ==InjuryProvisionGift::None);
    assert(source.stacks().size()==1 && rawWaterUnitCount(source)==2);
    assert(source.artifacts.size()==1 && source.artifacts.front().id==900
           && source.artifacts.front().durability==0.9);
    assert(target.stacks().empty() && target.artifacts.empty());
    assert(helper.memory.entries.empty() && patient.memory.entries.empty());

    source.add({ItemKind::RawMaterial,MaterialKind::PlantFood,2,0.77,0.96});
    assert(provideInjuryRecoveryProvisions(helper,patient,481)
        ==InjuryProvisionGift::PlantFood);
    assert(source.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==1);
    assert(target.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==1);
    assert(rawWaterUnitCount(source)==2 && rawWaterUnitCount(target)==0);
    assert(source.artifacts.size()==1 && source.artifacts.front().id==900
           && source.artifacts.front().durability==0.9
           && target.artifacts.empty());
    assert(patient.needs.hunger==0.60 && patient.needs.thirst==0.80);
    assert(patient.health.injurySeverity==0.60);
    verifyActualGiftMemory(helper,true,"PlantFood");
    verifyActualGiftMemory(patient,false,"PlantFood");
    assert(provideInjuryRecoveryProvisions(helper,patient,482)
        ==InjuryProvisionGift::None);
    assert(helper.memory.entries.size()==1 && patient.memory.entries.size()==1);
}

int main()
{
    checkAdmissionUsesTransferableSupplies();
    Character helper=resident(11),injured=resident(12);
    injured.health.injurySeverity=0.62;
    injured.needs.hunger=0.85;
    helper.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::PlantFood,3,0.77,0.96});
    const double needsBefore=injured.needs.hunger;
    const double injuryBefore=injured.health.injurySeverity;
    const int total=helper.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood)
      +injured.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood);

    const auto kind=provideInjuryRecoveryProvisions(helper,injured,480);
    assert(kind==InjuryProvisionGift::PlantFood);
    assert(helper.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood)==2);
    assert(injured.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood)==1);
    assert(total==helper.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood)
      +injured.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood));
    assert(injured.civilization.inventory.stacks().front().quality==0.77);
    assert(injured.needs.hunger==needsBefore);  // no free nutrition
    assert(injured.health.injurySeverity==injuryBefore); // no instant healing
    verifyActualGiftMemory(helper,true,"PlantFood");
    verifyActualGiftMemory(injured,false,"PlantFood");
    assert(provideInjuryRecoveryProvisions(helper,injured,481)
        ==InjuryProvisionGift::None); // recipient already holds food

    Character waterHelper=resident(31),thirsty=resident(32);
    thirsty.health.injurySeverity=0.54;
    thirsty.needs.hunger=0.20;
    thirsty.needs.thirst=0.91;
    waterHelper.civilization.inventory.add({
        ItemKind::SimpleContainer,MaterialKind::Unknown,2,0.7,0.9});
    waterHelper.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::Water,2,0.5,1.0});
    assert(portableWaterCount(waterHelper.civilization.inventory)==2);
    assert(provideInjuryRecoveryProvisions(waterHelper,thirsty,482)
        ==InjuryProvisionGift::PortableWater);
    assert(portableWaterCount(waterHelper.civilization.inventory)==1);
    assert(portableWaterCount(thirsty.civilization.inventory)==1);
    assert(thirsty.needs.thirst==0.91);
    assert(waterHelper.civilization.inventory.count(
        ItemKind::SimpleContainer,MaterialKind::Unknown,true)==1);
    verifyActualGiftMemory(thirsty,false,"PortableWater");

    // Same input world state produces exactly the same physical transfer
    // and personal witness evidence; no stochastic or paid-model outcome.
    Character again=resident(31),other=resident(32);
    other.health=resident(32).health;
    other.health.injurySeverity=0.54;
    other.needs.thirst=0.91;
    other.needs.hunger=0.20;
    again.civilization.inventory.add({
        ItemKind::SimpleContainer,MaterialKind::Unknown,2,0.7,0.9});
    again.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::Water,2,0.5,1.0});
    assert(provideInjuryRecoveryProvisions(again,other,482)
        ==InjuryProvisionGift::PortableWater);
    assert(other.civilization.inventory.stacks().size()
        ==thirsty.civilization.inventory.stacks().size());
    assert(other.memory.entries.size()==thirsty.memory.entries.size());

    // Injured people without acute need, healthy people, dependent babies,
    // and hungry/goods-poor helpers cannot create free gifts.
    Character healthy=resident(40),poor=resident(41);
    healthy.needs.hunger=0.95;
    healthy.health.injurySeverity=0.0;
    poor.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::PlantFood,1,0.5,1.0});
    assert(provideInjuryRecoveryProvisions(poor,healthy,483)
        ==InjuryProvisionGift::None);
    healthy.health.injurySeverity=0.65;
    assert(provideInjuryRecoveryProvisions(poor,healthy,483)
        ==InjuryProvisionGift::None);  // reserve unavailable
    poor.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::PlantFood,1,0.5,1.0});
    poor.needs.hunger=0.99;
    assert(provideInjuryRecoveryProvisions(poor,healthy,483)
        ==InjuryProvisionGift::None);
    poor.needs.hunger=0.10;
    healthy.lifeStage=LifeStage::Baby;
    assert(provideInjuryRecoveryProvisions(poor,healthy,483)
        ==InjuryProvisionGift::None); // babies use dependent-care system

    // Visible injury can motivate *choice* of social comfort even if
    // the patient is not crying; generosity is still personality dependent.
    Character compassionate=resident(90),quietPatient=resident(91);
    compassionate.personality.empathy=0.96;
    compassionate.personality.agreeableness=0.96;
    compassionate.personality.sociability=0.70;
    quietPatient.health.injurySeverity=0.82;
    quietPatient.emotion.fear=0.0;
    quietPatient.emotion.anxiety=0.0;
    quietPatient.emotion.sadness=0.0;
    quietPatient.emotion.grief=0.0;
    RelationshipBook relations;
    auto& bond=relations.getOrCreate(90,91);
    bond.affection=0.80;
    bond.trust=0.8;
    bond.comfort=0.8;
    bond.familiarity=0.8;
    assert(scoreComfortIntent(compassionate,quietPatient,relations)>0.18);
    const double withInjury=scoreComfortIntent(
        compassionate,quietPatient,relations);
    quietPatient.health.injurySeverity=0.0;
    assert(scoreComfortIntent(compassionate,quietPatient,relations)==0.0);
    assert(withInjury>0.0);

    // Integration: utility chooses Comfort, Core brings the helper into
    // physical range and COMPLETES it before any real supply is transferred.
    // Two identical seeds must have the same transactions and logs.
    auto setup=[&](Simulation& sim){
        sim.setupSocialDemo();
        auto& provider=sim.world().characters[0];
        auto& patient=sim.world().characters[1];
        provider.civilization.inventory.add({
            ItemKind::RawMaterial,MaterialKind::PlantFood,3,0.7,0.95});
        patient.health.injurySeverity=0.75;
        patient.needs.hunger=0.56;
        patient.needs.thirst=0.60;
        addNonTransferablePersonalWater(provider);
        patient.emotion.sadness=0.98;
        patient.emotion.refreshSummary();
    };
    Simulation live(777),againLive(777);
    setup(live);
    setup(againLive);
    live.runMinutes(40);
    againLive.runMinutes(40);
    assert(live.logs()==againLive.logs());
    bool witnessedCare=false;
    for(const auto& m:live.world().characters[1].memory.entries){
        if(m.tags.size()==3
           &&m.tags[0]=="injury_care_provision"
           &&m.tags[1]=="PlantFood"
           &&m.tags[2]=="received") witnessedCare=true;
    }
    assert(witnessedCare && "live Social Comfort must physically transfer food");
    assert(live.world().characters[0].civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood)<=2);

    // The actual recipient can walk back into reach before the helper reaches
    // the previous waypoint. Reuse the original autonomously issued token; a
    // new decision, synthetic contact, or a direct gift call cannot prove this.
    Simulation meeting(777);
    meeting.setupSocialDemo();
    meeting.world().characters[0].civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::PlantFood,3,0.7,0.95});
    auto& initialPatient=meeting.world().characters[1];
    initialPatient.health.injurySeverity=0.75;
    initialPatient.needs.hunger=0.56;
    initialPatient.emotion.sadness=0.98;
    initialPatient.emotion.refreshSummary();
    meeting.step();
    auto separated=meeting.captureSnapshot();
    const auto& issued=separated.runtime.at(1).pendingContext;
    assert(issued.active() && issued.kind==ContextActionKind::Social
        && issued.social.intent==SocialIntent::Comfort && issued.social.target==2);
    const std::uint64_t token=issued.token;
    const GridPos departed{10,0};
    assert(coreGroundTraversable(separated.world,departed));
    separated.runtime.at(2).pos=departed;
    assert(meeting.restoreSnapshot(separated));
    // Let the real issued token start approaching before the controlled
    // time jump. A still-valid approach may continue; an expired one may
    // neither move the helper nor create a comfort outcome or transfer.
    {
        Simulation probe(777);
        assert(probe.restoreSnapshot(separated));
        probe.step();
        const auto travelling=probe.captureSnapshot();
        const auto& action=travelling.runtime.at(1).pendingContext;
        assert(action.token==token && action.hasSpatialTarget);
        for(const bool expired:{false,true}){
            auto boundary=travelling;
            boundary.world.minute=action.issuedMinute+contextActionTimeoutMinutes(action.kind)
                -(expired?0:2);
            assert(probe.restoreSnapshot(boundary));
            assert(contextActionExpired(action,boundary.world.minute)==expired);
            const auto from=boundary.runtime.at(1).pos;
            probe.step();
            const auto after=probe.captureSnapshot();
            // Successful Comfort produces a saved social cooldown. It has no
            // dedicated CoreContextOutcome event, so check the actual writer.
            assert(after.runtime.at(1).socialCooldownUntilMinute
                ==boundary.runtime.at(1).socialCooldownUntilMinute);
            assert(after.world.characters[0].civilization.inventory.count(
                ItemKind::RawMaterial,MaterialKind::PlantFood)==3);
            assert(after.world.characters[1].civilization.inventory.count(
                ItemKind::RawMaterial,MaterialKind::PlantFood)==0);
            if(expired){
                assert(after.runtime.at(1).pendingContext.token!=token);
                assert(!after.runtime.at(1).navigationHasTarget);
                assert(sameGridPos(after.runtime.at(1).pos,from));
            }else{
                assert(after.runtime.at(1).pendingContext.token==token);
                assert(after.runtime.at(1).navigationHasTarget);
            }
        }

        // The same issued token must retire its own approach only. Compare
        // native ticking, external timeout, and an explicit external ACK.
        enum class RouteOwner { Comfort, OtherDestination, Emergency, ReturningChild, OtherRadius };
        for(const auto owner:{RouteOwner::Comfort,RouteOwner::OtherDestination,RouteOwner::Emergency,
                             RouteOwner::ReturningChild,RouteOwner::OtherRadius}){
            auto boundary=travelling;
            boundary.world.minute=action.issuedMinute+contextActionTimeoutMinutes(action.kind);
            auto& runtime=boundary.runtime.at(1);
            runtime.navigationHasTarget=true;
            runtime.navigationTarget=owner==RouteOwner::OtherDestination?GridPos{0,5}:action.targetPos;
            runtime.navigationArrivalRadius=owner==RouteOwner::OtherRadius?0:1;
            runtime.navigationRoute={owner==RouteOwner::OtherDestination?GridPos{0,1}:GridPos{1,0}};
            runtime.navigationRouteIndex=0;
            if(owner==RouteOwner::Emergency){
                runtime.goal=Goal::Drink;
                runtime.plan={{ActionType::EmergencyUse,0,4}};
                runtime.actionIndex=0;
            }
            if(owner==RouteOwner::ReturningChild){
                Character child;
                child.id=7002;child.civilization.character=child.id;
                child.name="Returning child";child.lifeStage=LifeStage::Baby;
                child.hasBirthMinute=true;child.birthMinute=400;child.parentIds={1,2};
                applyLifeStageProfile(child,LifeStage::Baby);
                child.needs={.05,.05,.05,.05,.05};
                boundary.world.characters.push_back(child);
                boundary.runtime[child.id].pos=runtime.pos;
                assert(boundary.genealogy.registerBirth(child.id,1,2));
                PrimitiveSanitationSite site;
                site.id=7001;site.pos=runtime.pos;site.establishedBy=1;
                site.establishedMinute=boundary.world.minute-1;
                boundary.world.primitiveSanitationSites.push_back(site);
                runtime.dependentEscort={child.id,action.targetPos,site.id,boundary.world.minute-1,true};
            }
            for(int mode=0;mode<3;++mode){
                Simulation check(777);
                assert(check.restoreSnapshot(boundary));
                check.setExternalPhysicalExecution(mode!=0);
                if(mode==2){
                    assert(!check.completeExternalContextAction(1,token,runtime.pos));
                    assert(!check.completeExternalContextAction(1,token,runtime.pos));
                }else check.step();
                const auto after=check.captureSnapshot();
                const auto& resolved=after.runtime.at(1);
                assert(resolved.pendingContext.token!=token);
                assert(sameGridPos(resolved.pos,runtime.pos));
                assert(resolved.navigationHasTarget==(owner!=RouteOwner::Comfort));
                if(owner!=RouteOwner::Comfort){
                    assert(sameGridPos(resolved.navigationTarget,runtime.navigationTarget));
                    assert(resolved.navigationArrivalRadius==runtime.navigationArrivalRadius);
                    assert(resolved.navigationRoute.size()==1);
                    assert(sameGridPos(resolved.navigationRoute.front(),runtime.navigationRoute.front()));
                    assert(resolved.navigationRouteIndex==0);
                }
                if(owner==RouteOwner::Emergency){
                    assert(resolved.plan.size()==1 && resolved.plan.front().type==ActionType::EmergencyUse);
                    assert(resolved.plan.front().remainingTicks==4);
                }
                if(owner==RouteOwner::ReturningChild){
                    assert(resolved.dependentEscort.child==7002 &&resolved.dependentEscort.returning);
                    assert(sameGridPos(after.runtime.at(7002).pos,runtime.pos));
                }
                assert(after.world.characters[0].civilization.inventory.count(
                    ItemKind::RawMaterial,MaterialKind::PlantFood)==3);
                assert(after.world.characters[1].civilization.inventory.count(
                    ItemKind::RawMaterial,MaterialKind::PlantFood)==0);
            }
        }
    }
    meeting.runMinutes(12);
    const auto beforeContact=meeting.captureSnapshot();
    const auto& movingHelper=beforeContact.runtime.at(1);
    const auto& movingPatient=beforeContact.runtime.at(2);
    assert(movingHelper.pendingContext.token==token
        && sameGridPos(movingHelper.pendingContext.targetPos,departed)
        && sameGridPos(movingHelper.pos,movingPatient.pos)
        && !contextActionNearTarget(movingHelper.pos,departed,1));
    const double oldInjury=meeting.world().characters[1].health.injurySeverity;
    const double oldHunger=meeting.world().characters[1].needs.hunger;
    const auto rawFood=ItemKind::RawMaterial;
    const auto plantFood=MaterialKind::PlantFood;
    assert(meeting.world().characters[0].civilization.inventory.count(rawFood,plantFood)==3);
    assert(meeting.world().characters[1].civilization.inventory.count(rawFood,plantFood)==0);
    meeting.step();
    assert(meeting.observePendingContextAction(1).token!=token);
    assert(meeting.captureSnapshot().runtime.at(1).socialCooldownUntilMinute
        >beforeContact.world.minute);
    assert(meeting.world().characters[0].civilization.inventory.count(rawFood,plantFood)==2);
    assert(meeting.world().characters[1].civilization.inventory.count(rawFood,plantFood)==1);
    assert(meeting.world().characters[1].health.injurySeverity==oldInjury);
    assert(meeting.world().characters[1].needs.hunger>=oldHunger);
    verifyActualGiftMemory(meeting.world().characters[0],true,"PlantFood");
    verifyActualGiftMemory(meeting.world().characters[1],false,"PlantFood");
    return 0;
}
