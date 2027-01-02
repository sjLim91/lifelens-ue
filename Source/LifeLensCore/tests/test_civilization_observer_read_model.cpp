#include <iostream>
#include <limits>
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

static bool verifyNonOriginPatchObservation()
{
    constexpr ResourceNodeId plant=8830580813408763938ULL, independent=618;
    constexpr GridPos owner{846,870}, stale{80,80};
    World world{77,0,4};
    world.resourceNodes.clear();world.materializeNaturalChunk({26,27});
    for(auto& node:world.resourceNodes) if(node.id==plant) node.pos=stale;
    world.resourceNodes.push_back({independent,MaterialKind::PlantFood,11,20,false,0,stale});
    const SocialKnowledgeBook book;
    const CivilizationResourceObservationWindow ownerWindow{{26,27},0}, staleWindow{{2,2},0};
    const auto all=buildCivilizationWorldObservation(world,book,0);
    const auto real=buildCivilizationWorldObservation(world,book,0,&ownerWindow);
    const auto wrong=buildCivilizationWorldObservation(world,book,0,&staleWindow);
    const auto find=[](const auto& result,ResourceNodeId id)->const CivilizationResourceObservation*{
        for(const auto& row:result.resources) if(row.id==id) return &row;
        return nullptr;
    };
    const auto* fullPlant=find(all,plant);const auto* visible=find(real,plant);
    const auto* local=find(wrong,independent);const auto* fullLocal=find(all,independent);
    return fullPlant && visible && local && fullLocal
        && sameGridPos(fullPlant->pos,owner) && sameGridPos(visible->pos,owner)
        && sameGridPos(local->pos,stale) && sameGridPos(fullLocal->pos,stale)
        && visible->hasAccessPos && sameGridPos(visible->accessPos,fullPlant->accessPos)
        && !find(wrong,plant) && !find(real,independent)
        && local->quantity==11 && fullPlant->quantity==visible->quantity
        && all.totalResourceUnits==real.totalResourceUnits && all.totalResourceUnits==wrong.totalResourceUnits;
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


static int verifyLegacyKnownCraftIsNotDiscovery()
{
    constexpr int minute=480;
    constexpr auto technique=TechniqueId::SharpFlake;
    constexpr auto event=CivilizationEventType::Crafted;
    // Controlled seed finds a genuine witness from the existing receipt
    // probability; it never inserts a knowledge receipt or handwrites success.
    WorldSeed seed=1;
    while(seed<64 &&deterministicKnowledgeUnit(seed+7919ULL,
          civilizationTechniqueFactId(seed,1,technique,minute,event),1,2,minute/15)>=.48) ++seed;
    CHECK(seed<64);
    auto rules=DefaultSimulationRuleset;
    rules.needs.hungerPerMinute=rules.needs.thirstPerMinute=rules.needs.sleepPerMinute=0;
    rules.needs.bladderPerMinute=rules.needs.hygienePerMinute=0;
    Simulation source(seed,0,CurrentWorldGenerationVersion,rules);
    source.setupNewGame();
    auto old=source.captureSnapshot();
    auto& maker=old.world.characters[0];
    auto& witness=old.world.characters[1];
    CHECK(maker.id==1 &&witness.id==2 &&old.world.minute==minute);
    CHECK(old.socialKnowledge.facts().empty() &&old.socialKnowledge.receipts().empty());
    maker.civilization.knowledge.learn(technique,KnowledgeLevel::Reproducible,.8);
    maker.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Flint,2,.55,1});
    maker.needs=witness.needs={.02,.02,.02,.02,.02};
    witness.personality.curiosity=witness.personality.sociability=.95;
    witness.civilization.inventory=Inventory{};
    old.runtime.at(witness.id).pos=old.runtime.at(maker.id).pos;
    auto& pending=old.runtime.at(maker.id).pendingContext;
    pending.clear();
    pending.token=old.nextContextActionToken++;
    pending.kind=ContextActionKind::Civilization;pending.issuedMinute=minute;
    pending.civilization.intent=CivilizationIntent::Craft;
    pending.civilization.technique=technique;
    pending.civilization.material=MaterialKind::Flint;
    std::string error;
    std::vector<std::uint8_t> initial,after,replay,afterRead;
    Simulation living(1,0,CurrentWorldGenerationVersion,rules);
    Simulation restored(1,0,CurrentWorldGenerationVersion,rules);
    SimulationStateSnapshot decoded;
    CHECK(encodeSimulationSnapshot(old,initial,&error));
    CHECK(decodeSimulationSnapshot(initial,decoded,&error)&&living.restoreSnapshot(decoded,&error));
    const auto before=living.observeResidentCivilization(maker.id);
    const auto* prior=findTechnique(before,technique);
    CHECK(prior &&prior->level==KnowledgeLevel::Reproducible &&!prior->hasProvenance);
    living.step();
    const auto& inventory=living.world().characters.front().civilization.inventory;
    CHECK(inventory.count(ItemKind::RawMaterial,MaterialKind::Flint)==0);
    CHECK(inventory.count(ItemKind::SharpFlake,MaterialKind::Flint)==1);
    const auto factId=civilizationTechniqueFactId(seed,maker.id,technique,minute,event);
    const auto* fact=living.socialKnowledge().findFact(factId);
    CHECK(fact &&fact->importance<.90 &&fact->subject==maker.id);
    CHECK(living.socialKnowledge().findReceipt(maker.id,factId));
    CHECK(living.socialKnowledge().findReceipt(witness.id,factId));
    const auto world=living.observeCivilizationWorld();
    CHECK(world.techniqueFactCount>=1);
    CHECK(std::none_of(world.recentDiscoveries.begin(),world.recentDiscoveries.end(),
       [=](const auto& d){return d.technique==technique;}));
    CHECK(encodeSimulationSnapshot(living.captureSnapshot(),after,&error));
    CHECK(decodeSimulationSnapshot(after,decoded,&error)&&restored.restoreSnapshot(decoded,&error));
    CHECK(encodeSimulationSnapshot(restored.captureSnapshot(),replay,&error)&&after==replay);
    const auto m=restored.observeResidentCivilization(maker.id);
    const auto w=restored.observeResidentCivilization(witness.id);
    const auto* makerRead=findTechnique(m,technique);
    const auto* witnessRead=findTechnique(w,technique);
    CHECK(makerRead &&makerRead->level==KnowledgeLevel::Reproducible &&makerRead->successfulUses==1);
    CHECK(witnessRead &&witnessRead->hasProvenance &&witnessRead->factId==factId);
    CHECK(witnessRead->source==CivilizationKnowledgeSource::DirectWitness
       &&witnessRead->immediateSourceId==witness.id &&witnessRead->originResidentId==maker.id);
    CHECK(witnessRead->level<KnowledgeLevel::Reproducible);
    CHECK(encodeSimulationSnapshot(restored.captureSnapshot(),afterRead,&error)&&afterRead==replay);
    std::cout<<"paid legacy craft: restored actor="<<maker.id<<" source="
      <<static_cast<int>(makerRead->source)<<" witness="<<witness.id<<" source="
      <<static_cast<int>(witnessRead->source)<<" fact="<<factId<<" actual outputs=1 replay=equal\n";
    CHECK(makerRead->source==CivilizationKnowledgeSource::Unknown
       &&!makerRead->hasProvenance &&makerRead->factId==0 &&makerRead->learnedMinute<0);
    CHECK(restored.socialKnowledge().findReceipt(maker.id,factId));
    return 0;
}

