#include <cassert>
#include <string>

#include "lifelens/ResidentAIExistingAffordance.h"

using namespace lifelens;

static void verifyResolvedContainerFailure()
{
    // Actual generated natural sources and payment/harvest functions, with a
    // controlled one-resident fixture. A fresh thought is not a replay of
    // the failed token. Losing a vessel says nothing about the water site.
    World world(874213954ULL);
    world.minute=480;
    world.clearGeneratedNaturalWorld();
    const auto center=chunkCoordForGrid(world.initialStartRegionCenterGrid());
    for(int y=-2;y<=2;++y) for(int x=-2;x<=2;++x)
        world.materializeNaturalChunk({center.x+x,center.y+y});
    std::vector<ResourceNodeId> sources;
    GridPos origin{};
    for(const auto& node:world.resourceNodes){
        GridPos access{};
        if(node.material!=MaterialKind::Water ||node.quantity<=0
           ||!findGeneratedNaturalResourcePatch(world,node)
           ||!resolveCivilizationResourceAccessGridPosition(world,node.id,access)) continue;
        if(sources.empty()) origin=access;
        sources.push_back(node.id);
        if(sources.size()==2) break;
    }
    assert(sources.size()==2);
    world.resourceNodes.erase(std::remove_if(world.resourceNodes.begin(),
        world.resourceNodes.end(),[&](const auto& node){
            return node.material==MaterialKind::Water
                &&std::find(sources.begin(),sources.end(),node.id)==sources.end();
        }),world.resourceNodes.end());

    Character actor;
    actor.id=19;actor.civilization.character=actor.id;
    actor.lifeStage=LifeStage::Adult;
    actor.needs={.10,.30,.10,.10,.10};
    actor.civilization.inventory.add({ItemKind::SimpleContainer,MaterialKind::Clay,1,.5,1});
    const auto preferred=bestGatherDecisionAtPosition(
        world,actor,origin,nullptr,MaterialKind::Water);
    assert(preferred.intent==CivilizationIntent::Gather &&preferred.resourceNode!=0);
    GridPos bank{};
    assert(resolveCivilizationResourceAccessGridPosition(world,preferred.resourceNode,bank));
    const auto stock=[&](const World& w){
        return findCivilizationResourceNodeSpatial(w,preferred.resourceNode)->quantity;
    };
    const auto missing=[&](World& w,Character& c,int minute){
        w.minute=minute;
        assert(c.civilization.inventory.remove(ItemKind::SimpleContainer,MaterialKind::Clay,1));
        const int before=stock(w);
        const auto result=executeCivilizationDecisionAtPosition(w,c,preferred,bank);
        const auto cause=diagnoseResidentGatherFailure(w,c,preferred,bank);
        assert(!result.executed &&!result.success &&stock(w)==before);
        assert(cause==ResidentGatherFailureCause::ContainerMissing);
        rememberCivilizationAttemptOutcome(c,preferred,minute,false,cause);
        assert(residentAIRecentGatherSourceFailed(c,MaterialKind::Water,preferred.resourceNode,minute,minute));
    };
    const auto craft=[&](World& w,Character& c,int minute){
        w.minute=minute;
        c.civilization.knowledge.learn(TechniqueId::SimpleContainer,KnowledgeLevel::Reproducible,1);
        c.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Clay,3,.5,1});
        CivilizationUtilityDecision action;
        action.intent=CivilizationIntent::Craft;action.technique=TechniqueId::SimpleContainer;action.utility=.9;
        const auto result=executeCivilizationDecisionAtPosition(w,c,action,bank);
        assert(result.executed &&result.success);
        assert(c.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Clay)==0
            &&emptySimpleContainerCount(c.civilization.inventory)==1);
    };
    const auto realAccessFailure=[&](World& w,Character& c,int minute){
        w.minute=minute;const GridPos away{bank.x+12,bank.y+12};
        const int before=stock(w);
        const auto result=executeCivilizationDecisionAtPosition(w,c,preferred,away);
        const auto cause=diagnoseResidentGatherFailure(w,c,preferred,away);
        assert(!result.executed &&!result.success &&stock(w)==before);
        assert(cause==ResidentGatherFailureCause::ResourceAccessUnavailable);
        rememberCivilizationAttemptOutcome(c,preferred,minute,false,cause);
    };
    const auto hasSourceFailure=[&](const World& w,const Character& c){
        return residentAIRecentGatherSourceFailed(c,MaterialKind::Water,
            preferred.resourceNode,w.minute,w.minute);
    };
    const auto originalActor=actor;
    const auto originalWorld=world;
    missing(world,actor,480);
    craft(world,actor,481);
    const auto key=std::string("Civilization:Gather:Water");
    const auto recordedIndex=buildResidentResourceOutcomeIndex(actor,world.minute);
    assert(recordedIndex.find(preferred.resourceNode,key).reason==ResidentResourceOutcomeReason::ContainerMissing);
    assert(!hasSourceFailure(world,actor)); // actual vessel, not a revoked historical record
    AcceptedCognitiveDecision thought;
    thought.actor=actor.id;thought.minute=world.minute;thought.priority=.9;
    thought.intent=CognitiveIntentKind::ImproveWaterSecurity;
    const auto rng=world.rng;const int before=stock(world);
    const auto wish=chooseResidentAIExistingCivilizationAffordance(world,actor,bank,thought);
    assert(wish && wish->intent==CivilizationIntent::Gather &&wish->resourceNode==preferred.resourceNode);
    assert(world.rng==rng && stock(world)==before
        && portableWaterCount(actor.civilization.inventory)==0);
    const auto* belief=actor.beliefs.find(0,actionExperienceProposition(key.c_str()));
    assert(belief &&belief->contradictionCount==1);
    assert(buildResidentResourceOutcomeIndex(actor,world.minute).find(preferred.resourceNode,key).reason
        ==ResidentResourceOutcomeReason::ContainerMissing);

    // A still-full or newly lost vessel does not make the blocked capability
    // available. These branches are controlled inventory states, not evidence
    // that the source suddenly became inaccessible or a free resource gain.
    auto lost=actor;
    assert(lost.civilization.inventory.remove(ItemKind::SimpleContainer,MaterialKind::Clay,1));
    assert(hasSourceFailure(world,lost));
    auto harvested=world;auto full=actor;
    const auto result=executeCivilizationDecisionAtPosition(harvested,full,*wish,bank);
    assert(result.executed&&result.success &&result.event.quantity==1
        &&stock(harvested)==before-1 &&portableWaterCount(full.civilization.inventory)==1);
    assert(emptySimpleContainerCount(full.civilization.inventory)==0 &&hasSourceFailure(harvested,full));

    // A later vessel problem must not hide prior genuine source evidence
    // unless an intervening real success already superseded that evidence.
    for(bool interveningSuccess:{false,true}){
        auto mixedWorld=originalWorld;
        auto mixed=originalActor;
        realAccessFailure(mixedWorld,mixed,477);
        if(interveningSuccess){
            mixedWorld.minute=478;
            const auto success=executeCivilizationDecisionAtPosition(mixedWorld,mixed,preferred,bank);
            assert(success.executed&&success.success&&success.event.quantity==1);
            rememberCivilizationAttemptOutcome(mixed,preferred,478,true,
                ResidentGatherFailureCause::Unknown,success.event.quantity);
            assert(consumePortableWater(mixed.civilization.inventory,1));
        }
        missing(mixedWorld,mixed,480);
        craft(mixedWorld,mixed,481);
        assert(hasSourceFailure(mixedWorld,mixed)==!interveningSuccess);
    }
    // Source exhaustion is an independent, genuine cause even when a
    // later failed attempt happened after controlled stock replenishment.
    auto depletedWorld=originalWorld;auto depleted=originalActor;
    depletedWorld.minute=477;
    const auto depletedSource=std::find_if(depletedWorld.resourceNodes.begin(),depletedWorld.resourceNodes.end(),
        [&](const auto& node){return node.id==preferred.resourceNode;});
    assert(depletedSource!=depletedWorld.resourceNodes.end());
    const int stocked=depletedSource->quantity;
    depletedSource->quantity=0;
    const auto unavailable=executeCivilizationDecisionAtPosition(depletedWorld,depleted,preferred,bank);
    const auto exhaustion=diagnoseResidentGatherFailure(depletedWorld,depleted,preferred,bank);
    assert(!unavailable.executed && exhaustion==ResidentGatherFailureCause::SourceExhausted);
    rememberCivilizationAttemptOutcome(depleted,preferred,477,false,exhaustion);
    depletedSource->quantity=stocked; // controlled environment change, not an action outcome
    missing(depletedWorld,depleted,480);
    craft(depletedWorld,depleted,481);
    assert(hasSourceFailure(depletedWorld,depleted));
}

