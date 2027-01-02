#include <cassert>
#include <cmath>
#include "lifelens/ResidentAIExistingAffordance.h"
#include "lifelens/ResidentUnifiedAgency.h"
#include "lifelens/ResidentProductionPlan.h"
#include <limits>

using namespace lifelens;

static Character makeResident()
{
    Character person;
    person.id=15;
    person.alive=true;
    person.lifeStage=LifeStage::Adult;
    person.civilization.character=person.id;
    person.needs={0.12,0.12,0.12,0.12,0.12};
    return person;
}

static AcceptedCognitiveDecision personalToolGoal()
{
    AcceptedCognitiveDecision decision;
    decision.actor=15;
    decision.minute=480;
    decision.priority=0.91;
    decision.intent=CognitiveIntentKind::CraftUsefulTools;
    // An accepted strategic thought is bound to its original Core context.
    // The one-resident decision slot rejects unbound synthetic input.
    decision.contextFingerprint=0x4466ULL;
    return decision;
}

// The technique goal is generic, but the original explicit material queries
// must remain exact. Use actual paid existing Stone and Flint discoveries.
static void verifyExistingPaidToolVariantStock()
{
    for(const auto quantities:{std::pair<int,int>{12,0},{0,12},{6,6}}){
        World world(818181);auto c=makeResident();
        const auto make=[&](MaterialKind material,int count){
            for(int i=0;i<count;++i){
                auto& inv=c.civilization.inventory;
                inv.add({ItemKind::RawMaterial,material,2,.5,1});
                ExperimentContext context;context.actor=c.id;context.worldSeed=424242;
                context.kind=ExperimentKind::StrikeStone;context.material=material;
                context.learningSkill=.72;context.curiosity=.76;context.patience=.7;
                const auto chance=clampCivilization01(experimentBaseChance(context.kind,material)
                    +context.learningSkill*.22+context.curiosity*.12+context.patience*.08);
                context.attemptIndex=100*i;
                for(;civilizationRoll(context)>=chance;++context.attemptIndex){}
                const auto result=attemptExperiment(context,inv,c.civilization.knowledge);
                assert(result.success && result.output.material==material);
                assert(inv.count(ItemKind::RawMaterial,material)==0);
            }
        };
        make(MaterialKind::Stone,quantities.first);make(MaterialKind::Flint,quantities.second);
        auto& inv=c.civilization.inventory;
        const auto technique=TechniqueId::SharpFlake;
        assert(c.civilization.knowledge.level(technique)==KnowledgeLevel::Mastered);
        assert(inv.count(ItemKind::SharpFlake,MaterialKind::Stone)==quantities.first);
        assert(inv.count(ItemKind::SharpFlake,MaterialKind::Flint)==quantities.second);
        assert(productionOutputStock(c,technique)==12);
        assert(!residentAIToolOutputNeeded(c,technique));
        assert(technologyOperational(world,c,TechnologyId::SharpFlake));
        inv.add({ItemKind::RawMaterial,MaterialKind::Flint,2,.5,1});
        world.characters={c};
        assert(bestCraftDecisionAtPosition(world,world.characters.front(),{0,0},nullptr,technique).intent==CivilizationIntent::None);
        // The same actual paid stocks can be moved to a warehouse, not copied.
        StorageSite storage;storage.id=10;
        for(const auto material:{MaterialKind::Stone,MaterialKind::Flint}){
            const int n=world.characters.front().civilization.inventory.count(ItemKind::SharpFlake,material);
            assert(world.characters.front().civilization.inventory.transferTo(storage.inventory,ItemKind::SharpFlake,material,n));
        }
        world.storageSites.push_back(storage);
        assert(productionOutputStock(world.characters.front(),technique)==0);
        assert(worldTechniqueOutputStock(world,world.characters.front(),techniqueRecipe(technique))==12);
        assert(bestCraftDecisionAtPosition(world,world.characters.front(),{0,0},nullptr,technique).intent==CivilizationIntent::None);
    }
    // Only existing valid variants count; unsupported material rows remain
    // distinct. The additional valid variant must not overflow the stock query.
    Inventory bounded;
    const int limit=std::numeric_limits<int>::max();
    bounded.add({ItemKind::SharpFlake,MaterialKind::Stone,limit,.5,1});
    bounded.add({ItemKind::SharpFlake,MaterialKind::Flint,1,.5,1});
    bounded.add({ItemKind::SharpFlake,MaterialKind::Unknown,1,.5,1});
    assert(techniqueOutputStock(bounded,techniqueRecipe(TechniqueId::SharpFlake))==limit);
    Inventory unsupported;
    unsupported.add({ItemKind::SharpFlake,MaterialKind::Clay,1,.5,1});
    unsupported.add({ItemKind::SharpFlake,MaterialKind::Unknown,1,.5,1});
    assert(techniqueOutputStock(unsupported,techniqueRecipe(TechniqueId::SharpFlake))==0);
    assert(unsupported.count(ItemKind::SharpFlake,MaterialKind::Unknown)==1);
    // The other valid existing composite output is a generic tool objective.
    Character c=makeResident();World world(818181);
    auto& inv=c.civilization.inventory;
    ExperimentContext context;context.actor=c.id;context.worldSeed=424242;
    context.kind=ExperimentKind::StrikeStone;context.material=MaterialKind::Stone;
    context.learningSkill=.72;context.curiosity=.76;context.patience=.7;
    auto chooseSuccessful=[&]{const auto chance=clampCivilization01(experimentBaseChance(context.kind,context.material)
        +context.learningSkill*.22+context.curiosity*.12+context.patience*.08);
        for(context.attemptIndex=0;civilizationRoll(context)>=chance;++context.attemptIndex){};
    };
    inv.add({ItemKind::RawMaterial,MaterialKind::Stone,2,.5,1});chooseSuccessful();
    assert(attemptExperiment(context,inv,c.civilization.knowledge).success);
    inv.add({ItemKind::RawMaterial,MaterialKind::Wood,1,.5,1});
    context.kind=ExperimentKind::HaftSharpFlake;context.material=MaterialKind::Wood;chooseSuccessful();
    assert(attemptExperiment(context,inv,c.civilization.knowledge).success);
    assert(inv.count(ItemKind::StoneCuttingTool,MaterialKind::Stone)==1);
    assert(productionOutputStock(c,TechniqueId::ChippedStoneTool)==1);
    assert(!residentAIToolOutputNeeded(c,TechniqueId::ChippedStoneTool));
    assert(technologyOperational(world,c,TechnologyId::ChippedStoneTool));
}

