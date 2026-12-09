#include <iostream>
#include <string>

#include "lifelens/CivilizationObserverReadModel.h"
#include "lifelens/Simulation.h"
#include "lifelens/CivilizationSnapshotCodec.h"
#include "lifelens/SocialKnowledgeSnapshotCodec.h"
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

static const CivilizationCapabilityStatus* findCapability(
    const ResidentCivilizationObservation& observation,
    CapabilityId capability)
{
    for(const auto& item:observation.capabilities){
        if(item.capability==capability) return &item;
    }
    return nullptr;
}

static const CivilizationTechnologyStatus* findTechnology(
    const ResidentCivilizationObservation& observation,
    TechnologyId technology)
{
    for(const auto& item:observation.technologies){
        if(item.technology==technology) return &item;
    }
    return nullptr;
}

static const CivilizationTechniqueObservation* findTechnique(
    const ResidentCivilizationObservation& observation,
    TechniqueId technique)
{
    for(const auto& item:observation.techniques) if(item.technique==technique) return &item;
    return nullptr;
}

static bool verifyLegacyResourceObservation()
{
    constexpr WorldSeed seed=77;
    constexpr ChunkCoord region{26,27};
    constexpr ResourceNodeId sourceId=8830580813408763938ULL;
    constexpr ResourceNodeId originId=617;
    constexpr GridPos canonical{846,870};
    Simulation setup{seed,0,4};
    World& world=setup.world();
    world.resourceNodes.clear();
    world.materializeNaturalChunk(region);
    const auto patch=std::find_if(world.resourceNodes.begin(),world.resourceNodes.end(),
        [&](const auto& node){return node.id==sourceId;});
    if(patch==world.resourceNodes.end() || patch->material!=MaterialKind::PlantFood
       || !sameGridPos(patch->pos,canonical)) return false;
    const auto expectedQuantity=patch->quantity;
    world.resourceNodes.push_back({originId,MaterialKind::PlantFood,3,20,false,0,{0,0}});
    std::string error;
    std::vector<std::uint8_t> intact;
    if(!encodeSimulationSnapshot(setup.captureSnapshot(),intact,&error)) return false;
    // The supported current container can carry the v1 civilization sub-extension,
    // whose resource rows omitted every node's coordinates.
    const auto start=std::search(intact.begin()+12,intact.end(),
        std::begin(CivilizationSnapshotExtensionMagic),std::end(CivilizationSnapshotExtensionMagic));
    if(start==intact.end()) return false;
    const auto end=std::search(start+8,intact.end(),
        std::begin(SocialKnowledgeSnapshotExtensionMagic),std::end(SocialKnowledgeSnapshotExtensionMagic));
    if(end==intact.end()) return false;
    std::vector<std::uint8_t> legacy(intact.begin(),start+8);
    const auto word=[&](std::uint64_t value,int bytes){
        for(int i=0;i<bytes;++i)legacy.push_back(static_cast<std::uint8_t>(value>>(8*i)));
    };
    word(CivilizationSnapshotExtensionLegacyVersion,4);
    word(0,4); // Resident records.
    word(world.resourceNodes.size(),4);
    for(const auto& node:world.resourceNodes){
        word(node.id,8);word(static_cast<unsigned>(node.material),4);
        word(node.quantity,4);word(node.maxQuantity,4);
        word(node.renewable,1);word(node.regenerationPerDay,4);
    }
    word(0,4); // Storage records. There was no facility count in v1.
    legacy.insert(legacy.end(),end,intact.end());

    const auto restore=[&](Simulation& sim,const std::vector<std::uint8_t>& bytes){
        SimulationStateSnapshot snapshot;
        return decodeSimulationSnapshot(bytes,snapshot,&error) && sim.restoreSnapshot(snapshot,&error);
    };
    Simulation current{seed,0,4}, old{seed,0,4};
    if(!restore(current,intact) || !restore(old,legacy)) return false;
    const auto has=[&](const auto& observations,ResourceNodeId id) -> const CivilizationResourceObservation* {
        const auto found=std::find_if(observations.resources.begin(),observations.resources.end(),
            [=](const auto& r){return r.id==id;});
        return found==observations.resources.end()?nullptr:&*found;
    };
    const auto raw=std::find_if(old.world().resourceNodes.begin(),old.world().resourceNodes.end(),
        [&](const auto& node){return node.id==sourceId;});
    if(raw==old.world().resourceNodes.end() || !sameGridPos(raw->pos,{0,0})) return false;
    const auto saveOld=[&](){
        std::vector<std::uint8_t> bytes;
        if(!encodeSimulationSnapshot(old.captureSnapshot(),bytes,&error)) bytes.clear();
        return bytes;
    };
    const auto before=saveOld();
    const auto currentWindow=current.observeCivilizationWorldWindow(region,0);
    const auto legacyWindow=old.observeCivilizationWorldWindow(region,0);
    const auto originWindow=old.observeCivilizationWorldWindow({0,0},0);
    const auto full=old.observeCivilizationWorld();
    const auto* expected=has(currentWindow,sourceId);
    const auto* visible=has(legacyWindow,sourceId);
    const auto* any=has(full,sourceId);
    const auto* trueOrigin=has(originWindow,originId);
    std::cout << "legacy observer: modern patch=" << (expected!=nullptr)
        << " legacy patch=" << (visible!=nullptr) << " legacy origin="
        << (has(originWindow,sourceId)!=nullptr)
        << " full=" << (any?std::to_string(any->pos.x)+","+std::to_string(any->pos.y):"absent") << '\n';
    constexpr ResourceNodeId waterId=6111199307565958928ULL;
    const auto* water=has(legacyWindow,waterId);
    if(!water || !water->hasAccessPos || !sameGridPos(water->pos,{848,880})
       || !sameGridPos(water->accessPos,{848,877})) return false;
    if(currentWindow.resources.size()!=legacyWindow.resources.size()) return false;
    for(const auto& reference:currentWindow.resources){
        const auto* item=has(legacyWindow,reference.id);
        if(!item || !sameGridPos(item->pos,reference.pos)
           || item->hasAccessPos!=reference.hasAccessPos
           || (item->hasAccessPos && !sameGridPos(item->accessPos,reference.accessPos))
           || item->quantity!=reference.quantity) return false;
    }
    return expected && visible && any && trueOrigin && !has(originWindow,sourceId)
        && sameGridPos(expected->pos,canonical) && sameGridPos(visible->pos,canonical)
        && sameGridPos(any->pos,canonical) && sameGridPos(trueOrigin->pos,{0,0})
        && expected->hasAccessPos && visible->hasAccessPos==expected->hasAccessPos
        && sameGridPos(visible->accessPos,expected->accessPos)
        && visible->quantity==expectedQuantity && any->quantity==expectedQuantity
        && currentWindow.resourceNodeCount==legacyWindow.resourceNodeCount
        && full.resourceNodeCount==legacyWindow.resourceNodeCount
        && full.totalResourceUnits==legacyWindow.totalResourceUnits
        && full.totalResourceUnits==originWindow.totalResourceUnits
        && !before.empty() && before==saveOld();
}