static bool verifyReadOnlyInventoryTotals()
{
    constexpr int limit=std::numeric_limits<int>::max();
    constexpr std::int64_t wideLimit=limit;
    const auto addWater=[](Inventory& inventory,int quantity){
        inventory.add({ItemKind::RawMaterial,MaterialKind::Water,quantity,0.5,1.0});
    };
    const auto addContainer=[](Inventory& inventory,int quantity){
        inventory.add({ItemKind::SimpleContainer,MaterialKind::Clay,quantity,0.5,1.0});
    };
    const auto exactTotal=[](const auto& items){
        std::int64_t total=0;
        for(const auto& item:items) total+=item.quantity;
        return total;
    };

    World world{77,0,4};
    const SocialKnowledgeBook book;
    Character resident;
    resident.id=1;
    if(buildResidentCivilizationObservation(world,book,resident).totalInventoryUnits!=0
       || buildCivilizationWorldObservation(world,book,0).totalStoredUnits!=0
       || makeCivilizationStorageObservation(StorageSite{}).totalUnits!=0) return false;

    addWater(resident.civilization.inventory,limit-1);
    addContainer(resident.civilization.inventory,1);
    if(buildResidentCivilizationObservation(world,book,resident).totalInventoryUnits!=wideLimit)
        return false;
    addContainer(resident.civilization.inventory,limit-1);
    const auto person=buildResidentCivilizationObservation(world,book,resident);
    if(person.totalInventoryUnits!=2*wideLimit-1
       || person.inventory.size()!=2
       || person.totalInventoryUnits!=exactTotal(person.inventory)
       || person.totalInventoryUnits!=exactTotal(resident.civilization.inventory.stacks()))
        return false;

    StorageSite first,second;
    first.id=11;
    second.id=12;
    addWater(first.inventory,limit);
    addWater(second.inventory,1);
    if(makeCivilizationStorageObservation(first).totalUnits!=wideLimit) return false;
    world.storageSites={first,second};
    const auto split=buildCivilizationWorldObservation(world,book,0);
    if(split.totalStoredUnits!=wideLimit+1 || split.storages.size()!=2
       || split.storages[0].totalUnits!=wideLimit || split.storages[1].totalUnits!=1)
        return false;

    addContainer(world.storageSites[0].inventory,limit);
    addContainer(world.storageSites[1].inventory,limit-1);
    const auto large=buildCivilizationWorldObservation(world,book,0);
    const CivilizationResourceObservationWindow window{{2,2},0};
    const auto windowed=buildCivilizationWorldObservation(world,book,0,&window);
    return large.totalStoredUnits==3*wideLimit && windowed.totalStoredUnits==large.totalStoredUnits
        && large.storages.size()==2
        && large.storages[0].totalUnits==2*wideLimit
        && large.storages[1].totalUnits==wideLimit
        && large.storages[0].totalUnits==exactTotal(large.storages[0].inventory)
        && large.storages[1].totalUnits==exactTotal(large.storages[1].inventory)
        && large.storages[0].totalUnits==exactTotal(world.storageSites[0].inventory.stacks())
        && large.storages[1].totalUnits==exactTotal(world.storageSites[1].inventory.stacks());
}

