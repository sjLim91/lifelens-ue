#pragma once

#include <algorithm>
#include <array>
#include <cstddef>
#include <cstdint>
#include <limits>
#include <string>
#include <vector>

#include "Civilization.h"
#include "CivilizationKnowledgeTransmission.h"
#include "CivilizationProgression.h"
#include "CivilizationEraObservation.h"
#include "CivilizationSpatial.h"
#include "SettlementDemand.h"
#include "ObserverReadModel.h"
#include "World.h"

namespace lifelens {

enum class CivilizationKnowledgeSource {
    Unknown,
    SelfDiscovery,
    DirectWitness,
    Teaching
};

struct CivilizationItemObservation {
    ItemKind item=ItemKind::RawMaterial;
    MaterialKind material=MaterialKind::Unknown;
    int quantity=0;
    double quality=0.0;
    double durability=0.0;
};

struct CivilizationTechniqueObservation {
    TechniqueId technique=TechniqueId::None;
    KnowledgeLevel level=KnowledgeLevel::Unknown;
    double confidence=0.0;
    int successfulUses=0;

    bool hasProvenance=false;
    SocialFactId factId=0;
    CharacterId originResidentId=0;
    CharacterId immediateSourceId=0;
    CivilizationKnowledgeSource source=CivilizationKnowledgeSource::Unknown;
    int learnedMinute=-1;
    std::size_t hopCount=0;
};

struct ResidentCivilizationObservation {
    CharacterId residentId=0;
    std::int64_t totalInventoryUnits=0;
    double gatheringSkill=0.0;
    double craftingSkill=0.0;
    double learningSkill=0.0;
    std::size_t knownTechniqueCount=0;
    std::size_t reproducibleTechniqueCount=0;
    std::size_t availableCapabilityCount=0;
    std::size_t knownTechnologyCount=0;
    std::size_t operationalTechnologyCount=0;
    std::size_t adoptedTechnologyCount=0;
    int latestKnowledgeMinute=-1;
    TechniqueId latestTechnique=TechniqueId::None;
    bool hasWornGarment=false;
    CivilizationItemObservation wornGarment{};
    std::vector<CivilizationItemObservation> inventory;
    std::vector<CivilizationTechniqueObservation> techniques;
    std::vector<CivilizationCapabilityStatus> capabilities;
    std::vector<CivilizationTechnologyStatus> technologies;
};

struct CivilizationResourceObservation {
    ResourceNodeId id=0;
    GridPos pos{};
    bool hasAccessPos=false;
    GridPos accessPos{};
    MaterialKind material=MaterialKind::Unknown;
    int quantity=0;
    int maxQuantity=0;
    bool renewable=false;
    int regenerationPerDay=0;
    std::vector<NaturalTreeState> trees;
    int ecologyMinute=0;
    double flower01=0.0,fruit01=0.0;
};

struct CivilizationStorageObservation {
    StorageId id=0;
    GridPos pos{};
    std::int64_t totalUnits=0;
    std::vector<CivilizationItemObservation> inventory;
};

struct CivilizationFacilityRequirementObservation {
    MaterialKind material=MaterialKind::Unknown;
    int required=0;
    int delivered=0;
};

struct CivilizationFacilityObservation {
    FacilityId id=0;
    FacilityKind kind=FacilityKind::PrimitiveStorage;
    FacilityState state=FacilityState::Planned;
    GridPos pos{};
    CharacterId initiatedBy=0;
    CharacterId lastWorkedBy=0;
    int startedMinute=-1;
    int completedMinute=-1;
    double constructionWork=0.0;
    double requiredWork=0.0;
    double workProgress=0.0;
    double durability=1.0;
    bool active=false;
    StorageId linkedStorage=0;
    int requiredMaterialUnits=0;
    int deliveredMaterialUnits=0;
    int fuelUnits=0;
    int charcoalUnits=0;
    int oreUnits=0;
    int metalUnits=0;
    MaterialKind furnaceChargeMaterial=MaterialKind::Unknown;
    MaterialKind furnaceOutputMaterial=MaterialKind::Unknown;
    int furnaceOutputPerCharge=1;
    double heatLevel=0.0;
    bool lit=false;
    int burnMinutesRemaining=0;
    int lastFireMinute=-1;
    bool cropPlanted=false;
    int cropPlantedMinute=-1;
    double cropGrowth01=0.0;
    double cropMoisture01=0.0;
    double cropCare01=0.0;
    int cropHarvestUnits=0;
    int lastCultivationMinute=-1;
    std::vector<CivilizationFacilityRequirementObservation> requirements;
    int buildingGrade=0;
    int improvementStep=0;
    int shelterCapacity=0;
    FacilityMaterialRequirement nextComponent{};
};

struct CivilizationDiscoveryObservation {
    SocialFactId factId=0;
    TechniqueId technique=TechniqueId::None;
    CharacterId discovererId=0;
    std::string discovererName;
    int minute=0;
    bool rediscovery=false;
    int discoveryOrdinal=1;
    std::size_t recipientCount=0;
    std::size_t livingKnowerCount=0;
};

struct CivilizationResourceObservationWindow {
    ChunkCoord center{};
    int radiusChunks=0;

