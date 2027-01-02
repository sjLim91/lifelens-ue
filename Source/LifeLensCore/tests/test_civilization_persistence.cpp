#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <iostream>
#include <limits>
#include <string>
#include <vector>

#include "lifelens/CivilizationSnapshotCodec.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

#define CHECK(expr) do { \
    if(!(expr)) { \
        std::cerr << "CHECK failed: " #expr << " at line " << __LINE__ << '\n'; \
        return 1; \
    } \
} while(false)

static ResourceNode* findResource(World& world,MaterialKind material)
{
    for(auto& node:world.resourceNodes) if(node.material==material) return &node;
    return nullptr;
}

static const TechniqueKnowledge* findKnowledge(const KnowledgeState& state,TechniqueId technique)
{
    for(const auto& record:state.all()) if(record.technique==technique) return &record;
    return nullptr;
}

static bool sameInventory(const Inventory& a,const Inventory& b)
{
    if(a.stacks().size()!=b.stacks().size()) return false;
    for(std::size_t i=0;i<a.stacks().size();++i){
        const auto& x=a.stacks()[i]; const auto& y=b.stacks()[i];
        if(x.kind!=y.kind || x.material!=y.material || x.quantity!=y.quantity ||
           x.quality!=y.quality || x.durability!=y.durability) return false;
    }
    return true;
}

static bool sameCivilization(const IndividualCivilizationState& a,const IndividualCivilizationState& b)
{
    if(a.character!=b.character || a.gatheringSkill!=b.gatheringSkill ||
       a.craftingSkill!=b.craftingSkill || a.learningSkill!=b.learningSkill ||
       !sameInventory(a.inventory,b.inventory) || a.knowledge.all().size()!=b.knowledge.all().size()) return false;
    for(std::size_t i=0;i<a.knowledge.all().size();++i){
        const auto& x=a.knowledge.all()[i]; const auto& y=b.knowledge.all()[i];
        if(x.technique!=y.technique || x.level!=y.level || x.confidence!=y.confidence ||
           x.successfulUses!=y.successfulUses) return false;
    }
    return true;
}

static std::vector<std::uint8_t> serializedStackRecord(
    ItemKind kind,MaterialKind material,int quantity,double quality,double durability)
{
    std::vector<std::uint8_t> bytes;
    const auto appendU32=[&](std::uint32_t value){
        for(int i=0;i<4;++i) bytes.push_back(std::uint8_t(value>>(8*i)));
    };
    const auto appendReal=[&](double value){
        std::uint64_t bits=0;
        std::memcpy(&bits,&value,sizeof(bits));
        for(int i=0;i<8;++i) bytes.push_back(std::uint8_t(bits>>(8*i)));
    };
    appendU32(static_cast<std::uint32_t>(kind));
    appendU32(static_cast<std::uint32_t>(material));
    appendU32(static_cast<std::uint32_t>(quantity));
    appendReal(quality);
    appendReal(durability);
    return bytes;
}

static bool sameCivilizationWorld(const World& a,const World& b)
{
    if(a.characters.size()!=b.characters.size() || a.resourceNodes.size()!=b.resourceNodes.size() ||
       a.storageSites.size()!=b.storageSites.size()) return false;
    for(std::size_t i=0;i<a.characters.size();++i){
        if(a.characters[i].id!=b.characters[i].id ||
           !sameCivilization(a.characters[i].civilization,b.characters[i].civilization)) return false;
    }
    for(std::size_t i=0;i<a.resourceNodes.size();++i){
        const auto& x=a.resourceNodes[i]; const auto& y=b.resourceNodes[i];
        if(x.id!=y.id || x.material!=y.material || x.quantity!=y.quantity ||
           x.maxQuantity!=y.maxQuantity || x.renewable!=y.renewable ||
           x.regenerationPerDay!=y.regenerationPerDay) return false;
    }
    for(std::size_t i=0;i<a.storageSites.size();++i){
        if(a.storageSites[i].id!=b.storageSites[i].id ||
           !sameInventory(a.storageSites[i].inventory,b.storageSites[i].inventory)) return false;
    }
    return true;
}

