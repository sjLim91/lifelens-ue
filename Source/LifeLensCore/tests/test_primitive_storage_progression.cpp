#include <iostream>
#include <string>
#include <vector>

#include "lifelens/CivilizationDecision.h"
#include "lifelens/CivilizationSnapshotCodec.h"
#include "lifelens/ContextAction.h"
#include "lifelens/PrimitiveStorageProgression.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

#define CHECK(expr) do { \
    if(!(expr)) { \
        std::cerr << "CHECK failed: " #expr << " at line " << __LINE__ << '\n'; \
        return 1; \
    } \
} while(false)

struct LegacyStorageProtectionFields {
    const ResourceNode& node;
    int index=0;
    bool u64(std::uint64_t& value){ value=node.id; return true; }
    bool enumeration(MaterialKind& value){ value=node.material; return true; }
    bool boolean(bool& value){ value=node.renewable; return true; }
    bool i32(int& value){
        const int fields[]={node.quantity,node.maxQuantity,node.regenerationPerDay};
        if(index>=3) return false;
        value=fields[index++];
        return true;
    }
};

static int verifyPhysicalStorageSiteAdmission()
{
    // Real v4 geometry from the natural seed-42 storage planning witness.
    World world(42,0,4);
    world.facilities.clear();
    world.storageSites.clear();
    // These two resource positions and the cultivated footprint are present
    // in the natural checkpoint. They block precisely the first three
    // otherwise selectable offsets ahead of the submerged offset.
    world.resourceNodes.push_back(
        {1,MaterialKind::Stone,1,1,false,0,{-618,-1051}});
    world.resourceNodes.push_back(
        {2,MaterialKind::Fiber,1,1,false,0,{-629,-1046}});
    ConstructedFacility plot;
    plot.id=19;
    plot.kind=FacilityKind::CultivatedPlot;
    plot.state=FacilityState::Operational;
    plot.pos={-637,-1053};
    world.facilities.push_back(plot);
    CHECK(primitiveStorageSiteBlocked(world,{-617,-1053}));
    CHECK(primitiveStorageSiteBlocked(world,{-628,-1042}));
    CHECK(primitiveStorageSiteBlocked(world,{-639,-1053}));
    constexpr GridPos plannerPosition{-628,-1053};
    constexpr GridPos oldWetTarget{-628,-1064};
    constexpr GridPos firstDryReachable{-624,-1056};
    CHECK(coreGroundTraversable(world,plannerPosition));
    CHECK(!primitiveStorageSiteBlocked(world,oldWetTarget));
    CHECK(!coreGroundTraversable(world,oldWetTarget));
    std::vector<GridPos> route;
    CHECK(!buildCoreGroundRoute(world,plannerPosition,oldWetTarget,1,route));
    CHECK(!primitiveStorageSiteBlocked(world,firstDryReachable));
    CHECK(coreGroundTraversable(world,firstDryReachable));
    CHECK(buildCoreGroundRoute(world,plannerPosition,firstDryReachable,1,route));
    const auto opportunity=choosePrimitiveStorageSite(world,1,plannerPosition);
    CHECK(opportunity.available);
    CHECK(!sameGridPos(opportunity.pos,oldWetTarget));
    CHECK(coreGroundTraversable(world,opportunity.pos));
    CHECK(buildCoreGroundRoute(world,plannerPosition,opportunity.pos,1,route));
    CHECK(!choosePrimitiveStorageSite(world,1,oldWetTarget).available);
    return 0;
}