int main()
{
    World world(606002);
    world.minute=480;
    const GridPos camp=world.initialStartRegionCenterGrid();
    world.resourceNodes.clear();

    Character actor;
    actor.id=9;
    actor.alive=true;
    actor.lifeStage=LifeStage::Adult;
    actor.civilization.character=actor.id;
    actor.needs={0.72,0.10,0.10,0.10,0.10};

    ResourceNode food;
    food.id=101;
    food.pos=camp;
    food.material=MaterialKind::PlantFood;
    food.quantity=20;
    food.maxQuantity=20;
    world.resourceNodes.push_back(food);

    AcceptedCognitiveDecision wish;
    wish.actor=actor.id;
    wish.minute=world.minute;
    wish.priority=0.9;
    wish.intent=CognitiveIntentKind::ImproveFoodSecurity;
    const auto first=chooseResidentAIExistingCivilizationAffordance(
        world,actor,camp,wish);
    assert(first &&first->intent==CivilizationIntent::Gather);
    assert(first->resourceNode==food.id);

    // The candidate's real node is lost before physical completion. This
    // simulated outcome uses the same authoritative diagnostic and memory
    // writer that ContextActionRuntime invokes only after a real attempt.
    const CivilizationUtilityDecision attempted=*first;
    world.resourceNodes.front().quantity=0;
    const auto cause=diagnoseResidentGatherFailure(
        world,actor,attempted,camp);
    assert(cause==ResidentGatherFailureCause::SourceExhausted);
    rememberCivilizationAttemptOutcome(actor,attempted,480,false,cause);
    assert(actor.beliefs.find(
        0,actionExperienceProposition("Civilization:Gather:PlantFood"))
            ->contradictionCount==1);
    world.minute=481;
    wish.minute=481;
    assert(!residentAIHasRecentRepeatedGatherFailure(
        actor,MaterialKind::PlantFood,world.minute));
    assert(residentAIHasConfirmedLostGatherSource(
        actor,MaterialKind::PlantFood,world.minute));
    const auto retarget=chooseResidentAIExistingCivilizationAffordance(
        world,actor,camp,wish);
    assert(retarget &&retarget->intent==CivilizationIntent::Explore);
    assert(retarget->material==MaterialKind::PlantFood);
    assert(retarget->resourceNode==0);
    assert(world.resourceNodes.front().quantity==0); // no creation

    // If another real food source becomes viable, use that Gather. One
    // exhausted source does not imply all food in the world disappeared.
    ResourceNode alternate=food;
    alternate.id=102;
    alternate.quantity=20;
    world.resourceNodes.push_back(alternate);
    const auto available=chooseResidentAIExistingCivilizationAffordance(
        world,actor,camp,wish);
    assert(available &&available->intent==CivilizationIntent::Gather);
    assert(available->resourceNode==alternate.id);

    // Private direct evidence is not transferable between residents.
    Character bystander=actor;
    bystander.id=10;
    bystander.civilization.character=10;
    assert(!residentAIHasConfirmedLostGatherSource(
        bystander,MaterialKind::PlantFood,world.minute));
    Character hearsay=actor;
    for(auto& memory:hearsay.memory.entries){
        memory.source=MemorySource::ToldByOther;
        memory.witnessed=false;
    }
    assert(!residentAIHasConfirmedLostGatherSource(
        hearsay,MaterialKind::PlantFood,world.minute));
    Character textForgery=actor;
    for(auto& memory:textForgery.memory.entries)
        memory.what="source-exhausted"; // non-Core authored text
    assert(!residentAIHasConfirmedLostGatherSource(
        textForgery,MaterialKind::PlantFood,world.minute));

    // A missing water vessel cannot be read as a depleted water source.
    ResourceNode water=food;
    water.id=103;
    water.material=MaterialKind::Water;
    water.quantity=20;
    CivilizationUtilityDecision waterAttempt=attempted;
    waterAttempt.material=MaterialKind::Water;
    waterAttempt.resourceNode=water.id;
    world.resourceNodes.push_back(water);
    assert(diagnoseResidentGatherFailure(
        world,actor,waterAttempt,camp)
        ==ResidentGatherFailureCause::ContainerMissing);
    rememberCivilizationAttemptOutcome(actor,waterAttempt,481,false,
        ResidentGatherFailureCause::ContainerMissing);
    assert(!residentAIHasConfirmedLostGatherSource(
        actor,MaterialKind::Water,world.minute));

    // Source removal is also direct evidence, but unknown or access
    // problems are NOT certain evidence of depletion.
    Character removed=actor;
    removed.memory=MemoryState{};
    removed.beliefs=BeliefState{};
    world.resourceNodes.clear();
    assert(diagnoseResidentGatherFailure(
        world,removed,attempted,camp)
        ==ResidentGatherFailureCause::SourceRemoved);
    rememberCivilizationAttemptOutcome(removed,attempted,481,false,
        ResidentGatherFailureCause::SourceRemoved);
    assert(residentAIHasConfirmedLostGatherSource(
        removed,MaterialKind::PlantFood,481));
    Character unknown=actor;
    unknown.memory=MemoryState{};
    unknown.beliefs=BeliefState{};
    rememberCivilizationAttemptOutcome(unknown,attempted,481,false);
    assert(!residentAIHasConfirmedLostGatherSource(
        unknown,MaterialKind::PlantFood,481));

    // Fresh firsthand success reverses the negative prior. The outcome
    // memory remains persisted through existing Character storage.
    rememberCivilizationAttemptOutcome(actor,attempted,482,true);
    assert(!residentAIHasConfirmedLostGatherSource(
        actor,MaterialKind::PlantFood,482));
    assert(!residentAIHasConfirmedLostGatherSource(
        removed,MaterialKind::PlantFood,481+1441));
    verifyResolvedContainerFailure();
    return 0;
}
