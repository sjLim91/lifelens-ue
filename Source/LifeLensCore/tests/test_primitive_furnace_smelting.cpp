#include <cassert>
#include <cmath>
#include <limits>
#include <string>
#include <vector>

#include "lifelens/CivilizationDecision.h"
#include "lifelens/PrimitiveFireProgression.h"
#include "lifelens/PrimitiveSmeltingProgression.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

namespace {

void learnPrerequisites(Character& character)
{
    character.civilization.knowledge.learn(TechniqueId::SharpFlake,KnowledgeLevel::Reproducible,0.90);
    character.civilization.knowledge.learn(TechniqueId::ChippedStoneTool,KnowledgeLevel::Reproducible,0.90);
    character.civilization.knowledge.learn(TechniqueId::FireMaking,KnowledgeLevel::Reproducible,0.90);
    character.civilization.knowledge.learn(TechniqueId::FiberCordage,KnowledgeLevel::Reproducible,0.90);
    character.civilization.knowledge.learn(TechniqueId::SimpleContainer,KnowledgeLevel::Reproducible,0.90);
    character.civilization.knowledge.learn(TechniqueId::DiggingStick,KnowledgeLevel::Reproducible,0.90);
    character.civilization.knowledge.learn(TechniqueId::StoneHammer,KnowledgeLevel::Reproducible,0.90);
    character.civilization.knowledge.learn(TechniqueId::DesignatedSanitationArea,KnowledgeLevel::Reproducible,0.90);
    character.civilization.knowledge.learn(TechniqueId::DugSanitationPit,KnowledgeLevel::Reproducible,0.90);
    character.civilization.knowledge.learn(TechniqueId::PrimitiveStorage,KnowledgeLevel::Reproducible,0.90);
}

ConstructedFacility* buildOperationalFirePit(
    World& world,
    Character& builder,
    GridPos activityAnchor)
{
    builder.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Stone,5,0.5,1.0});
    builder.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Wood,2,0.5,1.0});
    const PrimitiveFirePitSiteOpportunity site=
        choosePrimitiveFirePitSite(world,builder.id,activityAnchor);
    assert(site.available);
    ConstructedFacility* fire=establishPrimitiveFirePitProject(world,builder,site.pos);
    assert(fire!=nullptr);
    assert(deliverFacilityMaterial(*fire,builder.civilization.inventory,MaterialKind::Stone,5)==5);
    assert(deliverFacilityMaterial(*fire,builder.civilization.inventory,MaterialKind::Wood,2)==2);
    PrimitiveFirePitWorkResult work;
    while(!work.completed){
        work=workOnPrimitiveFirePit(world,builder,3.0);
        assert(work.worked);
    }
    return primitiveFirePitProject(world);
}