static int verifyLegacyResourceProtection()
{
    constexpr GridPos site{852,873};
    constexpr ResourceNodeId id=5948139944854581451ULL;
    World world(77,0,4);
    world.storageSites.clear();
    world.facilities.clear();
    world.materializeNaturalChunk({26,27});
    const auto found=std::find_if(world.resourceNodes.begin(),world.resourceNodes.end(),
        [](const ResourceNode& node){return node.id==id;});
    CHECK(found!=world.resourceNodes.end());
    CHECK(found->pos.x==site.x && found->pos.y==site.y && found->quantity==92);
    const auto original=*found;
    // Keep every generated patch identity; control only competing live stock.
    for(auto& node:world.resourceNodes) node.quantity=0;
    const auto first=choosePrimitiveStorageSite(world,1,{0,0});
    CHECK(first.available);
    const GridPos anchor{site.x-first.pos.x,site.y-first.pos.y};
    const auto empty=choosePrimitiveStorageSite(world,1,anchor);
    CHECK(empty.available && empty.pos.x==site.x && empty.pos.y==site.y);
    *found=original;
    const int range=1+facilityFootprintRadiusGrid(FacilityKind::PrimitiveStorage);
    const GridPos within{site.x+range,site.y};
    const GridPos outside{site.x+range+1,site.y};
    CHECK(primitiveStorageSiteBlocked(world,site));
    CHECK(primitiveStorageSiteBlocked(world,within));
    CHECK(!primitiveStorageSiteBlocked(world,outside));
    const auto modern=choosePrimitiveStorageSite(world,1,anchor);
    CHECK(modern.available && !(modern.pos.x==site.x && modern.pos.y==site.y));

    LegacyStorageProtectionFields fields{original};
    ResourceNode legacy;
    CHECK(readCivilizationResourceNode(fields,legacy,CivilizationSnapshotExtensionLegacyVersion));
    *found=legacy;
    CHECK(primitiveStorageSiteBlocked(world,site));
    CHECK(primitiveStorageSiteBlocked(world,within));
    CHECK(!primitiveStorageSiteBlocked(world,outside));
    CHECK(!primitiveStorageSiteBlocked(world,{0,0}));
    CHECK(found->pos.x==0 && found->pos.y==0 && found->quantity==92);
    const auto restored=choosePrimitiveStorageSite(world,1,anchor);
    CHECK(restored.available && restored.pos.x==modern.pos.x && restored.pos.y==modern.pos.y);
    found->quantity=0;
    CHECK(!primitiveStorageSiteBlocked(world,site));
    world.resourceNodes.push_back({617,MaterialKind::Stone,7,10,false,0,{0,0}});
    CHECK(primitiveStorageSiteBlocked(world,{0,0}));
    CHECK(!primitiveStorageSiteBlocked(world,site));
    World unvisited(77,0,4);
    CHECK(!primitiveStorageSiteBlocked(unvisited,site));
    std::cout<<"legacy/modern storage site protection and exact buffer passed"<<std::endl;
    return 0;
}

static void markOtherTechniquesKnown(Character& resident)
{
    const TechniqueId techniques[]={
        TechniqueId::SharpFlake,
        TechniqueId::ChippedStoneTool,
        TechniqueId::FireMaking,
        TechniqueId::FiberCordage,
        TechniqueId::SimpleContainer,
        TechniqueId::DesignatedSanitationArea,
        TechniqueId::DugSanitationPit
    };
    for(const TechniqueId technique:techniques){
        resident.civilization.knowledge.learn(
            technique,KnowledgeLevel::Reproducible,0.9);
    }
}

