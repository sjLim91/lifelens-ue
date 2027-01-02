#pragma once

#include <algorithm>
#include <cstdint>
#include <limits>
#include <string>
#include <vector>
#include "Ids.h"
#include "SmartObject.h"
#include "ArtifactModel.h"

namespace lifelens {

using ResourceNodeId = std::uint64_t;
using StorageId = std::uint64_t;

struct ItemStack {
    ItemKind kind=ItemKind::RawMaterial;
    MaterialKind material=MaterialKind::Unknown;
    int quantity=0;
    double quality=0.5;
    double durability=1.0;
};

inline bool isWearablePrimitiveWrap(const ItemStack& item)
{
    return item.kind==ItemKind::PrimitiveWrap && item.material==MaterialKind::Fiber
        && item.quantity>0 && item.durability>0.0;
}

class Inventory {
public:
    const std::vector<ItemStack>& stacks() const { return stacks_; }
    std::vector<PhysicalArtifact> artifacts;
    std::vector<ArtifactRecord> artifactRecords;

    int count(ItemKind kind,MaterialKind material,bool anyMaterial=false) const
    {
        // The save codec admits quality-split stacks of the same item. Their
        // signed int-valued sum must stay representable: accumulate in 64 bits
        // and saturate at INT_MAX instead of wrapping to a negative stock.
        std::int64_t total=0;
        for(const auto& stack:stacks_){
            if(stack.kind!=kind) continue;
            if(!anyMaterial && stack.material!=material) continue;
            total+=stack.quantity;
            if(total>=std::numeric_limits<int>::max())
                return std::numeric_limits<int>::max();
        }
        return static_cast<int>(total);
    }

    void add(ItemStack item)
    {
        if(item.quantity<=0) return;
        item.quality=clamp01(item.quality);
        item.durability=clamp01(item.durability);
        for(auto& stack:stacks_){
            if(stack.kind==item.kind && stack.material==item.material
               && near(stack.quality,item.quality) && near(stack.durability,item.durability)){
                stack.quantity+=item.quantity;
                return;
            }
        }
        stacks_.push_back(item);
    }

    bool remove(ItemKind kind,MaterialKind material,int quantity,bool anyMaterial=false)
    {
        if(quantity<=0) return true;
        if(count(kind,material,anyMaterial)<quantity) return false;
        int remaining=quantity;
        for(auto& stack:stacks_){
            if(remaining<=0) break;
            if(stack.kind!=kind) continue;
            if(!anyMaterial && stack.material!=material) continue;
            const int take=std::min(stack.quantity,remaining);
            stack.quantity-=take;
            remaining-=take;
        }
        stacks_.erase(std::remove_if(stacks_.begin(),stacks_.end(),[](const ItemStack& s){return s.quantity<=0;}),stacks_.end());
        return remaining==0;
    }

    bool removeExactOne(const ItemStack& item)
    {
        for(auto it=stacks_.begin();it!=stacks_.end();++it){
            if(it->quantity<=0 || it->kind!=item.kind || it->material!=item.material) continue;
            if(!near(it->quality,item.quality) || !near(it->durability,item.durability)) continue;
            --it->quantity;
            if(it->quantity<=0) stacks_.erase(it);
            return true;
        }
        return false;
    }

    bool transferTo(Inventory& target,ItemKind kind,MaterialKind material,int quantity,bool anyMaterial=false)
    {
        if(quantity<=0) return true;
        if(count(kind,material,anyMaterial)<quantity) return false;

        int remaining=quantity;
        std::vector<ItemStack> moved;
        for(const auto& stack:stacks_){
            if(remaining<=0) break;
            if(stack.kind!=kind) continue;
            if(!anyMaterial && stack.material!=material) continue;
            const int take=std::min(stack.quantity,remaining);
            ItemStack part=stack;
            part.quantity=take;
            moved.push_back(part);
            remaining-=take;
        }
        if(remaining!=0) return false;
        if(!remove(kind,material,quantity,anyMaterial)) return false;
        for(const auto& stack:moved) target.add(stack);
        return true;
    }

    int agePlantFoodOneDay(
        double freshnessLoss,
        double spoilThreshold=0.08)
    {
        const double loss=std::max(0.0,freshnessLoss);
        const double threshold=clamp01(spoilThreshold);
        std::int64_t spoiled=0;
        for(auto& stack:stacks_){
            if(stack.kind!=ItemKind::RawMaterial
               || stack.material!=MaterialKind::PlantFood
               || stack.quantity<=0) continue;
            stack.quality=clamp01(stack.quality-loss);
            if(stack.quality<=threshold){
                spoiled+=stack.quantity;
                stack.quantity=0;
            }
        }
        stacks_.erase(
            std::remove_if(
                stacks_.begin(),stacks_.end(),
                [](const ItemStack& stack){ return stack.quantity<=0; }),
            stacks_.end());
        return static_cast<int>(std::min<std::int64_t>(
            spoiled,std::numeric_limits<int>::max()));
    }

