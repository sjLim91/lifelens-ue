#include <cassert>
#include <iostream>
#include <limits>

#include "lifelens/Simulation.h"

using namespace lifelens;

static ResourceNode node(
    ResourceNodeId id,
    MaterialKind material,
    int quantity,
    GridPos pos)
{
    ResourceNode value;
    value.id=id;
    value.material=material;
    value.quantity=quantity;
    value.maxQuantity=quantity;
    value.pos=pos;
    return value;
}

static void addStructuralCarrier(Inventory& inv,CharacterId actor,
    std::uint64_t id,int clayUnits)
{
    PhysicalArtifact bowl;
    bowl.id=id;
    bowl.creator=actor;
    bowl.design={{{MaterialKind::Clay,ArtifactShape::Bowl,
        ArtifactJoint::Integral,clayUnits}}};
    bowl.durability=measureArtifact(bowl.design).durability;
    inv.artifacts.push_back(bowl);
}

static bool checkTransferableWaterStore()
{
    bool allMatched=true;
    for(int lane=0;lane<5;++lane){
        World world(773311);
        world.storageSites.clear();
        Character resident;
        resident.id=17;
        resident.civilization.character=resident.id;
        auto& inv=resident.civilization.inventory;
        StorageSite store;
        store.id=501;
        store.pos={2,0};
        if(lane==0 || lane==3 || lane==4){
            inv.add({ItemKind::SimpleContainer,MaterialKind::Clay,4,.5,1});
        }else{
            addStructuralCarrier(inv,resident.id,50,3); // two slots
            addStructuralCarrier(inv,resident.id,51,2); // one slot
            if(lane==2)inv.add({
                ItemKind::SimpleContainer,MaterialKind::Clay,1,.5,1});
        }
        const int initial=lane==1?3:4;
        inv.add({ItemKind::RawMaterial,MaterialKind::Water,initial,.5,1});
        assert(simpleContainerCount(inv)==initial);
        assert(portableWaterCount(inv)==initial);
        const int banked=lane==3?8:0;
        if(banked){
            store.inventory.add({
                ItemKind::SimpleContainer,MaterialKind::Clay,banked,.5,1});
            store.inventory.add({
                ItemKind::RawMaterial,MaterialKind::Water,banked,.5,1});
        }
        if(lane!=4) world.storageSites.push_back(store);
        const int keep=PortableProvisionCarryTarget;
        const int ordinaryBefore=inv.count(
            ItemKind::SimpleContainer,MaterialKind::Unknown,true);
        const auto beforeArtifacts=inv.artifacts;
        const auto proposal=bestStoreDecisionAtPosition(world,resident,{0,0});
        const int proposed=proposal.intent==CivilizationIntent::Store
            ? proposal.quantity : 0;
        const int expected=lane==1 || lane==4 ? 0 : lane==2 ? 1 : 2;
        int settled=0;
        if(proposed>0){
            assert(proposal.material==MaterialKind::Water);
            assert(proposal.storage==store.id);
            // Same valid proposal cannot move water from outside the existing
            // interaction radius, and does not mutate either inventory there.
            const auto remote=executeCivilizationDecisionAtPosition(
                world,resident,proposal,{12,0});
            assert(!remote.executed);
            assert(rawWaterUnitCount(inv)==initial);
            auto result=executeCivilizationDecisionAtPosition(
                world,resident,proposal,store.pos);
            settled=result.event.quantity;
            assert(result.success==(settled>0));
        }
        const int stored=lane==4 ? 0 : rawWaterUnitCount(
            world.storageSites.front().inventory);
        assert(rawWaterUnitCount(inv)+stored==initial+banked);
        assert(rawWaterUnitCount(inv)>=keep);
        if(lane!=4)assert(inv.count(
            ItemKind::SimpleContainer,MaterialKind::Unknown,true)
            +world.storageSites.front().inventory.count(
                ItemKind::SimpleContainer,MaterialKind::Unknown,true)
            ==ordinaryBefore+banked);
        assert(inv.artifacts.size()==beforeArtifacts.size());
        for(std::size_t i=0;i<beforeArtifacts.size();++i){
            assert(inv.artifacts[i].id==beforeArtifacts[i].id);
            assert(inv.artifacts[i].durability==beforeArtifacts[i].durability);
        }
        if(lane==1){
            // A structural vessel can still support local drink and refill;
            // refusing an impossible bank transfer must not alter capability.
            assert(consumePortableWater(inv,1));
            assert(emptySimpleContainerCount(inv)==1);
            auto source=node(103,MaterialKind::Water,5,{0,0});
            const auto actual=gatherResource(resident.civilization,source,1);
            assert(actual.quantity==1 && source.quantity==4);
            assert(portableWaterCount(inv)==3);
        }
        std::cout<<"A02_WATER_STORE lane="<<lane<<" init="<<initial
            <<" conventional="<<ordinaryBefore<<" proposed="<<proposed
            <<" settled="<<settled<<" bank_final="<<stored<<'\n';
        allMatched=allMatched && proposed==expected && settled==expected;
    }
    return allMatched;
}