void checkFurnaceProtectsLegacyResourceFootprints()
{
    World world(77,0,4);
    world.resourceNodes.clear();
    world.facilities.clear();
    world.materializeNaturalChunk({27,32});
    constexpr ResourceNodeId patchId=7175177136387194008ULL;
    const GridPos patchPos{866,1049};
    const auto patch=std::find_if(world.resourceNodes.begin(),world.resourceNodes.end(),
        [](const ResourceNode& resource){return resource.id==patchId;});
    assert(patch!=world.resourceNodes.end() && patch->quantity==90);
    const ResourceNode modern=*patch;
    world.resourceNodes={modern};
    auto& node=world.resourceNodes.front();
    Character worker{};
    worker.id=7;
    worker.civilization.character=7;
    learnPrerequisites(worker);
    assert(!choosePrimitiveFurnaceSite(world,worker.id,patchPos).available);
    assert(establishPrimitiveFurnaceProject(world,worker,patchPos)==nullptr);
    const auto* fire=buildOperationalFirePit(world,worker,{894,1049});
    assert(fire!=nullptr && hasOperationalFirePitForSmeltingNear(world,patchPos));
    assert(!facilityFootprintsConflict(FacilityKind::Furnace,patchPos,fire->kind,fire->pos));
    // Select an anchor whose deterministic first candidate is the patch.
    node.quantity=0;
    GridPos anchor{};
    bool foundAnchor=false;
    for(int dx=-16;dx<=16 && !foundAnchor;++dx){
        for(int dy=-16;dy<=16 && !foundAnchor;++dy){
            anchor={patchPos.x+dx,patchPos.y+dy};
            const auto emptySite=choosePrimitiveFurnaceSite(world,worker.id,anchor);
            foundAnchor=emptySite.available && emptySite.pos.x==patchPos.x
                && emptySite.pos.y==patchPos.y;
        }
    }
    assert(foundAnchor);
    node=modern;
    const auto modernSite=choosePrimitiveFurnaceSite(world,worker.id,anchor);
    assert(modernSite.available && (modernSite.pos.x!=patchPos.x || modernSite.pos.y!=patchPos.y));
    assert(establishPrimitiveFurnaceProject(world,worker,patchPos)==nullptr);
    node.pos={}; // The position omitted in v1 resource records.
    const auto legacySite=choosePrimitiveFurnaceSite(world,worker.id,anchor);
    assert(legacySite.available && legacySite.pos.x==modernSite.pos.x
           && legacySite.pos.y==modernSite.pos.y);
    assert(establishPrimitiveFurnaceProject(world,worker,patchPos)==nullptr);
    assert(world.facilities.size()==1 && node.quantity==90 && node.pos.x==0 && node.pos.y==0);
    node.pos={866+32,1049};
    assert(!primitiveFurnaceSiteBlocked(world,patchPos));
    assert(primitiveFurnaceSiteBlocked(world,node.pos));
    node.id=999999;
    node.pos={}; // Unmatched real origin still protects its footprint.
    assert(primitiveFurnaceSiteBlocked(world,{}));
    node=modern;
    node.pos={};
    node.quantity=0;
    assert(establishPrimitiveFurnaceProject(world,worker,patchPos)!=nullptr);
    assert(establishPrimitiveFurnaceProject(world,worker,patchPos)==nullptr);
    assert(node.quantity==0 && world.facilities.size()==2);
}

// Branch from the paid copper output; the original test and its save stay unchanged.
void checkCollectionAfterReplacement(World world,FacilityId id,GridPos pos)
{
    Character& collector=world.characters.front();
    Character& other=world.characters.at(1);
    const auto issued=bestPrimitiveFurnaceDecision(world,collector,pos);
    assert(issued.facilityAction==FacilityBuildAction::CollectMetal
        && issued.technique==TechniqueId::CopperSmelting
        && issued.material==MaterialKind::CopperMetal && issued.quantity==2);
    const int collectorTin=collector.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::TinMetal);
    const double skill=collector.civilization.craftingSkill;
    assert(collectPrimitiveFurnaceCopper(world,other,id,2)==2);
    learnPrerequisites(other);
    other.civilization.knowledge.learn(TechniqueId::TinSmelting,KnowledgeLevel::Reproducible,0.90);
    other.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::TinOre,1,0.5,1.0});
    other.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Charcoal,1,0.5,1.0});
    assert(loadPrimitiveFurnaceTinCharge(world,other,id,1)==1);
    assert(ignitePrimitiveFurnace(world,other,id));
    for(int i=0;i<PrimitiveFurnaceSmeltMinutesPerCopperUnit;++i){
        ++world.minute;
        advancePrimitiveFurnaceOneMinute(world);
    }
    auto* furnace=findCivilizationFacility(world,id);
    assert(furnace && furnace->metalUnits==1);
    const auto stale=executeCivilizationDecisionAtPosition(world,collector,issued,pos);
    assert(!stale.executed && !stale.success && furnace->metalUnits==1);
    assert(collector.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::TinMetal)==collectorTin);
    assert(collector.civilization.craftingSkill==skill);
    const auto retry=bestPrimitiveFurnaceDecision(world,other,pos);
    assert(retry.facilityAction==FacilityBuildAction::CollectMetal && retry.technique==TechniqueId::TinSmelting);
    const auto paid=executeCivilizationDecisionAtPosition(world,other,retry,pos);
    assert(paid.executed && paid.success && paid.event.technique==TechniqueId::TinSmelting
        && paid.event.material==MaterialKind::TinMetal && paid.event.quantity==1 && furnace->metalUnits==0);
}

int rawMaterialCount(const Character& character,MaterialKind material)
{
    return character.civilization.inventory.count(
        ItemKind::RawMaterial,material);
}

