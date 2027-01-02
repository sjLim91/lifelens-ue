#include <array>
#include <iostream>

#include "lifelens/CivilizationDecision.h"
#include "lifelens/CivilizationKnowledgeTransmission.h"
#include "lifelens/CivilizationObserverReadModel.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

#define CHECK(expr) do { \
    if(!(expr)) { \
        std::cerr << "CHECK failed: " #expr << " at line " << __LINE__ << '\n'; \
        return 1; \
    } \
} while(false)

static ExperimentKind experimentForTechnology(TechnologyId technology)
{
    switch(technology){
        case TechnologyId::ChippedStoneTool: return ExperimentKind::HaftSharpFlake;
        case TechnologyId::DugSanitationPit: return ExperimentKind::DigSanitationPit;
        case TechnologyId::DiggingStick: return ExperimentKind::ShapeDiggingStick;
        case TechnologyId::StoneHammer: return ExperimentKind::HaftStoneHammer;
        case TechnologyId::CopperSmelting: return ExperimentKind::SmeltCopperOre;
        case TechnologyId::Cultivation: return ExperimentKind::CultivatePlantFood;
        case TechnologyId::TinSmelting: return ExperimentKind::SmeltTinOre;
        case TechnologyId::BronzeAlloying: return ExperimentKind::AlloyBronze;
        case TechnologyId::BronzeAxe: return ExperimentKind::CastBronzeAxe;
        case TechnologyId::BronzePick: return ExperimentKind::CastBronzePick;
        case TechnologyId::PrimitiveWrap: return ExperimentKind::WeavePrimitiveWrap;
        default: return ExperimentKind::StrikeStone;
    }
}

static KnowledgeState knowledgeWithGraphPrerequisites(
    TechnologyId technology,
    TechnologyId omitted=TechnologyId::None)
{
    KnowledgeState knowledge;
    for(const auto& edge:TechnologyPrerequisiteRegistry){
        if(edge.technology!=technology || edge.prerequisite==omitted) continue;
        const TechniqueId technique=techniqueForTechnology(edge.prerequisite);
        if(technique!=TechniqueId::None){
            knowledge.learn(technique,edge.minimumKnowledge,0.95);
        }
    }
    return knowledge;
}