// A personal structural bowl can hold water without being a stack of ordinary
// containers the settlement can give to another owner. Check both planners
// against actual arrival/payment, including a recipient with only one slot.
static void checkFeasibleStoredWaterRetrieve()
{
    struct Case {int nearContainers,nearWater; bool bowl,far; int receivedContainers;
                 StorageId expectedSite; int expectedUnits;};
    constexpr int full=std::numeric_limits<int>::max();
    const Case cases[]={
        {0,2,true,true,0,102,2}, {1,2,true,true,0,101,1},
        {2,2,false,true,0,101,2}, {0,2,true,false,0,0,0},
        {2,0,true,true,0,102,2}, {2,2,false,true,full,0,0},
        {2,2,false,true,full-1,101,1}
    };
    for(const auto& c:cases){
        for(const bool urgent:{true,false}){
            World world(42);
            world.storageSites.clear();
            world.resourceNodes.clear();
            Character resident;resident.id=903;resident.civilization.character=resident.id;
            resident.needs.thirst=.97;
            auto& held=resident.civilization.inventory;
            held.add({ItemKind::SimpleContainer,MaterialKind::Clay,c.receivedContainers,.55,1});
            StorageSite near,far;near.id=101;near.pos={0,0};far.id=102;far.pos={1,0};
            near.inventory.add({ItemKind::SimpleContainer,MaterialKind::Clay,c.nearContainers,.55,1});
            near.inventory.add({ItemKind::RawMaterial,MaterialKind::Water,c.nearWater,.8,1});
            if(c.bowl)addStructuralCarrier(near.inventory,resident.id,95,3);
            world.storageSites.push_back(near);
            if(c.far){
                far.inventory.add({ItemKind::SimpleContainer,MaterialKind::Clay,2,.55,1});
                far.inventory.add({ItemKind::RawMaterial,MaterialKind::Water,2,.8,1});
                world.storageSites.push_back(far);
            }
            const auto proposal=urgent
                ? urgentSurvivalProvisionDecisionAtPosition(world,resident,{0,0})
                : bestRetrieveDecisionAtPosition(world,resident,{0,0});
            const bool waterRetrieve=proposal.intent==CivilizationIntent::Retrieve
                &&proposal.material==MaterialKind::Water;
            assert(waterRetrieve==(c.expectedUnits>0));
            if(!waterRetrieve)continue;
            assert(proposal.storage==c.expectedSite && proposal.quantity==c.expectedUnits);
            auto& source=world.storageSites[c.expectedSite==101?0:1];
            const int water=rawWaterUnitCount(source.inventory);
            const int containers=source.inventory.count(ItemKind::SimpleContainer,MaterialKind::Unknown,true);
            assert(!executeCivilizationDecisionAtPosition(world,resident,proposal,{10,10}).executed);
            const auto result=executeCivilizationDecisionAtPosition(world,resident,proposal,source.pos);
            assert(result.success &&result.event.quantity==c.expectedUnits);
            assert(water-rawWaterUnitCount(source.inventory)==c.expectedUnits);
            assert(containers-source.inventory.count(ItemKind::SimpleContainer,MaterialKind::Unknown,true)
                ==c.expectedUnits);
            assert(rawWaterUnitCount(held)==c.expectedUnits);
            assert(held.count(ItemKind::SimpleContainer,MaterialKind::Unknown,true)
                -c.receivedContainers==c.expectedUnits);
            if(c.bowl){
                const auto& artifacts=world.storageSites.front().inventory.artifacts;
                assert(artifacts.size()==1 &&artifacts.front().id==95);
                assert(artifacts.front().durability==near.inventory.artifacts.front().durability);
            }
        }
    }
}