struct ChargeConservationCase {
    TechniqueId technique=TechniqueId::None;
    MaterialKind charge=MaterialKind::Unknown;
    MaterialKind primaryInput=MaterialKind::Unknown;
    int primaryPerUnit=0;
    MaterialKind secondaryInput=MaterialKind::Unknown;
    int secondaryPerUnit=0;
    MaterialKind output=MaterialKind::Unknown;
    int outputPerCharge=1;
};

// A charge may only consume the inputs whose fuel share fits in the persisted
// fuel counter. Every case checks returned loaded units, the exact inventory
// debit, facility counters, validation and a full save/restore round-trip.
void checkChargeConservationCase(
    Simulation& sim,
    CharacterId workerId,
    FacilityId furnaceId,
    const ChargeConservationCase& spec,
    int startingFuel,
    int requested,
    int expectedLoaded)
{
    Character* worker=nullptr;
    for(auto& character:sim.world().characters){
        if(character.id==workerId){ worker=&character; break; }
    }
    assert(worker!=nullptr);
    const int needPrimary=spec.primaryPerUnit*requested;
    const int needSecondary=spec.secondaryPerUnit*requested;
    worker->civilization.inventory.add(
        {ItemKind::RawMaterial,spec.primaryInput,needPrimary,0.50,1.0});
    worker->civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Charcoal,requested,0.55,1.0});
    if(needSecondary>0){
        worker->civilization.inventory.add(
            {ItemKind::RawMaterial,spec.secondaryInput,needSecondary,0.60,1.0});
    }

    ConstructedFacility* furnace=nullptr;
    for(auto& facility:sim.world().facilities){
        if(facility.id==furnaceId){ furnace=&facility; break; }
    }
    assert(furnace!=nullptr && furnace->kind==FacilityKind::Furnace
           && furnace->state==FacilityState::Operational && furnace->active);
    furnace->lit=false;
    furnace->heatLevel=0.0;
    furnace->burnMinutesRemaining=0;
    furnace->fuelUnits=startingFuel;
    furnace->oreUnits=0;
    furnace->metalUnits=0;
    furnace->charcoalUnits=0;
    furnace->furnaceChargeMaterial=spec.charge;
    furnace->furnaceOutputMaterial=spec.output;
    furnace->furnaceOutputPerCharge=spec.outputPerCharge;

    const int beforePrimary=rawMaterialCount(*worker,spec.primaryInput);
    const int beforeCharcoal=rawMaterialCount(*worker,MaterialKind::Charcoal);
    const int beforeSecondary=needSecondary>0
        ? rawMaterialCount(*worker,spec.secondaryInput) : 0;

    const int loaded=loadPrimitiveFurnaceCharge(
        sim.world(),*worker,furnaceId,spec.technique,requested);
    assert(loaded==expectedLoaded);

    const int consumedPrimary=spec.primaryPerUnit*expectedLoaded;
    const int consumedSecondary=spec.secondaryPerUnit*expectedLoaded;
    assert(rawMaterialCount(*worker,spec.primaryInput)
           ==beforePrimary-consumedPrimary);
    assert(rawMaterialCount(*worker,MaterialKind::Charcoal)
           ==beforeCharcoal-expectedLoaded);
    if(needSecondary>0){
        assert(rawMaterialCount(*worker,spec.secondaryInput)
               ==beforeSecondary-consumedSecondary);
    }
    assert(furnace->oreUnits==expectedLoaded);
    assert(furnace->fuelUnits==startingFuel+expectedLoaded);
    assert(furnace->metalUnits==0);
    assert(validConstructedFacility(*furnace));

    std::vector<std::uint8_t> bytes;
    std::string error;
    assert(encodeSimulationSnapshot(sim.captureSnapshot(),bytes,&error));
    assert(error.empty());
    SimulationStateSnapshot decoded;
    assert(decodeSimulationSnapshot(bytes,decoded,&error));
    assert(error.empty());
    const ConstructedFacility* decodedFurnace=nullptr;
    for(const auto& facility:decoded.world.facilities){
        if(facility.id==furnaceId){ decodedFurnace=&facility; break; }
    }
    assert(decodedFurnace!=nullptr);
    assert(decodedFurnace->oreUnits==expectedLoaded);
    assert(decodedFurnace->fuelUnits==startingFuel+expectedLoaded);
    assert(decodedFurnace->metalUnits==0);
    assert(decodedFurnace->furnaceChargeMaterial==spec.charge);
    assert(decodedFurnace->furnaceOutputMaterial==spec.output);
    assert(decodedFurnace->furnaceOutputPerCharge==spec.outputPerCharge);
    assert(validConstructedFacility(*decodedFurnace));
    const Character* decodedWorker=nullptr;
    for(const auto& character:decoded.world.characters){
        if(character.id==workerId){ decodedWorker=&character; break; }
    }
    assert(decodedWorker!=nullptr);
    assert(rawMaterialCount(*decodedWorker,spec.primaryInput)
           ==beforePrimary-consumedPrimary);
    assert(rawMaterialCount(*decodedWorker,MaterialKind::Charcoal)
           ==beforeCharcoal-expectedLoaded);
    if(needSecondary>0){
        assert(rawMaterialCount(*decodedWorker,spec.secondaryInput)
               ==beforeSecondary-consumedSecondary);
    }
}