static int verifyPaidWrapDiscoveryObservation()
{
    constexpr WorldSeed seed=1; // Fixed genuine paid success and nearby witness.
    constexpr int minute=480;
    constexpr auto technique=TechniqueId::PrimitiveWrap;
    auto rules=DefaultSimulationRuleset;
    rules.needs.hungerPerMinute=rules.needs.thirstPerMinute=rules.needs.sleepPerMinute=0;
    rules.needs.bladderPerMinute=rules.needs.hygienePerMinute=0;
    Simulation sim(seed,0,CurrentWorldGenerationVersion,rules);
    sim.setupNewGame();
    auto state=sim.captureSnapshot();
    auto& weaver=state.world.characters[0];
    auto& witness=state.world.characters[1];
    CHECK(weaver.id==1 &&witness.id==2 &&state.world.minute==minute);
    weaver.civilization.inventory=Inventory{};
    weaver.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Fiber,2,.8,1});
    weaver.civilization.inventory.add({ItemKind::Cordage,MaterialKind::Fiber,1,.8,1});
    weaver.civilization.knowledge=knowledgeWithGraphPrerequisites(TechnologyId::PrimitiveWrap);
    weaver.civilization.learningSkill=weaver.personality.curiosity=weaver.personality.patience=.8;
    weaver.needs=witness.needs={.02,.02,.02,.02,.02};
    witness.personality.curiosity=witness.personality.sociability=.95;
    witness.civilization.inventory=Inventory{};
    state.runtime.at(witness.id).pos=state.runtime.at(weaver.id).pos;
    auto& runtime=state.runtime.at(weaver.id);
    runtime.plan.clear();runtime.actionIndex=0;runtime.goal=Goal::Idle;
    auto& pending=runtime.pendingContext;
    pending.clear();pending.token=state.nextContextActionToken++;
    pending.kind=ContextActionKind::Civilization;pending.issuedMinute=minute;
    pending.civilization.intent=CivilizationIntent::Experiment;
    pending.civilization.experiment=ExperimentKind::WeavePrimitiveWrap;
    pending.civilization.material=MaterialKind::Fiber;
    std::string error;
    CHECK(sim.restoreSnapshot(state,&error));
    CHECK(sim.socialKnowledge().facts().empty());
    const auto before=sim.observeCivilizationWorld();

    // Use the actual native action settlement and witness authority. There
    // is no seeded product, successful discovery, or learner skill.
    sim.step();
    const auto& sewn=sim.world().characters.front().civilization;
    CHECK(sewn.inventory.count(ItemKind::PrimitiveWrap,MaterialKind::Fiber)==1);
    CHECK(sewn.inventory.count(ItemKind::RawMaterial,MaterialKind::Fiber)==0);
    CHECK(sewn.inventory.count(ItemKind::Cordage,MaterialKind::Fiber)==0);
    CHECK(sewn.knowledge.knowsAtLeast(technique,KnowledgeLevel::Reproducible));
    const auto id=civilizationTechniqueFactId(seed,1,technique,minute,CivilizationEventType::Discovered);
    CHECK(sim.socialKnowledge().findFact(id));
    CHECK(sim.socialKnowledge().findReceipt(1,id) &&sim.socialKnowledge().findReceipt(2,id));
    const auto& saw=sim.world().characters[1].civilization;
    CHECK(saw.inventory.count(ItemKind::PrimitiveWrap,MaterialKind::Fiber)==0);
    CHECK(saw.knowledge.knowsAtLeast(technique,KnowledgeLevel::Observed));
    CHECK(!saw.knowledge.knowsAtLeast(technique,KnowledgeLevel::Reproducible));

    std::vector<std::uint8_t> bytes,readBytes;
    CHECK(encodeSimulationSnapshot(sim.captureSnapshot(),bytes,&error));
    CHECK(decodeSimulationSnapshot(bytes,state,&error));
    Simulation restored(1,0,CurrentWorldGenerationVersion,rules);
    CHECK(restored.restoreSnapshot(state,&error));
    const auto world=restored.observeCivilizationWorld();
    const auto maker=restored.observeResidentCivilization(1);
    const auto learner=restored.observeResidentCivilization(2);
    CHECK(encodeSimulationSnapshot(restored.captureSnapshot(),readBytes,&error) &&readBytes==bytes);
    std::size_t knowers=0,receipts=0;
    for(const auto& resident:restored.world().characters)
        if(resident.alive &&resident.civilization.knowledge.knowsAtLeast(technique,KnowledgeLevel::Observed))
            ++knowers;
    for(const auto& receipt:restored.socialKnowledge().receipts()) if(receipt.factId==id) ++receipts;
    const auto found=std::find_if(world.recentDiscoveries.begin(),world.recentDiscoveries.end(),
        [=](const auto& discovery){return discovery.factId==id;});
    std::cout<<"paid wrap=1 fact="<<id<<" true living knowers="<<knowers
      <<" observed knowers delta="<<(world.knownTechniqueOwners-before.knownTechniqueOwners)
      <<" observed fact delta="<<(world.techniqueFactCount-before.techniqueFactCount)
      <<" observed discovery="<<(found!=world.recentDiscoveries.end())
      <<" latest="<<static_cast<int>(maker.latestTechnique)<<"/"<<static_cast<int>(learner.latestTechnique)
      <<" restore/read bytes equal\n";
    CHECK(world.knownTechniqueOwners==before.knownTechniqueOwners+knowers);
    CHECK(world.reproducibleTechniqueOwners==before.reproducibleTechniqueOwners+1);
    CHECK(world.uniqueKnownTechniqueTypes==before.uniqueKnownTechniqueTypes+1);
    CHECK(world.uniqueReproducibleTechniqueTypes==before.uniqueReproducibleTechniqueTypes+1);
    CHECK(world.techniqueFactCount==before.techniqueFactCount+1);
    CHECK(world.transmissionReceiptCount==before.transmissionReceiptCount+receipts);
    CHECK(found!=world.recentDiscoveries.end());
    CHECK(found->technique==technique &&found->discovererId==1 &&found->minute==minute);
    CHECK(found->livingKnowerCount==knowers &&found->recipientCount==receipts);
    CHECK(found->discoveryOrdinal==1 &&!found->rediscovery);
    CHECK(maker.latestTechnique==technique &&maker.latestKnowledgeMinute==minute);
    CHECK(learner.latestTechnique==technique &&learner.latestKnowledgeMinute==minute);
    CHECK(maker.hasWornGarment);
    CHECK(technologyOperational(restored.world(),restored.world().characters[0],
        TechnologyId::PrimitiveWrap));
    CHECK(capabilityAvailable(restored.world(),restored.world().characters[0],
        CapabilityId::WearProtection));
    CHECK(maker.capabilities.size()==13);
    CHECK(maker.availableCapabilityCount==1);
    const auto wornCapability=std::find_if(maker.capabilities.begin(),maker.capabilities.end(),
        [](const auto& status){return status.capability==CapabilityId::WearProtection;});
    CHECK(wornCapability!=maker.capabilities.end() &&wornCapability->available);
    CHECK(learner.capabilities.size()==13);
    CHECK(learner.availableCapabilityCount==0);
    const auto learnedCapability=std::find_if(learner.capabilities.begin(),learner.capabilities.end(),
        [](const auto& status){return status.capability==CapabilityId::WearProtection;});
    CHECK(learnedCapability!=learner.capabilities.end() &&!learnedCapability->available);

    // Existing valid zero-durability saves retain the item and the learned
    // technique but cannot use the broken wrap as a currently working item.
    auto broken=restored.captureSnapshot();
    auto& items=broken.world.characters[0].civilization.inventory;
    CHECK(items.remove(ItemKind::PrimitiveWrap,MaterialKind::Fiber,1));
    items.add({ItemKind::PrimitiveWrap,MaterialKind::Fiber,1,
        maker.wornGarment.quality,0.0});
    CHECK(encodeSimulationSnapshot(broken,bytes,&error));
    CHECK(decodeSimulationSnapshot(bytes,state,&error));
    CHECK(restored.restoreSnapshot(state,&error));
    CHECK(encodeSimulationSnapshot(restored.captureSnapshot(),readBytes,&error) &&readBytes==bytes);
    const auto brokenMaker=restored.observeResidentCivilization(1);
    const auto wrapTechnology=std::find_if(brokenMaker.technologies.begin(),
        brokenMaker.technologies.end(),[](const auto& t){
            return t.technology==TechnologyId::PrimitiveWrap;
        });
    CHECK(!brokenMaker.hasWornGarment);
    CHECK(wrapTechnology!=brokenMaker.technologies.end()
        &&wrapTechnology->discovered&&wrapTechnology->reproducible&&!wrapTechnology->operational);
    auto& resident=restored.world().characters[0];
    CHECK(resident.civilization.inventory.count(ItemKind::PrimitiveWrap,MaterialKind::Fiber)==1);
    CHECK(!capabilityAvailable(restored.world(),resident,CapabilityId::WearProtection));
    CHECK(brokenMaker.capabilities.size()==13);
    CHECK(brokenMaker.availableCapabilityCount==0);
    const auto brokenCapability=std::find_if(brokenMaker.capabilities.begin(),brokenMaker.capabilities.end(),
        [](const auto& status){return status.capability==CapabilityId::WearProtection;});
    CHECK(brokenCapability!=brokenMaker.capabilities.end() &&!brokenCapability->available);

    // Owned ingredients still make the known technology operational; they
    // do not mean the resident already wears a working protective garment.
    resident.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Fiber,2,.8,1});
    resident.civilization.inventory.add({ItemKind::Cordage,MaterialKind::Fiber,1,.8,1});
    CHECK(technologyOperational(restored.world(),resident,TechnologyId::PrimitiveWrap));
    CHECK(!capabilityAvailable(restored.world(),resident,CapabilityId::WearProtection));
    CHECK(!restored.observeResidentCivilization(1).hasWornGarment);
    return 0;
}

