#include <iostream>
#include <limits>
#include <string>
#include <utility>
#include <vector>

#include "lifelens/CivilizationDecision.h"
#include "lifelens/ContextAction.h"
#include "lifelens/Simulation.h"
#include "lifelens/CoreNavigation.h"
#include "lifelens/ToolEffectiveness.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/SocialUtility.h"
#include "lifelens/UtilityAI.h"

using namespace lifelens;

#define CHECK(expr) do { \
    if(!(expr)) { \
        std::cerr << "CHECK failed: " #expr << " at line " << __LINE__ << '\n'; \
        return 1; \
    } \
} while(false)

static int waterCount(const Inventory& inventory)
{
    return portableWaterCount(inventory);
}

static void addFilledWaterContainers(Inventory& inventory,int quantity)
{
    inventory.add({
        ItemKind::SimpleContainer,
        MaterialKind::Clay,
        quantity,
        0.5,
        1.0});
    inventory.add({
        ItemKind::RawMaterial,
        MaterialKind::Water,
        quantity,
        0.5,
        1.0});
}


static int checkPortableWaterRepresentability()
{
    constexpr int cap=std::numeric_limits<int>::max();
    enum class Boundary { Both, Water, Container, Split, SourceSplit, ExactLimit, Normal };
    const auto countWide=[](const Inventory& inventory,ItemKind kind,MaterialKind material,bool any){
        std::int64_t result=0;
        for(const auto& item:inventory.stacks())
            if(item.kind==kind && (any || item.material==material)) result+=item.quantity;
        return result;
    };
    const auto pairCounts=[&](const Inventory& inventory){
        return std::pair{countWide(inventory,ItemKind::SimpleContainer,MaterialKind::Unknown,true),
            countWide(inventory,ItemKind::RawMaterial,MaterialKind::Water,false)};
    };
    const auto setCounts=[](Inventory& inventory,int containers,int water,double quality=0.5){
        inventory.add({ItemKind::SimpleContainer,MaterialKind::Clay,containers,quality,1.0});
        inventory.add({ItemKind::RawMaterial,MaterialKind::Water,water,quality,1.0});
    };
    for(const bool retrieve:{false,true}){
        for(const auto boundary:{Boundary::Both,Boundary::Water,Boundary::Container,
                Boundary::Split,Boundary::SourceSplit,Boundary::ExactLimit,Boundary::Normal}){
            Simulation sim(42,0,4);
            sim.setupNewGame();
            auto state=sim.captureSnapshot();
            auto& actor=state.world.characters.front();
            actor.civilization.inventory=Inventory{};
            StorageSite storage;
            storage.id=770;
            storage.pos=state.runtime.at(actor.id).pos;
            Inventory& source=retrieve ? storage.inventory : actor.civilization.inventory;
            Inventory& target=retrieve ? actor.civilization.inventory : storage.inventory;
            if(boundary==Boundary::SourceSplit){
                setCounts(source,cap,cap);
                setCounts(source,1,1,0.75); // representable individual stacks, not aggregate
            }else setCounts(source,3,3);
            switch(boundary){
                case Boundary::Both: setCounts(target,cap,cap); break;
                case Boundary::Water: setCounts(target,cap-1,cap); break;
                case Boundary::Container: setCounts(target,cap,cap-1); break;
                case Boundary::Split:
                    setCounts(target,cap-1,cap-1);
                    setCounts(target,1,1,0.75);
                    break;
                case Boundary::ExactLimit: setCounts(target,cap-1,cap-1); break;
                case Boundary::SourceSplit:
                case Boundary::Normal: setCounts(target,2,2); break;
            }
            const auto fromBefore=pairCounts(source);
            const auto toBefore=pairCounts(target);
            state.world.storageSites={storage};
            std::vector<std::uint8_t> supported;
            std::string error;
            CHECK(encodeSimulationSnapshot(state,supported,&error));
            SimulationStateSnapshot decoded;
            CHECK(decodeSimulationSnapshot(supported,decoded,&error));
            CHECK(sim.restoreSnapshot(decoded,&error));
            std::vector<std::uint8_t> before;
            CHECK(encodeSimulationSnapshot(sim.captureSnapshot(),before,&error));
            CHECK(before==supported);

            auto& world=sim.world();
            auto& resident=world.characters.front();
            auto& depot=world.storageSites.front();
            CivilizationUtilityDecision transfer;
            transfer.intent=retrieve ? CivilizationIntent::Retrieve : CivilizationIntent::Store;
            transfer.storage=depot.id;
            transfer.item=ItemKind::RawMaterial;
            transfer.material=MaterialKind::Water;
            transfer.quantity=1;
            const auto result=executeCivilizationDecisionAtPosition(world,resident,transfer,depot.pos);
            const bool allowed=boundary==Boundary::ExactLimit || boundary==Boundary::Normal;
            const auto fromAfter=pairCounts(retrieve?depot.inventory:resident.civilization.inventory);
            const auto toAfter=pairCounts(retrieve?resident.civilization.inventory:depot.inventory);
            const std::int64_t paid=allowed ? 1 : 0;
            std::cout<<"paired water "<<(retrieve?"retrieve":"store")<<" case="
                <<static_cast<int>(boundary)<<" source="<<fromBefore.first<<"/"<<fromBefore.second
                <<" target="<<toBefore.first<<"/"<<toBefore.second
                <<" paid="<<result.event.quantity<<std::endl;
            CHECK(result.success==allowed && result.executed==allowed);
            CHECK(result.event.quantity==paid);
            CHECK(fromAfter.first==fromBefore.first-paid && fromAfter.second==fromBefore.second-paid);
            CHECK(toAfter.first==toBefore.first+paid && toAfter.second==toBefore.second+paid);
            std::vector<std::uint8_t> after;
            CHECK(encodeSimulationSnapshot(sim.captureSnapshot(),after,&error));
            if(!allowed) CHECK(after==before);
            CHECK(decodeSimulationSnapshot(after,decoded,&error));
            Simulation restored(1);
            CHECK(restored.restoreSnapshot(decoded,&error));
            std::vector<std::uint8_t> roundtrip;
            CHECK(encodeSimulationSnapshot(restored.captureSnapshot(),roundtrip,&error));
            CHECK(roundtrip==after);
        }
    }
    return 0;
}