// K05 A-3: collecting furnace metal must never push the destination inventory
// past the representable signed int stock selection. Only what fits is
// collected; the rest stays in the furnace and a full destination is refused
// unchanged.
void checkMetalCollectionStockBoundary()
{
    const int ceiling=std::numeric_limits<int>::max();
    ConstructedFacility furnace;
    furnace.id=51;
    furnace.kind=FacilityKind::Furnace;
    furnace.state=FacilityState::Operational;
    furnace.active=true;
    furnace.lit=false;
    furnace.metalUnits=5;
    furnace.furnaceOutputMaterial=MaterialKind::CopperMetal;
    furnace.furnaceOutputPerCharge=1;

    // Full same-quality destination stack: refuse and keep the furnace intact.
    Inventory copperFull;
    copperFull.add({ItemKind::RawMaterial,MaterialKind::CopperMetal,ceiling,0.60,1.0});
    assert(collectFurnaceMetal(furnace,copperFull,5)==0);
    assert(furnace.metalUnits==5);
    assert(furnace.furnaceOutputMaterial==MaterialKind::CopperMetal);
    assert(copperFull.stacks().size()==1
           && copperFull.stacks().front().quantity==ceiling);

    // Two units of headroom: collect exactly two, merge without wrapping.
    Inventory copperNear;
    copperNear.add({ItemKind::RawMaterial,MaterialKind::CopperMetal,ceiling-2,0.60,1.0});
    assert(collectFurnaceMetal(furnace,copperNear,5)==2);
    assert(furnace.metalUnits==3);
    assert(furnace.furnaceOutputMaterial==MaterialKind::CopperMetal);
    assert(copperNear.stacks().front().quantity==ceiling);
    assert(copperNear.count(ItemKind::RawMaterial,MaterialKind::CopperMetal)==ceiling);

    // Bronze has its own collection quality (0.66); the same boundary applies.
    ConstructedFacility bronzeFurnace=furnace;
    bronzeFurnace.metalUnits=2;
    bronzeFurnace.furnaceChargeMaterial=MaterialKind::Bronze;
    bronzeFurnace.furnaceOutputMaterial=MaterialKind::Bronze;
    bronzeFurnace.furnaceOutputPerCharge=3;
    Inventory bronzeNear;
    bronzeNear.add({ItemKind::RawMaterial,MaterialKind::Bronze,ceiling-1,0.66,1.0});
    assert(collectFurnaceBronze(bronzeFurnace,bronzeNear,2)==1);
    assert(bronzeFurnace.metalUnits==1);
    assert(bronzeFurnace.furnaceOutputMaterial==MaterialKind::Bronze);
    assert(bronzeNear.stacks().front().quantity==ceiling);

    Inventory bronzeFull;
    bronzeFull.add({ItemKind::RawMaterial,MaterialKind::Bronze,ceiling,0.66,1.0});
    assert(collectFurnaceBronze(bronzeFurnace,bronzeFull,1)==0);
    assert(bronzeFurnace.metalUnits==1);
    assert(bronzeFull.stacks().front().quantity==ceiling);
}

} // namespace