    bool containsChunk(ChunkCoord chunk) const
    {
        return std::abs(static_cast<std::int64_t>(chunk.x)-center.x)<=radiusChunks
            && std::abs(static_cast<std::int64_t>(chunk.y)-center.y)<=radiusChunks;
    }

    bool contains(GridPos pos) const { return containsChunk(chunkCoordForGrid(pos)); }
};

struct CivilizationWorldObservation {
    CivilizationEraObservation era;
    int minute=0;
    std::size_t resourceNodeCount=0;
    std::size_t depletedResourceNodeCount=0;
    int totalResourceUnits=0;
    std::size_t storageSiteCount=0;
    std::int64_t totalStoredUnits=0;

    std::size_t facilityCount=0;
    std::size_t plannedFacilityCount=0;
    std::size_t underConstructionFacilityCount=0;
    std::size_t operationalFacilityCount=0;

    std::size_t techniqueFactCount=0;
    std::size_t transmissionReceiptCount=0;
    std::size_t uniqueKnownTechniqueTypes=0;
    std::size_t uniqueReproducibleTechniqueTypes=0;
    std::size_t knownTechniqueOwners=0;
    std::size_t reproducibleTechniqueOwners=0;

    std::size_t commonTechnologyCount=0;
    std::size_t decliningTechnologyCount=0;
    std::size_t lostTechnologyCount=0;
    std::size_t establishedTechnologyCount=0;
    std::size_t contestedTechnologyCount=0;
    std::size_t resistedTechnologyCount=0;
    std::size_t activeTransformationCount=0;
    std::vector<CivilizationTechnologyPopulationStatus> technologyPopulation;
    std::vector<CivilizationTransformationStatus> transformations;