static bool verifyResourceAndFacilityUnitSaturation()
{
    constexpr int limit=std::numeric_limits<int>::max();
    constexpr int large=1500000000;
    Simulation sim{515151};
    sim.setupNewGame();
    World& world=sim.world();
    for(int i=0;i<2;++i){
        ResourceNode node;
        node.id=900000+i;
        node.material=MaterialKind::Stone;
        node.quantity=large;
        node.maxQuantity=large;
        node.renewable=false;
        node.pos={0,0};
        world.resourceNodes.push_back(node);
    }
    ConstructedFacility facility;
    facility.id=910000;
    facility.kind=FacilityKind::PrimitiveStorage;
    facility.state=FacilityState::UnderConstruction;
    facility.pos={7,-2};
    facility.initiatedBy=world.characters[0].id;
    facility.lastWorkedBy=world.characters[0].id;
    facility.startedMinute=world.minute;
    facility.completedMinute=-1;
    facility.constructionWork=10.0;
    facility.requiredWork=100.0;
    facility.durability=1.0;
    facility.active=false;
    facility.requirements.push_back({MaterialKind::Wood,large,large});
    facility.requirements.push_back({MaterialKind::Fiber,large,1200000000});
    world.facilities.push_back(facility);

    // The extreme totals come from a save the codec accepts and restore accepts.
    std::string error;
    std::vector<std::uint8_t> bytes;
    if(!encodeSimulationSnapshot(sim.captureSnapshot(),bytes,&error)) return false;
    SimulationStateSnapshot snapshot;
    if(!decodeSimulationSnapshot(bytes,snapshot,&error)) return false;
    Simulation restored{1};
    if(!restored.restoreSnapshot(snapshot,&error)) return false;

    const CivilizationWorldObservation observed=restored.observeCivilizationWorld();
    if(observed.totalResourceUnits!=limit) return false;
    if(observed.facilityCount!=1 || observed.facilities.size()!=1) return false;
    const CivilizationFacilityObservation& read=observed.facilities[0];
    if(read.requiredMaterialUnits!=limit || read.deliveredMaterialUnits!=limit) return false;
    if(read.requirements.size()!=2) return false;
    if(read.requirements[0].required!=large || read.requirements[0].delivered!=large) return false;
    if(read.requirements[1].required!=large || read.requirements[1].delivered!=1200000000) return false;

    // Totals that already fit in int are unchanged by the 64-bit accumulation.
    World small{77,0,4};
    ResourceNode first,second;
    first.id=1; first.material=MaterialKind::Stone; first.quantity=3; first.maxQuantity=10;
    second.id=2; second.material=MaterialKind::Stone; second.quantity=4; second.maxQuantity=10;
    small.resourceNodes={first,second};
    ConstructedFacility smallFacility;
    smallFacility.id=12;
    smallFacility.requirements.push_back({MaterialKind::Wood,4,4});
    smallFacility.requirements.push_back({MaterialKind::Fiber,2,2});
    small.facilities.push_back(smallFacility);
    const CivilizationWorldObservation smallRead=
        buildCivilizationWorldObservation(small,SocialKnowledgeBook{},0);
    return smallRead.totalResourceUnits==7
        && smallRead.facilities.size()==1
        && smallRead.facilities[0].requiredMaterialUnits==6
        && smallRead.facilities[0].deliveredMaterialUnits==6;
}

int main()
{
    CHECK(verifyReadOnlyInventoryTotals());
    CHECK(verifyLegacyKnownCraftIsNotDiscovery()==0);
    CHECK(verifyNonOriginPatchObservation());
    CHECK(verifyLegacyResourceObservation());
    CHECK(verifyResourceAndFacilityUnitSaturation());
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
