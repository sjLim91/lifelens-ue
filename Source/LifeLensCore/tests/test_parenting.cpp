#include <iostream>

#include "lifelens/Parenting.h"
#include "lifelens/Simulation.h"

using namespace lifelens;

#define CHECK(expr) do { \
    if(!(expr)) { \
        std::cerr << "CHECK failed: " #expr << " at line " << __LINE__ << '\n'; \
        return 1; \
    } \
} while(false)

static Character makeParent(CharacterId id)
{
    Character c;
    c.id=id;
    c.name="Parent";
    c.lifeStage=LifeStage::Adult;
    c.personality.empathy=0.90;
    c.personality.patience=0.86;
    c.personality.conscientiousness=0.82;
    return c;
}

static Character makeChild(CharacterId id,CharacterId parentId,LifeStage stage)
{
    Character c;
    c.id=id;
    c.name="Child";
    c.lifeStage=stage;
    c.parentIds={parentId};
    c.development.attachment=0.35;
    c.development.confidence=0.40;
    c.development.socialSkill=0.20;
    c.development.emotionalSecurity=0.35;
    c.development.disciplineInternalization=0.10;
    c.development.learningSupport=0.15;
    c.development.health=1.0;
    c.personality.curiosity=0.65;
    c.personality.impulsiveness=0.55;
    return c;
}

static Relationship bond(CharacterId from,CharacterId to)
{
    Relationship r;
    r.from=from;
    r.to=to;
    r.affection=0.75;
    r.trust=0.70;
    r.comfort=0.65;
    r.familiarity=0.70;
    r.commitment=0.85;
    return r;
}


// Use a real ordinary care scan and the issued physical action, not a
// fabricated Feed outcome. The second parent cannot use nursing instead.
static int checkEffectiveProvisionPriority()
{
    struct Case {
        bool food;
        bool water;
        double hunger;
        double thirst;
        bool useFood;
        bool useWater;
    };
    constexpr Case cases[]={
        {false,true,0.01,0.64,false,true},
        {true,true,0.01,0.64,false,true}, // irrelevant food cannot demote drinking
        {true,true,0.62,0.64,true,true}, // both matching provisions remain effective
        {true,true,0.01,0.96,false,true}, // existing urgency override
        {true,false,0.62,0.01,true,false},
        {true,true,0.62,0.01,true,false}, // irrelevant water cannot demote feeding
    };
    constexpr CharacterId childId=99;
    for(const auto& fixture:cases){
        Simulation sim(20202);
        sim.setupNewGame();
        auto snapshot=sim.captureSnapshot();
        CHECK(snapshot.world.minute%30==0);
        const auto firstParent=snapshot.world.characters[0].id;
        const auto carerId=snapshot.world.characters[2].id;
        const GridPos contact=snapshot.runtime.at(carerId).pos;
        for(auto& resident:snapshot.world.characters){
            resident.alive=resident.id==carerId;
            resident.needs={0.02,0.02,0.02,0.02,0.02};
            if(resident.id!=carerId) continue;
            auto& inventory=resident.civilization.inventory;
            inventory=Inventory{};
            if(fixture.food)
                inventory.add({ItemKind::RawMaterial,MaterialKind::PlantFood,1});
            if(fixture.water){
                inventory.add({ItemKind::RawMaterial,MaterialKind::Water,1});
                inventory.add({ItemKind::SimpleContainer,MaterialKind::Unknown,1});
            }
        }
        SimulationRuntimeSnapshot carer;
        carer.pos=contact;
        carer.penaltyUntilMinute=snapshot.world.minute+1;
        snapshot.runtime.at(carerId)=carer;
        Character infant;
        infant.id=childId;
        infant.name="Care";
        infant.sex=Sex::Female;
        infant.lifeStage=LifeStage::Baby;
        infant.hasBirthMinute=true;
        infant.birthMinute=snapshot.world.minute;
        infant.parentIds={firstParent,carerId};
        infant.civilization.character=childId;
        infant.needs={fixture.hunger,fixture.thirst,0.50,0.02,0.02};
        infant.development.attachment=0.90;
        infant.development.stress=0.02;
        applyLifeStageProfile(infant,LifeStage::Baby);
        snapshot.world.characters.push_back(infant);
        SimulationRuntimeSnapshot dependent;
        dependent.pos=contact;
        snapshot.runtime.emplace(childId,dependent);
        CHECK(snapshot.genealogy.registerBirth(childId,firstParent,carerId));

        std::string error;
        CHECK(sim.restoreSnapshot(snapshot,&error));
        sim.setExternalPhysicalExecution(true);
        sim.step();
        const auto token=sim.observePendingContextAction(carerId);
        CHECK(token.active && token.kind==ContextActionKind::Parenting);
        CHECK(token.targetResident==childId);
        CHECK(token.parentingAction==ParentingAction::Feed);
        const auto& residents=sim.world().characters;
        const auto findResident=[&](CharacterId id){
            return std::find_if(residents.begin(),residents.end(),
                [=](const Character& c){return c.id==id;});
        };
        const auto child=findResident(childId);
        const auto parent=findResident(carerId);
        CHECK(child!=residents.end() && parent!=residents.end());
        CHECK(!nursingCareAvailable(*parent,*child));
        const auto before=child->needs;
        CHECK(sim.completeExternalContextAction(carerId,token.token,contact));
        CHECK((child->needs.hunger<before.hunger)==fixture.useFood);
        CHECK((child->needs.thirst<before.thirst)==fixture.useWater);
        CHECK(child->needs.sleep==before.sleep);
        const auto& inventory=parent->civilization.inventory;
        CHECK(rawWaterUnitCount(inventory)==(fixture.water && !fixture.useWater ? 1 : 0));
        CHECK(simpleContainerCount(inventory)==(fixture.water ? 1 : 0));
        CHECK(inventory.count(ItemKind::RawMaterial,MaterialKind::PlantFood)
            ==(fixture.food && !fixture.useFood ? 1 : 0));
    }
    return 0;
}