    double averagePlantFoodFreshness() const
    {
        std::int64_t units=0;
        double weighted=0.0;
        for(const auto& stack:stacks_){
            if(stack.kind!=ItemKind::RawMaterial
               || stack.material!=MaterialKind::PlantFood
               || stack.quantity<=0) continue;
            units+=stack.quantity;
            weighted+=stack.quality*static_cast<double>(stack.quantity);
        }
        return units>0 ? clamp01(weighted/static_cast<double>(units)) : 0.0;
    }

private:
    static double clamp01(double value){ return std::max(0.0,std::min(1.0,value)); }
    static bool near(double a,double b){ return a>b ? a-b<1e-9 : b-a<1e-9; }
    std::vector<ItemStack> stacks_;
};

inline int simpleContainerCount(const Inventory& inventory)
{
    // Container count saturates at INT_MAX and durable artifact carrying adds
    // on top of it, so keep the sum in 64 bits before clamping.
    std::int64_t capacity=inventory.count(
        ItemKind::SimpleContainer,MaterialKind::Unknown,true);
    for(const auto& a:inventory.artifacts)if(a.durability>0.02)
        capacity+=static_cast<int>(std::floor(measureArtifact(a.design).carrying));
    return static_cast<int>(std::min<std::int64_t>(
        capacity,std::numeric_limits<int>::max()));
}

inline int rawWaterUnitCount(const Inventory& inventory)
{
    return inventory.count(
        ItemKind::RawMaterial,
        MaterialKind::Water);
}

inline int portableWaterCount(const Inventory& inventory)
{
    // Each Water unit represents one filled SimpleContainer. Pairing is
    // inferred from counts so existing snapshot/item enums remain stable.
    return std::min(
        rawWaterUnitCount(inventory),
        simpleContainerCount(inventory));
}

inline int emptySimpleContainerCount(const Inventory& inventory)
{
    return std::max(
        0,
        simpleContainerCount(inventory)-rawWaterUnitCount(inventory));
}

inline bool consumePortableWater(Inventory& inventory,int quantity=1)
{
    if(quantity<=0) return true;
    if(portableWaterCount(inventory)<quantity) return false;
    // The container remains in inventory and becomes empty.
    return inventory.remove(
        ItemKind::RawMaterial,
        MaterialKind::Water,
        quantity);
}

inline bool canRepresentCivilizationStockSelection(
    const Inventory& inventory,
    ItemKind kind,
    MaterialKind material,
    int incoming,
    bool anyMaterial);

inline int remainingCivilizationStockSelectionCapacity(
    const Inventory& inventory,
    ItemKind kind,
    MaterialKind material,
    bool anyMaterial);

inline bool canTransferPortableWater(
    const Inventory& source,
    const Inventory& target,
    int quantity)
{
    if(quantity<=0) return true;
    // Apply the existing stock representability boundary to both parts of
    // the paired transfer before any count or inventory mutation. A full
    // recipient must not lose its valid state or debit just the container.
    if(!canRepresentCivilizationStockSelection(source,ItemKind::SimpleContainer,
            MaterialKind::Unknown,0,true)
       || !canRepresentCivilizationStockSelection(source,ItemKind::RawMaterial,
            MaterialKind::Water,0,false)
       || !canRepresentCivilizationStockSelection(target,ItemKind::SimpleContainer,
            MaterialKind::Unknown,quantity,true)
       || !canRepresentCivilizationStockSelection(target,ItemKind::RawMaterial,
            MaterialKind::Water,quantity,false)) return false;
    // Ordinary filled pairs alone can be transferred. Having the required
    // real ordinary containers and raw Water already proves capacity; do not
    // add unrelated personal structural carrier capacity to this count.
    return rawWaterUnitCount(source)>=quantity && source.count(
        ItemKind::SimpleContainer,MaterialKind::Unknown,true)>=quantity;
}

inline bool transferPortableWater(
    Inventory& source,
    Inventory& target,
    int quantity)
{
    if(quantity<=0) return true;
    if(!canTransferPortableWater(source,target,quantity)) return false;

    // Preflight both stacks before mutating either inventory. Water and its
    // physical container always move together.
    if(!source.transferTo(
            target,
            ItemKind::SimpleContainer,
            MaterialKind::Unknown,
            quantity,
            true)){
        return false;
    }
    if(!source.transferTo(
            target,
            ItemKind::RawMaterial,
            MaterialKind::Water,
            quantity)){
        // This should be unreachable after the preflight above. Roll the
        // container back defensively to preserve atomic water authority.
        target.transferTo(
            source,
            ItemKind::SimpleContainer,
            MaterialKind::Unknown,
            quantity,
            true);
        return false;
    }
    return true;
}

// Persistent identities within a wood node; no simulation RNG is consumed.
struct NaturalTreeState {
    int ordinal=0;
    int bornMinute=0;
    int remainingWood=0;
    int capacity=0;
    int felledMinute=-1;
    int generation=0;
};

struct ResourceNode {
    ResourceNodeId id=0;
    MaterialKind material=MaterialKind::Unknown;
    int quantity=0;
    int maxQuantity=0;
    bool renewable=false;
    int regenerationPerDay=0;
    GridPos pos{};

    std::vector<NaturalTreeState> trees;
    int ecologyMinute=0;
    double flower01=0.0;
    double fruit01=0.0;

    void ensureTrees()
    {
        if(material!=MaterialKind::Wood || !trees.empty() || maxQuantity<=0) return;
        int stock=quantity;
        for(int i=0;i<8;++i){
            const int capacity=maxQuantity/8+(i<maxQuantity%8 ? 1 : 0);
            const int remaining=std::min(stock,capacity);
            stock-=remaining;
            const int years=8+static_cast<int>((id^(static_cast<std::uint64_t>(i+1)*0x9e3779b97f4a7c15ULL))%48);
            // Initial birth dates belong to the world epoch, not first observation.
            trees.push_back({i,-years*365*1440,remaining,capacity,-1,0});
        }
    }

    // Plant reproductive signals are linear in standing stock at the last
    // ecology integration. Preserve that measured climate/season factor
    // when a committed debit changes the stock between integrations.
    void debitPlantAwareStock(int taken)
    {
        if(taken<=0) return;
        const int before=quantity;
        quantity-=taken;
        if(material!=MaterialKind::PlantFood && material!=MaterialKind::Fiber) return;
        if(quantity<=0){
            flower01=0.0;
            fruit01=0.0;
            return;
        }
        const double retained=static_cast<double>(quantity)/before;
        flower01*=retained;
        fruit01*=retained;
    }