static bool hasLiveWaterNode(const World& world)
{
    for(const ResourceNode& node:world.resourceNodes){
        if(node.id!=0 && node.material==MaterialKind::Water && node.quantity>0){
            return true;
        }
    }
    return false;
}

static int naturalWaterUnits(const World& world)
{
    int units=0;
    for(const ResourceNode& node:world.resourceNodes){
        if(node.material==MaterialKind::Water) units+=node.quantity;
    }
    return units;
}

// Keep the actual normal New Game execution path, which has no legacy Sink.
// The other founders stay in the valid snapshot but cannot use the test water.
static int checkEmergencyWaterSettlement()
{
    enum class Supply { Carry, Natural, None };
    for(const auto& [goal,supply]:{
            std::pair{Goal::Drink,Supply::Carry},
            std::pair{Goal::Wash,Supply::Carry},
            std::pair{Goal::Wash,Supply::Natural},
            std::pair{Goal::Wash,Supply::None}}){
        SimulationRuleset rules=DefaultSimulationRuleset;
        rules.needs.hungerPerMinute=0.0;
        rules.needs.thirstPerMinute=0.0;
        rules.needs.sleepPerMinute=0.0;
        rules.needs.bladderPerMinute=0.0;
        rules.needs.hygienePerMinute=0.0;
        Simulation sim(9123402,0,CurrentWorldGenerationVersion,rules);
        sim.setupNewGame();
        const CharacterId id=sim.world().characters.front().id;
        auto setup=sim.captureSnapshot();
        auto& actor=setup.world.characters.front();
        for(Character& resident:setup.world.characters){
            if(resident.id!=id) resident.alive=false;
        }
        actor.needs={0.01,goal==Goal::Drink ? 0.93 : 0.01,
            0.01,0.01,goal==Goal::Wash ? 0.93 : 0.01};
        while(actor.civilization.inventory.remove(
            ItemKind::RawMaterial,MaterialKind::Water,1)) {}
        while(actor.civilization.inventory.remove(
            ItemKind::SimpleContainer,MaterialKind::Unknown,1,true)) {}
        if(supply==Supply::Carry) addFilledWaterContainers(
            actor.civilization.inventory,1);

        if(supply!=Supply::Carry){
            bool source=false;
            for(ResourceNode& node:setup.world.resourceNodes){
                if(node.material!=MaterialKind::Water) continue;
                node.quantity=0;
                if(supply!=Supply::Natural || source) continue;
                GridPos access{};
                if(resolveCivilizationResourceAccessGridPosition(
                        setup.world,node.id,access)){
                    // Start on a real accessible bank with exactly one unit
                    // left. Finishing a paid wash must not need another unit.
                    node.quantity=1;
                    setup.runtime.at(id).pos=access;
                    source=true;
                }
            }
            CHECK(supply!=Supply::Natural || source);
        }
        const int initialNatural=naturalWaterUnits(setup.world);
        std::string error;
        CHECK(sim.restoreSnapshot(setup,&error));
        sim.step();
        auto observe=[&]()->const Character&{
            return sim.world().characters.front();
        };
        if(supply==Supply::None){
            CHECK(observe().needs.hygiene>=0.93);
            CHECK(naturalWaterUnits(sim.world())==0);
            CHECK(rawWaterUnitCount(observe().civilization.inventory)==0);
            continue;
        }
        const int expectedBank=initialNatural-(supply==Supply::Natural ? 1 : 0);
        CHECK(naturalWaterUnits(sim.world())==expectedBank);
        CHECK(rawWaterUnitCount(observe().civilization.inventory)==0);
        CHECK(simpleContainerCount(observe().civilization.inventory)
            ==(supply==Supply::Carry ? 1 : 0));

        const int duration=emergencyUseDurationTicks(goal);
        if(goal==Goal::Drink){
            CHECK(duration==1);
            CHECK(observe().needs.thirst<0.48);
            CHECK(sim.captureSnapshot().runtime.at(id).consecutiveFailures==0);
            continue;
        }

        const auto paid=sim.captureSnapshot();
        const auto& interaction=paid.runtime.at(id);
        CHECK(interaction.actionIndex<interaction.plan.size());
        CHECK(interaction.plan[interaction.actionIndex].type==ActionType::EmergencyUse);
        CHECK(interaction.plan[interaction.actionIndex].remainingTicks==duration-1);
        CHECK(sim.observeResidentPresentation(id).phase==PresentationActionPhase::Interacting);
        std::vector<std::uint8_t> bytes;
        CHECK(encodeSimulationSnapshot(paid,bytes,&error));
        SimulationStateSnapshot decoded;
        CHECK(decodeSimulationSnapshot(bytes,decoded,&error));
        Simulation resumed(1,0,CurrentWorldGenerationVersion,rules);
        CHECK(resumed.restoreSnapshot(decoded,&error));

        for(int paidMinute=1;paidMinute<duration;++paidMinute){
            const double prior=observe().needs.hygiene;
            sim.step();
            resumed.step();
            CHECK(prior-observe().needs.hygiene>0.15);
            CHECK(naturalWaterUnits(sim.world())==expectedBank);
            CHECK(rawWaterUnitCount(observe().civilization.inventory)==0);
            CHECK(simpleContainerCount(observe().civilization.inventory)
                ==(supply==Supply::Carry ? 1 : 0));
            std::vector<std::uint8_t> continuous,replayed;
            CHECK(encodeSimulationSnapshot(sim.captureSnapshot(),continuous,&error));
            CHECK(encodeSimulationSnapshot(resumed.captureSnapshot(),replayed,&error));
            CHECK(continuous==replayed);
        }
        const auto settled=sim.captureSnapshot();
        const auto& outcome=settled.runtime.at(id);
        CHECK(outcome.actionIndex>=outcome.plan.size());
        CHECK(outcome.consecutiveFailures==0);
        CHECK(observe().needs.hygiene<0.31);
    }
    std::cout<<"emergency water settlement: drink, four-tick portable/natural wash, no supply, and replay passed\n";
    return 0;
}