int main()
{
    CHECK(verifyPaidWrapDiscoveryObservation()==0);
    constexpr int TechnologySlots=18;
    std::array<bool,TechnologySlots> registered{};
    for(const auto& definition:TechnologyRegistry){
        const int raw=static_cast<int>(definition.id);
        CHECK(raw>0 && raw<TechnologySlots);
        CHECK(!registered[raw]);
        registered[raw]=true;
        CHECK(definition.legacyTechnique!=TechniqueId::None);
        CHECK(definition.primaryCapability!=CapabilityId::None);
        CHECK(technologyIdForTechnique(definition.legacyTechnique)==definition.id);
        CHECK(techniqueForTechnology(definition.id)==definition.legacyTechnique);
    }
    for(int raw=1;raw<TechnologySlots;++raw) CHECK(registered[raw]);

    bool reach[TechnologySlots][TechnologySlots]{};
    for(const auto& edge:TechnologyPrerequisiteRegistry){
        const int technology=static_cast<int>(edge.technology);
        const int prerequisite=static_cast<int>(edge.prerequisite);
        CHECK(technology>0 && technology<TechnologySlots);
        CHECK(prerequisite>0 && prerequisite<TechnologySlots);
        CHECK(technology!=prerequisite);
        CHECK(edge.minimumKnowledge>=KnowledgeLevel::Observed);
        reach[technology][prerequisite]=true;
    }
    for(int k=1;k<TechnologySlots;++k){
        for(int i=1;i<TechnologySlots;++i){
            for(int j=1;j<TechnologySlots;++j){
                reach[i][j]=reach[i][j] || (reach[i][k] && reach[k][j]);
            }
        }
    }
    for(int raw=1;raw<TechnologySlots;++raw) CHECK(!reach[raw][raw]);

    CHECK(technologyHasPrerequisite(
        TechnologyId::CopperSmelting,TechnologyId::FireMaking));
    CHECK(technologyHasPrerequisite(
        TechnologyId::CopperSmelting,TechnologyId::StoneHammer));
    CHECK(technologyHasPrerequisite(
        TechnologyId::CopperSmelting,TechnologyId::SimpleContainer));
    CHECK(technologyHasPrerequisite(
        TechnologyId::TinSmelting,TechnologyId::CopperSmelting));
    CHECK(technologyHasPrerequisite(
        TechnologyId::BronzeAlloying,TechnologyId::TinSmelting));
    CHECK(technologyHasPrerequisite(
        TechnologyId::BronzeAxe,TechnologyId::BronzeAlloying));
    CHECK(technologyHasPrerequisite(
        TechnologyId::BronzePick,TechnologyId::StoneHammer));

    constexpr std::array<TechnologyId,11> gated={{
        TechnologyId::ChippedStoneTool,
        TechnologyId::DugSanitationPit,
        TechnologyId::DiggingStick,
        TechnologyId::StoneHammer,
        TechnologyId::CopperSmelting,
        TechnologyId::Cultivation,
        TechnologyId::TinSmelting,
        TechnologyId::BronzeAlloying,
        TechnologyId::BronzeAxe,
        TechnologyId::BronzePick,
        TechnologyId::PrimitiveWrap
    }};

    for(const TechnologyId technology:gated){
        KnowledgeState complete=knowledgeWithGraphPrerequisites(technology);
        CHECK(technologyKnowledgePrerequisitesSatisfied(complete,technology));

        ExperimentContext context;
        context.kind=experimentForTechnology(technology);
        context.smeltingOpportunityAvailable=true;
        context.cultivationOpportunityAvailable=true;
        context.sanitationProblemRecognized=true;
        context.sanitationSiteAvailable=true;
        context.sanitationPitCandidateAvailable=true;
        context.storageProblemRecognized=true;
        CHECK(experimentPrerequisitesMet(context,complete));

        TechnologyId omitted=TechnologyId::None;
        for(const auto& edge:TechnologyPrerequisiteRegistry){
            if(edge.technology==technology){
                omitted=edge.prerequisite;
                break;
            }
        }
        CHECK(omitted!=TechnologyId::None);
        KnowledgeState incomplete=
            knowledgeWithGraphPrerequisites(technology,omitted);
        CHECK(!technologyKnowledgePrerequisitesSatisfied(
            incomplete,technology));
        CHECK(!experimentPrerequisitesMet(context,incomplete));
    }

    Character learner;
    learner.id=1;
    learner.civilization.character=1;
    learner.civilization.knowledge=
        knowledgeWithGraphPrerequisites(TechnologyId::BronzeAxe);
    CHECK(techniquePrerequisiteContextSatisfied(
        learner,TechniqueId::BronzeAxe));
    learner.civilization.knowledge=knowledgeWithGraphPrerequisites(
        TechnologyId::BronzeAxe,TechnologyId::FiberCordage);
    CHECK(!techniquePrerequisiteContextSatisfied(
        learner,TechniqueId::BronzeAxe));

    CHECK(technologyTransformationEffectCount(
        TechnologyId::PrimitiveStorage)==1);
    CHECK(technologyTransformationEffectCount(
        TechnologyId::Cultivation)==1);
    CHECK(technologyTransformationEffectCount(
        TechnologyId::BronzeAxe)==1);
    CHECK(technologyTransformationEffectWeight(
        TechnologyId::BronzeAxe,
        CivilizationTransformationId::AdvancedTooling)==0.50);
    const double metallurgyWeight=
        technologyTransformationEffectWeight(
            TechnologyId::CopperSmelting,
            CivilizationTransformationId::MetallurgicalProduction)
        +technologyTransformationEffectWeight(
            TechnologyId::TinSmelting,
            CivilizationTransformationId::MetallurgicalProduction)
        +technologyTransformationEffectWeight(
            TechnologyId::BronzeAlloying,
            CivilizationTransformationId::MetallurgicalProduction);
    CHECK(metallurgyWeight>0.999 && metallurgyWeight<1.001);

    World world(777777);
    world.characters.clear();
    Character bronzeLearner;
    bronzeLearner.id=7;
    bronzeLearner.alive=true;
    bronzeLearner.civilization.character=7;
    bronzeLearner.civilization.knowledge=
        knowledgeWithGraphPrerequisites(TechnologyId::BronzeAxe);
    bronzeLearner.civilization.knowledge.learn(
        TechniqueId::BronzeAxe,KnowledgeLevel::Observed,0.60);
    world.characters.push_back(bronzeLearner);

    const CivilizationTechnologyStatus status=
        observeTechnologyStatus(
            world,world.characters[0],TechnologyId::BronzeAxe);
    CHECK(status.discovered);
    CHECK(status.prerequisiteCount==3);
    CHECK(status.satisfiedPrerequisiteCount==3);
    CHECK(status.prerequisitesSatisfied);
    CHECK(status.transformationEffectCount==1);

    std::cout << "civilization technology prerequisite/effect graph passed\n";
    return 0;
}