int main()
{
    CHECK(verifyLegacyResourceObservation());
    constexpr std::uint64_t seed=606060;
    Simulation sim(seed);
    sim.setupNewGame();
    CHECK(sim.world().characters.size()==4);

    Character& discoverer=sim.world().characters[0];
    Character& witness=sim.world().characters[1];
    const int eventMinute=sim.world().minute;

    ResourceNode* flint=findResource(sim.world(),MaterialKind::Flint);
    CHECK(flint!=nullptr);
    const int resourceBefore=flint->quantity;
    const CivilizationEvent gathered=gatherResource(discoverer.civilization,*flint,4);
    CHECK(gathered.quantity>0);
    CHECK(flint->quantity<resourceBefore);

    discoverer.civilization.knowledge.learn(
        TechniqueId::SharpFlake,KnowledgeLevel::Mastered,0.98);
    CHECK(reproduceTechnique(
        discoverer.id,TechniqueId::SharpFlake,
        discoverer.civilization.inventory,
        discoverer.civilization.knowledge,0.8).success);
    CHECK(reproduceTechnique(
        discoverer.id,TechniqueId::SharpFlake,
        discoverer.civilization.inventory,
        discoverer.civilization.knowledge,0.8).success);
    const KnowledgeReceipt* origin=registerTechniqueOrigin(
        sim.socialKnowledge(),discoverer,TechniqueId::SharpFlake,
        eventMinute,CivilizationEventType::Discovered,seed);
    CHECK(origin!=nullptr);
    const SocialFact* discoveryFact=sim.socialKnowledge().findFact(origin->factId);
    CHECK(discoveryFact!=nullptr);

    const TechniqueTransmissionOutcome witnessed=applyTechniqueWitness(
        sim.socialKnowledge(),*discoveryFact,discoverer,witness,
        seed,eventMinute);
    CHECK(witnessed.receiptAccepted);

    const KnowledgeReceipt* crafted=registerTechniqueOrigin(
        sim.socialKnowledge(),discoverer,TechniqueId::FiberCordage,
        eventMinute,CivilizationEventType::Crafted,seed);
    CHECK(crafted!=nullptr);

    const SocialFact bronzeFact=makeCivilizationTechniqueFact(
        seed,discoverer.id,TechniqueId::BronzePick,eventMinute,
        CivilizationEventType::Discovered);
    CHECK(techniqueFromCivilizationFact(bronzeFact)==TechniqueId::BronzePick);

    StorageSite observedStorage;
    observedStorage.id=7002;
    sim.world().storageSites.push_back(observedStorage);
    sim.world().storageSites[0].inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Wood,3,0.5,1.0});

    // Build a real in-progress facility state and verify that the observer read
    // contract exposes authority rather than asking Unreal to infer progress.
    discoverer.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Wood,4,0.5,1.0});
    discoverer.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Fiber,2,0.5,1.0});
    ConstructedFacility facility=makeFacilityConstructionSite(
        8100,FacilityKind::PrimitiveStorage,{7,-2},discoverer.id,eventMinute);
    CHECK(facility.id==8100);
    CHECK(deliverFacilityMaterial(facility,discoverer.civilization.inventory,MaterialKind::Wood,4)==4);
    CHECK(deliverFacilityMaterial(facility,discoverer.civilization.inventory,MaterialKind::Fiber,2)==2);
    CHECK(applyFacilityConstructionWork(facility,discoverer.id,3.0)==false);
    CHECK(facility.state==FacilityState::UnderConstruction);
    sim.world().facilities.push_back(facility);

    const ResidentCivilizationObservation discovererRead=
        sim.observeResidentCivilization(discoverer.id);
    CHECK(discovererRead.residentId==discoverer.id);
    CHECK(discovererRead.totalInventoryUnits>0);
    CHECK(discovererRead.knownTechniqueCount>=1);
    CHECK(discovererRead.reproducibleTechniqueCount>=1);
    const CivilizationTechniqueObservation* discovererTechnique=
        findTechnique(discovererRead,TechniqueId::SharpFlake);
    CHECK(discovererTechnique!=nullptr);
    CHECK(discovererTechnique->hasProvenance);
    CHECK(discovererTechnique->source==CivilizationKnowledgeSource::SelfDiscovery);
    CHECK(discovererTechnique->originResidentId==discoverer.id);
    CHECK(discovererTechnique->immediateSourceId==discoverer.id);
    const CivilizationCapabilityStatus* cutCapability=
        findCapability(discovererRead,CapabilityId::Cut);
    CHECK(cutCapability!=nullptr);
    CHECK(cutCapability->available);
    CHECK(cutCapability->operationalSupportingTechnologies>=1);
    const CivilizationTechnologyStatus* sharpTechnology=
        findTechnology(discovererRead,TechnologyId::SharpFlake);
    CHECK(sharpTechnology!=nullptr);
    CHECK(sharpTechnology->discovered);
    CHECK(sharpTechnology->reproducible);
    CHECK(sharpTechnology->operational);
    CHECK(sharpTechnology->adopted);
    CHECK(discovererRead.availableCapabilityCount>=1);
    CHECK(discovererRead.knownTechnologyCount>=1);
    CHECK(discovererRead.operationalTechnologyCount>=1);
    CHECK(discovererRead.adoptedTechnologyCount>=1);

    const ResidentCivilizationObservation witnessRead=
        sim.observeResidentCivilization(witness.id);
    const CivilizationTechniqueObservation* witnessTechnique=
        findTechnique(witnessRead,TechniqueId::SharpFlake);
    CHECK(witnessTechnique!=nullptr);
    CHECK(witnessTechnique->hasProvenance);
    CHECK(witnessTechnique->source==CivilizationKnowledgeSource::DirectWitness);
    CHECK(witnessTechnique->originResidentId==discoverer.id);
    CHECK(witnessTechnique->immediateSourceId==witness.id);
    CHECK(witnessTechnique->level>=KnowledgeLevel::Observed);
    const CivilizationTechnologyStatus* witnessSharp=
        findTechnology(witnessRead,TechnologyId::SharpFlake);
    CHECK(witnessSharp!=nullptr);
    CHECK(witnessSharp->discovered);
    CHECK(!witnessSharp->reproducible);
    CHECK(!witnessSharp->operational);
    CHECK(!witnessSharp->adopted);
    const CivilizationCapabilityStatus* witnessCut=
        findCapability(witnessRead,CapabilityId::Cut);
    CHECK(witnessCut!=nullptr);
    CHECK(!witnessCut->available);

    const ResidentCivilizationObservation missing=sim.observeResidentCivilization(999999);
    CHECK(missing.residentId==0);
    CHECK(missing.inventory.empty());
    CHECK(missing.techniques.empty());
    CHECK(missing.capabilities.empty());
    CHECK(missing.technologies.empty());

    const CivilizationWorldObservation worldRead=sim.observeCivilizationWorld();
    CHECK(worldRead.resourceNodeCount==static_cast<int>(sim.world().resourceNodes.size()));
    CHECK(worldRead.storageSiteCount==1);
    CHECK(worldRead.totalStoredUnits==3);
    CHECK(worldRead.facilityCount==1);
    CHECK(worldRead.plannedFacilityCount==0);
    CHECK(worldRead.underConstructionFacilityCount==1);
    CHECK(worldRead.operationalFacilityCount==0);
    CHECK(worldRead.facilities.size()==1);
    CHECK(worldRead.facilities[0].id==8100);
    CHECK(worldRead.facilities[0].kind==FacilityKind::PrimitiveStorage);
    CHECK(worldRead.facilities[0].state==FacilityState::UnderConstruction);
    CHECK(worldRead.facilities[0].pos.x==7);
    CHECK(worldRead.facilities[0].pos.y==-2);
    CHECK(worldRead.facilities[0].requiredMaterialUnits==6);
    CHECK(worldRead.facilities[0].deliveredMaterialUnits==6);
    CHECK(worldRead.facilities[0].workProgress>0.37 && worldRead.facilities[0].workProgress<0.38);
    CHECK(worldRead.facilities[0].requirements.size()==2);
    CHECK(worldRead.facilities[0].furnaceChargeMaterial==MaterialKind::Unknown);
    CHECK(worldRead.facilities[0].furnaceOutputMaterial==MaterialKind::Unknown);
    CHECK(worldRead.facilities[0].furnaceOutputPerCharge==1);
    CHECK(worldRead.techniqueFactCount==2);
    CHECK(worldRead.transmissionReceiptCount==3);
    CHECK(worldRead.uniqueKnownTechniqueTypes>=1);
    CHECK(worldRead.uniqueReproducibleTechniqueTypes>=1);
    CHECK(worldRead.recentDiscoveries.size()==1);
    CHECK(worldRead.recentDiscoveries[0].technique==TechniqueId::SharpFlake);
    CHECK(worldRead.recentDiscoveries[0].discovererId==discoverer.id);
    CHECK(worldRead.recentDiscoveries[0].discovererName==discoverer.name);
    CHECK(worldRead.recentDiscoveries[0].recipientCount==2);
    CHECK(worldRead.recentDiscoveries[0].livingKnowerCount>=2);

    CHECK(!sim.world().resourceNodes.empty());
    const ChunkCoord resourceWindowCenter=
        chunkCoordForGrid(sim.world().resourceNodes.front().pos);
    const CivilizationWorldObservation windowRead=
        sim.observeCivilizationWorldWindow(resourceWindowCenter,0);
    CHECK(windowRead.resourceNodeCount==worldRead.resourceNodeCount);
    CHECK(windowRead.depletedResourceNodeCount==worldRead.depletedResourceNodeCount);
    CHECK(windowRead.totalResourceUnits==worldRead.totalResourceUnits);
    CHECK(windowRead.storageSiteCount==worldRead.storageSiteCount);
    CHECK(windowRead.totalStoredUnits==worldRead.totalStoredUnits);
    CHECK(windowRead.facilityCount==worldRead.facilityCount);
    CHECK(windowRead.resources.size()<=worldRead.resources.size());
    CHECK(!windowRead.resources.empty());
    for(const CivilizationResourceObservation& resource:windowRead.resources){
        CHECK(chunkCoordForGrid(resource.pos)==resourceWindowCenter);
    }

    const SimulationStateSnapshot snapshot=sim.captureSnapshot();
    Simulation restored(1);
    std::string error;
    CHECK(restored.restoreSnapshot(snapshot,&error));
    CHECK(error.empty());

    const auto restoredResident=restored.observeResidentCivilization(discoverer.id);
    const auto restoredWorld=restored.observeCivilizationWorld();
    const auto* restoredTechnique=findTechnique(restoredResident,TechniqueId::SharpFlake);
    CHECK(restoredTechnique!=nullptr);
    CHECK(restoredTechnique->source==CivilizationKnowledgeSource::SelfDiscovery);
    CHECK(restoredTechnique->factId==discovererTechnique->factId);
    CHECK(restoredResident.totalInventoryUnits==discovererRead.totalInventoryUnits);
    CHECK(restoredResident.availableCapabilityCount==discovererRead.availableCapabilityCount);
    CHECK(restoredResident.knownTechnologyCount==discovererRead.knownTechnologyCount);
    CHECK(restoredResident.operationalTechnologyCount==discovererRead.operationalTechnologyCount);
    CHECK(restoredResident.adoptedTechnologyCount==discovererRead.adoptedTechnologyCount);
    const auto* restoredSharpTechnology=
        findTechnology(restoredResident,TechnologyId::SharpFlake);
    CHECK(restoredSharpTechnology!=nullptr);
    CHECK(restoredSharpTechnology->operational==sharpTechnology->operational);
    CHECK(restoredSharpTechnology->adopted==sharpTechnology->adopted);
    CHECK(restoredWorld.totalResourceUnits==worldRead.totalResourceUnits);
    CHECK(restoredWorld.totalStoredUnits==worldRead.totalStoredUnits);
    CHECK(restoredWorld.facilityCount==1);
    CHECK(restoredWorld.facilities.size()==1);
    CHECK(restoredWorld.facilities[0].id==8100);
    CHECK(restoredWorld.facilities[0].state==FacilityState::UnderConstruction);
    CHECK(restoredWorld.facilities[0].deliveredMaterialUnits==6);
    CHECK(restoredWorld.facilities[0].workProgress>0.37 && restoredWorld.facilities[0].workProgress<0.38);
    CHECK(restoredWorld.techniqueFactCount==worldRead.techniqueFactCount);
    CHECK(restoredWorld.transmissionReceiptCount==worldRead.transmissionReceiptCount);
    CHECK(restoredWorld.recentDiscoveries.size()==worldRead.recentDiscoveries.size());

    // A3: equipped appearance is an inventory-backed Core observation.
    sim.world().characters[0].civilization.inventory.add({
        ItemKind::PrimitiveWrap,MaterialKind::Fiber,1,0.75,0.9});
    const auto garmentRead=sim.observeResidentCivilization(discoverer.id);
    CHECK(garmentRead.hasWornGarment);
    CHECK(garmentRead.wornGarment.item==ItemKind::PrimitiveWrap);
    CHECK(garmentRead.wornGarment.material==MaterialKind::Fiber);
    const auto garmentSnapshot=sim.captureSnapshot();
    Simulation garmentRestored(1);
    std::string garmentError;
    CHECK(garmentRestored.restoreSnapshot(garmentSnapshot,&garmentError));
    const auto wornAfterRestore=garmentRestored.observeResidentCivilization(discoverer.id);
    CHECK(wornAfterRestore.hasWornGarment);
    CHECK(wornAfterRestore.wornGarment.item==ItemKind::PrimitiveWrap);
    CHECK(sim.world().characters[0].civilization.inventory.remove(
        ItemKind::PrimitiveWrap,MaterialKind::Fiber,1));
    CHECK(!sim.observeResidentCivilization(discoverer.id).hasWornGarment);

    std::cout << "civilization observer read model passed\n";
    return 0;
}