static int checkReusableLowDurabilityVessels()
{
    // Retain precisely the selected ordinary vessel and its stale sibling.
    for(const auto material:{MaterialKind::Water,MaterialKind::PlantFood}){
        for(const double durability:{0.01,0.02,0.021,1.0}){
            Inventory inventory;
            inventory.add({ItemKind::SimpleContainer,MaterialKind::Clay,1,0.1,0.001});
            inventory.add({ItemKind::SimpleContainer,MaterialKind::Clay,1,0.75,durability});
            for(int use=0;use<3;++use){
                GatherToolUseProfile profile;
                CHECK(consumeGatherToolUse(inventory,material,&profile));
                CHECK(profile.used && !profile.broken && profile.wear==0.0);
                CHECK(profile.tool.quality==0.75 && profile.durabilityBefore==durability);
                CHECK(profile.durabilityAfter==durability);
                CHECK(inventory.stacks().size()==2);
                CHECK(inventory.stacks()[0].quality==0.1);
                CHECK(inventory.stacks()[0].durability==0.001);
                CHECK(inventory.stacks()[0].quantity==1);
                CHECK(inventory.stacks()[1].quality==0.75);
                CHECK(inventory.stacks()[1].durability==durability);
                CHECK(inventory.stacks()[1].quantity==1);
            }
            CHECK(inventory.removeExactOne({ItemKind::SimpleContainer,
                MaterialKind::Clay,1,0.75,durability}));
            CHECK(!inspectGatherTool(inventory,material).available);
            CHECK(!consumeGatherToolUse(inventory,material));
            CHECK(simpleContainerCount(inventory)==1);
        }
    }
    Inventory cutting;
    cutting.add({ItemKind::SharpFlake,MaterialKind::Flint,1,0.75,0.01});
    GatherToolUseProfile broken;
    CHECK(consumeGatherToolUse(cutting,MaterialKind::Fiber,&broken));
    CHECK(broken.wear>0.0 && broken.broken);
    CHECK(cutting.count(ItemKind::SharpFlake,MaterialKind::Flint)==0);

    // Exercise ordinary and structural vessel authority separately.
    Inventory physical;
    PhysicalArtifact bowl;
    bowl.id=123;
    bowl.creator=1;
    bowl.createdMinute=480;
    bowl.design={{{MaterialKind::Clay,ArtifactShape::Bowl,ArtifactJoint::Integral,2}}};
    bowl.durability=1.0;
    physical.artifacts.push_back(bowl);
    GatherToolUseProfile artifactUse;
    CHECK(consumeGatherToolUse(physical,MaterialKind::Water,&artifactUse));
    CHECK(artifactUse.artifactId==bowl.id && artifactUse.wear==0.0);
    CHECK(!artifactUse.broken && physical.artifacts.size()==1);
    CHECK(physical.artifacts.front().uses==bowl.uses+1);
    CHECK(physical.artifacts.front().durability==bowl.durability);

    // Actual generated sources, paid Gather token, and existing v8/v9
    // envelopes. These are controlled inputs, not natural issuance claims.
    const auto encode=[](const Simulation& sim){
        std::vector<std::uint8_t> bytes;
        std::string error;
        if(!encodeSimulationSnapshot(sim.captureSnapshot(),bytes,&error))
            std::cerr<<error<<'\n';
        return bytes;
    };
    for(const auto seed:{874213954ULL,42ULL}){
        Simulation setup(seed,0,4);
        setup.setupNewGame();
        auto origin=setup.captureSnapshot();
        for(const auto material:{MaterialKind::Water,MaterialKind::PlantFood}){
            ResourceNodeId sourceId=0;
            GridPos contact{};
            for(const auto& source:origin.world.resourceNodes){
                if(source.material==material && source.quantity>2
                   && resolveCivilizationResourceAccessGridPosition(origin.world,source.id,contact)
                   && coreGroundTraversable(origin.world,contact)){
                    sourceId=source.id;
                    break;
                }
            }
            CHECK(sourceId!=0);
            for(const auto durability:{0.01,0.02})
                for(const bool v9:{false,true})
                    for(const bool external:{false,true}){
                        auto state=origin;
                        auto& world=state.world;
                        world.minute=481;
                        auto& actor=world.characters.front();
                        const auto id=actor.id;
                        actor.needs={0.03,0.03,0.03,0.03,0.03};
                        actor.civilization.inventory=Inventory{};
                        actor.civilization.inventory.add({ItemKind::SimpleContainer,
                            MaterialKind::Clay,1,0.75,durability});
                        actor.civilization.gatheringSkill=0.5;
                        if(!v9){
                            for(auto& peer:world.characters)
                                if(peer.id!=id) peer.alive=false;
                        }else{
                            // An independent pending social token selects the
                            // existing v9 codec; it is not a Gather prerequisite.
                            const auto proposer=world.characters[2].id;
                            const auto target=world.characters[1].id;
                            auto& family=state.runtime.at(proposer).pendingContext;
                            family.clear();
                            family.kind=ContextActionKind::Social;
                            family.token=state.nextContextActionToken++;
                            family.issuedMinute=world.minute;
                            family.social.intent=SocialIntent::FamilyPlanning;
                            family.social.target=target;
                            family.social.utility=0.73;
                            family.hasSpatialTarget=true;
                            family.targetPos=state.runtime.at(target).pos;
                        }
                        world.wildlifeEnabled=false;
                        world.wildlifePopulations.clear();
                        auto& runtime=state.runtime.at(id);
                        auto& action=runtime.pendingContext;
                        action.clear();
                        action.kind=ContextActionKind::Civilization;
                        action.token=state.nextContextActionToken++;
                        action.issuedMinute=world.minute;
                        action.civilization.intent=CivilizationIntent::Gather;
                        action.civilization.material=material;
                        action.civilization.resourceNode=sourceId;
                        action.civilization.quantity=1;
                        action.hasSpatialTarget=true;
                        action.targetPos=contact;
                        runtime.pos=contact;
                        runtime.navigationHasTarget=true;
                        runtime.navigationTarget=contact;
                        runtime.navigationArrived=true;
                        runtime.navigationArrivalRadius=1;
                        runtime.navigationRouteFailed=false;
                        runtime.navigationRoute.clear();
                        runtime.navigationRouteIndex=0;
                        const auto token=action.token;
                        const auto* source=findCivilizationResourceNodeSpatial(world,sourceId);
                        CHECK(source);
                        const int stock=source->quantity;
                        Simulation live(seed,0,4), replay(seed,0,4);
                        std::string error;
                        CHECK(live.restoreSnapshot(state,&error));
                        const auto before=encode(live);
                        CHECK(before.size()>12);
                        CHECK(before[8]==(v9?SimulationSnapshotFamilyPlanningFormatVersion
                                            :SimulationSnapshotBinaryFormatVersion));
                        SimulationStateSnapshot decoded;
                        CHECK(decodeSimulationSnapshot(before,decoded,&error));
                        CHECK(replay.restoreSnapshot(decoded,&error));
                        CHECK(encode(replay)==before);
                        live.setExternalPhysicalExecution(external);
                        replay.setExternalPhysicalExecution(external);
                        if(external){
                            CHECK(live.completeExternalContextAction(id,token,contact));
                            CHECK(replay.completeExternalContextAction(id,token,contact));
                        }else{
                            live.step();
                            replay.step();
                        }
                        const auto settled=encode(live);
                        CHECK(!settled.empty() && settled==encode(replay));
                        const auto& held=live.world().characters.front().civilization.inventory;
                        const auto* after=findCivilizationResourceNodeSpatial(live.world(),sourceId);
                        CHECK(after);
                        const int paid=material==MaterialKind::Water?1:2;
                        CHECK(after->quantity==stock-paid);
                        CHECK(held.count(ItemKind::RawMaterial,material)==paid);
                        CHECK(held.count(ItemKind::SimpleContainer,MaterialKind::Clay)==1);
                        const auto selected=inspectGatherTool(held,material);
                        CHECK(selected.available && selected.tool.quality==0.75);
                        CHECK(selected.tool.durability==durability);
                        if(material==MaterialKind::Water) CHECK(portableWaterCount(held)==paid);
                        if(external){
                            CHECK(!live.completeExternalContextAction(id,token,contact));
                            CHECK(encode(live)==settled);
                            if(v9) CHECK(settled[8]==before[8]);
                        }
                        CHECK(decodeSimulationSnapshot(settled,decoded,&error));
                        CHECK(replay.restoreSnapshot(decoded,&error));
                        CHECK(encode(replay)==settled);
                        // External physical execution is a caller-selected
                        // runtime mode, not persisted in the existing codec.
                        replay.setExternalPhysicalExecution(external);
                        CHECK(replay.externalPhysicalExecutionEnabled()
                              ==live.externalPhysicalExecutionEnabled());
                        live.step();
                        replay.step();
                        CHECK(encode(live)==encode(replay));
                    }
        }
    }
    std::cout<<"ordinary zero-wear vessel retention and paid v8/v9 Gather passed\n";
    return 0;
}