    int harvest(int requested,Inventory& destination,double efficiency=1.0)
    {
        if(requested<=0 || quantity<=0 || efficiency<=0.0) return 0;
        const int capacity=std::max(1,static_cast<int>(static_cast<double>(requested)*std::max(0.1,efficiency)));
        const int taken=std::min(quantity,capacity);
        // Normal non-water Gather must be creditable before changing the
        // source or its trees. Use the existing signed selection boundary,
        // including quality-split stock; this is not a carrying-capacity rule.
        if(material!=MaterialKind::Water
           && !canRepresentCivilizationStockSelection(
               destination,ItemKind::RawMaterial,material,taken,false)) return 0;
        ensureTrees();
        int left=taken;
        for(auto& tree:trees){
            const int cut=std::min(left,tree.remainingWood);
            tree.remainingWood-=cut; left-=cut;
            if(cut>0 && tree.remainingWood==0) tree.felledMinute=ecologyMinute;
            if(left==0) break;
        }
        debitPlantAwareStock(taken);
        destination.add({ItemKind::RawMaterial,material,taken,0.5,1.0});
        return taken;
    }

    void regenerateDay()
    {
        if(!renewable || regenerationPerDay<=0 || maxQuantity<=quantity) return;
        ensureTrees();
        int growth=std::min(maxQuantity-quantity,regenerationPerDay);
        quantity+=growth;
        for(auto& tree:trees){
            const int added=std::min(growth,tree.capacity-tree.remainingWood);
            if(added>0 && tree.remainingWood==0){
                tree.bornMinute=ecologyMinute; ++tree.generation;
            }
            tree.remainingWood+=added; growth-=added;
            if(growth==0) break;
        }
    }
};

struct StorageSite {
    StorageId id=0;
    Inventory inventory;
    GridPos pos{};
};

enum class TechniqueId {
    None,
    SharpFlake,
    ChippedStoneTool,
    FireMaking,
    FiberCordage,
    SimpleContainer,
    DesignatedSanitationArea,
    DugSanitationPit,
    PrimitiveStorage,
    DiggingStick,
    StoneHammer,
    CopperSmelting,
    // Appended to preserve every persisted primitive-technique ordinal.
    Cultivation,
    TinSmelting,
    BronzeAlloying,
    BronzeAxe,
    BronzePick,
    PrimitiveWrap
};

enum class KnowledgeLevel : int {
    Unknown=0,
    Observed=1,
    Hypothesized=2,
    Understood=3,
    Reproducible=4,
    Practiced=5,
    Mastered=6
};

struct TechniqueKnowledge {
    TechniqueId technique=TechniqueId::None;
    KnowledgeLevel level=KnowledgeLevel::Unknown;
    double confidence=0.0;
    int successfulUses=0;
};

class KnowledgeState {
public:
    KnowledgeLevel level(TechniqueId technique) const
    {
        const TechniqueKnowledge* record=find(technique);
        return record ? record->level : KnowledgeLevel::Unknown;
    }

    double confidence(TechniqueId technique) const
    {
        const TechniqueKnowledge* record=find(technique);
        return record ? record->confidence : 0.0;
    }

    bool knowsAtLeast(TechniqueId technique,KnowledgeLevel minimum) const
    {
        return static_cast<int>(level(technique))>=static_cast<int>(minimum);
    }

    void learn(TechniqueId technique,KnowledgeLevel newLevel,double newConfidence)
    {
        if(technique==TechniqueId::None) return;
        TechniqueKnowledge* record=findMutable(technique);
        if(!record){
            records_.push_back({technique,newLevel,clamp01(newConfidence),0});
            return;
        }
        if(static_cast<int>(newLevel)>static_cast<int>(record->level)) record->level=newLevel;
        record->confidence=std::max(record->confidence,clamp01(newConfidence));
    }

    void recordSuccessfulUse(TechniqueId technique)
    {
        TechniqueKnowledge* record=findMutable(technique);
        if(!record) return;
        ++record->successfulUses;
        if(record->successfulUses>=3 && record->level==KnowledgeLevel::Reproducible) record->level=KnowledgeLevel::Practiced;
        if(record->successfulUses>=12 && record->level==KnowledgeLevel::Practiced) record->level=KnowledgeLevel::Mastered;
        record->confidence=clamp01(record->confidence+0.03);
    }