int main()
{
    if(verifyPhysicalStorageSiteAdmission()!=0) return 1;
    if(verifyLegacyResourceProtection()!=0) return 1;
    Simulation simulation(808080,404040);
    simulation.setupNewGame();
    World& world=simulation.world();
    CHECK(world.storageSites.empty());
    CHECK(world.facilities.empty());
    CHECK(!world.characters.empty());

    Character& resident=world.characters.front();
    markOtherTechniquesKnown(resident);

    // Storage is a settlement response, not only an individual backpack
    // threshold. Distributed load in the resident's actual living area may
    // create the same evidence even when nobody individually carries six units.
    {
        Simulation sharedPressureSimulation(808081,404041);
        sharedPressureSimulation.setupNewGame();
        World& sharedWorld=sharedPressureSimulation.world();
        Character& sharedPlanner=sharedWorld.characters.front();
        markOtherTechniquesKnown(sharedPlanner);
        const GridPos sharedAnchor=sharedWorld.initialStartRegionCenterGrid();

        SettlementPopulation sharedPopulation;
        for(std::size_t index=0;index<sharedWorld.characters.size();++index){
            Character& member=sharedWorld.characters[index];
            sharedPopulation.emplace(
                member.id,
                GridPos{sharedAnchor.x+static_cast<int>(index),sharedAnchor.y});
            member.civilization.inventory.add({
                ItemKind::RawMaterial,
                index%2==0 ? MaterialKind::Wood : MaterialKind::Fiber,
                2,
                0.5,
                1.0});
            CHECK(primitiveStorageCarriedUnits(member)==2);
        }

        CHECK(!observePrimitiveStorageNeed(
            sharedWorld,sharedPlanner).recognized);
        const PrimitiveStorageNeedObservation sharedNeed=
            observePrimitiveStorageNeed(
                sharedWorld,
                sharedPlanner,
                sharedAnchor,
                &sharedPopulation);
        CHECK(sharedNeed.recognized);
        CHECK(sharedNeed.carriedUnits==2);
        CHECK(sharedNeed.localResidents==4);
        CHECK(sharedNeed.localCarriedUnits==8);
        CHECK(sharedNeed.pressure>0.0);

        const CivilizationUtilityDecision sharedDiscovery=
            bestExperimentDecisionAtPosition(
                sharedWorld,
                sharedPlanner,
                sharedAnchor,
                &sharedPopulation);
        CHECK(sharedDiscovery.intent==CivilizationIntent::Experiment);
        CHECK(sharedDiscovery.experiment==ExperimentKind::OrganizeStockpile);

        // The same carried load far outside the lived settlement does not
        // become invisible remote evidence.
        SettlementPopulation separatedPopulation=sharedPopulation;
        for(std::size_t index=1;index<sharedWorld.characters.size();++index){
            separatedPopulation[sharedWorld.characters[index].id]={
                sharedAnchor.x+SettlementServiceRadiusGrid+20
                    +static_cast<int>(index),
                sharedAnchor.y
            };
        }
        const PrimitiveStorageNeedObservation separatedNeed=
            observePrimitiveStorageNeed(
                sharedWorld,
                sharedPlanner,
                sharedAnchor,
                &separatedPopulation);
        CHECK(!separatedNeed.recognized);
        CHECK(separatedNeed.localResidents==1);
        CHECK(separatedNeed.localCarriedUnits==2);
    }

    // The idea must not appear before the resident has actually experienced
    // carrying pressure.
    CHECK(!observePrimitiveStorageNeed(world,resident).recognized);
    resident.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::Wood,4,0.5,1.0});
    resident.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::Fiber,2,0.5,1.0});
    const PrimitiveStorageNeedObservation need=observePrimitiveStorageNeed(world,resident);
    CHECK(need.recognized);
    CHECK(need.carriedUnits==6);

    // With every other v1 experiment already known, storage pressure must
    // produce the stockpile-organization experiment rather than a free unlock.
    CivilizationUtilityDecision discovery=bestExperimentDecision(world,resident);
    CHECK(discovery.intent==CivilizationIntent::Experiment);
    CHECK(discovery.experiment==ExperimentKind::OrganizeStockpile);
    CHECK(discovery.technique==TechniqueId::PrimitiveStorage);

    bool discovered=false;
    for(int attempt=0;attempt<120 && !discovered;++attempt){
        discovery=bestExperimentDecision(world,resident);
        CHECK(discovery.experiment==ExperimentKind::OrganizeStockpile);
        const CivilizationExecutionResult result=
            executeCivilizationDecision(world,resident,discovery);
        CHECK(result.executed);
        discovered=result.success;
        ++world.minute;
    }
    CHECK(discovered);
    CHECK(resident.civilization.knowledge.knowsAtLeast(
        TechniqueId::PrimitiveStorage,KnowledgeLevel::Reproducible));
    CHECK(world.facilities.empty());
    CHECK(world.storageSites.empty());

    const GridPos activityAnchor=world.hasInitialStartRegionSelection
        ? world.initialStartRegionCenterGrid()
        : GridPos{};

    // Discovery only grants know-how. Planning a real Core position is a
    // separate spatial action and still creates no usable storage by itself.
    CivilizationUtilityDecision plan=
        bestPrimitiveStorageConstructionDecision(
            world,resident,activityAnchor);
    CHECK(plan.intent==CivilizationIntent::Craft);
    CHECK(plan.technique==TechniqueId::PrimitiveStorage);
    CHECK(plan.facilityAction==FacilityBuildAction::Plan);
    CHECK(plan.hasFacilityTarget);

    GridPos resolved{};
    SanitationSiteId sanitationSite=0;
    CHECK(resolveCivilizationContextTarget(
        world,resident,plan,activityAnchor,resolved,sanitationSite));
    CHECK(resolved.x==plan.facilityTargetPos.x);
    CHECK(resolved.y==plan.facilityTargetPos.y);
    CHECK(civilizationContextRequiresSpatialTarget(plan));

    CivilizationExecutionResult planned=
        executeCivilizationDecision(world,resident,plan);
    CHECK(planned.executed && planned.success);
    CHECK(planned.facilityId!=0);
    CHECK(world.facilities.size()==1);
    CHECK(world.storageSites.empty());
    CHECK(world.facilities[0].state==FacilityState::Planned);

    // Material delivery is real inventory transfer at the facility position.
    int deliveredWood=0;
    int deliveredFiber=0;
    for(int i=0;i<8 && !facilityMaterialsComplete(world.facilities[0]);++i){
        CivilizationUtilityDecision delivery=
            bestPrimitiveStorageConstructionDecision(
                world,resident,activityAnchor);
        CHECK(delivery.facilityAction==FacilityBuildAction::DeliverMaterial);
        CHECK(delivery.facility==world.facilities[0].id);
        CHECK(resolveCivilizationContextTarget(
            world,resident,delivery,activityAnchor,resolved,sanitationSite));
        const int woodBefore=resident.civilization.inventory.count(
            ItemKind::RawMaterial,MaterialKind::Wood);
        const int fiberBefore=resident.civilization.inventory.count(
            ItemKind::RawMaterial,MaterialKind::Fiber);
        const CivilizationExecutionResult result=
            executeCivilizationDecision(world,resident,delivery);
        CHECK(result.executed && result.success);
        const int woodAfter=resident.civilization.inventory.count(
            ItemKind::RawMaterial,MaterialKind::Wood);
        const int fiberAfter=resident.civilization.inventory.count(
            ItemKind::RawMaterial,MaterialKind::Fiber);
        deliveredWood+=woodBefore-woodAfter;
        deliveredFiber+=fiberBefore-fiberAfter;
    }
    CHECK(facilityMaterialsComplete(world.facilities[0]));
    CHECK(deliveredWood==4);
    CHECK(deliveredFiber==2);
    CHECK(resident.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Wood)==0);
    CHECK(resident.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Fiber)==0);
    CHECK(world.storageSites.empty());

    // Construction takes repeated work ACKs. Only the completion boundary
    // creates the StorageSite and makes the facility operational.
    int workActions=0;
    while(!hasOperationalPrimitiveStorage(world) && workActions<16){
        CivilizationUtilityDecision work=
            bestPrimitiveStorageConstructionDecision(
                world,resident,activityAnchor);
        CHECK(work.facilityAction==FacilityBuildAction::Work);
        CHECK(work.facilityWork>0.0);
        CHECK(resolveCivilizationContextTarget(
            world,resident,work,activityAnchor,resolved,sanitationSite));
        const CivilizationExecutionResult result=
            executeCivilizationDecision(world,resident,work);
        CHECK(result.executed && result.success);
        ++workActions;
    }
    CHECK(workActions>1);
    CHECK(hasOperationalPrimitiveStorage(world));
    CHECK(world.facilities[0].state==FacilityState::Operational);
    CHECK(world.facilities[0].active);
    CHECK(world.storageSites.size()==1);
    CHECK(world.facilities[0].linkedStorage==world.storageSites[0].id);
    CHECK(world.facilities[0].pos.x==world.storageSites[0].pos.x);
    CHECK(world.facilities[0].pos.y==world.storageSites[0].pos.y);

    // Gathering again after one daily freshness update produces separate
    // stacks of one provision. The personal reserve is per material, not
    // per harvest date; storing must keep each transferred stack's quality.
    {
        World provisionWorld=world;
        Character& carrier=provisionWorld.characters.front();
        carrier.civilization.inventory=Inventory{};
        carrier.civilization.gatheringSkill=0.5;
        ResourceNode plant{90001,MaterialKind::PlantFood,4,4,false,0,{}};
        auto& carried=carrier.civilization.inventory;
        auto& pantry=provisionWorld.storageSites.front();
        const GridPos here=pantry.pos;
        CHECK(gatherResource(carrier.civilization,plant,2).quantity==2);
        CHECK(bestStoreDecisionAtPosition(provisionWorld,carrier,here).intent
            !=CivilizationIntent::Store);
        CHECK(carried.agePlantFoodOneDay(0.085)==0);
        const double older=carried.averagePlantFoodFreshness();
        CHECK(gatherResource(carrier.civilization,plant,2).quantity==2);
        CHECK(plant.quantity==0 && carried.stacks().size()==2);
        const double newer=carried.stacks().back().quality;
        CHECK(older<newer);
        const auto deposit=bestStoreDecisionAtPosition(provisionWorld,carrier,here);
        CHECK(deposit.intent==CivilizationIntent::Store);
        CHECK(deposit.material==MaterialKind::PlantFood && deposit.quantity==2);
        const auto receipt=executeCivilizationDecisionAtPosition(
            provisionWorld,carrier,deposit,here);
        CHECK(receipt.executed && receipt.success && receipt.event.quantity==2);
        CHECK(carried.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==2);
        CHECK(pantry.inventory.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==2);
        CHECK(carried.averagePlantFoodFreshness()==newer);
        CHECK(pantry.inventory.averagePlantFoodFreshness()==older);
        // A pending deposit is not allowed to take the last two units.
        // Existing stock and quality stay unchanged if no surplus is left.
        const auto noSurplus=executeCivilizationDecisionAtPosition(
            provisionWorld,carrier,deposit,here);
        CHECK(!noSurplus.executed && !noSurplus.success);
        CHECK(pantry.inventory.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==2);
        CHECK(carried.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==2);
        CHECK(bestStoreDecisionAtPosition(provisionWorld,carrier,here).intent
            !=CivilizationIntent::Store);
    }

    // The ordinary midnight callback can discard an older batch between
    // selection and arrival. Only one of three surviving units is surplus.
    {
        World agedWorld=world;
        Character& carrier=agedWorld.characters.front();
        auto& carried=carrier.civilization.inventory;
        auto& pantry=agedWorld.storageSites.front();
        carried=Inventory{};
        carried.add({ItemKind::RawMaterial,MaterialKind::PlantFood,2,0.5,1.0});
        for(int day=0;day<4;++day) CHECK(carried.agePlantFoodOneDay(0.085)==0);
        carried.add({ItemKind::RawMaterial,MaterialKind::PlantFood,3,0.5,1.0});
        const auto deposit=bestStoreDecisionAtPosition(agedWorld,carrier,pantry.pos);
        CHECK(deposit.intent==CivilizationIntent::Store && deposit.quantity==3);
        CHECK(carried.agePlantFoodOneDay(0.085)==2);
        const auto receipt=executeCivilizationDecisionAtPosition(
            agedWorld,carrier,deposit,pantry.pos);
        CHECK(receipt.executed && receipt.success && receipt.event.quantity==1);
        CHECK(carried.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==2);
        CHECK(pantry.inventory.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==1);
        CHECK(carried.averagePlantFoodFreshness()==
            pantry.inventory.averagePlantFoodFreshness());
        // Extra food acquired en route cannot enlarge an issued amount.
        carried.add({ItemKind::RawMaterial,MaterialKind::PlantFood,7,0.5,1.0});
        const auto capped=executeCivilizationDecisionAtPosition(
            agedWorld,carrier,deposit,pantry.pos);
        CHECK(capped.executed && capped.event.quantity==deposit.quantity);
        CHECK(carried.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==6);
        CHECK(pantry.inventory.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==4);
    }

    // Once operational, existing Store utility becomes naturally reachable.
    resident.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::Wood,9,0.5,1.0});
    const CivilizationUtilityDecision store=bestStoreDecision(world,resident);
    CHECK(store.intent==CivilizationIntent::Store);
    CHECK(store.storage==world.storageSites[0].id);

    // New technique knowledge and the completed facility/storage linkage must
    // survive the normal snapshot codec without inventing a second authority.
    const SimulationStateSnapshot snapshot=simulation.captureSnapshot();
    std::vector<std::uint8_t> bytes;
    std::string error;
    CHECK(encodeSimulationSnapshot(snapshot,bytes,&error));
    CHECK(error.empty());

    SimulationStateSnapshot decoded;
    CHECK(decodeSimulationSnapshot(bytes,decoded,&error));
    CHECK(error.empty());
    CHECK(decoded.world.facilities.size()==1);
    CHECK(decoded.world.storageSites.size()==1);
    CHECK(decoded.world.facilities[0].linkedStorage==decoded.world.storageSites[0].id);
    CHECK(decoded.world.characters[0].civilization.knowledge.knowsAtLeast(
        TechniqueId::PrimitiveStorage,KnowledgeLevel::Reproducible));

    // Stock still exists after a collapse, but a new deposit must not use
    // the ruin. A decision made before the collapse cannot settle either.
    auto& storage=world.storageSites.front();
    auto& facility=world.facilities.front();
    const GridPos storagePosition=storage.pos;
    auto initialDeposit=store;
    initialDeposit.quantity=1;
    const auto deposited=executeCivilizationDecisionAtPosition(
        world,resident,initialDeposit,storagePosition);
    CHECK(deposited.success && deposited.event.quantity==1);
    const int heldBefore=resident.civilization.inventory.count(store.item,store.material);
    CHECK(applyFacilityWear(facility,facility.durability));
    CHECK(facility.state==FacilityState::Ruined);
    CHECK(bestStoreDecisionAtPosition(world,resident,storagePosition).intent
        !=CivilizationIntent::Store);
    const auto rejected=executeCivilizationDecisionAtPosition(
        world,resident,store,storagePosition);
    CHECK(!rejected.executed && !rejected.success && rejected.event.quantity==0);
    CHECK(resident.civilization.inventory.count(store.item,store.material)==heldBefore);
    CHECK(storage.inventory.count(store.item,store.material)==1);

    auto retrieve=store;
    retrieve.intent=CivilizationIntent::Retrieve;
    retrieve.quantity=1;
    const auto recovered=executeCivilizationDecisionAtPosition(
        world,resident,retrieve,storagePosition);
    CHECK(recovered.success && recovered.event.quantity==1);
    CHECK(resident.civilization.inventory.count(store.item,store.material)==heldBefore+1);
    CHECK(storage.inventory.count(store.item,store.material)==0);

    std::cout << "primitive storage progression passed\n";
    return 0;
}