int main()
{
    Simulation source(909090);
    source.setupNewGame();
    CHECK(source.world().characters.size()==4);
    CHECK(!source.world().resourceNodes.empty());
    CHECK(source.world().generatedNaturalChunks.size()==2);
    CHECK(source.world().storageSites.empty());

    Character& discoverer=source.world().characters[0];
    CHECK(discoverer.civilization.character==discoverer.id);
    CHECK(discoverer.civilization.knowledge.all().empty());

    ResourceNode* flint=findResource(source.world(),MaterialKind::Flint);
    CHECK(flint!=nullptr && flint->material==MaterialKind::Flint);
    const int flintBefore=flint->quantity;
    const CivilizationEvent gathered=gatherResource(discoverer.civilization,*flint,4);
    CHECK(gathered.quantity>0);
    CHECK(flint->quantity==flintBefore-gathered.quantity);
    CHECK(discoverer.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Flint)==gathered.quantity);

    discoverer.civilization.knowledge.learn(TechniqueId::SharpFlake,KnowledgeLevel::Reproducible,0.81);
    discoverer.civilization.knowledge.recordSuccessfulUse(TechniqueId::SharpFlake);
    discoverer.civilization.knowledge.recordSuccessfulUse(TechniqueId::SharpFlake);
    const TechniqueKnowledge* beforeKnowledge=findKnowledge(discoverer.civilization.knowledge,TechniqueId::SharpFlake);
    CHECK(beforeKnowledge!=nullptr && beforeKnowledge->successfulUses==2);

    StorageSite persistedStorage;
    persistedStorage.id=7001;
    source.world().storageSites.push_back(persistedStorage);
    source.world().storageSites[0].inventory.add({ItemKind::RawMaterial,MaterialKind::Wood,7,0.52,0.91});
    source.world().storageSites[0].inventory.add({ItemKind::Cordage,MaterialKind::Fiber,2,0.77,0.88});

    const SimulationStateSnapshot snapshot=source.captureSnapshot();
    CHECK(sameCivilizationWorld(source.world(),snapshot.world));

    std::string error;
    Simulation restored(1);
    CHECK(restored.restoreSnapshot(snapshot,&error));
    CHECK(error.empty());
    CHECK(sameCivilizationWorld(source.world(),restored.world()));

    std::vector<std::uint8_t> bytes;
    CHECK(encodeSimulationSnapshot(snapshot,bytes,&error));
    CHECK(error.empty());
    CHECK(bytes.size()>32);
    CHECK(bytes[8]==static_cast<std::uint8_t>(SimulationSnapshotBinaryFormatVersion)
        && bytes[9]==0 && bytes[10]==0 && bytes[11]==0);

    SimulationStateSnapshot decoded;
    CHECK(decodeSimulationSnapshot(bytes,decoded,&error));
    CHECK(error.empty());
    CHECK(sameCivilizationWorld(snapshot.world,decoded.world));

    std::vector<std::uint8_t> reencoded;
    CHECK(encodeSimulationSnapshot(decoded,reencoded,&error));
    CHECK(bytes==reencoded);

    SimulationStateSnapshot bad=snapshot;
    bad.world.characters[0].civilization.character=999999;
    Simulation untouched(123);
    untouched.setupNewGame();
    const auto untouchedBefore=untouched.captureSnapshot();
    CHECK(!untouched.restoreSnapshot(bad,&error));
    CHECK(!error.empty());
    CHECK(untouched.world().seed==untouchedBefore.world.seed);

    bad=snapshot;
    bad.world.resourceNodes.push_back(bad.world.resourceNodes[0]);
    CHECK(!untouched.restoreSnapshot(bad,&error));

    Simulation continuation(1);
    CHECK(continuation.restoreSnapshot(decoded,&error));
    source.runMinutes(2500);
    continuation.runMinutes(2500);
    std::vector<std::uint8_t> futureA,futureB;
    CHECK(encodeSimulationSnapshot(source.captureSnapshot(),futureA,&error));
    CHECK(encodeSimulationSnapshot(continuation.captureSnapshot(),futureB,&error));
    CHECK(futureA==futureB);

    // A canonical Inventory never persists two stacks that add() would merge.
    // A malformed save with duplicate mergeable stack records must be rejected
    // instead of merged; three large duplicates overflow stack.quantity while
    // merging and wrap back to a positive total that validation accepts.
    SimulationStateSnapshot single=snapshot;
    single.world.characters[0].civilization.inventory=Inventory{};
    single.world.characters[0].civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::PlantFood,7,0.5,1.0});
    std::vector<std::uint8_t> singleBytes;
    CHECK(encodeSimulationSnapshot(single,singleBytes,&error));
    const std::vector<std::uint8_t> smallRecord=serializedStackRecord(
        ItemKind::RawMaterial,MaterialKind::PlantFood,7,0.5,1.0);
    const auto found=std::search(
        singleBytes.begin(),singleBytes.end(),smallRecord.begin(),smallRecord.end());
    CHECK(found!=singleBytes.end());
    CHECK(std::search(found+1,singleBytes.end(),smallRecord.begin(),smallRecord.end())
        ==singleBytes.end());
    const std::size_t recordPos=static_cast<std::size_t>(found-singleBytes.begin());
    CHECK(recordPos>=4);
    CHECK(recordPos>=4 && singleBytes[recordPos-4]==1
        && singleBytes[recordPos-3]==0 && singleBytes[recordPos-2]==0
        && singleBytes[recordPos-1]==0);
    const auto duplicateSnapshot=[&](const std::vector<std::uint8_t>& repeatedRecords,
                                     std::uint32_t repeatedCount){
        std::vector<std::uint8_t> crafted(
            singleBytes.begin(),singleBytes.begin()+recordPos-4);
        for(int i=0;i<4;++i)
            crafted.push_back(std::uint8_t(repeatedCount>>(8*i)));
        crafted.insert(crafted.end(),repeatedRecords.begin(),repeatedRecords.end());
        crafted.insert(crafted.end(),singleBytes.begin()+recordPos+smallRecord.size(),
            singleBytes.end());
        return crafted;
    };
    std::vector<std::uint8_t> twoSmall;
    twoSmall.insert(twoSmall.end(),smallRecord.begin(),smallRecord.end());
    twoSmall.insert(twoSmall.end(),smallRecord.begin(),smallRecord.end());
    SimulationStateSnapshot duplicateDecoded;
    CHECK(!decodeSimulationSnapshot(
        duplicateSnapshot(twoSmall,2),duplicateDecoded,&error));
    CHECK(!error.empty());
    std::vector<std::uint8_t> threeLarge;
    const std::vector<std::uint8_t> largeRecord=serializedStackRecord(
        ItemKind::RawMaterial,MaterialKind::PlantFood,2000000000,0.5,1.0);
    for(int i=0;i<3;++i) threeLarge.insert(threeLarge.end(),largeRecord.begin(),largeRecord.end());
    CHECK(!decodeSimulationSnapshot(
        duplicateSnapshot(threeLarge,3),duplicateDecoded,&error));
    CHECK(!error.empty());

    // 2027-01-02 K05 A-2: the save codec admits quality-split stacks of the
    // same material. Their signed int-valued stock count must saturate at
    // INT_MAX instead of wrapping negative, and the other int-valued Inventory
    // sums (freshness, spoilage, container capacity) must stay well defined for
    // that same loadable state.
    const int ceiling=std::numeric_limits<int>::max();
    Inventory splitFood;
    splitFood.add({ItemKind::RawMaterial,MaterialKind::PlantFood,1500000000,0.50,1.0});
    splitFood.add({ItemKind::RawMaterial,MaterialKind::PlantFood,1500000000,0.90,1.0});
    CHECK(splitFood.stacks().size()==2);
    CHECK(splitFood.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==ceiling);
    const double expectedFreshness=
        (0.50*1500000000.0+0.90*1500000000.0)/3000000000.0;
    CHECK(std::abs(splitFood.averagePlantFoodFreshness()-expectedFreshness)<1e-9);

    // The same split stacks survive a save round-trip and keep the saturated
    // count; removal still debits the real stacks (1.5e9 then 5e8 units).
    {
        Simulation held(4041);
        held.setupNewGame();
        held.world().characters[0].civilization.inventory=splitFood;
        std::vector<std::uint8_t> splitBytes;
        CHECK(encodeSimulationSnapshot(held.captureSnapshot(),splitBytes,&error));
        CHECK(error.empty());
        SimulationStateSnapshot splitDecoded;
        CHECK(decodeSimulationSnapshot(splitBytes,splitDecoded,&error));
        CHECK(error.empty());
        Simulation splitRestored(1);
        CHECK(splitRestored.restoreSnapshot(splitDecoded,&error));
        CHECK(error.empty());
        Inventory& restoredSplit=
            splitRestored.world().characters[0].civilization.inventory;
        CHECK(restoredSplit.stacks().size()==2);
        CHECK(restoredSplit.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==ceiling);
        CHECK(restoredSplit.remove(ItemKind::RawMaterial,MaterialKind::PlantFood,2000000000));
        CHECK(restoredSplit.stacks().size()==1);
        CHECK(restoredSplit.stacks().front().quantity==1000000000);
        CHECK(restoredSplit.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==1000000000);
    }

    // Spoilage and container-capacity sums stay representable with split stacks.
    Inventory splitSpoil;
    splitSpoil.add({ItemKind::RawMaterial,MaterialKind::PlantFood,1500000000,0.01,1.0});
    splitSpoil.add({ItemKind::RawMaterial,MaterialKind::PlantFood,1500000000,0.02,1.0});
    CHECK(splitSpoil.agePlantFoodOneDay(0.0,0.50)==ceiling);
    CHECK(splitSpoil.stacks().empty());

    Inventory splitContainers;
    splitContainers.add(
        {ItemKind::SimpleContainer,MaterialKind::Unknown,1500000000,0.40,1.0});
    splitContainers.add(
        {ItemKind::SimpleContainer,MaterialKind::Unknown,1500000000,0.80,1.0});
    PhysicalArtifact bowl;
    bowl.id=1;
    bowl.creator=1;
    bowl.createdMinute=0;
    bowl.design=ArtifactDesign{{
        {MaterialKind::Clay,ArtifactShape::Bowl,ArtifactJoint::Integral,3}}};
    bowl.durability=measureArtifact(bowl.design).durability;
    splitContainers.artifacts.push_back(bowl);
    CHECK(measureArtifact(bowl.design).carrying>1.0);
    CHECK(simpleContainerCount(splitContainers)==ceiling);

    // A resident whose quality-split Water stacks already fill the signed
    // representable selection cannot gather more Water into that selection:
    // no container slot may be invented from a wrapped negative count and the
    // node keeps its stock.
    IndividualCivilizationState waterGatherer;
    waterGatherer.character=77;
    waterGatherer.gatheringSkill=0.5;
    waterGatherer.inventory.add(
        {ItemKind::SimpleContainer,MaterialKind::Unknown,7,0.50,1.0});
    waterGatherer.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Water,1500000000,0.50,1.0});
    waterGatherer.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Water,1500000000,0.90,1.0});
    ResourceNode waterNode;
    waterNode.id=91;
    waterNode.material=MaterialKind::Water;
    waterNode.quantity=1500000000;
    waterNode.maxQuantity=1500000000;
    const CivilizationEvent blockedWater=
        gatherResource(waterGatherer,waterNode,1000000000);
    CHECK(blockedWater.quantity==0);
    CHECK(waterNode.quantity==1500000000);
    CHECK(waterGatherer.inventory.stacks().size()==3);
    CHECK(waterGatherer.inventory.stacks()[1].quantity==1500000000);
    CHECK(waterGatherer.inventory.stacks()[2].quantity==1500000000);

    // Below the ceiling, gathering fills only the exact representable headroom
    // and conserves the node's remaining stock.
    IndividualCivilizationState roomGatherer;
    roomGatherer.character=78;
    roomGatherer.gatheringSkill=0.5;
    roomGatherer.inventory.add(
        {ItemKind::SimpleContainer,MaterialKind::Unknown,ceiling,0.50,1.0});
    roomGatherer.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Water,2100000000,0.50,1.0});
    ResourceNode roomNode;
    roomNode.id=92;
    roomNode.material=MaterialKind::Water;
    roomNode.quantity=1500000000;
    roomNode.maxQuantity=1500000000;
    const CivilizationEvent filledWater=
        gatherResource(roomGatherer,roomNode,1000000000);
    CHECK(filledWater.quantity==ceiling-2100000000);
    CHECK(roomNode.quantity==1500000000-(ceiling-2100000000));
    CHECK(roomGatherer.inventory.count(ItemKind::RawMaterial,MaterialKind::Water)==ceiling);
    CHECK(roomGatherer.inventory.stacks()[1].quantity==ceiling);

    std::cout << "civilization runtime snapshot persistence passed\n";
    return 0;
}