// Exercise actual issued-token settlement, not an explicit local stock transfer.
static bool checkStaleFilledWaterStore()
{
    Simulation origin(42,0,4);
    origin.setupNewGame();
    for(int spent:{0,1,2}){
        auto state=origin.captureSnapshot();
        auto& actor=state.world.characters.front();
        auto& runtime=state.runtime.at(actor.id);
        auto& bag=actor.civilization.inventory;
        bag=Inventory{};
        bag.add({ItemKind::SimpleContainer,MaterialKind::Clay,4,.5,1});
        bag.add({ItemKind::RawMaterial,MaterialKind::Water,4,.5,1});
        StorageSite stock;
        stock.id=501; stock.pos=runtime.pos;
        state.world.storageSites={stock};
        const auto issued=bestStoreDecisionAtPosition(state.world,actor,stock.pos);
        if(issued.intent!=CivilizationIntent::Store || issued.quantity!=2) return false;
        auto& pending=runtime.pendingContext;
        pending.clear(); pending.token=state.nextContextActionToken++;
        pending.kind=ContextActionKind::Civilization; pending.issuedMinute=state.world.minute;
        pending.civilization=issued; pending.hasSpatialTarget=true; pending.targetPos=stock.pos;
        const auto token=pending.token;
        if(!consumePortableWater(bag,spent)) return false;
        Simulation core(1);
        if(!core.restoreSnapshot(state)) return false;
        core.setExternalPhysicalExecution(true);
        const int expected=spent==0 ? 2 : 0;
        if(core.completeExternalContextAction(actor.id,token,stock.pos)!=(expected>0)) return false;
        if(core.completeExternalContextAction(actor.id,token,stock.pos)) return false;
        const auto& carrier=core.world().characters.front();
        const auto& held=carrier.civilization.inventory;
        const auto& bank=core.world().storageSites.front().inventory;
        std::cout<<"water paid="<<spent<<" issued="<<issued.quantity
                 <<" transferred="<<portableWaterCount(bank)<<" held="<<portableWaterCount(held)<<'\n';
        if(rawWaterUnitCount(held)!=4-spent-expected || rawWaterUnitCount(bank)!=expected
           || simpleContainerCount(bank)!=expected || simpleContainerCount(held)!=4-expected) return false;
        if(core.observePendingContextAction(actor.id).active) return false;
        const auto retry=bestStoreDecisionAtPosition(core.world(),carrier,stock.pos);
        if(spent==1){
            if(retry.intent!=CivilizationIntent::Store || retry.quantity!=1) return false;
        }else if(retry.intent==CivilizationIntent::Store) return false;
    }
    return true;
}