int main()
{
    CHECK(checkEffectiveProvisionPriority()==0);
    Character parent=makeParent(1);
    Character baby=makeChild(2,parent.id,LifeStage::Baby);
    Relationship parentToBaby=bond(parent.id,baby.id);
    Relationship babyToParent=bond(baby.id,parent.id);
    ParentingContext context;

    // Immediate physical need should dominate the caregiving decision.
    baby.needs.hunger=0.95;
    baby.needs.thirst=0.70;
    baby.needs.sleep=0.10;
    baby.needs.hygiene=0.05;
    ParentingDecision hungryDecision=chooseParentingAction(parent,baby,parentToBaby,context);
    CHECK(hungryDecision.valid);
    CHECK(hungryDecision.action==ParentingAction::Feed);

    const double hungerBefore=baby.needs.hunger;
    const double attachmentBefore=baby.development.attachment;
    const double trustBefore=babyToParent.trust;
    CHECK(applyParentingAction(
        parent,baby,parentToBaby,babyToParent,ParentingAction::Feed,context)==ParentingResult::Performed);
    CHECK(baby.needs.hunger<hungerBefore);
    CHECK(baby.development.attachment>attachmentBefore);
    CHECK(babyToParent.trust>trustBefore);

    // Feed never invents unavailable provisions.
    ParentingContext noSupplies=context;
    noSupplies.foodAvailable=false;
    noSupplies.waterAvailable=false;
    const double hungerBeforeBlocked=baby.needs.hunger;
    const double thirstBeforeBlocked=baby.needs.thirst;
    CHECK(parentingUtility(ParentingAction::Feed,parent,baby,parentToBaby,noSupplies)<0.0);
    CHECK(applyParentingAction(
        parent,baby,parentToBaby,babyToParent,ParentingAction::Feed,noSupplies)==ParentingResult::UnavailableResources);
    CHECK(baby.needs.hunger==hungerBeforeBlocked);
    CHECK(baby.needs.thirst==thirstBeforeBlocked);

    // A single available provision only relieves the matching need.
    ParentingContext waterOnly=context;
    waterOnly.foodAvailable=false;
    waterOnly.waterAvailable=true;
    baby.needs.hunger=0.80;
    baby.needs.thirst=0.80;
    const double foodNeedBefore=baby.needs.hunger;
    const double waterNeedBefore=baby.needs.thirst;
    CHECK(applyParentingAction(
        parent,baby,parentToBaby,babyToParent,ParentingAction::Feed,waterOnly)==ParentingResult::Performed);
    CHECK(baby.needs.hunger==foodNeedBefore);
    CHECK(baby.needs.thirst<waterNeedBefore);

    // Bath is a physical use, not a permission inherited from nursing or
    // Feed's reported availability. At choice time, only carried water qualifies.
    {
        Character carer=makeParent(10);
        Character dependent=makeChild(11,carer.id,LifeStage::Toddler);
        dependent.needs.hygiene=0.94;
        Relationship toChild=bond(carer.id,dependent.id);
        CHECK(parentingUtility(ParentingAction::Bathe,
            carer,dependent,toChild,context)<0.0);
        carer.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Water,1});
        CHECK(parentingUtility(ParentingAction::Bathe,
            carer,dependent,toChild,context)<0.0);
        carer.civilization.inventory.add({ItemKind::SimpleContainer,MaterialKind::Unknown,1});
        CHECK(parentingUtility(ParentingAction::Bathe,
            carer,dependent,toChild,context)>0.0);
    }

    // Dependent bladder pressure has a real care action instead of using adult toilet AI.
    baby.needs.bladder=0.92;
    CHECK(requiresDirectCare(LifeStage::Baby));
    CHECK(requiresDirectCare(LifeStage::Toddler));
    CHECK(!requiresDirectCare(LifeStage::Child));
    CHECK(parentingActionAllowed(ParentingAction::ToiletAssist,LifeStage::Baby));
    CHECK(!parentingActionAllowed(ParentingAction::ToiletAssist,LifeStage::Teen));
    const double bladderBefore=baby.needs.bladder;
    CHECK(applyParentingAction(
        parent,baby,parentToBaby,babyToParent,ParentingAction::ToiletAssist,context)==ParentingResult::Performed);
    CHECK(baby.needs.bladder<bladderBefore);

    // Distress should cause comfort-seeking care and improve emotional security.
    baby.needs.hunger=0.05;
    baby.needs.thirst=0.05;
    baby.needs.sleep=0.05;
    baby.needs.bladder=0.05;
    baby.needs.hygiene=0.05;
    baby.development.stress=0.90;
    baby.emotion.sadness=0.85;
    baby.emotion.anxiety=0.75;
    baby.emotion.refreshSummary();
    ParentingDecision distressDecision=chooseParentingAction(parent,baby,parentToBaby,context);
    CHECK(distressDecision.valid);
    CHECK(distressDecision.action==ParentingAction::Comfort || distressDecision.action==ParentingAction::Hold);
    const double securityBefore=baby.development.emotionalSecurity;
    const double stressBefore=baby.development.stress;
    CHECK(applyParentingAction(
        parent,baby,parentToBaby,babyToParent,ParentingAction::Comfort,context)==ParentingResult::Performed);
    CHECK(baby.development.emotionalSecurity>securityBefore);
    CHECK(baby.development.stress<stressBefore);

    // Stage gates prevent age-inappropriate parenting actions.
    CHECK(!parentingActionAllowed(ParentingAction::Educate,LifeStage::Baby));
    CHECK(parentingActionAllowed(ParentingAction::Educate,LifeStage::Child));
    CHECK(!parentingActionAllowed(ParentingAction::Hold,LifeStage::Teen));
    CHECK(!parentingActionAllowed(ParentingAction::Feed,LifeStage::Adult));
    CHECK(applyParentingAction(
        parent,baby,parentToBaby,babyToParent,ParentingAction::Educate,context)==ParentingResult::NotAllowedForStage);

    // Supportive discipline builds internal regulation with limited stress.
    Character child=makeChild(3,parent.id,LifeStage::Child);
    Relationship parentToChild=bond(parent.id,child.id);
    Relationship childToParent=bond(child.id,parent.id);
    ParentingContext supportive=context;
    supportive.warmth=0.92;
    supportive.consistency=0.90;
    supportive.harshness=0.05;
    const double disciplineBefore=child.development.disciplineInternalization;
    const double childStressBefore=child.development.stress;
    CHECK(applyParentingAction(
        parent,child,parentToChild,childToParent,ParentingAction::Discipline,supportive)==ParentingResult::Performed);
    CHECK(child.development.disciplineInternalization>disciplineBefore);
    CHECK(child.development.stress<=childStressBefore+0.01);

    // Harsh discipline has a materially different developmental/social outcome.
    Character harshChild=makeChild(4,parent.id,LifeStage::Child);
    Relationship parentToHarsh=bond(parent.id,harshChild.id);
    Relationship harshToParent=bond(harshChild.id,parent.id);
    ParentingContext harsh=context;
    harsh.warmth=0.20;
    harsh.consistency=0.55;
    harsh.harshness=0.90;
    const double harshStressBefore=harshChild.development.stress;
    const double confidenceBefore=harshChild.development.confidence;
    const double conflictBefore=harshToParent.conflict;
    CHECK(applyParentingAction(
        parent,harshChild,parentToHarsh,harshToParent,ParentingAction::Discipline,harsh)==ParentingResult::Performed);
    CHECK(harshChild.development.stress>harshStressBefore);
    CHECK(harshChild.development.confidence<confidenceBefore);
    CHECK(harshToParent.conflict>conflictBefore);

    // Education contributes to both support state and gradual personality development.
    const double learningBefore=child.development.learningSupport;
    const double curiosityBefore=child.personality.curiosity;
    CHECK(applyParentingAction(
        parent,child,parentToChild,childToParent,ParentingAction::Educate,supportive)==ParentingResult::Performed);
    CHECK(child.development.learningSupport>learningBefore);
    CHECK(child.personality.curiosity>curiosityBefore);

    // Health care is a real action and resource availability affects its utility.
    child.development.health=0.35;
    const double healthUtilityFull=parentingUtility(
        ParentingAction::HealthCare,parent,child,parentToChild,supportive);
    ParentingContext scarce=supportive;
    scarce.resources=0.15;
    const double healthUtilityScarce=parentingUtility(
        ParentingAction::HealthCare,parent,child,parentToChild,scarce);
    CHECK(healthUtilityFull>healthUtilityScarce);
    const double healthBefore=child.development.health;
    CHECK(applyParentingAction(
        parent,child,parentToChild,childToParent,ParentingAction::HealthCare,supportive)==ParentingResult::Performed);
    CHECK(child.development.health>healthBefore);

    // Only an actual living parent can apply parenting actions in this layer.
    Character stranger=makeParent(99);
    Relationship strangerToChild=bond(stranger.id,child.id);
    Relationship childToStranger=bond(child.id,stranger.id);
    CHECK(applyParentingAction(
        stranger,child,strangerToChild,childToStranger,ParentingAction::Play,context)==ParentingResult::NotParent);
    parent.alive=false;
    CHECK(applyParentingAction(
        parent,child,parentToChild,childToParent,ParentingAction::Play,context)==ParentingResult::Invalid);

    return 0;
}