int main()
{
    CHECK(checkReusableLowDurabilityVessels()==0);
    CHECK(checkPortableWaterRepresentability()==0);
    CHECK(checkEmergencyWaterSettlement()==0);
    Simulation simulation(640041,910021);
    simulation.setupNewGame();
    World& world=simulation.world();
    CHECK(!world.characters.empty());
    CHECK(hasLiveWaterNode(world));

    Character& resident=world.characters.front();
    GridPos residentPosition{};
    CHECK(simulation.runtimePosition(resident.id,residentPosition));
    resident.needs.hunger=0.10;
    resident.needs.thirst=0.91;
    CHECK(waterCount(resident.civilization.inventory)==0);

    StorageSite storage;
    storage.id=7001;
    storage.pos={7,-3};
    addFilledWaterContainers(storage.inventory,6);
    world.storageSites={storage};

    // Urgent thirst must consume settlement logistics before making another
    // trip to a natural water resource.
    const CivilizationUtilityDecision urgent=
        urgentSurvivalProvisionGatherDecision(world,resident);
    CHECK(urgent.intent==CivilizationIntent::Retrieve);
    CHECK(urgent.storage==7001);
    CHECK(urgent.material==MaterialKind::Water);
    CHECK(urgent.quantity==2);

    GridPos target{};
    SanitationSiteId sanitationSite=0;
    CHECK(civilizationContextRequiresSpatialTarget(urgent));
    CHECK(resolveCivilizationContextTarget(
        world,resident,urgent,residentPosition,target,sanitationSite));
    CHECK(target.x==7 && target.y==-3);
    CHECK(sanitationSite==0);

    const int waterBefore=
        waterCount(resident.civilization.inventory)
        +waterCount(world.storageSites[0].inventory);
    const CivilizationExecutionResult retrieved=
        executeCivilizationDecision(world,resident,urgent);
    CHECK(retrieved.executed && retrieved.success);
    CHECK(retrieved.event.type==CivilizationEventType::Retrieved);
    CHECK(retrieved.event.quantity==2);
    CHECK(waterCount(resident.civilization.inventory)==2);
    CHECK(waterCount(world.storageSites[0].inventory)==4);
    CHECK(
        waterCount(resident.civilization.inventory)
        +waterCount(world.storageSites[0].inventory)
        ==waterBefore);

    // Existing physical Drink authority becomes available only because Core now
    // owns real carried water in real containers. Retrieval itself never
    // relieves thirst.
    CHECK(emergencyAffordanceAvailableFor(resident,Goal::Drink));
    CHECK(resident.needs.thirst==0.91);

    // Ordinary stocking keeps a small carried reserve and banks the surplus.
    world.storageSites[0].inventory.remove(
        ItemKind::RawMaterial,MaterialKind::Water,4);
    addFilledWaterContainers(resident.civilization.inventory,4);
    CHECK(waterCount(resident.civilization.inventory)==6);
    const CivilizationUtilityDecision store=
        bestStoreDecision(world,resident);
    CHECK(store.intent==CivilizationIntent::Store);
    CHECK(store.storage==7001);
    CHECK(store.material==MaterialKind::Water);
    CHECK(store.quantity==4);

    const int stockBefore=
        waterCount(resident.civilization.inventory)
        +waterCount(world.storageSites[0].inventory);
    const CivilizationExecutionResult stored=
        executeCivilizationDecision(world,resident,store);
    CHECK(stored.executed && stored.success);
    CHECK(stored.event.type==CivilizationEventType::Stored);
    CHECK(waterCount(resident.civilization.inventory)==2);
    CHECK(waterCount(world.storageSites[0].inventory)==4);
    CHECK(
        waterCount(resident.civilization.inventory)
        +waterCount(world.storageSites[0].inventory)
        ==stockBefore);

    // Loose Water is not portable. Natural Water can only be gathered into
    // available empty containers, and urgent survival uses a known source
    // directly instead of inventing carried stock.
    CHECK(resident.civilization.inventory.remove(
        ItemKind::RawMaterial,MaterialKind::Water,2));
    CHECK(world.storageSites[0].inventory.remove(
        ItemKind::RawMaterial,MaterialKind::Water,4));
    CHECK(waterCount(resident.civilization.inventory)==0);
    CHECK(waterCount(world.storageSites[0].inventory)==0);

    const CivilizationUtilityDecision directSourceSurvival=
        urgentSurvivalProvisionGatherDecision(world,resident);
    CHECK(directSourceSurvival.intent==CivilizationIntent::None);
    CHECK(actionAvailableFor(world,resident,Goal::Drink));

    ResourceNode* waterNode=nullptr;
    for(ResourceNode& node:world.resourceNodes){
        if(node.material==MaterialKind::Water && node.quantity>0){
            waterNode=&node;
            break;
        }
    }
    CHECK(waterNode!=nullptr);

    // Existing containers are currently empty because their Water was consumed/
    // removed. Filling is limited by exactly that physical capacity.
    const int emptyBefore=emptySimpleContainerCount(
        resident.civilization.inventory);
    CHECK(emptyBefore>=2);
    const int nodeBefore=waterNode->quantity;
    const CivilizationEvent filled=gatherResource(
        resident.civilization,*waterNode,10);
    CHECK(filled.quantity>0);
    CHECK(filled.quantity<=emptyBefore);
    CHECK(waterCount(resident.civilization.inventory)==filled.quantity);
    CHECK(waterNode->quantity==nodeBefore-filled.quantity);

    // Remove both Water and all containers: a bare-handed Gather cannot create
    // portable Water.
    while(resident.civilization.inventory.remove(
        ItemKind::RawMaterial,MaterialKind::Water,1)) {}
    while(resident.civilization.inventory.remove(
        ItemKind::SimpleContainer,MaterialKind::Unknown,1,true)) {}
    const int bareNodeBefore=waterNode->quantity;
    const CivilizationEvent bareGather=gatherResource(
        resident.civilization,*waterNode,3);
    CHECK(bareGather.quantity==0);
    CHECK(waterNode->quantity==bareNodeBefore);
    CHECK(rawWaterUnitCount(resident.civilization.inventory)==0);

    // Hygiene demand also retrieves real stored Water even when thirst is low.
    Simulation hygieneSimulation(640042,910022);
    hygieneSimulation.setupNewGame();
    Character& hygieneResident=hygieneSimulation.world().characters.front();
    hygieneResident.needs.hunger=0.05;
    hygieneResident.needs.thirst=0.05;
    hygieneResident.needs.sleep=0.05;
    hygieneResident.needs.bladder=0.05;
    hygieneResident.needs.hygiene=0.95;
    while(hygieneResident.civilization.inventory.remove(
        ItemKind::RawMaterial,MaterialKind::Water,1)) {}
    while(hygieneResident.civilization.inventory.remove(
        ItemKind::SimpleContainer,MaterialKind::Unknown,1,true)) {}

    GridPos hygienePosition{};
    CHECK(hygieneSimulation.runtimePosition(
        hygieneResident.id,hygienePosition));

    StorageSite hygieneStorage;
    hygieneStorage.id=7101;
    hygieneStorage.pos={hygienePosition.x+1,hygienePosition.y};
    addFilledWaterContainers(hygieneStorage.inventory,3);
    hygieneSimulation.world().storageSites={hygieneStorage};

    const CivilizationUtilityDecision hygieneRetrieve=
        bestRetrieveDecisionAtPosition(
            hygieneSimulation.world(),
            hygieneResident,
            hygienePosition);
    CHECK(hygieneRetrieve.intent==CivilizationIntent::Retrieve);
    CHECK(hygieneRetrieve.material==MaterialKind::Water);
    CHECK(hygieneRetrieve.storage==7101);

    const CivilizationExecutionResult hygieneRetrieved=
        executeCivilizationDecisionAtPosition(
            hygieneSimulation.world(),
            hygieneResident,
            hygieneRetrieve,
            hygieneStorage.pos);
    CHECK(hygieneRetrieved.executed && hygieneRetrieved.success);
    CHECK(portableWaterCount(
        hygieneResident.civilization.inventory)>0);
    CHECK(actionAvailableFor(
        hygieneSimulation.world(),
        hygieneResident,
        Goal::Wash));

    // Generic inventory/storage authority already participates in snapshots;
    // verify the new water reserve path round-trips without a parallel state.
    addFilledWaterContainers(world.storageSites[0].inventory,5);
    addFilledWaterContainers(resident.civilization.inventory,1);

    const SimulationStateSnapshot snapshot=simulation.captureSnapshot();
    std::vector<std::uint8_t> bytes;
    std::string error;
    CHECK(encodeSimulationSnapshot(snapshot,bytes,&error));
    CHECK(error.empty());

    SimulationStateSnapshot decoded;
    CHECK(decodeSimulationSnapshot(bytes,decoded,&error));
    CHECK(error.empty());
    CHECK(!decoded.world.storageSites.empty());
    CHECK(!decoded.world.characters.empty());
    CHECK(waterCount(decoded.world.storageSites[0].inventory)==5);
    CHECK(waterCount(
        decoded.world.characters.front().civilization.inventory)==1);

    // S03: carried storage-unit totals must stay representable when valid
    // split-quality stacks (or several residents' loads) exceed int range.
    {
        World storageWorld(1);
        storageWorld.storageSites.clear();
        storageWorld.facilities.clear();
        auto makeCarrier=[](CharacterId id,const char* name){
            Character carrier;
            carrier.id=id;
            carrier.name=name;
            carrier.alive=true;
            carrier.lifeStage=LifeStage::Adult;
            carrier.civilization.character=id;
            return carrier;
        };
        Character carrier=makeCarrier(1,"Carrier");
        carrier.civilization.inventory.add(
            {ItemKind::RawMaterial,MaterialKind::PlantFood,1200000000,0.30,1.0});
        carrier.civilization.inventory.add(
            {ItemKind::RawMaterial,MaterialKind::PlantFood,1200000000,0.90,1.0});
        CHECK(carrier.civilization.inventory.stacks().size()==2);
        const PrimitiveStorageNeedObservation personal=
            observePrimitiveStorageNeed(storageWorld,carrier);
        CHECK(personal.carriedUnits==std::numeric_limits<int>::max());
        CHECK(personal.recognized);
        CHECK(personal.pressure>=0.99);

        Character partner=makeCarrier(2,"Partner");
        carrier=makeCarrier(1,"Carrier");
        carrier.civilization.inventory.add(
            {ItemKind::RawMaterial,MaterialKind::PlantFood,1200000000,0.30,1.0});
        partner.civilization.inventory.add(
            {ItemKind::RawMaterial,MaterialKind::PlantFood,1200000000,0.90,1.0});
        Character observer=makeCarrier(3,"Observer");
        storageWorld.characters={carrier,partner,observer};
        SettlementPopulation population{{1,{1,0}},{2,{2,0}},{3,{0,0}}};
        const PrimitiveStorageNeedObservation shared=
            observePrimitiveStorageNeed(storageWorld,observer,{0,0},&population);
        CHECK(shared.localResidents==3);
        CHECK(shared.localCarriedUnits==std::numeric_limits<int>::max());
        CHECK(shared.recognized);
        CHECK(shared.pressure>=0.99);
    }

    std::cout << "durable water storage/retrieval authority passed\n";
    return 0;
}