int main()
{
    verifyExistingPaidToolVariantStock();
    World world(4466);
    world.minute=480;
    world.resourceNodes.clear();
    ResourceNode wood;
    wood.id=101;
    wood.pos={0,0};
    wood.material=MaterialKind::Wood;
    wood.quantity=15;
    wood.maxQuantity=15;
    world.resourceNodes.push_back(wood);

    Character resident=makeResident();
    resident.civilization.knowledge.learn(
        TechniqueId::DiggingStick,KnowledgeLevel::Reproducible,1.0);
    const auto thought=personalToolGoal();

    // No technique ingredient may appear from nowhere. The resident can
    // still pursue their chosen tool goal by gathering REAL nearby wood.
    const auto first=chooseResidentAIExistingCivilizationAffordance(
        world,resident,{0,0},thought);
    assert(first);
    assert(first->intent==CivilizationIntent::Gather);
    assert(first->material==MaterialKind::Wood);
    assert(first->resourceNode==wood.id);
    assert(first->quantity>0);
    assert(world.resourceNodes.front().quantity==15);
    assert(resident.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Wood)==0);

    // A source may still advertise material while a real Core access
    // attempt failed. Tool preparation must pivot from A to a different
    // viable node B instead of abandoning this resident's chosen goal.
    World alternate(4466);
    alternate.minute=480;
    alternate.resourceNodes.clear();
    ResourceNode oldWood=wood;
    oldWood.id=101;
    alternate.resourceNodes.push_back(oldWood);
    ResourceNode newWood=wood;
    newWood.id=202;
    newWood.pos={1,0};
    alternate.resourceNodes.push_back(newWood);
    Character seeking=makeResident();
    seeking.civilization.knowledge.learn(
        TechniqueId::DiggingStick,KnowledgeLevel::Reproducible,1.0);
    const auto initialSource=chooseResidentAIExistingCivilizationAffordance(
        alternate,seeking,{0,0},thought);
    assert(initialSource &&initialSource->intent==CivilizationIntent::Gather
        &&initialSource->resourceNode==101);
    rememberCivilizationAttemptOutcome(
        seeking,*initialSource,481,false,
        ResidentGatherFailureCause::ResourceAccessUnavailable);
    alternate.minute=482;
    const auto replacementSource=chooseResidentAIExistingCivilizationAffordance(
        alternate,seeking,{0,0},thought);
    assert(replacementSource
        &&replacementSource->intent==CivilizationIntent::Gather
        &&replacementSource->material==MaterialKind::Wood
        &&replacementSource->resourceNode==202);
    assert(!residentAIPlanAlreadyAttempted(
        seeking,thought,*replacementSource,alternate.minute));
    assert(alternate.resourceNodes[0].quantity==15
        &&alternate.resourceNodes[1].quantity==15);
    assert(seeking.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Wood)==0);
    // A genuine success at the original source re-authorizes using it
    // for an unmet ingredient; the old failure alone cannot freeze it.
    rememberCivilizationAttemptOutcome(
        seeking,*initialSource,483,true);
    alternate.minute=484;
    const auto refreshed=chooseResidentAIFreshIngredientGather(
        alternate,seeking,{0,0},MaterialKind::Wood);
    assert(refreshed.intent==CivilizationIntent::Gather
        &&refreshed.resourceNode==101);

    // After a real gather, with the SAME earlier AI decision, Core offers
    // tool craft instead of gathering repeatedly. No new model turn.
    resident.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::Wood,2,0.65,1.0});
    const auto next=chooseResidentAIExistingCivilizationAffordance(
        world,resident,{0,0},thought);
    assert(next);
    assert(next->intent==CivilizationIntent::Craft);
    assert(next->technique==TechniqueId::DiggingStick);
    assert(next->facilityAction==FacilityBuildAction::None);
    assert(resident.civilization.inventory.count(
        ItemKind::DiggingStick,MaterialKind::Wood)==0);

    // Actual generated equipment is ONLY allowed after the existing Core
    // craft action consumes real ingredients in its execution path.
    auto result=reproduceTechnique(
        resident.id,TechniqueId::DiggingStick,
        resident.civilization.inventory,
        resident.civilization.knowledge,
        resident.civilization.craftingSkill);
    assert(result.success);
    assert(resident.civilization.inventory.count(
        ItemKind::DiggingStick,MaterialKind::Wood)==1);
    assert(resident.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Wood)==0);

    // Tool recipes can have intermediate crafted ingredients. Reuse the
    // exact same self-chosen strategic goal: Fiber -> Cordage -> StoneHammer.
    World complex(4466);
    complex.minute=1200; // still within the one-day goal horizon
    complex.resourceNodes.clear();
    ResourceNode fiber=wood;
    fiber.id=200;
    fiber.material=MaterialKind::Fiber;
    fiber.quantity=10;
    fiber.maxQuantity=10;
    complex.resourceNodes.push_back(fiber);
    Character smith=makeResident();
    smith.civilization.knowledge.learn(
        TechniqueId::StoneHammer,KnowledgeLevel::Reproducible,1.0);
    smith.civilization.knowledge.learn(
        TechniqueId::FiberCordage,KnowledgeLevel::Reproducible,1.0);
    smith.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::Stone,2,0.8,1.0});
    smith.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::Wood,1,0.8,1.0});
    const auto findFiber=chooseResidentAIExistingCivilizationAffordance(
        complex,smith,{0,0},thought);
    assert(findFiber);
    assert(findFiber->intent==CivilizationIntent::Gather);
    assert(findFiber->material==MaterialKind::Fiber);
    assert(findFiber->resourceNode==200);

    smith.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::Fiber,2,0.8,1.0});
    const auto makeBinding=chooseResidentAIExistingCivilizationAffordance(
        complex,smith,{0,0},thought);
    assert(makeBinding);
    assert(makeBinding->intent==CivilizationIntent::Craft);
    assert(makeBinding->technique==TechniqueId::FiberCordage);
    auto cordage=reproduceTechnique(
        smith.id,TechniqueId::FiberCordage,
        smith.civilization.inventory,smith.civilization.knowledge,
        smith.civilization.craftingSkill);
    assert(cordage.success);
    const auto hammer=chooseResidentAIExistingCivilizationAffordance(
        complex,smith,{0,0},thought);
    assert(hammer);
    assert(hammer->intent==CivilizationIntent::Craft);
    assert(hammer->technique==TechniqueId::StoneHammer);
    assert(smith.civilization.inventory.count(
        ItemKind::StoneHammer,MaterialKind::Stone)==0);
    assert(complex.resourceNodes.front().quantity==10);

    auto built=reproduceTechnique(
        smith.id,TechniqueId::StoneHammer,
        smith.civilization.inventory,smith.civilization.knowledge,
        smith.civilization.craftingSkill);
    assert(built.success);
    assert(smith.civilization.inventory.count(
        ItemKind::StoneHammer,MaterialKind::Stone)==1);
    assert(smith.civilization.inventory.count(
        ItemKind::Cordage,MaterialKind::Fiber)==0);

    // A model cannot issue an everlasting or foreign resident goal.
    complex.minute=thought.minute+ResidentAgencyGoalHorizonMinutes+1;
    assert(!chooseResidentAIExistingCivilizationAffordance(
        complex,smith,{0,0},thought));
    complex.minute=1200;
    auto other=thought;
    other.actor=9999;
    assert(!chooseResidentAIExistingCivilizationAffordance(
        complex,smith,{0,0},other));

    // A place with NO usable raw material may not fabricate tools.
    World empty(4466);
    empty.minute=480;
    empty.resourceNodes.clear();
    Character isolated=makeResident();
    isolated.civilization.knowledge.learn(
        TechniqueId::DiggingStick,KnowledgeLevel::Reproducible,1.0);
    assert(!chooseResidentAIExistingCivilizationAffordance(
        empty,isolated,{0,0},thought));
    // Unknown tool knowledge is NOT a dead end. First gather actual flint
    // needed by the registered StrikeStone experiment; then the same goal
    // may attempt that Core experiment, subject to its real probability.
    World discovery(4466);
    discovery.minute=480;
    discovery.resourceNodes.clear();
    ResourceNode flint=wood;
    flint.id=404;
    flint.pos={0,0};
    flint.material=MaterialKind::Flint;
    flint.quantity=8;
    flint.maxQuantity=8;
    discovery.resourceNodes.push_back(flint);
    // The missing material of a *real experiment* uses the same source
    // learning as an already-known tool recipe, not a scripted NPC fallback.
    ResourceNode secondFlint=flint;
    secondFlint.id=405;
    secondFlint.pos={1,0};
    discovery.resourceNodes.push_back(secondFlint);
    Character novice=makeResident();
    assert(!novice.civilization.knowledge.knowsAtLeast(
        TechniqueId::SharpFlake,KnowledgeLevel::Reproducible));
    assert(residentAIToolOutputNeeded(novice,TechniqueId::SharpFlake));
    assert(!residentAIToolOutputNeeded(
        novice,TechniqueId::DesignatedSanitationArea));
    assert(!residentAIToolOutputNeeded(novice,TechniqueId::FireMaking));
    const auto seekFlint=chooseResidentAIExistingCivilizationAffordance(
        discovery,novice,{0,0},thought);
    assert(seekFlint);
    assert(seekFlint->intent==CivilizationIntent::Gather);
    assert(seekFlint->material==MaterialKind::Flint);
    assert(seekFlint->resourceNode==404);
    assert(novice.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Flint)==0);
    assert(discovery.resourceNodes.front().quantity==8);
    rememberCivilizationAttemptOutcome(
        novice,*seekFlint,481,false,
        ResidentGatherFailureCause::ResourceAccessUnavailable);
    discovery.minute=482;
    const auto differentFlint=chooseResidentAIExistingCivilizationAffordance(
        discovery,novice,{0,0},thought);
    assert(differentFlint
        &&differentFlint->intent==CivilizationIntent::Gather
        &&differentFlint->material==MaterialKind::Flint
        &&differentFlint->resourceNode==405);
    assert(discovery.resourceNodes.front().quantity==8
        &&discovery.resourceNodes.back().quantity==8);
    novice.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::Flint,2,0.7,0.9});
    const auto experimental=chooseResidentAIExistingCivilizationAffordance(
        discovery,novice,{0,0},thought);
    assert(experimental);
    assert(experimental->intent==CivilizationIntent::Experiment);
    assert(experimental->experiment==ExperimentKind::StrikeStone);
    assert(experimental->technique==TechniqueId::SharpFlake);
    assert(!novice.civilization.knowledge.knowsAtLeast(
        TechniqueId::SharpFlake,KnowledgeLevel::Reproducible));
    assert(discovery.resourceNodes.front().quantity==8);
    // A full personal tool supply should not justify unrelated maintenance
    // or excess craft practice under the model's tool-only preference.
    novice.civilization.inventory.add({
        ItemKind::SharpFlake,MaterialKind::Flint,2,0.7,0.9});
    assert(!residentAIToolOutputNeeded(novice,TechniqueId::SharpFlake));

    // No legal local source: both cognition and execution remain unable
    // to conjure the material, even when the model strongly wants a tool.
    World barren(4466);
    barren.minute=480;
    barren.resourceNodes.clear();
    Character beginner=makeResident();
    const auto noIngredient=chooseResidentAIExistingCivilizationAffordance(
        barren,beginner,{0,0},thought);
    assert(!noIngredient);
    assert(beginner.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Flint)==0);
    assert(beginner.civilization.knowledge.all().empty());
    // The same resident goal remains viable after one real FAILED tool
    // experiment when a DIFFERENT, registered experiment is available.
    World hypotheses(4466);
    hypotheses.minute=480;
    hypotheses.resourceNodes.clear();
    Character inventor=makeResident();
    inventor.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::Flint,2,0.7,1.0});
    inventor.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::Fiber,2,0.7,1.0});
    auto original=chooseResidentAIExistingCivilizationAffordance(
        hypotheses,inventor,{0,0},thought);
    assert(original);
    assert(original->intent==CivilizationIntent::Experiment);
    assert(original->technique==TechniqueId::SharpFlake
        ||original->technique==TechniqueId::FiberCordage);
    // The actual Core execution site records the failure with personal
    // provenance. The other registered experiment remains untouched.
    hypotheses.minute=481;
    rememberCivilizationAttemptOutcome(inventor,*original,481,false);
    const auto revised=chooseResidentAIExistingCivilizationAffordance(
        hypotheses,inventor,{0,0},thought);
    assert(revised);
    assert(revised->intent==CivilizationIntent::Experiment);
    assert(revised->technique!=original->technique);
    assert(!residentAIPlanAlreadyAttempted(
        inventor,thought,*revised,hypotheses.minute));
    assert(!inventor.civilization.knowledge.knowsAtLeast(
        original->technique,KnowledgeLevel::Reproducible));
    assert(inventor.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Flint)==2);

    // A failed node 101 cannot prevent trying the accessible, real node 202
    // for the SAME material. No resource is inserted by the resident planner.
    World shifted(4466);
    shifted.minute=482;
    shifted.resourceNodes.clear();
    ResourceNode exhausted=wood;
    exhausted.id=101;
    exhausted.quantity=0;
    shifted.resourceNodes.push_back(exhausted);
    ResourceNode available=wood;
    available.id=202;
    available.quantity=7;
    shifted.resourceNodes.push_back(available);
    Character survivor=makeResident();
    survivor.civilization.knowledge.learn(
        TechniqueId::DiggingStick,KnowledgeLevel::Reproducible,1.0);
    CivilizationUtilityDecision failedGather;
    failedGather.intent=CivilizationIntent::Gather;
    failedGather.material=MaterialKind::Wood;
    failedGather.resourceNode=101;
    rememberCivilizationAttemptOutcome(
        survivor,failedGather,481,false,
        ResidentGatherFailureCause::SourceExhausted);
    const auto newSource=chooseResidentAIExistingCivilizationAffordance(
        shifted,survivor,{0,0},thought);
    assert(newSource);
    assert(newSource->intent==CivilizationIntent::Gather);
    assert(newSource->resourceNode==202);
    assert(!residentAIPlanAlreadyAttempted(
        survivor,thought,*newSource,shifted.minute));
    assert(shifted.resourceNodes[0].quantity==0);
    assert(shifted.resourceNodes[1].quantity==7);
    // A recipe needs THREE clay, but low-skill harvesting yields just ONE
    // physical unit per trip. The single resident must finish all genuine
    // gathers under its same original one-day personal thought: successful
    // partial prerequisites cannot be mistaken for replaying a completed goal.
    World slow(4466);
    slow.minute=480;
    slow.resourceNodes.clear();
    ResourceNode clay=wood;
    clay.id=515;
    clay.material=MaterialKind::Clay;
    clay.quantity=12;
    clay.maxQuantity=12;
    slow.resourceNodes.push_back(clay);
    Character potter=makeResident();
    potter.civilization.gatheringSkill=0.0;
    potter.civilization.knowledge.learn(
        TechniqueId::SimpleContainer,KnowledgeLevel::Reproducible,1.0);
    RelationshipBook relations;
    UnifiedUtilityDecision fallback;
    fallback.kind=UnifiedDecisionKind::Civilization;
    fallback.civilization.intent=CivilizationIntent::Explore;
    fallback.utility=0.3;
    for(int step=0;step<3;++step){
        const auto selected=chooseSingleResidentAgencyDecision(
            slow,potter,{0,0},relations,fallback,&thought,
            nullptr,std::nullopt,false);
        assert(selected.authority==ResidentAgencyAuthority::ResidentCognition);
        assert(selected.decision.kind==UnifiedDecisionKind::Civilization);
        const auto& gather=selected.decision.civilization;
        assert(gather.intent==CivilizationIntent::Gather);
        assert(gather.material==MaterialKind::Clay);
        assert(gather.resourceNode==515);
        const auto executed=executeCivilizationDecisionAtPosition(
            slow,potter,gather,{0,0});
        assert(executed.executed &&executed.success);
        assert(executed.event.quantity==1);
        slow.minute+=15;
        rememberCivilizationAttemptOutcome(potter,gather,slow.minute,true);
        assert(potter.civilization.inventory.count(
            ItemKind::RawMaterial,MaterialKind::Clay)==step+1);
    }
    const auto completedInputs=chooseSingleResidentAgencyDecision(
        slow,potter,{0,0},relations,fallback,&thought,
        nullptr,std::nullopt,false);
    assert(completedInputs.authority==ResidentAgencyAuthority::ResidentCognition);
    assert(completedInputs.decision.civilization.intent==CivilizationIntent::Craft);
    assert(completedInputs.decision.civilization.technique
        ==TechniqueId::SimpleContainer);
    assert(slow.resourceNodes.front().quantity==9);

    // Explicit failure after a partial success is NEVER whitelisted.
    Character failedPotter=potter;
    failedPotter.civilization.inventory.remove(
        ItemKind::RawMaterial,MaterialKind::Clay,2);
    CivilizationUtilityDecision failedClay;
    failedClay.intent=CivilizationIntent::Gather;
    failedClay.material=MaterialKind::Clay;
    failedClay.resourceNode=515;
    rememberCivilizationAttemptOutcome(
        failedPotter,failedClay,slow.minute+1,false,
        ResidentGatherFailureCause::ResourceAccessUnavailable);
    assert(residentAIPlanAlreadyAttempted(
        failedPotter,thought,failedClay,slow.minute+2,true));

    // A resident who has actually OBSERVED an advanced bronze tool can
    // pursue the missing TinSmelting prerequisite without being granted
    // tin, bronze, a recipe or a new AI execution authority.
    World metallurgy(4466);
    metallurgy.minute=480;
    metallurgy.resourceNodes.clear();
    ResourceNode ore=wood;
    ore.id=907;
    ore.material=MaterialKind::TinOre;
    ore.quantity=7;
    ore.maxQuantity=7;
    metallurgy.resourceNodes.push_back(ore);
    ConstructedFacility furnace;
    furnace.id=9007;
    furnace.kind=FacilityKind::Furnace;
    furnace.pos={0,0};
    furnace.state=FacilityState::Operational;
    furnace.active=true;
    furnace.durability=1.0;
    metallurgy.facilities.push_back(furnace);

    Character apprentice=makeResident();
    for(const auto technique:{
         TechniqueId::SharpFlake,TechniqueId::ChippedStoneTool,
         TechniqueId::FiberCordage,TechniqueId::SimpleContainer,
         TechniqueId::DiggingStick,TechniqueId::StoneHammer,
         TechniqueId::FireMaking,TechniqueId::CopperSmelting}){
        apprentice.civilization.knowledge.learn(
            technique,KnowledgeLevel::Reproducible,1.0);
    }
    apprentice.civilization.knowledge.learn(
        TechniqueId::BronzeAxe,KnowledgeLevel::Observed,0.5);
    apprentice.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::Charcoal,3,0.75,1.0});
    // With no furnace, exactly the same observed BronzeAxe goal begins a
    // physical furnace project rather than conjuring an operational smelter.
    World missingFurnace=metallurgy;
    missingFurnace.facilities.clear();
    ConstructedFacility firePit;
    firePit.id=9006;
    firePit.kind=FacilityKind::FirePit;
    firePit.pos={0,0};
    firePit.state=FacilityState::Operational;
    firePit.active=true;
    firePit.durability=1.0;
    missingFurnace.facilities.push_back(firePit);
    const auto furnaceAction=chooseResidentAIKnowledgePrerequisiteStep(
        missingFurnace,apprentice,{0,0},TechnologyId::BronzeAxe,
        nullptr,&thought);
    assert(furnaceAction.intent==CivilizationIntent::Craft
        &&furnaceAction.facilityKind==FacilityKind::Furnace
        &&furnaceAction.facilityAction==FacilityBuildAction::Plan
        &&furnaceAction.hasFacilityTarget);
    assert(!hasOperationalFurnace(missingFurnace));
    assert(missingFurnace.facilities.size()==1);
    const auto site=executeCivilizationDecisionAtPosition(
        missingFurnace,apprentice,furnaceAction,
        furnaceAction.facilityTargetPos);
    assert(site.executed &&site.success);
    assert(primitiveFurnaceProjectNear(
        missingFurnace,furnaceAction.facilityTargetPos)!=nullptr);
    assert(!hasOperationalFurnace(missingFurnace));
    assert(apprentice.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Bronze)==0);

    const auto tinPrerequisite=chooseResidentAIKnowledgePrerequisiteStep(
        metallurgy,apprentice,{0,0},TechnologyId::BronzeAxe,nullptr,&thought);
    assert(tinPrerequisite.intent==CivilizationIntent::Gather
        &&tinPrerequisite.material==MaterialKind::TinOre
        &&tinPrerequisite.resourceNode==907);
    assert(!apprentice.civilization.knowledge.knowsAtLeast(
        TechniqueId::TinSmelting,KnowledgeLevel::Reproducible));
    assert(apprentice.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::TinOre)==0);
    const auto tinGather=executeCivilizationDecisionAtPosition(
        metallurgy,apprentice,tinPrerequisite,{0,0});
    assert(tinGather.executed &&tinGather.success);
    assert(apprentice.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::TinOre)>0);
    metallurgy.minute=481;
    rememberCivilizationAttemptOutcome(
        apprentice,tinPrerequisite,metallurgy.minute,true);
    const auto nextKnowledgeStep=chooseResidentAIKnowledgePrerequisiteStep(
        metallurgy,apprentice,{0,0},TechnologyId::BronzeAxe,nullptr,&thought);
    assert(nextKnowledgeStep.intent==CivilizationIntent::Experiment
        &&nextKnowledgeStep.technique==TechniqueId::TinSmelting
        &&nextKnowledgeStep.experiment==ExperimentKind::SmeltTinOre);
    // Observing an advanced tool never grants its smelting or alloying
    // knowledge: only executing the real Core experiment may teach it.
    assert(!apprentice.civilization.knowledge.knowsAtLeast(
        TechniqueId::TinSmelting,KnowledgeLevel::Reproducible));
    assert(apprentice.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Bronze)==0);

    // AL-2: a single resident's SAME accepted tool objective must actually
    // build an entire furnace in Core, not stall after the first successful
    // material delivery or work tick. The project is created by Core and all
    // later raw inputs are physically harvested from finite live nodes.
    World construction(4466);
    construction.minute=480;
    construction.resourceNodes.clear();
    construction.facilities.clear();
    construction.facilities.push_back(firePit);
    Character builder=makeResident();
    builder.civilization.knowledge=apprentice.civilization.knowledge;
    const auto firstBuild=chooseResidentAIKnowledgePrerequisiteStep(
        construction,builder,{0,0},TechnologyId::BronzeAxe,
        nullptr,&thought);
    assert(firstBuild.intent==CivilizationIntent::Craft
        &&firstBuild.facilityAction==FacilityBuildAction::Plan);
    const auto founded=executeCivilizationDecisionAtPosition(
        construction,builder,firstBuild,firstBuild.facilityTargetPos);
    assert(founded.executed &&founded.success);
    rememberCivilizationAttemptOutcome(
        builder,firstBuild,construction.minute+1,true);
    ++construction.minute;
    const auto* planned=primitiveFurnaceProjectNear(construction,{0,0});
    assert(planned &&planned->state!=FacilityState::Operational);
    std::uint64_t nextSource=20000;
    for(const auto& requirement:planned->requirements){
        if(requirement.required<=0) continue;
        ResourceNode supply=wood;
        supply.id=nextSource++;
        supply.pos={0,0};
        supply.material=requirement.material;
        supply.quantity=std::max(32,requirement.required+8);
        supply.maxQuantity=supply.quantity;
        construction.resourceNodes.push_back(supply);
        if(supply.material==MaterialKind::Stone){
            // A genuine second source exists before any failure. A's stock
            // is later drained by another Core resident, not edited to zero.
            ResourceNode alternate=supply;
            alternate.id=nextSource++;
            alternate.pos={2,0};
            construction.resourceNodes.push_back(alternate);
        }
    }
    const auto staleSource=chooseResidentAIKnowledgePrerequisiteStep(
        construction,builder,{0,0},TechnologyId::BronzeAxe,
        nullptr,&thought);
    assert(staleSource.intent==CivilizationIntent::Gather
        &&staleSource.material==MaterialKind::Stone);
    const auto depletedNode=std::find_if(
        construction.resourceNodes.begin(),construction.resourceNodes.end(),
        [&](const ResourceNode& node){return node.id==staleSource.resourceNode;});
    assert(depletedNode!=construction.resourceNodes.end());
    Character competitor=makeResident();
    competitor.id=77;
    competitor.civilization.character=competitor.id;
    CivilizationUtilityDecision competingGather=staleSource;
    competingGather.quantity=64;
    const GridPos sourcePos=depletedNode->pos;
    int spentByCompetitor=0;
    for(int attempt=0;attempt<80;++attempt){
        const auto remaining=std::find_if(
            construction.resourceNodes.begin(),construction.resourceNodes.end(),
            [&](const ResourceNode& node){return node.id==staleSource.resourceNode;});
        assert(remaining!=construction.resourceNodes.end());
        if(remaining->quantity==0) break;
        const auto spent=executeCivilizationDecisionAtPosition(
            construction,competitor,competingGather,sourcePos);
        assert(spent.executed &&spent.success &&spent.event.quantity>0);
        spentByCompetitor+=spent.event.quantity;
    }
    const auto emptyNode=std::find_if(
        construction.resourceNodes.begin(),construction.resourceNodes.end(),
        [&](const ResourceNode& node){return node.id==staleSource.resourceNode;});
    assert(emptyNode!=construction.resourceNodes.end()
        &&emptyNode->quantity==0 &&spentByCompetitor>0);
    const auto failedExtraction=executeCivilizationDecisionAtPosition(
        construction,builder,staleSource,sourcePos);
    assert(!failedExtraction.executed &&!failedExtraction.success);
    const auto failedCause=diagnoseResidentGatherFailure(
        construction,builder,staleSource,sourcePos);
    assert(failedCause==ResidentGatherFailureCause::SourceExhausted);
    rememberCivilizationAttemptOutcome(
        builder,staleSource,construction.minute+1,false,failedCause);
    ++construction.minute;
    const auto recoveredSource=chooseResidentAIKnowledgePrerequisiteStep(
        construction,builder,{0,0},TechnologyId::BronzeAxe,
        nullptr,&thought);
    assert(recoveredSource.intent==CivilizationIntent::Gather
        &&recoveredSource.material==staleSource.material
        &&recoveredSource.resourceNode!=staleSource.resourceNode);
    int gatheredSteps=0;
    int deliveredSteps=0;
    int workedSteps=0;
    bool finishedFurnace=false;
    for(int step=0;step<80;++step){
        const auto* current=primitiveFurnaceProjectNear(construction,{0,0});
        assert(current);
        if(current->state==FacilityState::Operational){
            finishedFurnace=true;
            break;
        }
        const auto nextBuild=chooseResidentAIKnowledgePrerequisiteStep(
            construction,builder,{0,0},TechnologyId::BronzeAxe,
            nullptr,&thought);
        assert(nextBuild.intent==CivilizationIntent::Gather
            ||(nextBuild.intent==CivilizationIntent::Craft
               &&nextBuild.facilityKind==FacilityKind::Furnace));
        // AL-2: verify the actual ONE resident agency integration gate,
        // not only the prerequisite helper. After one successful Core work
        // tick, that same real unfinished project must still be selectable
        // without minting a fresh model decision or granting free progress.
        if(nextBuild.facilityAction==FacilityBuildAction::Work
           &&workedSteps>0){
            UnifiedUtilityDecision fallback;
            fallback.kind=UnifiedDecisionKind::Physical;
            fallback.physicalGoal=Goal::Idle;
            fallback.utility=0.10;
            RelationshipBook independentRelations;
            const auto oneMind=chooseSingleResidentAgencyDecision(
                construction,builder,{0,0},independentRelations,fallback,
                &thought,nullptr,std::nullopt,false);
            assert(oneMind.authority==ResidentAgencyAuthority::ResidentCognition);
            assert(oneMind.decision.kind==UnifiedDecisionKind::Civilization);
            assert(oneMind.decision.civilization.intent==CivilizationIntent::Craft);
            assert(oneMind.decision.civilization.facilityAction
                ==FacilityBuildAction::Work);
            assert(oneMind.decision.civilization.facility==current->id);
            assert(oneMind.decision.civilization.facilityWork>0.0);
        }
        GridPos executionPos{0,0};
        int stockBefore=0;
        int heldBefore=builder.civilization.inventory.count(
            ItemKind::RawMaterial,nextBuild.material);
        if(nextBuild.intent==CivilizationIntent::Gather){
            const auto source=std::find_if(
                construction.resourceNodes.begin(),
                construction.resourceNodes.end(),[&](const ResourceNode& node){
                    return node.id==nextBuild.resourceNode;
                });
            assert(source!=construction.resourceNodes.end());
            stockBefore=source->quantity;
            executionPos=source->pos;
        }else{
            assert(nextBuild.hasFacilityTarget
                &&nextBuild.facility==current->id);
            executionPos=nextBuild.facilityTargetPos;
        }
        const auto actual=executeCivilizationDecisionAtPosition(
            construction,builder,nextBuild,executionPos);
        assert(actual.executed &&actual.success);
        if(nextBuild.intent==CivilizationIntent::Gather){
            ++gatheredSteps;
            assert(actual.event.quantity>0);
            const auto source=std::find_if(
                construction.resourceNodes.begin(),
                construction.resourceNodes.end(),[&](const ResourceNode& node){
                    return node.id==nextBuild.resourceNode;
                });
            assert(source!=construction.resourceNodes.end());
            assert(stockBefore-source->quantity==actual.event.quantity);
            assert(builder.civilization.inventory.count(
                ItemKind::RawMaterial,nextBuild.material)
                ==heldBefore+actual.event.quantity);
        }else if(nextBuild.facilityAction==FacilityBuildAction::DeliverMaterial){
            ++deliveredSteps;
            assert(actual.event.quantity>0
                &&builder.civilization.inventory.count(
                    ItemKind::RawMaterial,nextBuild.material)
                    ==heldBefore-actual.event.quantity);
        }else if(nextBuild.facilityAction==FacilityBuildAction::Work){
            ++workedSteps;
            assert(actual.facilityWorkAfter>actual.facilityWorkBefore);
        }else{
            assert(false &&"unexpected furnace plan replay");
        }
        rememberCivilizationAttemptOutcome(
            builder,nextBuild,construction.minute+1,true);
        ++construction.minute;
    }
    assert(finishedFurnace);
    assert(gatheredSteps>=2 &&deliveredSteps>=2 &&workedSteps>=2);
    assert(hasOperationalFurnaceNear(construction,{0,0}));
    assert(!builder.civilization.knowledge.knowsAtLeast(
        TechniqueId::TinSmelting,KnowledgeLevel::Reproducible));
    assert(builder.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Bronze)==0);

    return 0;
}