    const std::vector<TechniqueKnowledge>& all() const { return records_; }

private:
    static double clamp01(double value){ return std::max(0.0,std::min(1.0,value)); }
    const TechniqueKnowledge* find(TechniqueId technique) const
    {
        for(const auto& record:records_) if(record.technique==technique) return &record;
        return nullptr;
    }
    TechniqueKnowledge* findMutable(TechniqueId technique)
    {
        for(auto& record:records_) if(record.technique==technique) return &record;
        return nullptr;
    }
    std::vector<TechniqueKnowledge> records_;
};

enum class ExperimentKind {
    StrikeStone,
    HaftSharpFlake,
    FrictionWood,
    TwistFiber,
    ShapeClay,
    DesignateSanitationArea,
    DigSanitationPit,
    OrganizeStockpile,
    ShapeDiggingStick,
    HaftStoneHammer,
    SmeltCopperOre,
    CultivatePlantFood,
    SmeltTinOre,
    AlloyBronze,
    CastBronzeAxe,
    CastBronzePick,
    WeavePrimitiveWrap,
    ComposeMaterials,
    RepairArtifact,
    RecordArtifact,
    HeatWithArtifact,
    ReadArtifactRecord
};

enum class CivilizationEventType {
    Gathered,
    Stored,
    ExperimentFailed,
    Discovered,
    Crafted,
    // Appended to preserve the numeric values of existing persisted/debug
    // event kinds. Retrieval moves already-stored authority back to a resident.
    Retrieved,
    // Appended for Core-authored frontier search. The event is emitted only
    // after a resident physically reaches an unexplored chunk and materializes it.
    Explored,
    // Appended for C3-E. A successful experiment becomes Rediscovered only
    // when the technique has older historical evidence and no other living
    // resident currently retains that knowledge.
    Rediscovered,
    Hunted,
    HuntFailed
};

struct CivilizationEvent {
    CivilizationEventType type=CivilizationEventType::Gathered;
    CharacterId actor=0;
    TechniqueId technique=TechniqueId::None;
    MaterialKind material=MaterialKind::Unknown;
    ItemKind item=ItemKind::RawMaterial;
    int quantity=0;
};

struct ExperimentContext {
    std::uint64_t worldSeed=1;
    CharacterId actor=0;
    std::uint64_t attemptIndex=0;
    ExperimentKind kind=ExperimentKind::StrikeStone;
    MaterialKind material=MaterialKind::Unknown;
    double learningSkill=0.5;
    double curiosity=0.5;
    double patience=0.5;
    bool sanitationProblemRecognized=false;
    bool sanitationSiteAvailable=false;
    bool sanitationPitCandidateAvailable=false;
    bool storageProblemRecognized=false;
    bool smeltingOpportunityAvailable=false;
    bool cultivationOpportunityAvailable=false;
};

struct ExperimentResult {
    bool attempted=false;
    bool success=false;
    double roll=1.0;
    double successChance=0.0;
    TechniqueId discovered=TechniqueId::None;
    bool producedItem=false;
    ItemStack output{};
    CivilizationEvent event{};
};

struct Ingredient {
    ItemKind kind=ItemKind::RawMaterial;
    MaterialKind material=MaterialKind::Unknown;
    int quantity=0;
    bool anyMaterial=false;
};

struct TechniqueRecipe {
    TechniqueId technique=TechniqueId::None;
    std::vector<Ingredient> inputs;
    bool producesItem=false;
    ItemKind outputKind=ItemKind::RawMaterial;
    MaterialKind outputMaterial=MaterialKind::Unknown;
    int outputQuantity=0;
};

inline TechniqueRecipe techniqueRecipe(TechniqueId technique)
{
    switch(technique){
        case TechniqueId::SharpFlake:
            return {technique,{{ItemKind::RawMaterial,MaterialKind::Flint,2,false}},true,ItemKind::SharpFlake,MaterialKind::Flint,1};
        case TechniqueId::ChippedStoneTool:
            return {technique,{{ItemKind::SharpFlake,MaterialKind::Unknown,1,true},{ItemKind::RawMaterial,MaterialKind::Wood,1,false}},true,ItemKind::StoneCuttingTool,MaterialKind::Flint,1};
        case TechniqueId::FireMaking:
            return {technique,{{ItemKind::RawMaterial,MaterialKind::Wood,2,false}},false,ItemKind::FuelBundle,MaterialKind::Wood,0};
        case TechniqueId::FiberCordage:
            return {technique,{{ItemKind::RawMaterial,MaterialKind::Fiber,2,false}},true,ItemKind::Cordage,MaterialKind::Fiber,1};
        case TechniqueId::SimpleContainer:
            return {technique,{{ItemKind::RawMaterial,MaterialKind::Clay,3,false}},true,ItemKind::SimpleContainer,MaterialKind::Clay,1};
        case TechniqueId::DiggingStick:
            return {technique,{{ItemKind::RawMaterial,MaterialKind::Wood,2,false}},true,ItemKind::DiggingStick,MaterialKind::Wood,1};
        case TechniqueId::StoneHammer:
            return {technique,{{ItemKind::RawMaterial,MaterialKind::Stone,2,false},{ItemKind::RawMaterial,MaterialKind::Wood,1,false},{ItemKind::Cordage,MaterialKind::Fiber,1,false}},true,ItemKind::StoneHammer,MaterialKind::Stone,1};
        case TechniqueId::CopperSmelting:
            return {technique,{{ItemKind::RawMaterial,MaterialKind::CopperOre,1,false},{ItemKind::RawMaterial,MaterialKind::Charcoal,1,false}},true,ItemKind::RawMaterial,MaterialKind::CopperMetal,1};
        case TechniqueId::TinSmelting:
            return {technique,{{ItemKind::RawMaterial,MaterialKind::TinOre,1,false},{ItemKind::RawMaterial,MaterialKind::Charcoal,1,false}},true,ItemKind::RawMaterial,MaterialKind::TinMetal,1};
        case TechniqueId::BronzeAlloying:
            return {technique,{{ItemKind::RawMaterial,MaterialKind::CopperMetal,2,false},{ItemKind::RawMaterial,MaterialKind::TinMetal,1,false},{ItemKind::RawMaterial,MaterialKind::Charcoal,1,false}},true,ItemKind::RawMaterial,MaterialKind::Bronze,3};
        case TechniqueId::BronzeAxe:
            return {technique,{{ItemKind::RawMaterial,MaterialKind::Bronze,2,false},{ItemKind::RawMaterial,MaterialKind::Wood,1,false},{ItemKind::Cordage,MaterialKind::Fiber,1,false}},true,ItemKind::BronzeAxe,MaterialKind::Bronze,1};
        case TechniqueId::BronzePick:
            return {technique,{{ItemKind::RawMaterial,MaterialKind::Bronze,2,false},{ItemKind::RawMaterial,MaterialKind::Wood,1,false},{ItemKind::Cordage,MaterialKind::Fiber,1,false}},true,ItemKind::BronzePick,MaterialKind::Bronze,1};
        case TechniqueId::PrimitiveWrap:
            return {technique,{{ItemKind::RawMaterial,MaterialKind::Fiber,2,false},
                {ItemKind::Cordage,MaterialKind::Fiber,1,false}},true,
                ItemKind::PrimitiveWrap,MaterialKind::Fiber,1};
        case TechniqueId::Cultivation:
            // Experimentation consumes one edible plant unit as seed stock.
            // Production itself belongs to CultivatedPlot authority.
            return {technique,{{ItemKind::RawMaterial,MaterialKind::PlantFood,1,false}},false,ItemKind::RawMaterial,MaterialKind::Unknown,0};
        case TechniqueId::DesignatedSanitationArea:
        case TechniqueId::DugSanitationPit:
        case TechniqueId::PrimitiveStorage:
            return {technique,{},false,ItemKind::RawMaterial,MaterialKind::Unknown,0};
        case TechniqueId::None:
        default:
            return {};
    }
}

// The legacy SharpFlake experiment already produces either ordinary Stone or
// Flint. Both valid variants satisfy a generic technique output objective;
// explicit material-specific inventory queries retain their existing semantics.
inline bool techniqueOutputHasStoneFlintVariants(const TechniqueRecipe& recipe)
{
    return (recipe.technique==TechniqueId::SharpFlake && recipe.outputKind==ItemKind::SharpFlake)
        || (recipe.technique==TechniqueId::ChippedStoneTool && recipe.outputKind==ItemKind::StoneCuttingTool);
}

inline int techniqueOutputStock(const Inventory& inventory,const TechniqueRecipe& recipe)
{
    if(!techniqueOutputHasStoneFlintVariants(recipe))
        return inventory.count(recipe.outputKind,recipe.outputMaterial,recipe.outputMaterial==MaterialKind::Unknown);
    // The additional valid material must not introduce signed overflow in the
    // existing int-valued stock query. No inventory or capacity is changed.
    std::int64_t total=0;
    for(const auto& stack:inventory.stacks()){
        if(stack.kind!=recipe.outputKind || stack.quantity<=0
           || (stack.material!=MaterialKind::Stone && stack.material!=MaterialKind::Flint)) continue;
        total+=stack.quantity;
        if(total>=std::numeric_limits<int>::max())return std::numeric_limits<int>::max();
    }
    return static_cast<int>(total);
}

inline MaterialKind techniquePaidOutputMaterial(const TechniqueRecipe& recipe,const Inventory& inventory)
{
    if(recipe.technique==TechniqueId::ChippedStoneTool){
        // The existing any-material ingredient consumes the first matching
        // flake. Observe that exact stack before paying it, not a preferred
        // alternative or a new recipe selection. Unrecognized legacy values
        // retain the existing adapter result rather than inferring material.
        for(const auto& stack:inventory.stacks()){
            if(stack.kind!=ItemKind::SharpFlake || stack.quantity<=0)continue;
            if(stack.material==MaterialKind::Stone || stack.material==MaterialKind::Flint)
                return stack.material;
            break;
        }
    }
    return recipe.outputMaterial;
}

// A craft/experiment credit must remain inside the existing representable
// int-valued stock selection before any ingredient is paid or a success is
// recorded. Same boundary as ResourceNode::harvest and storage transfer;
// this is not a carrying-capacity or output-quantity rule.
inline bool canRepresentRecipeOutputStock(
    const Inventory& inventory,
    const TechniqueRecipe& recipe,
    MaterialKind outputMaterial)
{
    return !recipe.producesItem || recipe.outputQuantity<=0
        || canRepresentCivilizationStockSelection(
            inventory,
            recipe.outputKind,
            outputMaterial,
            recipe.outputQuantity,
            false);
}

inline bool hasIngredients(const Inventory& inventory,const std::vector<Ingredient>& inputs)
{
    for(const auto& input:inputs){
        if(input.quantity<=0) continue;
        if(inventory.count(input.kind,input.material,input.anyMaterial)<input.quantity) return false;
    }
    return true;
}

inline bool consumeIngredients(Inventory& inventory,const std::vector<Ingredient>& inputs)
{
    if(!hasIngredients(inventory,inputs)) return false;
    for(const auto& input:inputs){
        if(input.quantity<=0) continue;
        if(!inventory.remove(input.kind,input.material,input.quantity,input.anyMaterial)) return false;
    }
    return true;
}

inline TechniqueId experimentTechnique(ExperimentKind kind)
{
    switch(kind){
        case ExperimentKind::StrikeStone: return TechniqueId::SharpFlake;
        case ExperimentKind::HaftSharpFlake: return TechniqueId::ChippedStoneTool;
        case ExperimentKind::FrictionWood: return TechniqueId::FireMaking;
        case ExperimentKind::TwistFiber: return TechniqueId::FiberCordage;
        case ExperimentKind::ShapeClay: return TechniqueId::SimpleContainer;
        case ExperimentKind::DesignateSanitationArea: return TechniqueId::DesignatedSanitationArea;
        case ExperimentKind::DigSanitationPit: return TechniqueId::DugSanitationPit;
        case ExperimentKind::OrganizeStockpile: return TechniqueId::PrimitiveStorage;
        case ExperimentKind::ShapeDiggingStick: return TechniqueId::DiggingStick;
        case ExperimentKind::HaftStoneHammer: return TechniqueId::StoneHammer;
        case ExperimentKind::SmeltCopperOre: return TechniqueId::CopperSmelting;
        case ExperimentKind::CultivatePlantFood: return TechniqueId::Cultivation;
        case ExperimentKind::SmeltTinOre: return TechniqueId::TinSmelting;
        case ExperimentKind::AlloyBronze: return TechniqueId::BronzeAlloying;
        case ExperimentKind::CastBronzeAxe: return TechniqueId::BronzeAxe;
        case ExperimentKind::CastBronzePick: return TechniqueId::BronzePick;
        case ExperimentKind::WeavePrimitiveWrap: return TechniqueId::PrimitiveWrap;
        default: return TechniqueId::None;
    }
}

inline std::uint64_t civilizationMix(std::uint64_t value)
{
    value+=0x9e3779b97f4a7c15ULL;
    value=(value^(value>>30))*0xbf58476d1ce4e5b9ULL;
    value=(value^(value>>27))*0x94d049bb133111ebULL;
    return value^(value>>31);
}

inline double civilizationRoll(const ExperimentContext& context)
{
    std::uint64_t value=context.worldSeed ? context.worldSeed : 1;
    value=civilizationMix(value^context.actor);
    value=civilizationMix(value^(static_cast<std::uint64_t>(context.kind)+1ULL)*0x9e3779b97f4a7c15ULL);
    value=civilizationMix(value^(static_cast<std::uint64_t>(context.material)+1ULL)*0xbf58476d1ce4e5b9ULL);
    value=civilizationMix(value^context.attemptIndex*0x94d049bb133111ebULL);
    const std::uint64_t mantissa=value>>11;
    return static_cast<double>(mantissa)*(1.0/9007199254740992.0);
}

inline double experimentBaseChance(ExperimentKind kind,MaterialKind material)
{
    switch(kind){
        case ExperimentKind::StrikeStone:
            if(material==MaterialKind::Flint) return 0.42;
            if(material==MaterialKind::Stone) return 0.24;
            return 0.0;
        case ExperimentKind::HaftSharpFlake: return material==MaterialKind::Wood ? 0.28 : 0.0;
        case ExperimentKind::FrictionWood: return material==MaterialKind::Wood ? 0.15 : 0.0;
        case ExperimentKind::TwistFiber: return material==MaterialKind::Fiber ? 0.34 : 0.0;
        case ExperimentKind::WeavePrimitiveWrap: return material==MaterialKind::Fiber ? 0.28 : 0.0;
        case ExperimentKind::ShapeClay: return material==MaterialKind::Clay ? 0.30 : 0.0;
        case ExperimentKind::ShapeDiggingStick: return material==MaterialKind::Wood ? 0.29 : 0.0;
        case ExperimentKind::HaftStoneHammer: return material==MaterialKind::Stone ? 0.24 : 0.0;
        case ExperimentKind::SmeltCopperOre: return material==MaterialKind::CopperOre ? 0.18 : 0.0;
        case ExperimentKind::SmeltTinOre: return material==MaterialKind::TinOre ? 0.20 : 0.0;
        case ExperimentKind::AlloyBronze: return material==MaterialKind::Bronze ? 0.16 : 0.0;
        case ExperimentKind::CastBronzeAxe: return material==MaterialKind::Bronze ? 0.26 : 0.0;
        case ExperimentKind::CastBronzePick: return material==MaterialKind::Bronze ? 0.24 : 0.0;
        case ExperimentKind::CultivatePlantFood: return material==MaterialKind::PlantFood ? 0.22 : 0.0;
        case ExperimentKind::DesignateSanitationArea: return material==MaterialKind::Unknown ? 0.32 : 0.0;
        case ExperimentKind::DigSanitationPit: return material==MaterialKind::Unknown ? 0.28 : 0.0;
        case ExperimentKind::OrganizeStockpile: return material==MaterialKind::Unknown ? 0.34 : 0.0;
        default: return 0.0;
    }
}

inline double clampCivilization01(double value)
{
    return std::max(0.0,std::min(1.0,value));
}

inline TechniqueRecipe experimentRecipe(const ExperimentContext& context)
{
    TechniqueRecipe recipe=techniqueRecipe(experimentTechnique(context.kind));
    if(context.kind==ExperimentKind::StrikeStone && context.material==MaterialKind::Stone){
        recipe.inputs={{ItemKind::RawMaterial,MaterialKind::Stone,2,false}};
        recipe.outputMaterial=MaterialKind::Stone;
    }
    if(context.kind==ExperimentKind::HaftSharpFlake){
        recipe.inputs={{ItemKind::SharpFlake,MaterialKind::Unknown,1,true},{ItemKind::RawMaterial,MaterialKind::Wood,1,false}};
    }
    return recipe;
}

inline bool experimentPrerequisitesMet(const ExperimentContext& context,const KnowledgeState& knowledge)
{
    if(context.kind==ExperimentKind::HaftSharpFlake){
        return knowledge.knowsAtLeast(TechniqueId::SharpFlake,KnowledgeLevel::Reproducible);
    }
    if(context.kind==ExperimentKind::ShapeDiggingStick){
        return knowledge.knowsAtLeast(TechniqueId::SharpFlake,KnowledgeLevel::Reproducible);
    }
    if(context.kind==ExperimentKind::WeavePrimitiveWrap){
        // More complex woven structures require demonstrated, practiced
        // cordage work rather than a free technology timer.
        return knowledge.knowsAtLeast(TechniqueId::FiberCordage,KnowledgeLevel::Practiced);
    }
    if(context.kind==ExperimentKind::HaftStoneHammer){
        return knowledge.knowsAtLeast(TechniqueId::ChippedStoneTool,KnowledgeLevel::Reproducible)
            && knowledge.knowsAtLeast(TechniqueId::FiberCordage,KnowledgeLevel::Reproducible);
    }
    if(context.kind==ExperimentKind::SmeltCopperOre){
        return context.smeltingOpportunityAvailable
            && knowledge.knowsAtLeast(TechniqueId::FireMaking,KnowledgeLevel::Reproducible)
            && knowledge.knowsAtLeast(TechniqueId::StoneHammer,KnowledgeLevel::Reproducible)
            && knowledge.knowsAtLeast(TechniqueId::SimpleContainer,KnowledgeLevel::Reproducible);
    }
    if(context.kind==ExperimentKind::SmeltTinOre){
        return context.smeltingOpportunityAvailable
            && knowledge.knowsAtLeast(TechniqueId::CopperSmelting,KnowledgeLevel::Reproducible);
    }
    if(context.kind==ExperimentKind::AlloyBronze){
        return context.smeltingOpportunityAvailable
            && knowledge.knowsAtLeast(TechniqueId::CopperSmelting,KnowledgeLevel::Reproducible)
            && knowledge.knowsAtLeast(TechniqueId::TinSmelting,KnowledgeLevel::Reproducible);
    }
    if(context.kind==ExperimentKind::CastBronzeAxe){
        return knowledge.knowsAtLeast(TechniqueId::BronzeAlloying,KnowledgeLevel::Reproducible)
            && knowledge.knowsAtLeast(TechniqueId::ChippedStoneTool,KnowledgeLevel::Reproducible)
            && knowledge.knowsAtLeast(TechniqueId::FiberCordage,KnowledgeLevel::Reproducible);
    }
    if(context.kind==ExperimentKind::CastBronzePick){
        return knowledge.knowsAtLeast(TechniqueId::BronzeAlloying,KnowledgeLevel::Reproducible)
            && knowledge.knowsAtLeast(TechniqueId::StoneHammer,KnowledgeLevel::Reproducible)
            && knowledge.knowsAtLeast(TechniqueId::FiberCordage,KnowledgeLevel::Reproducible);
    }
    if(context.kind==ExperimentKind::CultivatePlantFood){
        return context.cultivationOpportunityAvailable
            && knowledge.knowsAtLeast(
                TechniqueId::DiggingStick,KnowledgeLevel::Reproducible);
    }
    if(context.kind==ExperimentKind::DesignateSanitationArea){
        return context.sanitationProblemRecognized && context.sanitationSiteAvailable;
    }
    if(context.kind==ExperimentKind::DigSanitationPit){
        return context.sanitationPitCandidateAvailable
            && knowledge.knowsAtLeast(
                TechniqueId::DesignatedSanitationArea,KnowledgeLevel::Reproducible);
    }
    if(context.kind==ExperimentKind::OrganizeStockpile){
        return context.storageProblemRecognized;
    }
    return true;
}

inline ExperimentResult attemptExperiment(
    const ExperimentContext& context,
    Inventory& inventory,
    KnowledgeState& knowledge)
{
    ExperimentResult result;
    result.discovered=experimentTechnique(context.kind);
    result.event.actor=context.actor;
    result.event.technique=result.discovered;
    result.event.material=context.material;

    if(context.actor==0 || result.discovered==TechniqueId::None) return result;
    if(!experimentPrerequisitesMet(context,knowledge)) return result;

    TechniqueRecipe recipe=experimentRecipe(context);
    if(!hasIngredients(inventory,recipe.inputs)) return result;

    const double base=experimentBaseChance(context.kind,context.material);
    if(base<=0.0) return result;

    const auto outputMaterial=techniquePaidOutputMaterial(recipe,inventory);
    if(!canRepresentRecipeOutputStock(inventory,recipe,outputMaterial))
        return result;

    result.attempted=true;
    result.roll=civilizationRoll(context);
    result.successChance=clampCivilization01(
        base
        +clampCivilization01(context.learningSkill)*0.22
        +clampCivilization01(context.curiosity)*0.12
        +clampCivilization01(context.patience)*0.08);

    consumeIngredients(inventory,recipe.inputs);

    if(result.roll>=result.successChance){
        knowledge.learn(result.discovered,KnowledgeLevel::Hypothesized,0.30);
        result.event.type=CivilizationEventType::ExperimentFailed;
        return result;
    }

    result.success=true;
    knowledge.learn(result.discovered,KnowledgeLevel::Reproducible,0.72+0.20*(1.0-result.roll));
    knowledge.recordSuccessfulUse(result.discovered);
    result.event.type=CivilizationEventType::Discovered;

    if(recipe.producesItem && recipe.outputQuantity>0){
        result.producedItem=true;
        result.output={recipe.outputKind,outputMaterial,recipe.outputQuantity,0.45+0.35*context.learningSkill,1.0};
        inventory.add(result.output);
        result.event.item=result.output.kind;
        result.event.quantity=result.output.quantity;
    }
    return result;
}

// Legacy registry recipes are compatibility adapters: they still require
// personal technique knowledge and their full physical input bill. An artifact
// does not grant a TechniqueId, and a familiar item name is never an unlock.
struct TechniqueCapabilityAdapter {
    TechniqueRecipe recipe;
    ToolCapability function=ToolCapability::None;
    bool knowledgeQualified=false;
    bool inputsAvailable=false;
};
inline TechniqueCapabilityAdapter inspectTechniqueCapability(
    TechniqueId technique,const Inventory& inventory,const KnowledgeState& knowledge)
{
    TechniqueCapabilityAdapter a;a.recipe=techniqueRecipe(technique);
    a.function=itemCapability(a.recipe.outputKind);
    a.knowledgeQualified=knowledge.knowsAtLeast(technique,KnowledgeLevel::Reproducible);
    a.inputsAvailable=a.recipe.technique!=TechniqueId::None&&hasIngredients(inventory,a.recipe.inputs);
    return a;
}

struct CraftResult {
    bool success=false;
    ItemStack output{};
    CivilizationEvent event{};
};

inline CraftResult reproduceTechnique(
    CharacterId actor,
    TechniqueId technique,
    Inventory& inventory,
    KnowledgeState& knowledge,
    double skill=0.5)
{
    CraftResult result;
    result.event.actor=actor;
    result.event.technique=technique;
    if(actor==0 || !knowledge.knowsAtLeast(technique,KnowledgeLevel::Reproducible)) return result;

    const auto adapter=inspectTechniqueCapability(technique,inventory,knowledge);
    if(!adapter.knowledgeQualified ||!adapter.inputsAvailable)return result;
    const TechniqueRecipe& recipe=adapter.recipe;
    const auto outputMaterial=techniquePaidOutputMaterial(recipe,inventory);
    if(!canRepresentRecipeOutputStock(inventory,recipe,outputMaterial))
        return result;
    if(!consumeIngredients(inventory,recipe.inputs)) return result;

    result.success=true;
    result.event.type=CivilizationEventType::Crafted;
    knowledge.recordSuccessfulUse(technique);
    if(recipe.producesItem && recipe.outputQuantity>0){
        result.output={recipe.outputKind,outputMaterial,recipe.outputQuantity,0.50+0.35*clampCivilization01(skill),1.0};
        inventory.add(result.output);
        result.event.item=result.output.kind;
        result.event.material=result.output.material;
        result.event.quantity=result.output.quantity;
    }
    return result;
}

struct IndividualCivilizationState {
    CharacterId character=0;
    Inventory inventory;
    KnowledgeState knowledge;
    ArtifactLearning invention;
    double gatheringSkill=0.5;
    double craftingSkill=0.5;
    double learningSkill=0.5;
};

inline CivilizationEvent gatherResource(
    IndividualCivilizationState& individual,
    ResourceNode& node,
    int requested)
{
    CivilizationEvent event;
    event.type=CivilizationEventType::Gathered;
    event.actor=individual.character;
    event.material=node.material;
    event.item=ItemKind::RawMaterial;
    const double efficiency=0.75+0.5*clampCivilization01(individual.gatheringSkill);

    if(node.material==MaterialKind::Water){
        const int emptyContainers=emptySimpleContainerCount(individual.inventory);
        if(requested<=0 || node.quantity<=0 || emptyContainers<=0) return event;

        const int skillCapacity=std::max(
            1,
            static_cast<int>(
                static_cast<double>(requested)*std::max(0.1,efficiency)));
        const int stockHeadroom=remainingCivilizationStockSelectionCapacity(
            individual.inventory,ItemKind::RawMaterial,MaterialKind::Water,false);
        if(stockHeadroom<=0) return event;
        const int taken=std::min({
            node.quantity,
            skillCapacity,
            emptyContainers,
            stockHeadroom
        });
        if(taken<=0) return event;

        node.quantity-=taken;
        individual.inventory.add({
            ItemKind::RawMaterial,
            MaterialKind::Water,
            taken,
            0.5,
            1.0
        });
        event.quantity=taken;
        return event;
    }

    event.quantity=node.harvest(
        requested,
        individual.inventory,
        efficiency);
    return event;
}

inline bool canRepresentCivilizationStockSelection(
    const Inventory& inventory,
    ItemKind kind,
    MaterialKind material,
    int incoming,
    bool anyMaterial)
{
    const std::int64_t limit=
        static_cast<std::int64_t>(std::numeric_limits<int>::max())-incoming;
    std::int64_t units=0;
    for(const auto& stack:inventory.stacks()){
        if(stack.kind!=kind || (!anyMaterial && stack.material!=material)) continue;
        units+=stack.quantity;
        if(units>limit) return false;
    }
    return true;
}

// Largest positive amount one stock selection can still accept without its
// signed int count exceeding INT_MAX. Zero means the stock already fills the
// representable selection, so no incoming unit may be credited. Same boundary
// as canRepresentCivilizationStockSelection, used to cap real material moved
// out of a facility or resource node without evaporating the remainder.
inline int remainingCivilizationStockSelectionCapacity(
    const Inventory& inventory,
    ItemKind kind,
    MaterialKind material,
    bool anyMaterial)
{
    const std::int64_t limit=
        static_cast<std::int64_t>(std::numeric_limits<int>::max());
    std::int64_t units=0;
    for(const auto& stack:inventory.stacks()){
        if(stack.kind!=kind || (!anyMaterial && stack.material!=material)) continue;
        units+=stack.quantity;
        if(units>=limit) return 0;
    }
    return static_cast<int>(limit-units);
}

inline bool transferCivilizationStorageStock(
    Inventory& source,
    Inventory& destination,
    ItemKind kind,
    MaterialKind material,
    int quantity,
    bool anyMaterial)
{
    // The corresponding Inventory::count aggregates signed units, including
    // quality-split stacks. Reject unrepresentable stock before either side
    // changes; no partial debit or new gameplay capacity is introduced.
    if(quantity>0
       && (!canRepresentCivilizationStockSelection(source,kind,material,0,anyMaterial)
           || !canRepresentCivilizationStockSelection(
               destination,kind,material,quantity,anyMaterial))) return false;
    return source.transferTo(destination,kind,material,quantity,anyMaterial);
}

inline CivilizationEvent storeItems(
    IndividualCivilizationState& individual,
    StorageSite& storage,
    ItemKind kind,
    MaterialKind material,
    int quantity,
    bool anyMaterial=false)
{
    CivilizationEvent event;
    event.type=CivilizationEventType::Stored;
    event.actor=individual.character;
    event.item=kind;
    event.material=material;
    const bool moved=
        kind==ItemKind::RawMaterial && material==MaterialKind::Water
            ? transferPortableWater(
                individual.inventory,
                storage.inventory,
                quantity)
            : transferCivilizationStorageStock(
                individual.inventory,
                storage.inventory,
                kind,
                material,
                quantity,
                anyMaterial);
    if(moved) event.quantity=quantity;
    return event;
}

inline CivilizationEvent retrieveItems(
    IndividualCivilizationState& individual,
    StorageSite& storage,
    ItemKind kind,
    MaterialKind material,
    int quantity,
    bool anyMaterial=false)
{
    CivilizationEvent event;
    event.type=CivilizationEventType::Retrieved;
    event.actor=individual.character;
    event.item=kind;
    event.material=material;
    const bool moved=
        kind==ItemKind::RawMaterial && material==MaterialKind::Water
            ? transferPortableWater(
                storage.inventory,
                individual.inventory,
                quantity)
            : transferCivilizationStorageStock(
                storage.inventory,
                individual.inventory,
                kind,
                material,
                quantity,
                anyMaterial);
    if(moved){
        event.quantity=quantity;
    }
    return event;
}

} // namespace lifelens