int main()
{
    checkFeasibleStoredWaterRetrieve();
    if(!checkStaleFilledWaterStore()) return 1;
    const bool transferableWaterStore=checkTransferableWaterStore();
    if(!transferableWaterStore) return 1;
    World world(773311);
    world.resourceNodes.clear();
    world.storageSites.clear();
    world.facilities.clear();
    world.primitiveSanitationSites.clear();

    world.resourceNodes.push_back(
        node(101,MaterialKind::Water,200,{40,0}));
    world.resourceNodes.push_back(
        node(102,MaterialKind::Clay,80,{4,0}));

    Character resident;
    resident.id=1;
    resident.name="Carrier";
    resident.civilization.character=resident.id;
    resident.needs={0.10,0.55,0.10,0.10,0.45};
    resident.personality.curiosity=0.60;
    resident.personality.openness=0.60;
    resident.personality.patience=0.55;
    resident.personality.adaptability=0.55;
    resident.civilization.learningSkill=0.55;
    resident.civilization.gatheringSkill=0.55;

    const GridPos home{0,0};

    assert(PortableProvisionCarryTarget==2);
    assert(SimpleContainerPersonalStockTarget==
        PortableProvisionCarryTarget);
    assert(SettlementWaterReserveTarget==8);
    assert(desiredTechniqueOutputStock(TechniqueId::SimpleContainer)==
        SimpleContainerPersonalStockTarget);

    // A resident repeatedly walking more than a chunk for water has a real
    // transport problem, but the pressure only changes priorities. It does not
    // grant knowledge, a container, or a successful experiment.
    const double pressure=
        waterTransportInnovationPressure(world,resident,home);
    assert(pressure>0.75);
    assert(simpleContainerCount(resident.civilization.inventory)==0);
    assert(!resident.civilization.knowledge.knowsAtLeast(
        TechniqueId::SimpleContainer,KnowledgeLevel::Reproducible));

    // Before the resident can experiment, the same observed burden makes Clay
    // a meaningful gather target instead of leaving all non-survival time to
    // unrelated materials.
    const CivilizationUtilityDecision gather=
        bestGatherDecisionAtPosition(world,resident,home);
    assert(gather.intent==CivilizationIntent::Gather);
    assert(gather.material==MaterialKind::Clay);
    assert(gather.resourceNode==102);

    // Repeated resource patches of the same material must not change the
    // decision. This is also the long-run shape that exercises the per-material
    // evaluation cache: exploration adds the same material catalogue in every
    // newly materialized chunk.
    World repeatedPatchWorld=world;
    for(int i=0;i<24;++i){
        repeatedPatchWorld.resourceNodes.push_back(node(
            1000+static_cast<ResourceNodeId>(i),
            i%2==0 ? MaterialKind::Clay : MaterialKind::Water,
            80,
            {80+i*4,32+i}));
    }
    const CivilizationUtilityDecision repeatedPatchGather=
        bestGatherDecisionAtPosition(
            repeatedPatchWorld,resident,home);
    assert(repeatedPatchGather.intent==gather.intent);
    assert(repeatedPatchGather.material==gather.material);
    assert(repeatedPatchGather.resourceNode==gather.resourceNode);
    assert(repeatedPatchGather.utility==gather.utility);

    resident.civilization.inventory.add({
        ItemKind::RawMaterial,
        MaterialKind::Clay,
        3,
        0.5,
        1.0});

    const CivilizationUtilityDecision experiment=
        bestExperimentDecisionAtPosition(world,resident,home,nullptr);
    assert(experiment.intent==CivilizationIntent::Experiment);
    assert(experiment.experiment==ExperimentKind::ShapeClay);
    assert(experiment.technique==TechniqueId::SimpleContainer);

    // Owning a reusable empty vessel solves the innovation problem even before
    // it is filled. Ordinary Water Gather/Drink now owns the refill loop.
    resident.civilization.inventory.add({
        ItemKind::SimpleContainer,
        MaterialKind::Clay,
        1,
        0.5,
        1.0});
    resident.civilization.knowledge.learn(
        TechniqueId::SimpleContainer,
        KnowledgeLevel::Reproducible,
        0.8);
    assert(waterTransportInnovationPressure(
        world,resident,home)==0.0);
    assert(simpleContainerLogisticsStockPressure(
        world,resident,home)>0.45);

    // Innovation and scaling are separate. One vessel solves the discovery
    // problem, but a real stock gap keeps Clay acquisition relevant until the
    // resident can carry a reserve and contribute surplus to shared storage.
    while(resident.civilization.inventory.remove(
        ItemKind::RawMaterial,MaterialKind::Clay,1)) {}
    resident.needs.thirst=0.20;
    const CivilizationUtilityDecision logisticsGather=
        bestGatherDecisionAtPosition(world,resident,home);
    assert(logisticsGather.intent==CivilizationIntent::Gather);
    assert(logisticsGather.material==MaterialKind::Clay);

    resident.civilization.inventory.add({
        ItemKind::RawMaterial,
        MaterialKind::Clay,
        3,
        0.5,
        1.0});
    const CivilizationUtilityDecision logisticsCraft=
        bestCraftDecisionAtPosition(world,resident,home,nullptr);
    assert(logisticsCraft.intent==CivilizationIntent::Craft);
    assert(logisticsCraft.technique==TechniqueId::SimpleContainer);

    // Once a real storage exists, the logistics target expands from personal
    // carry capacity to a shared reserve. Empty containers are never banked on
    // their own; a resident fills surplus capacity first, then stores only the
    // filled Water+container pair while retaining the personal carry target.
    StorageSite reserveStorage;
    reserveStorage.id=500;
    reserveStorage.pos={2,0};
    world.storageSites.push_back(reserveStorage);
    assert(simpleContainerLogisticsStockPressure(
        world,resident,home)>0.80);
    assert(settlementContainerCapitalAtPosition(
        world,resident,home)==1);

    while(resident.civilization.inventory.remove(
        ItemKind::RawMaterial,MaterialKind::Clay,1)) {}
    resident.civilization.inventory.add({
        ItemKind::SimpleContainer,
        MaterialKind::Clay,
        2,
        0.5,
        1.0});
    assert(simpleContainerCount(resident.civilization.inventory)==3);

    const CivilizationUtilityDecision noEmptyContainerStore=
        bestStoreDecisionAtPosition(world,resident,home);
    assert(noEmptyContainerStore.intent==CivilizationIntent::None);

    ResourceNode* waterNode=nullptr;
    for(ResourceNode& resource:world.resourceNodes){
        if(resource.material==MaterialKind::Water){
            waterNode=&resource;
            break;
        }
    }
    assert(waterNode!=nullptr);
    const CivilizationEvent filled=
        gatherResource(resident.civilization,*waterNode,3);
    assert(filled.quantity==3);
    assert(portableWaterCount(resident.civilization.inventory)==3);

    const CivilizationUtilityDecision bankWater=
        bestStoreDecisionAtPosition(world,resident,home);
    assert(bankWater.intent==CivilizationIntent::Store);
    assert(bankWater.material==MaterialKind::Water);
    assert(bankWater.quantity==1);

    const CivilizationExecutionResult banked=
        executeCivilizationDecisionAtPosition(
            world,resident,bankWater,reserveStorage.pos);
    assert(banked.executed && banked.success);
    assert(portableWaterCount(resident.civilization.inventory)==
        PortableProvisionCarryTarget);
    assert(portableWaterCount(world.storageSites.front().inventory)==1);
    assert(simpleContainerLogisticsStockPressure(
        world,resident,home)>0.60);

    world.storageSites.front().inventory.add({
        ItemKind::SimpleContainer,
        MaterialKind::Clay,
        SettlementWaterReserveTarget-1,
        0.5,
        1.0});
    world.storageSites.front().inventory.add({
        ItemKind::RawMaterial,
        MaterialKind::Water,
        SettlementWaterReserveTarget-1,
        0.5,
        1.0});
    assert(portableWaterCount(world.storageSites.front().inventory)==
        SettlementWaterReserveTarget);
    assert(settlementContainerCapitalAtPosition(
        world,resident,home)==
        SimpleContainerPersonalStockTarget+SettlementWaterReserveTarget);
    assert(simpleContainerLogisticsStockPressure(
        world,resident,home)==0.0);

    // Satisfied durable container capital must suppress practice-only crafting.
    // Knowledge experience alone must never create extra vessels once the
    // settlement's reusable logistics capital target is already met.
    const CivilizationUtilityDecision noPracticeOverbuild=
        bestCraftDecisionAtPosition(world,resident,home,nullptr);
    assert(
        noPracticeOverbuild.technique!=TechniqueId::SimpleContainer
        || noPracticeOverbuild.intent!=CivilizationIntent::Craft);

    // Using the shared Water reserve must not be interpreted as destruction of
    // the reusable vessel capital. Moving a filled vessel back to the resident
    // keeps total container capital unchanged.
    const int capitalBeforeRetrieve=settlementContainerCapitalAtPosition(
        world,resident,home);
    CivilizationUtilityDecision retrieve;
    retrieve.intent=CivilizationIntent::Retrieve;
    retrieve.storage=world.storageSites.front().id;
    retrieve.item=ItemKind::RawMaterial;
    retrieve.material=MaterialKind::Water;
    retrieve.quantity=1;
    const CivilizationExecutionResult retrieved=
        executeCivilizationDecisionAtPosition(
            world,resident,retrieve,reserveStorage.pos);
    assert(retrieved.executed && retrieved.success);
    assert(settlementContainerCapitalAtPosition(
        world,resident,home)==capitalBeforeRetrieve);
    assert(simpleContainerLogisticsStockPressure(
        world,resident,home)==0.0);

    world.storageSites.clear();

    // Shared filled Water in a nearby real storage also solves the immediate
    // transport problem without forcing every resident to reinvent a vessel.
    resident.civilization.inventory.remove(
        ItemKind::SimpleContainer,
        MaterialKind::Unknown,
        1,
        true);
    StorageSite storage;
    storage.id=501;
    storage.pos={2,0};
    storage.inventory.add({
        ItemKind::SimpleContainer,
        MaterialKind::Clay,
        1,
        0.5,
        1.0});
    storage.inventory.add({
        ItemKind::RawMaterial,
        MaterialKind::Water,
        1,
        0.5,
        1.0});
    world.storageSites.push_back(storage);
    assert(waterTransportInnovationPressure(
        world,resident,home)==0.0);

    std::cout<<"water transport innovation pressure PASS\n";
    return 0;
}