    std::vector<CivilizationResourceObservation> resources;
    std::vector<CivilizationStorageObservation> storages;
    std::vector<CivilizationFacilityObservation> facilities;
    std::vector<CivilizationDiscoveryObservation> recentDiscoveries;
};

inline TechniqueId techniqueFromCivilizationFact(const SocialFact& fact)
{
    // The sanitation-only boundary remains a covered subset while newer
    // techniques extend the observer range. Structural compatibility marker:
    // raw<=static_cast<int>(TechniqueId::DugSanitationPit)
    for(const auto& definition:TechnologyRegistry){
        const TechniqueId candidate=definition.legacyTechnique;
        if(factRepresentsTechnique(fact,candidate)) return candidate;
    }
    return TechniqueId::None;
}

// The active technology registry, not the highest persisted enum ordinal,
// owns which techniques can appear in the observation totals.
inline std::size_t civilizationObservedTechniqueSlot(TechniqueId technique)
{
    for(std::size_t i=0;i<TechnologyRegistry.size();++i){
        if(TechnologyRegistry[i].legacyTechnique==technique) return i;
    }
    return TechnologyRegistry.size();
}

inline CivilizationKnowledgeSource civilizationKnowledgeSource(
    const SocialFact& fact,
    const KnowledgeReceipt& receipt)
{
    if(receipt.source==MemorySource::ToldByOther) return CivilizationKnowledgeSource::Teaching;
    if(receipt.source==MemorySource::DirectWitness){
        return fact.subject==receipt.holder
            ? CivilizationKnowledgeSource::SelfDiscovery
            : CivilizationKnowledgeSource::DirectWitness;
    }
    return CivilizationKnowledgeSource::Unknown;
}

inline bool civilizationFactRecordsDiscovery(const SocialFact& fact)
{
    return fact.importance>=0.90;
}

inline const KnowledgeReceipt* earliestTechniqueReceipt(
    const SocialKnowledgeBook& socialKnowledge,
    CharacterId holder,
    TechniqueId technique,
    const SocialFact** outFact=nullptr)
{
    const KnowledgeReceipt* best=nullptr;
    const SocialFact* bestFact=nullptr;
    for(const KnowledgeReceipt& receipt:socialKnowledge.receipts()){
        if(receipt.holder!=holder) continue;
        const SocialFact* fact=socialKnowledge.findFact(receipt.factId);
        if(fact==nullptr || !factRepresentsTechnique(*fact,technique)) continue;
        // Reproducing an already-known technique leaves real work evidence,
        // not proof that this resident discovered or acquired it here.
        if(receipt.source==MemorySource::DirectWitness
           &&fact->subject==holder &&!civilizationFactRecordsDiscovery(*fact)) continue;
        if(best==nullptr || receipt.learnedMinute<best->learnedMinute ||
           (receipt.learnedMinute==best->learnedMinute && receipt.factId<best->factId)){
            best=&receipt;
            bestFact=fact;
        }
    }
    if(outFact!=nullptr) *outFact=bestFact;
    return best;
}

// Valid saved facility requirements can each carry up to INT_MAX units.
// Sum them in 64-bit and saturate so an abundant observed site never wraps a
// signed total negative or loses its real remaining requirement.
inline int addCivilizationObservationUnits(int total,int units)
{
    const std::int64_t sum=
        static_cast<std::int64_t>(total)+static_cast<std::int64_t>(units);
    return static_cast<int>(std::min<std::int64_t>(
        std::numeric_limits<int>::max(),std::max<std::int64_t>(0,sum)));
}

inline CivilizationItemObservation makeCivilizationItemObservation(const ItemStack& stack)
{
    return {stack.kind,stack.material,stack.quantity,stack.quality,stack.durability};
}

inline void sortCivilizationItems(std::vector<CivilizationItemObservation>& items)
{
    std::sort(items.begin(),items.end(),[](const auto& a,const auto& b){
        if(a.item!=b.item) return static_cast<int>(a.item)<static_cast<int>(b.item);
        if(a.material!=b.material) return static_cast<int>(a.material)<static_cast<int>(b.material);
        if(a.quality!=b.quality) return a.quality>b.quality;
        return a.durability>b.durability;
    });
}

inline ResidentCivilizationObservation buildResidentCivilizationObservation(
    const World& world,
    const SocialKnowledgeBook& socialKnowledge,
    const Character& character)
{
    ResidentCivilizationObservation dto;
    dto.residentId=character.id;
    dto.gatheringSkill=character.civilization.gatheringSkill;
    dto.craftingSkill=character.civilization.craftingSkill;
    dto.learningSkill=character.civilization.learningSkill;

    for(const ItemStack& stack:character.civilization.inventory.stacks()){
        if(stack.quantity<=0) continue;
        dto.totalInventoryUnits+=stack.quantity;
        dto.inventory.push_back(makeCivilizationItemObservation(stack));
        // Current Core policy: a valid personally owned wrap is worn by default.
        if(isWearablePrimitiveWrap(stack)
           && (!dto.hasWornGarment || stack.quality>dto.wornGarment.quality)){
            dto.hasWornGarment=true;
            dto.wornGarment=makeCivilizationItemObservation(stack);
        }
    }
    sortCivilizationItems(dto.inventory);

    for(const TechniqueKnowledge& knowledge:character.civilization.knowledge.all()){
        if(knowledge.technique==TechniqueId::None || knowledge.level==KnowledgeLevel::Unknown) continue;

        CivilizationTechniqueObservation observed;
        observed.technique=knowledge.technique;
        observed.level=knowledge.level;
        observed.confidence=knowledge.confidence;
        observed.successfulUses=knowledge.successfulUses;

        const SocialFact* fact=nullptr;
        const KnowledgeReceipt* receipt=earliestTechniqueReceipt(
            socialKnowledge,character.id,knowledge.technique,&fact);
        if(receipt!=nullptr && fact!=nullptr){
            observed.hasProvenance=true;
            observed.factId=fact->id;
            observed.originResidentId=fact->subject;
            observed.immediateSourceId=receipt->immediateSource;
            observed.source=civilizationKnowledgeSource(*fact,*receipt);
            observed.learnedMinute=receipt->learnedMinute;
            observed.hopCount=receipt->hopCount();
        }

        ++dto.knownTechniqueCount;
        if(static_cast<int>(knowledge.level)>=static_cast<int>(KnowledgeLevel::Reproducible)){
            ++dto.reproducibleTechniqueCount;
        }
        dto.techniques.push_back(observed);
    }

    std::sort(dto.techniques.begin(),dto.techniques.end(),[](const auto& a,const auto& b){
        return static_cast<int>(a.technique)<static_cast<int>(b.technique);
    });

    for(const CapabilityId capability:allCapabilityIds()){
        CivilizationCapabilityStatus status=
            observeCapabilityStatus(world,character,capability);
        if(status.available) ++dto.availableCapabilityCount;
        dto.capabilities.push_back(status);
    }

    for(const TechnologyDefinition& definition:TechnologyRegistry){
        CivilizationTechnologyStatus status=
            observeTechnologyStatus(world,character,definition.id);
        if(!status.discovered) continue;
        ++dto.knownTechnologyCount;
        if(status.operational) ++dto.operationalTechnologyCount;
        if(status.adopted) ++dto.adoptedTechnologyCount;
        dto.technologies.push_back(status);
    }

    for(const KnowledgeReceipt& receipt:socialKnowledge.receipts()){
        if(receipt.holder!=character.id) continue;
        const SocialFact* fact=socialKnowledge.findFact(receipt.factId);
        if(fact==nullptr) continue;
        const TechniqueId technique=techniqueFromCivilizationFact(*fact);
        if(technique==TechniqueId::None) continue;
        if(receipt.learnedMinute>dto.latestKnowledgeMinute ||
           (receipt.learnedMinute==dto.latestKnowledgeMinute &&
            static_cast<int>(technique)<static_cast<int>(dto.latestTechnique))){
            dto.latestKnowledgeMinute=receipt.learnedMinute;
            dto.latestTechnique=technique;
        }
    }

    return dto;
}

inline CivilizationStorageObservation makeCivilizationStorageObservation(const StorageSite& storage)
{
    CivilizationStorageObservation dto;
    dto.id=storage.id;
    dto.pos=storage.pos;
    for(const ItemStack& stack:storage.inventory.stacks()){
        if(stack.quantity<=0) continue;
        dto.totalUnits+=stack.quantity;
        dto.inventory.push_back(makeCivilizationItemObservation(stack));
    }
    sortCivilizationItems(dto.inventory);
    return dto;
}

inline CivilizationFacilityObservation makeCivilizationFacilityObservation(
    const ConstructedFacility& facility)
{
    CivilizationFacilityObservation dto;
    dto.id=facility.id;
    dto.kind=facility.kind;
    dto.state=facility.state;
    dto.pos=facility.pos;
    dto.initiatedBy=facility.initiatedBy;
    dto.lastWorkedBy=facility.lastWorkedBy;
    dto.startedMinute=facility.startedMinute;
    dto.completedMinute=facility.completedMinute;
    dto.constructionWork=facility.constructionWork;
    dto.requiredWork=facility.requiredWork;
    dto.buildingGrade=facility.buildingGrade;
    dto.improvementStep=facility.improvementStep;
    dto.nextComponent=improvementCost(facility);
    dto.shelterCapacity=facility.kind==FacilityKind::Shelter && facilityOperationalAndActive(facility)
        ? settlementCapacity(facility) : 0;
    dto.workProgress=facility.requiredWork>0.0
        ? std::max(0.0,std::min(1.0,facility.constructionWork/facility.requiredWork))
        : 0.0;
    dto.durability=facility.durability;
    dto.active=facility.active;
    dto.linkedStorage=facility.linkedStorage;
    dto.fuelUnits=facility.fuelUnits;
    dto.charcoalUnits=facility.charcoalUnits;
    dto.oreUnits=facility.oreUnits;
    dto.metalUnits=facility.metalUnits;
    dto.furnaceChargeMaterial=facility.furnaceChargeMaterial;
    dto.furnaceOutputMaterial=facility.furnaceOutputMaterial;
    dto.furnaceOutputPerCharge=facility.furnaceOutputPerCharge;
    dto.heatLevel=facility.heatLevel;
    dto.lit=facility.lit;
    dto.burnMinutesRemaining=facility.burnMinutesRemaining;
    dto.lastFireMinute=facility.lastFireMinute;
    dto.cropPlanted=facility.cropPlanted;
    dto.cropPlantedMinute=facility.cropPlantedMinute;
    dto.cropGrowth01=facility.cropGrowth01;
    dto.cropMoisture01=facility.cropMoisture01;
    dto.cropCare01=facility.cropCare01;
    dto.cropHarvestUnits=facility.cropHarvestUnits;
    dto.lastCultivationMinute=facility.lastCultivationMinute;
    dto.requirements.reserve(facility.requirements.size());
    for(const auto& requirement:facility.requirements){
        CivilizationFacilityRequirementObservation observed;
        observed.material=requirement.material;
        observed.required=requirement.required;
        observed.delivered=requirement.delivered;
        dto.requiredMaterialUnits=addCivilizationObservationUnits(
            dto.requiredMaterialUnits,std::max(0,requirement.required));
        dto.deliveredMaterialUnits=addCivilizationObservationUnits(
            dto.deliveredMaterialUnits,std::max(0,requirement.delivered));
        dto.requirements.push_back(observed);
    }
    return dto;
}

inline std::size_t livingTechniqueKnowerCount(
    const World& world,
    TechniqueId technique,
    KnowledgeLevel minimum=KnowledgeLevel::Observed)
{
    std::size_t count=0;
    for(const Character& character:world.characters){
        if(character.alive && character.civilization.knowledge.knowsAtLeast(technique,minimum)) ++count;
    }
    return count;
}

inline CivilizationWorldObservation buildCivilizationWorldObservation(
    const World& world,
    const SocialKnowledgeBook& socialKnowledge,
    std::size_t maxRecentDiscoveries=32,
    const CivilizationResourceObservationWindow* resourceWindow=nullptr)
{
    CivilizationWorldObservation dto;
    dto.minute=world.minute;

    // An old node can have a non-zero stale coordinate outside the camera.
    // Only IDs in visible generated terrain can enter the window from outside;
    // independent nodes stay at their own position.
    GeneratedResourceCompatibilityPositions compatibilityPositions;
    std::vector<ResourceNodeId> visiblePatchIds;
    if(resourceWindow!=nullptr){
        for(const auto& chunk:world.generatedNaturalChunks){
            if(!resourceWindow->containsChunk(chunk.coord)) continue;
            for(const auto& patch:chunk.resourcePatches) visiblePatchIds.push_back(patch.nodeId);
        }
        std::sort(visiblePatchIds.begin(),visiblePatchIds.end());
    }
    // Current saves use ID order; legacy reordered lists still work.
    auto visible=visiblePatchIds.begin();
    ResourceNodeId previousOutsideId=0;
    for(const ResourceNode& node:world.resourceNodes){
        // Aggregates always describe the whole authoritative world.
        ++dto.resourceNodeCount;
        // A valid save can hold several INT_MAX-sized nodes, so the guarded
        // int add below only runs when a 64-bit sum still fits; otherwise the
        // aggregate saturates instead of wrapping negative.
        const int resourceUnits=std::max(0,node.quantity);
        if(static_cast<std::int64_t>(dto.totalResourceUnits)+static_cast<std::int64_t>(resourceUnits)
           <=std::numeric_limits<int>::max()){
            dto.totalResourceUnits+=resourceUnits;
        }else{
            dto.totalResourceUnits=std::numeric_limits<int>::max();
        }
        if(node.quantity<=0) ++dto.depletedResourceNodeCount;

        // Coordinate-heavy resource DTOs are optional/windowed. This keeps Web
        // observation cost proportional to the visible area instead of the
        // entire materialized world while preserving global aggregate truth.
        if(resourceWindow!=nullptr && !resourceWindow->contains(node.pos)){
            if(node.id<previousOutsideId)
                visible=std::lower_bound(visiblePatchIds.begin(),visiblePatchIds.end(),node.id);
            else
                while(visible!=visiblePatchIds.end() && *visible<node.id) ++visible;
            previousOutsideId=node.id;
            if(visible==visiblePatchIds.end() || *visible!=node.id) continue;
        }
        GridPos position=node.pos;
        if(needsGeneratedResourceCompatibilityPosition(node)){
            if(compatibilityPositions.empty())
                findGeneratedResourceCompatibilityPositions(world,compatibilityPositions,
                    [](const ResourceNode&){return true;});
            position=generatedResourceCompatibilityPosition(node,compatibilityPositions);
        }else if(const auto* patch=findGeneratedNaturalResourcePatch(world,node)){
            position=patch->pos;
        }
        if(resourceWindow!=nullptr && !resourceWindow->contains(position)){
            continue;
        }

        CivilizationResourceObservation observed;
        observed.id=node.id;
        observed.pos=position;
        // Physical access can differ from the generated patch (e.g. a bank).
        // Reuse the recovered patch center without repeating the fallback scan.
        observed.hasAccessPos=node.id!=0 && resolveCivilizationResourceAccessAtKnownPosition(
            world,node.id,node.material,position,observed.accessPos);
        observed.material=node.material;
        observed.trees=node.trees;
        observed.ecologyMinute=node.ecologyMinute;
        observed.flower01=node.flower01;
        observed.fruit01=node.fruit01;
        observed.quantity=node.quantity;
        observed.maxQuantity=node.maxQuantity;
        observed.renewable=node.renewable;
        observed.regenerationPerDay=node.regenerationPerDay;
        dto.resources.push_back(observed);
    }
    std::sort(dto.resources.begin(),dto.resources.end(),[](const auto& a,const auto& b){return a.id<b.id;});

    for(const StorageSite& storage:world.storageSites){
        CivilizationStorageObservation observed=makeCivilizationStorageObservation(storage);
        dto.totalStoredUnits+=observed.totalUnits;
        dto.storages.push_back(std::move(observed));
        ++dto.storageSiteCount;
    }
    std::sort(dto.storages.begin(),dto.storages.end(),[](const auto& a,const auto& b){return a.id<b.id;});

    for(const ConstructedFacility& facility:world.facilities){
        dto.facilities.push_back(makeCivilizationFacilityObservation(facility));
        ++dto.facilityCount;
        switch(facility.state){
            case FacilityState::Planned: ++dto.plannedFacilityCount; break;
            case FacilityState::UnderConstruction: ++dto.underConstructionFacilityCount; break;
            case FacilityState::Operational: ++dto.operationalFacilityCount; break;
            case FacilityState::Ruined: break;
        }
    }
    std::sort(dto.facilities.begin(),dto.facilities.end(),[](const auto& a,const auto& b){return a.id<b.id;});

    // Legacy sanitation slot subset is still contained in this expanded count:
    // static_cast<std::size_t>(TechniqueId::DugSanitationPit)+1
    constexpr std::size_t TechniqueSlots=TechnologyRegistry.size();
    std::array<bool,TechniqueSlots> knownTypes{};
    std::array<bool,TechniqueSlots> reproducibleTypes{};
    for(const Character& character:world.characters){
        if(!character.alive) continue;
        for(const TechniqueKnowledge& knowledge:character.civilization.knowledge.all()){
            const std::size_t index=civilizationObservedTechniqueSlot(knowledge.technique);
            if(index>=TechniqueSlots || knowledge.level==KnowledgeLevel::Unknown) continue;
            knownTypes[index]=true;
            ++dto.knownTechniqueOwners;
            if(static_cast<int>(knowledge.level)>=static_cast<int>(KnowledgeLevel::Reproducible)){
                reproducibleTypes[index]=true;
                ++dto.reproducibleTechniqueOwners;
            }
        }
    }
    for(std::size_t i=0;i<TechniqueSlots;++i){
        if(knownTypes[i]) ++dto.uniqueKnownTechniqueTypes;
        if(reproducibleTypes[i]) ++dto.uniqueReproducibleTechniqueTypes;
    }

    dto.technologyPopulation.reserve(TechnologyRegistry.size());
    for(const TechnologyDefinition& definition:TechnologyRegistry){
        bool historicallyKnown=false;
        int factCount=0;
        int firstEvidenceMinute=-1;
        int latestEvidenceMinute=-1;
        for(const SocialFact& fact:socialKnowledge.facts()){
            if(!factRepresentsTechnique(fact,definition.legacyTechnique)) continue;
            historicallyKnown=true;
            ++factCount;
            if(firstEvidenceMinute<0 || fact.eventMinute<firstEvidenceMinute){
                firstEvidenceMinute=fact.eventMinute;
            }
            latestEvidenceMinute=std::max(latestEvidenceMinute,fact.eventMinute);
        }

        CivilizationTechnologyPopulationStatus populationStatus=
            observeTechnologyPopulationStatus(
                world,definition.id,historicallyKnown);
        populationStatus.historicalFactCount=factCount;
        populationStatus.firstEvidenceMinute=firstEvidenceMinute;
        populationStatus.latestEvidenceMinute=latestEvidenceMinute;
        switch(populationStatus.state){
            case TechnologyPopulationState::Common:
                ++dto.commonTechnologyCount;
                break;
            case TechnologyPopulationState::Declining:
                ++dto.decliningTechnologyCount;
                break;
            case TechnologyPopulationState::Lost:
                ++dto.lostTechnologyCount;
                break;
            default:
                break;
        }
        switch(populationStatus.adoptionState){
            case TechnologySocialAdoptionState::Established:
                ++dto.establishedTechnologyCount;
                break;
            case TechnologySocialAdoptionState::Contested:
                ++dto.contestedTechnologyCount;
                break;
            case TechnologySocialAdoptionState::Resisted:
                ++dto.resistedTechnologyCount;
                break;
            default:
                break;
        }
        dto.technologyPopulation.push_back(populationStatus);
    }

    dto.transformations=buildCivilizationTransformationStatuses(
        world,dto.technologyPopulation);
    dto.era=buildCivilizationEraObservation(world,dto.technologyPopulation,dto.transformations);
    for(const CivilizationTransformationStatus& transformation:dto.transformations){
        if(transformation.active) ++dto.activeTransformationCount;
    }

    constexpr std::size_t DiscoveryTechniqueSlots=TechnologyRegistry.size();
    std::array<int,DiscoveryTechniqueSlots> discoveryOrdinals{};

    for(const SocialFact& fact:socialKnowledge.facts()){
        const TechniqueId technique=techniqueFromCivilizationFact(fact);
        if(technique==TechniqueId::None) continue;
        ++dto.techniqueFactCount;

        if(!civilizationFactRecordsDiscovery(fact)) continue;

        const std::size_t techniqueIndex=civilizationObservedTechniqueSlot(technique);
        int discoveryOrdinal=1;
        if(techniqueIndex<discoveryOrdinals.size()){
            discoveryOrdinal=++discoveryOrdinals[techniqueIndex];
        }

        CivilizationDiscoveryObservation discovery;
        discovery.factId=fact.id;
        discovery.technique=technique;
        discovery.discovererId=fact.subject;
        discovery.minute=fact.eventMinute;
        discovery.discoveryOrdinal=discoveryOrdinal;
        discovery.rediscovery=discoveryOrdinal>1;
        if(const Character* character=findObservedCharacter(world,fact.subject)){
            discovery.discovererName=character->name;
        }
        for(const KnowledgeReceipt& receipt:socialKnowledge.receipts()){
            if(receipt.factId==fact.id) ++discovery.recipientCount;
        }
        discovery.livingKnowerCount=livingTechniqueKnowerCount(world,technique);
        dto.recentDiscoveries.push_back(std::move(discovery));
    }

    for(const KnowledgeReceipt& receipt:socialKnowledge.receipts()){
        const SocialFact* fact=socialKnowledge.findFact(receipt.factId);
        if(fact!=nullptr && techniqueFromCivilizationFact(*fact)!=TechniqueId::None){
            ++dto.transmissionReceiptCount;
        }
    }

    std::sort(dto.recentDiscoveries.begin(),dto.recentDiscoveries.end(),[](const auto& a,const auto& b){
        if(a.minute!=b.minute) return a.minute>b.minute;
        return a.factId>b.factId;
    });
    if(dto.recentDiscoveries.size()>maxRecentDiscoveries){
        dto.recentDiscoveries.resize(maxRecentDiscoveries);
    }

    return dto;
}

} // namespace lifelens