int main()
{
    checkFurnaceProtectsLegacyResourceFootprints();
    checkMetalCollectionStockBoundary();
    const FacilityConstructionSpec furnaceSpec=facilityConstructionSpec(FacilityKind::Furnace);
    assert(furnaceSpec.requiredWork==12.0);
    assert(furnaceSpec.requirements.size()==2);
    assert(facilityKindConstructible(FacilityKind::Furnace));

    Simulation simulation(121221);
    simulation.setupNewGame();
    Character& builder=simulation.world().characters.front();
    learnPrerequisites(builder);
    GridPos activityAnchor{};
    assert(simulation.runtimePosition(builder.id,activityAnchor));

    // No free metal infrastructure: furnace planning requires a real operational fire pit.
    assert(!choosePrimitiveFurnaceSite(
        simulation.world(),builder.id,activityAnchor).available);
    ConstructedFacility* fire=
        buildOperationalFirePit(simulation.world(),builder,activityAnchor);
    assert(fire!=nullptr && fire->state==FacilityState::Operational && fire->active);

    const PrimitiveFurnaceSiteOpportunity site=
        choosePrimitiveFurnaceSite(
            simulation.world(),builder.id,activityAnchor);
    assert(site.available);
    assert(!facilityFootprintsConflict(
        FacilityKind::Furnace,site.pos,
        fire->kind,fire->pos));
    ConstructedFacility* furnace=establishPrimitiveFurnaceProject(simulation.world(),builder,site.pos);
    assert(furnace!=nullptr);
    const FacilityId furnaceId=furnace->id;
    assert(furnace->kind==FacilityKind::Furnace);
    assert(furnace->state==FacilityState::Planned);

    builder.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Stone,8,0.5,1.0});
    builder.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Clay,6,0.5,1.0});
    assert(deliverFacilityMaterial(*furnace,builder.civilization.inventory,MaterialKind::Stone,8)==8);
    assert(deliverFacilityMaterial(*furnace,builder.civilization.inventory,MaterialKind::Clay,6)==6);
    PrimitiveFurnaceWorkResult furnaceWork;
    while(!furnaceWork.completed){
        furnaceWork=workOnPrimitiveFurnace(simulation.world(),builder,3.0);
        assert(furnaceWork.worked);
    }
    furnace=primitiveFurnaceProject(simulation.world());
    assert(furnace!=nullptr && furnace->state==FacilityState::Operational && furnace->active);

    // Smelting knowledge can only be investigated when ore + charcoal are physically held
    // beside an operational furnace. Deterministic attempts may fail first.
    builder.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::CopperOre,64,0.5,1.0});
    builder.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Charcoal,64,0.55,1.0});
    assert(copperSmeltingOpportunityAvailable(simulation.world(),builder));

    bool discovered=false;
    for(int attempt=0;attempt<64 && !discovered;++attempt){
        ExperimentContext context;
        context.worldSeed=simulation.world().seed;
        context.actor=builder.id;
        context.attemptIndex=static_cast<std::uint64_t>(simulation.world().minute+attempt);
        context.kind=ExperimentKind::SmeltCopperOre;
        context.material=MaterialKind::CopperOre;
        context.learningSkill=0.95;
        context.curiosity=0.95;
        context.patience=0.90;
        context.smeltingOpportunityAvailable=true;
        const ExperimentResult result=attemptExperiment(
            context,builder.civilization.inventory,builder.civilization.knowledge);
        assert(result.attempted);
        discovered=result.success;
    }
    assert(discovered);
    assert(builder.civilization.knowledge.knowsAtLeast(
        TechniqueId::CopperSmelting,KnowledgeLevel::Reproducible));
    assert(builder.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::CopperMetal)>=1);

    // Repeated production must go through the authoritative furnace runtime.
    const int copperBefore=builder.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::CopperMetal);
    assert(loadPrimitiveFurnaceCopperCharge(simulation.world(),builder,furnaceId,2)==2);
    furnace=primitiveFurnaceProject(simulation.world());
    assert(furnace->oreUnits==2 && furnace->fuelUnits==2);
    assert(furnace->furnaceChargeMaterial==MaterialKind::CopperOre);
    assert(furnace->furnaceOutputMaterial==MaterialKind::CopperMetal);
    assert(furnace->furnaceOutputPerCharge==1);
    assert(ignitePrimitiveFurnace(simulation.world(),builder,furnaceId));
    assert(furnace->lit && furnace->heatLevel==1.0);

    for(int i=0;i<PrimitiveFurnaceSmeltMinutesPerCopperUnit;++i){
        ++simulation.world().minute;
        advancePrimitiveFireOneMinute(simulation.world());
    }
    furnace=primitiveFurnaceProject(simulation.world());
    assert(furnace->metalUnits==1);
    assert(furnace->oreUnits==1 && furnace->fuelUnits==1);
    assert(furnace->lit);

    for(int i=0;i<PrimitiveFurnaceSmeltMinutesPerCopperUnit;++i){
        ++simulation.world().minute;
        advancePrimitiveFireOneMinute(simulation.world());
    }
    furnace=primitiveFurnaceProject(simulation.world());
    assert(furnace->metalUnits==2);
    assert(furnace->oreUnits==0 && furnace->fuelUnits==0);
    assert(!furnace->lit);
    checkCollectionAfterReplacement(simulation.world(),furnaceId,furnace->pos);
    assert(collectPrimitiveFurnaceCopper(simulation.world(),builder,furnaceId,2)==2);
    assert(builder.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::CopperMetal)==copperBefore+2);

    // Mid-smelt v5 snapshot roundtrip preserves charge, heat and countdown exactly.
    assert(loadPrimitiveFurnaceCopperCharge(simulation.world(),builder,furnaceId,2)==2);
    assert(ignitePrimitiveFurnace(simulation.world(),builder,furnaceId));
    for(int i=0;i<12;++i){
        ++simulation.world().minute;
        advancePrimitiveFireOneMinute(simulation.world());
    }
    furnace=primitiveFurnaceProject(simulation.world());
    const int savedOre=furnace->oreUnits;
    const int savedFuel=furnace->fuelUnits;
    const int savedMetal=furnace->metalUnits;
    const int savedBurn=furnace->burnMinutesRemaining;
    const double savedHeat=furnace->heatLevel;
    assert(furnace->lit);

    std::vector<std::uint8_t> bytes;
    std::string error;
    assert(encodeSimulationSnapshot(simulation.captureSnapshot(),bytes,&error));
    assert(error.empty());
    SimulationStateSnapshot decoded;
    assert(decodeSimulationSnapshot(bytes,decoded,&error));
    assert(error.empty());

    const ConstructedFacility* decodedFurnace=nullptr;
    for(const auto& facility:decoded.world.facilities){
        if(facility.id==furnaceId){ decodedFurnace=&facility; break; }
    }
    assert(decodedFurnace!=nullptr);
    assert(decodedFurnace->kind==FacilityKind::Furnace);
    assert(decodedFurnace->oreUnits==savedOre);
    assert(decodedFurnace->fuelUnits==savedFuel);
    assert(decodedFurnace->metalUnits==savedMetal);
    assert(decodedFurnace->burnMinutesRemaining==savedBurn);
    assert(decodedFurnace->heatLevel==savedHeat);
    assert(decodedFurnace->lit);
    assert(decodedFurnace->furnaceChargeMaterial==MaterialKind::CopperOre);
    assert(decodedFurnace->furnaceOutputMaterial==MaterialKind::CopperMetal);
    assert(decodedFurnace->furnaceOutputPerCharge==1);
    assert(validConstructedFacility(*decodedFurnace));

    Simulation restored(
        decoded.world.seed,decoded.world.populationSeed,
        decoded.world.generationVersion,decoded.ruleset);
    assert(restored.restoreSnapshot(decoded,&error));
    assert(error.empty());
    restored.runMinutes(1);
    simulation.runMinutes(1);
    const ConstructedFacility* sourceAfter=primitiveFurnaceProject(simulation.world());
    const ConstructedFacility* restoredAfter=primitiveFurnaceProject(restored.world());
    assert(sourceAfter!=nullptr && restoredAfter!=nullptr);
    assert(sourceAfter->oreUnits==restoredAfter->oreUnits);
    assert(sourceAfter->fuelUnits==restoredAfter->fuelUnits);
    assert(sourceAfter->metalUnits==restoredAfter->metalUnits);
    assert(sourceAfter->burnMinutesRemaining==restoredAfter->burnMinutesRemaining);
    assert(std::abs(sourceAfter->heatLevel-restoredAfter->heatLevel)<1e-12);
    assert(sourceAfter->furnaceChargeMaterial==restoredAfter->furnaceChargeMaterial);
    assert(sourceAfter->furnaceOutputMaterial==restoredAfter->furnaceOutputMaterial);
    assert(sourceAfter->furnaceOutputPerCharge==restoredAfter->furnaceOutputPerCharge);

    // C1-F: the same physical furnace can switch to Tin once the prior Copper
    // process is fully collected, then alloy real Copper+Tin into Bronze.
    ConstructedFacility* metalFurnace=primitiveFurnaceProject(restored.world());
    assert(metalFurnace!=nullptr);
    while(metalFurnace->lit){
        ++restored.world().minute;
        advancePrimitiveFurnaceOneMinute(restored.world());
    }
    Character& metalworker=restored.world().characters.front();
    if(metalFurnace->metalUnits>0){
        assert(collectPrimitiveFurnaceMetal(
            restored.world(),metalworker,furnaceId,metalFurnace->metalUnits)>0);
    }

    metalworker.civilization.knowledge.learn(
        TechniqueId::TinSmelting,KnowledgeLevel::Reproducible,0.90);
    metalworker.civilization.knowledge.learn(
        TechniqueId::BronzeAlloying,KnowledgeLevel::Reproducible,0.90);
    metalworker.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::TinOre,2,0.5,1.0});
    metalworker.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Charcoal,4,0.55,1.0});

    assert(loadPrimitiveFurnaceTinCharge(
        restored.world(),metalworker,furnaceId,2)==2);
    metalFurnace=primitiveFurnaceProject(restored.world());
    assert(metalFurnace->furnaceChargeMaterial==MaterialKind::TinOre);
    assert(metalFurnace->furnaceOutputMaterial==MaterialKind::TinMetal);
    assert(ignitePrimitiveFurnace(restored.world(),metalworker,furnaceId));
    for(int batch=0;batch<2;++batch){
        for(int i=0;i<PrimitiveFurnaceSmeltMinutesPerCopperUnit;++i){
            ++restored.world().minute;
            advancePrimitiveFurnaceOneMinute(restored.world());
        }
    }
    metalFurnace=primitiveFurnaceProject(restored.world());
    assert(metalFurnace->metalUnits==2);
    assert(collectPrimitiveFurnaceTin(
        restored.world(),metalworker,furnaceId,2)==2);
    assert(metalworker.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::TinMetal)==2);

    if(metalworker.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::CopperMetal)<4){
        metalworker.civilization.inventory.add(
            {ItemKind::RawMaterial,MaterialKind::CopperMetal,4,0.60,1.0});
    }
    assert(loadPrimitiveFurnaceBronzeAlloyCharge(
        restored.world(),metalworker,furnaceId,1)==1);
    metalFurnace=primitiveFurnaceProject(restored.world());
    assert(metalFurnace->furnaceChargeMaterial==MaterialKind::Bronze);
    assert(metalFurnace->furnaceOutputMaterial==MaterialKind::Bronze);
    assert(metalFurnace->furnaceOutputPerCharge==3);
    assert(ignitePrimitiveFurnace(restored.world(),metalworker,furnaceId));
    for(int i=0;i<PrimitiveFurnaceSmeltMinutesPerCopperUnit;++i){
        ++restored.world().minute;
        advancePrimitiveFurnaceOneMinute(restored.world());
    }
    metalFurnace=primitiveFurnaceProject(restored.world());
    assert(metalFurnace->metalUnits==3);
    assert(collectPrimitiveFurnaceBronze(
        restored.world(),metalworker,furnaceId,3)==3);
    assert(metalworker.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Bronze)==3);
    assert(metalFurnace->furnaceChargeMaterial==MaterialKind::Unknown);
    assert(metalFurnace->furnaceOutputMaterial==MaterialKind::Unknown);

    // 2027-01-02 S19: the durable metal output counter is persisted and
    // admitted as any non-negative int. A charged furnace at INT_MAX and one
    // more real smelt must saturate rather than wrap into a negative count that
    // the loader then rejects as an invalid civilization snapshot extension.
    const int ceiling=std::numeric_limits<int>::max();
    metalworker.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::CopperOre,4,0.5,1.0});
    metalworker.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Charcoal,4,0.55,1.0});
    assert(loadPrimitiveFurnaceCopperCharge(
        restored.world(),metalworker,furnaceId,1)==1);
    assert(ignitePrimitiveFurnace(restored.world(),metalworker,furnaceId));
    metalFurnace=primitiveFurnaceProject(restored.world());
    assert(metalFurnace!=nullptr && metalFurnace->oreUnits==1
           && metalFurnace->fuelUnits==1);
    metalFurnace->metalUnits=ceiling;
    assert(validConstructedFacility(*metalFurnace));

    bytes.clear();
    error.clear();
    assert(encodeSimulationSnapshot(restored.captureSnapshot(),bytes,&error));
    assert(error.empty());
    assert(decodeSimulationSnapshot(bytes,decoded,&error));
    assert(error.empty());
    const auto decodedMetal=[](const World& world,FacilityId id){
        for(const auto& facility:world.facilities){
            if(facility.id==id) return facility.metalUnits;
        }
        return -1;
    };
    assert(decodedMetal(decoded.world,furnaceId)==ceiling);

    for(int i=0;i<PrimitiveFurnaceSmeltMinutesPerCopperUnit;++i){
        ++restored.world().minute;
        advancePrimitiveFurnaceOneMinute(restored.world());
    }
    metalFurnace=primitiveFurnaceProject(restored.world());
    assert(metalFurnace->metalUnits==ceiling);
    assert(metalFurnace->oreUnits==0 && metalFurnace->fuelUnits==0);
    assert(validConstructedFacility(*metalFurnace));
    bytes.clear();
    error.clear();
    assert(encodeSimulationSnapshot(restored.captureSnapshot(),bytes,&error));
    assert(error.empty());
    assert(decodeSimulationSnapshot(bytes,decoded,&error));
    assert(error.empty());
    assert(decodedMetal(decoded.world,furnaceId)==ceiling);

    // 2027-01-02 K05/S09 material conservation: a persisted furnace may hold
    // up to INT_MAX fuel units. A charge must consume only the ore and
    // charcoal whose fuel share fits in the remaining representable fuel
    // capacity. At INT_MAX the charge is refused before any inventory debit;
    // at INT_MAX-1 a two-unit request loads exactly one unit. Copper, tin and
    // bronze are each checked for normal, INT_MAX-1 and INT_MAX boundaries
    // with request 2, including inventory, facility counters and a save and
    // restore round-trip.
    metalFurnace->metalUnits=0;
    metalFurnace=primitiveFurnaceProject(restored.world());
    assert(metalFurnace!=nullptr);
    const ChargeConservationCase copperCase{
        TechniqueId::CopperSmelting,
        MaterialKind::CopperOre,MaterialKind::CopperOre,1,
        MaterialKind::Unknown,0,
        MaterialKind::CopperMetal,1};
    const ChargeConservationCase tinCase{
        TechniqueId::TinSmelting,
        MaterialKind::TinOre,MaterialKind::TinOre,1,
        MaterialKind::Unknown,0,
        MaterialKind::TinMetal,1};
    const ChargeConservationCase bronzeCase{
        TechniqueId::BronzeAlloying,
        MaterialKind::Bronze,MaterialKind::CopperMetal,2,
        MaterialKind::TinMetal,1,
        MaterialKind::Bronze,3};
    for(const auto& chargeCase:{copperCase,tinCase,bronzeCase}){
        // Normal charge: request 2 loads both units and both charcoal.
        checkChargeConservationCase(
            restored,metalworker.id,furnaceId,chargeCase,0,2,2);
        // Just below the persisted ceiling: only one fuel unit fits.
        checkChargeConservationCase(
            restored,metalworker.id,furnaceId,chargeCase,ceiling-1,2,1);
        // At the persisted ceiling: refuse cleanly, debit nothing.
        checkChargeConservationCase(
            restored,metalworker.id,furnaceId,chargeCase,ceiling,2,0);
    }

    return 0;
}
