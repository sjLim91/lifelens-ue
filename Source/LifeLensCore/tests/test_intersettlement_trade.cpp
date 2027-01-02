#include <algorithm>
#include <iostream>
#include <limits>
#include <string>
#include <vector>

#include "lifelens/CoreNavigation.h"
#include "lifelens/SettlementTrade.h"
#include "lifelens/Death.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

#define CHECK(expr) do { \
    if(!(expr)) { \
        std::cerr << "CHECK failed: " #expr << " at line " << __LINE__ << '\n'; \
        return 1; \
    } \
} while(false)

static Character makeTrader(
    CharacterId id,
    const char* name,
    MaterialKind material,
    int quantity,
    double mobility)
{
    Character resident;
    resident.id=id;
    resident.name=name;
    resident.alive=true;
    resident.lifeStage=LifeStage::Adult;
    resident.civilization.character=id;
    resident.civilization.inventory.add(
        {ItemKind::RawMaterial,material,quantity,0.8,1.0});
    resident.personality.curiosity=mobility;
    resident.personality.adaptability=mobility;
    resident.personality.sociability=mobility;
    resident.needs.hunger=0.05;
    resident.needs.thirst=0.05;
    resident.needs.sleep=0.05;
    resident.needs.bladder=0.05;
    resident.needs.hygiene=0.05;
    return resident;
}

static bool appendOperationalStorage(
    World& world,
    FacilityId facilityId,
    StorageId storageId,
    GridPos pos,
    CharacterId owner)
{
    StorageSite storage;
    storage.id=storageId;
    storage.pos=pos;
    world.storageSites.push_back(storage);

    ConstructedFacility facility=
        makeFacilityConstructionSite(
            facilityId,
            FacilityKind::PrimitiveStorage,
            pos,
            owner,
            world.minute);
    for(auto& requirement:facility.requirements){
        requirement.delivered=requirement.required;
    }
    facility.constructionWork=facility.requiredWork;
    if(!activateConstructedFacility(
            facility,storageId,world.minute)){
        return false;
    }
    world.facilities.push_back(std::move(facility));
    return true;
}

static bool findReachableTradeDestination(
    const World& world,
    GridPos start,
    GridPos& outDestination,
    int& outRouteLength)
{
    const int minimumDistance=SettlementServiceRadiusGrid*3;
    const int maximumDistance=
        WorldChunkSpanGridCells*InterSettlementTradeMaxDistanceChunks
        -WorldChunkSpanGridCells;

    const int directions[8][2]={
        {1,0},{-1,0},{0,1},{0,-1},
        {1,1},{1,-1},{-1,1},{-1,-1}
    };
    for(int distance=minimumDistance;
        distance<=maximumDistance;
        distance+=WorldChunkSpanGridCells){
        for(const auto& direction:directions){
            GridPos candidate{
                start.x+direction[0]*distance,
                start.y+direction[1]*distance
            };
            if(!coreGroundTraversable(world,candidate)) continue;
            std::vector<GridPos> route;
            if(!buildCoreGroundRoute(
                    world,start,candidate,1,route)){
                continue;
            }
            if(static_cast<int>(route.size())
               <=SettlementServiceRadiusGrid*2
               || static_cast<int>(route.size())
                    >SettlementServiceRadiusGrid*5){
                continue;
            }
            outDestination=candidate;
            outRouteLength=static_cast<int>(route.size());
            return true;
        }
    }
    return false;
}

int main()
{
    // Pure Core economics: two settled clusters with complementary stock
    // should produce a long-range mission, but merely choosing the mission must
    // not mutate either inventory.
    World modelWorld(606201);
    modelWorld.characters.clear();
    modelWorld.facilities.clear();
    modelWorld.storageSites.clear();
    modelWorld.resourceNodes.clear();

    Character woodTrader=
        makeTrader(1,"WoodTrader",MaterialKind::Wood,8,1.0);
    Character stoneTrader=
        makeTrader(2,"StoneTrader",MaterialKind::Stone,8,0.15);
    modelWorld.characters={woodTrader,stoneTrader};

    const GridPos firstPos{0,0};
    const GridPos secondPos{
        SettlementServiceRadiusGrid*3,
        0
    };
    CHECK(appendOperationalStorage(
        modelWorld,1,1,firstPos,1));
    CHECK(appendOperationalStorage(
        modelWorld,2,2,secondPos,2));

    SettlementPopulation modelPopulation{
        {1,firstPos},
        {2,secondPos}
    };
    const SettlementNetworkObservation modelNetwork=
        observeSettlementNetwork(
            modelWorld,&modelPopulation);
    CHECK(modelNetwork.activeSettlementCount==2);

    // Trade lookup uses the same infrastructure service footprint as settlement
    // assignment. A long connected cluster must not lose an endpoint resident
    // merely because its display anchor lies farther than the service radius.
    SettlementNetworkObservation elongatedNetwork;
    SettlementClusterObservation elongatedCluster;
    elongatedCluster.id=9001;
    elongatedCluster.anchor={
        SettlementServiceRadiusGrid*2,
        0
    };
    elongatedCluster.active=true;
    elongatedCluster.established=true;
    for(int index=0;index<4;++index){
        elongatedCluster.servicePositions.push_back(
            {index*SettlementServiceRadiusGrid,0});
    }
    elongatedNetwork.settlements.push_back(elongatedCluster);
    elongatedNetwork.settlementCount=1;
    elongatedNetwork.activeSettlementCount=1;
    const SettlementClusterObservation* endpointCluster=
        settlementClusterForPosition(elongatedNetwork,{0,0});
    CHECK(endpointCluster!=nullptr);
    CHECK(endpointCluster->id==elongatedCluster.id);

    RelationshipBook modelRelationships;
    modelRelationships.getOrCreate(1,2).trust=0.95;
    modelRelationships.getOrCreate(2,1).trust=0.95;
    SocialKnowledgeBook modelKnowledge;

    const int woodBefore=
        modelWorld.characters[0].civilization.inventory.count(
            ItemKind::RawMaterial,MaterialKind::Wood);
    const int stoneBefore=
        modelWorld.characters[1].civilization.inventory.count(
            ItemKind::RawMaterial,MaterialKind::Stone);

    const InterSettlementTradeMission mission=
        bestInterSettlementTradeMission(
            modelWorld,
            modelNetwork,
            modelPopulation,
            modelRelationships,
            modelKnowledge);

    CHECK(mission.available);
    CHECK(mission.traveler==1);
    CHECK(mission.partner==2);
    CHECK(mission.originSettlement!=mission.destinationSettlement);
    CHECK(mission.exchange.valid());
    CHECK(mission.score>=InterSettlementTradeMissionThreshold);
    CHECK(
        modelWorld.characters[0].civilization.inventory.count(
            ItemKind::RawMaterial,MaterialKind::Wood)
        ==woodBefore);
    CHECK(
        modelWorld.characters[1].civilization.inventory.count(
            ItemKind::RawMaterial,MaterialKind::Stone)
        ==stoneBefore);

    // The same real stock may support two legal partners. A thought ranks a
    // partner; it cannot change barter's economic score or create inventory.
    {
        World competing=modelWorld;
        competing.minute=1;
        competing.characters.push_back(
            makeTrader(3,"OtherStoneTrader",MaterialKind::Stone,8,0.15));
        SettlementPopulation positions=modelPopulation;
        positions.emplace(3,secondPos);
        RelationshipBook relations=modelRelationships;
        relations.getOrCreate(1,3).trust=0.95;
        relations.getOrCreate(3,1).trust=0.95;
        const auto network=observeSettlementNetwork(competing,&positions);
        const auto baseline=bestInterSettlementTradeMission(
            competing,network,positions,relations,modelKnowledge);
        CHECK(baseline.available &&baseline.partner==2);

        AcceptedCognitiveDecision thought;
        thought.actor=1;
        thought.target=3;
        thought.minute=1;
        thought.trigger=CognitiveTriggerKind::Reflection;
        thought.contextFingerprint=790103;
        thought.backendIdentity="local-test";
        thought.intent=CognitiveIntentKind::TradeWithResident;
        thought.priority=1.0;
        thought.rationaleDigest="choose-real-partner";
        std::vector<AcceptedCognitiveDecision> journal;
        CHECK(appendAcceptedCognitiveDecision(journal,thought,competing));
        const auto selected=bestInterSettlementTradeMission(
            competing,network,positions,relations,modelKnowledge,
            nullptr,&journal);
        CHECK(selected.available);
        CHECK(selected.traveler==1 &&selected.partner==3);
        CHECK(selected.score==baseline.score);
        CHECK(competing.characters[0].civilization.inventory.count(
            ItemKind::RawMaterial,MaterialKind::Wood)==woodBefore);
        // Eligibility still outranks the model's preference.
        const std::set<CharacterId> eligible{1,2};
        const auto blocked=bestInterSettlementTradeMission(
            competing,network,positions,relations,modelKnowledge,
            &eligible,&journal);
        CHECK(blocked.partner==2);
    }

    // Trade-route evidence belongs to the settlement pair, not to whichever
    // settlement the traveler happens to be standing inside after the trip.
    CHECK(registerInterSettlementTradeFact(
        modelKnowledge,
        modelWorld.characters[0],
        modelWorld.characters[1],
        mission.originSettlement,
        mission.destinationSettlement,
        mission.exchange,
        10,
        modelWorld.seed)!=nullptr);

    SettlementTradeNetworkObservation route=
        observeSettlementTradeNetwork(
            modelWorld,
            modelKnowledge,
            modelNetwork,
            modelPopulation);
    CHECK(route.routeCount==1);
    CHECK(route.activeRouteCount==0);
    CHECK(route.exchangeEvidenceCount==1);
    CHECK(route.routes.front().partnerCount==1);

    CHECK(registerInterSettlementTradeFact(
        modelKnowledge,
        modelWorld.characters[0],
        modelWorld.characters[1],
        mission.originSettlement,
        mission.destinationSettlement,
        mission.exchange,
        20,
        modelWorld.seed)!=nullptr);

    route=observeSettlementTradeNetwork(
        modelWorld,
        modelKnowledge,
        modelNetwork,
        modelPopulation);
    CHECK(route.routeCount==1);
    CHECK(route.activeRouteCount==1);
    CHECK(route.routes.front().active);
    CHECK(route.routes.front().exchangeCount==2);

    // S04: valid saved resident/storage stacks may each carry up to INT_MAX
    // units. A settlement that physically holds INT_MAX Wood plus 5 more in a
    // second storage once wrapped its sum to a negative int in
    // settlementMaterialUnits: surplus became 0, deficit became a huge
    // positive number and the real inter-settlement trade mission disappeared.
    {
        World abundant=modelWorld;
        abundant.characters[0].civilization.inventory=Inventory{};
        abundant.characters[0].civilization.inventory.add(
            {ItemKind::RawMaterial,MaterialKind::Wood,
             std::numeric_limits<int>::max(),0.8,1.0});
        CHECK(appendOperationalStorage(abundant,3,3,firstPos,1));
        abundant.storageSites.back().inventory.add(
            {ItemKind::RawMaterial,MaterialKind::Wood,5,0.8,1.0});
        const SettlementNetworkObservation abundantNetwork=
            observeSettlementNetwork(abundant,&modelPopulation);
        const auto* abundantOrigin=
            settlementClusterForPosition(abundantNetwork,firstPos);
        CHECK(abundantOrigin!=nullptr);
        CHECK(settlementMaterialUnits(
            abundant,modelPopulation,abundantNetwork,abundantOrigin->id,
            MaterialKind::Wood)==std::numeric_limits<int>::max());
        CHECK(settlementMaterialSurplusUnits(
            abundant,modelPopulation,abundantNetwork,abundantOrigin->id,
            MaterialKind::Wood)==std::numeric_limits<int>::max()-1);
        CHECK(settlementMaterialDeficitUnits(
            abundant,modelPopulation,abundantNetwork,abundantOrigin->id,
            MaterialKind::Wood)==0);
        const InterSettlementTradeMission abundantMission=
            bestInterSettlementTradeMission(
                abundant,abundantNetwork,modelPopulation,
                modelRelationships,modelKnowledge);
        CHECK(abundantMission.available);
        CHECK(abundantMission.traveler==1);
        CHECK(abundantMission.partner==2);
    }

    // End-to-end runtime: schedule at the hourly economy boundary, walk to the
    // other settlement, exchange only after arrival, then physically return.
    SimulationRuleset tradeRules=DefaultSimulationRuleset;
    tradeRules.needs.hungerPerMinute=0.0;
    tradeRules.needs.thirstPerMinute=0.0;
    tradeRules.needs.sleepPerMinute=0.0;
    tradeRules.needs.bladderPerMinute=0.0;
    tradeRules.needs.hygienePerMinute=0.0;
    Simulation simulation(
        606202,
        0,
        CurrentWorldGenerationVersion,
        tradeRules);
    simulation.setupNewGame();
    SimulationStateSnapshot snapshot=
        simulation.captureSnapshot();
    CHECK(snapshot.world.characters.size()>=2);

    CharacterId firstId=snapshot.world.characters[0].id;
    CharacterId secondId=snapshot.world.characters[1].id;
    auto firstRuntime=snapshot.runtime.find(firstId);
    auto secondRuntime=snapshot.runtime.find(secondId);
    CHECK(firstRuntime!=snapshot.runtime.end());
    CHECK(secondRuntime!=snapshot.runtime.end());

    const GridPos runtimeOrigin=firstRuntime->second.pos;
    GridPos runtimeDestination{};
    int oneWayRouteLength=0;
    CHECK(findReachableTradeDestination(
        snapshot.world,
        runtimeOrigin,
        runtimeDestination,
        oneWayRouteLength));
    CHECK(manhattan(
        runtimeOrigin,runtimeDestination)
        >SettlementServiceRadiusGrid);

    snapshot.world.minute=59;
    snapshot.world.facilities.clear();
    snapshot.world.storageSites.clear();

    for(Character& resident:snapshot.world.characters){
        resident.civilization.inventory=Inventory{};
        resident.needs.hunger=0.05;
        resident.needs.thirst=0.05;
        resident.needs.sleep=0.05;
        resident.needs.bladder=0.05;
        resident.needs.hygiene=0.05;
        resident.personality.curiosity=0.10;
        resident.personality.adaptability=0.10;
        resident.personality.sociability=0.10;

        auto runtime=snapshot.runtime.find(resident.id);
        CHECK(runtime!=snapshot.runtime.end());
        runtime->second.goal=Goal::Idle;
        runtime->second.plan.clear();
        runtime->second.actionIndex=0;
        runtime->second.pendingContext.clear();
        runtime->second.navigationRoute.clear();
        runtime->second.navigationRouteIndex=0;
        runtime->second.navigationHasTarget=false;
        runtime->second.navigationArrived=false;
        runtime->second.navigationRouteFailed=false;
        runtime->second.socialActive=false;
        runtime->second.penaltyUntilMinute=10000;
        runtime->second.pos=runtimeOrigin;
    }

    Character& runtimeFirst=snapshot.world.characters[0];
    Character& runtimeSecond=snapshot.world.characters[1];
    runtimeFirst.personality.curiosity=1.0;
    runtimeFirst.personality.adaptability=1.0;
    runtimeFirst.personality.sociability=1.0;
    runtimeFirst.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Wood,10,0.8,1.0});
    runtimeSecond.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Stone,10,0.8,1.0});

    firstRuntime=snapshot.runtime.find(firstId);
    secondRuntime=snapshot.runtime.find(secondId);
    firstRuntime->second.pos=runtimeOrigin;
    secondRuntime->second.pos=runtimeDestination;

    CHECK(appendOperationalStorage(
        snapshot.world,
        1001,
        1001,
        runtimeOrigin,
        firstId));
    CHECK(appendOperationalStorage(
        snapshot.world,
        2001,
        2001,
        runtimeDestination,
        secondId));

    snapshot.relationships.getOrCreate(
        firstId,secondId).trust=0.95;
    snapshot.relationships.getOrCreate(
        secondId,firstId).trust=0.95;

    // The historical death transition retains a resident's runtime position.
    // A valid settlement must not reserve food, stone or wood for that person,
    // nor suppress an otherwise feasible existing trade route. Same physically
    // reachable controlled world, same actual stock and retained identities.
    for(const int wood:{3,8})for(const int deceasedCount:{0,1,2}){
        auto demand=snapshot;
        CHECK(demand.world.characters.size()==4);
        auto& woodOwner=demand.world.characters[0];
        CHECK(woodOwner.civilization.inventory.remove(ItemKind::RawMaterial,MaterialKind::Wood,10-wood));
        std::vector<Character*> people;
        for(auto& resident:demand.world.characters)people.push_back(&resident);
        for(int i=0;i<deceasedCount;++i){
            // A controlled invocation of the existing historical death action,
            // not a new mortality policy or a natural death claim.
            auto& deceased=demand.world.characters[2+i];
            CHECK(applyDeath(deceased,demand.world.minute,DeathCause::Other,people,
                demand.relationships,demand.romances).died);
            CHECK(!deceased.alive && deceased.deathMinute==demand.world.minute);
            CHECK(demand.runtime.count(deceased.id)==1);
        }
        std::vector<std::uint8_t> controlledBytes;
        std::string demandError;
        CHECK(encodeSimulationSnapshot(demand,controlledBytes,&demandError));
        SimulationStateSnapshot reopened;
        CHECK(decodeSimulationSnapshot(controlledBytes,reopened,&demandError));
        Simulation control(606202,0,CurrentWorldGenerationVersion,tradeRules);
        Simulation replay(606202,0,CurrentWorldGenerationVersion,tradeRules);
        CHECK(control.restoreSnapshot(reopened,&demandError));
        CHECK(replay.restoreSnapshot(reopened,&demandError));
        const auto restored=control.captureSnapshot();
        SettlementPopulation allPositions;
        for(const auto& entry:restored.runtime)allPositions.emplace(entry.first,entry.second.pos);
        CHECK(allPositions.size()==4);
        const auto network=observeSettlementNetwork(control.world(),&allPositions);
        CHECK(network.activeSettlementCount==2);
        const auto* origin=settlementClusterForPosition(network,runtimeOrigin);
        CHECK(origin &&origin->residentCount==3-deceasedCount);
        const int living=origin->residentCount;
        CHECK(settlementMaterialDesiredUnits(control.world(),allPositions,network,origin->id,MaterialKind::Wood)==living);
        CHECK(settlementMaterialUnits(control.world(),allPositions,network,origin->id,MaterialKind::Wood)==wood);
        CHECK(settlementMaterialSurplusUnits(control.world(),allPositions,network,origin->id,MaterialKind::Wood)==wood-living);
        CHECK(settlementMaterialDeficitUnits(control.world(),allPositions,network,origin->id,MaterialKind::PlantFood)==2*living);
        CHECK(settlementMaterialDeficitUnits(control.world(),allPositions,network,origin->id,MaterialKind::Stone)==living);
        const auto mission=bestInterSettlementTradeMission(control.world(),network,allPositions,
            control.relationships(),control.socialKnowledge());
        const bool expectMission=wood>living;
        CHECK(mission.available==expectMission);
        if(expectMission){CHECK(mission.traveler==firstId &&mission.partner==secondId &&mission.exchange.quantityEach==1);}
        control.step();replay.step();
        const auto issued=control.observePendingContextAction(firstId);
        CHECK((issued.active && issued.kind==ContextActionKind::Trade)==expectMission);
        if(expectMission)CHECK(issued.targetResident==secondId);
        CHECK(control.world().characters[0].civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Wood)==wood);
        CHECK(control.world().characters[1].civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Stone)==10);
        std::vector<std::uint8_t> stepped,resumed;
        CHECK(encodeSimulationSnapshot(control.captureSnapshot(),stepped,&demandError));
        CHECK(encodeSimulationSnapshot(replay.captureSnapshot(),resumed,&demandError));
        CHECK(stepped==resumed);
        for(int i=0;i<deceasedCount;++i){
            CHECK(!control.world().characters[2+i].alive);
            CHECK(control.captureSnapshot().runtime.count(control.world().characters[2+i].id)==1);
        }
    }

    std::string error;
    CHECK(simulation.restoreSnapshot(snapshot,&error));
    CHECK(error.empty());
    std::vector<CoreContextOutcomeEvent> coreTradeOutcomes;
    simulation.onCoreContextOutcome(
        [&](const CoreContextOutcomeEvent& event){
            if(event.actor==firstId &&event.kind==ContextActionKind::Trade)
                coreTradeOutcomes.push_back(event);
        });

    const SettlementNetworkObservation runtimeNetworkBefore=
        simulation.observeSettlementNetwork();
    CHECK(runtimeNetworkBefore.activeSettlementCount==2);
    const SettlementClusterObservation* firstSettlement=
        settlementClusterForPosition(
            runtimeNetworkBefore,runtimeOrigin);
    const SettlementClusterObservation* secondSettlement=
        settlementClusterForPosition(
            runtimeNetworkBefore,runtimeDestination);
    CHECK(firstSettlement!=nullptr);
    CHECK(secondSettlement!=nullptr);
    CHECK(firstSettlement->id!=secondSettlement->id);
    const SettlementClusterId runtimeOriginSettlement=
        firstSettlement->id;
    const SettlementClusterId runtimeDestinationSettlement=
        secondSettlement->id;

    const int firstWoodBefore=
        simulation.world().characters[0]
            .civilization.inventory.count(
                ItemKind::RawMaterial,MaterialKind::Wood);
    const int firstStoneBefore=
        simulation.world().characters[0]
            .civilization.inventory.count(
                ItemKind::RawMaterial,MaterialKind::Stone);

    const auto tradeRequest=simulation.observeCognitiveRequest(
        firstId,CognitiveTriggerKind::Reflection);
    CognitiveProposal tradeThought;
    tradeThought.actor=firstId;
    tradeThought.intent=CognitiveIntentKind::TradeWithResident;
    tradeThought.targetResident=secondId;
    tradeThought.priority=1.0;
    CHECK(simulation.acceptCognitiveProposal(
        tradeRequest,tradeThought,"local-test","real-trade-journey"));

    {
        auto competing=simulation.captureSnapshot();
        const auto thirdId=competing.world.characters[2].id;
        const GridPos disconnected{303,47};
        CHECK(coreGroundTraversable(competing.world,disconnected));
        std::vector<GridPos> route;
        CHECK(!buildCoreGroundRoute(competing.world,runtimeOrigin,disconnected,1,route));
        CHECK(buildCoreGroundRoute(competing.world,runtimeOrigin,runtimeDestination,1,route));
        competing.runtime.at(thirdId).pos=disconnected;
        competing.world.characters[2].civilization.inventory.add(
           {ItemKind::RawMaterial,MaterialKind::Stone,10,0.8,1.0});
        CHECK(appendOperationalStorage(competing.world,3001,3001,disconnected,thirdId));
        competing.relationships.getOrCreate(firstId,thirdId).trust=0.95;
        competing.relationships.getOrCreate(thirdId,firstId).trust=0.95;
        // Use pre-proposal restore to ensure actual observations generate this
        // competing request, not the original pair's prior preference.
        competing.acceptedCognitiveDecisions.clear();
        competing.cognitiveCausalJournal.clear();
        Simulation alternate(competing.world.seed,competing.world.populationSeed,
              competing.world.generationVersion,competing.ruleset);
        CHECK(alternate.restoreSnapshot(competing,&error));
        const auto req=alternate.observeCognitiveRequest(firstId,CognitiveTriggerKind::Reflection);
        auto alternateThought=tradeThought;
        alternateThought.targetResident=thirdId;
        CHECK(alternate.acceptCognitiveProposal(req,alternateThought,"local-test","unreachable-preferred-partner"));
        const auto nt=alternate.observeSettlementNetwork();
        CHECK(nt.activeSettlementCount==3);
        SettlementPopulation candidatePositions;
        for (const auto& [id,run]:competing.runtime) candidatePositions.emplace(id,run.pos);
        const auto naive=bestInterSettlementTradeMission(
           alternate.world(),nt,candidatePositions,alternate.relationships(),alternate.socialKnowledge(),
           nullptr,&alternate.acceptedCognitiveDecisions());
        std::cout<<"ranked preferred candidate "<<naive.partner<<" score "<<naive.score<<"\n";
        CHECK(naive.available && naive.traveler==firstId && naive.partner==thirdId);
        alternate.step();
        const auto task=alternate.observePendingContextAction(firstId);
        std::cout<<"actual departure active="<<task.active<<" target="<<task.targetResident
                 <<" expected reachable="<<secondId<<"\n";
        CHECK(task.active && task.kind==ContextActionKind::Trade && task.targetResident==secondId);
        const auto stock=[](const Simulation& current,CharacterId id,MaterialKind material){
            return cognitiveCharacter(current.world(),id)->civilization.inventory
                .count(ItemKind::RawMaterial,material);
        };
        CHECK(stock(alternate,firstId,MaterialKind::Wood)==10);
        CHECK(stock(alternate,firstId,MaterialKind::Stone)==0);
        CHECK(stock(alternate,secondId,MaterialKind::Wood)==0);
        CHECK(stock(alternate,secondId,MaterialKind::Stone)==10);
        CHECK(stock(alternate,thirdId,MaterialKind::Stone)==10);
        std::vector<std::uint8_t> bytes;
        CHECK(encodeSimulationSnapshot(alternate.captureSnapshot(),bytes,&error));
        SimulationStateSnapshot restoredOutbound;
        CHECK(decodeSimulationSnapshot(bytes,restoredOutbound,&error));
        Simulation replay(competing.world.seed,competing.world.populationSeed,
             competing.world.generationVersion,competing.ruleset);
        CHECK(replay.restoreSnapshot(restoredOutbound,&error));
        std::vector<CoreContextOutcomeEvent> actual;
        std::vector<CoreContextOutcomeEvent> restoredEvents;
        alternate.onCoreContextOutcome([&](const auto& event){
           if(event.actor==firstId && event.kind==ContextActionKind::Trade)actual.push_back(event);
        });
        replay.onCoreContextOutcome([&](const auto& event){
           if(event.actor==firstId && event.kind==ContextActionKind::Trade)restoredEvents.push_back(event);
        });
        for(int minute=0;minute<3*24*60-10 && actual.size()<2;++minute){
            alternate.step();
            replay.step();
        }
        CHECK(actual.size()==2 && restoredEvents.size()==2);
        CHECK(actual[0].code==CoreContextOutcomeCode::TradeExchanged);
        CHECK(actual[1].code==CoreContextOutcomeCode::TradeReturned);
        for(std::size_t i=0;i<actual.size();++i){
            CHECK(actual[i].target==secondId);
            CHECK(actual[i].token==task.token);
            CHECK(actual[i].target==restoredEvents[i].target);
            CHECK(actual[i].code==restoredEvents[i].code);
            CHECK(actual[i].minute==restoredEvents[i].minute);
        }
        CHECK(stock(alternate,firstId,MaterialKind::Wood)==9);
        CHECK(stock(alternate,firstId,MaterialKind::Stone)==1);
        CHECK(stock(alternate,secondId,MaterialKind::Wood)==1);
        CHECK(stock(alternate,secondId,MaterialKind::Stone)==9);
        CHECK(stock(alternate,thirdId,MaterialKind::Stone)==10);
        CHECK(stock(alternate,thirdId,MaterialKind::Wood)==0);
        const auto& trace=alternate.cognitiveCausalJournal().back();
        CHECK(trace.accepted && trace.origin.target==thirdId && trace.steps.empty());
        const auto networkEvidence=alternate.observeSettlementTradeNetwork();
        CHECK(networkEvidence.exchangeEvidenceCount==1);
        GridPos finalPosition{};
        CHECK(alternate.runtimePosition(firstId,finalPosition));
        CHECK(contextActionNearTarget(finalPosition,runtimeOrigin,1));
        std::vector<std::uint8_t> restoredBytes;
        CHECK(encodeSimulationSnapshot(alternate.captureSnapshot(),bytes,&error));
        CHECK(encodeSimulationSnapshot(replay.captureSnapshot(),restoredBytes,&error));
        CHECK(bytes==restoredBytes);
        std::cout<<"reachable fallback exchanged at m"<<actual[0].minute
                  <<" and returned m"<<actual[1].minute
                  <<" with identical restored bytes\n";
    }

    simulation.step(); // 59 -> 60, hourly economy schedules the trip.

    PendingContextActionObservation pending=
        simulation.observePendingContextAction(firstId);
    CHECK(pending.active);
    CHECK(pending.kind==ContextActionKind::Trade);
    CHECK(pending.targetResident==secondId);
    CHECK(
        simulation.world().characters[0]
            .civilization.inventory.count(
                ItemKind::RawMaterial,MaterialKind::Wood)
        ==firstWoodBefore);
    CHECK(
        simulation.world().characters[0]
            .civilization.inventory.count(
                ItemKind::RawMaterial,MaterialKind::Stone)
        ==firstStoneBefore);

    // The packed trade payload is part of the existing pending-context codec
    // and must round-trip before a single movement step occurs.
    {
        SimulationStateSnapshot inFlight=
            simulation.captureSnapshot();
        const auto runtime=inFlight.runtime.find(firstId);
        CHECK(runtime!=inFlight.runtime.end());
        const TradeContextPayload payload=
            tradeContextPayload(
                runtime->second.pendingContext);
        CHECK(payload.partner==secondId);
        CHECK(payload.originSettlement==runtimeOriginSettlement);
        CHECK(payload.destinationSettlement==runtimeDestinationSettlement);
        CHECK(!payload.returning);
        CHECK(payload.originPos.x==runtimeOrigin.x);
        CHECK(payload.originPos.y==runtimeOrigin.y);

        const TradeJourneyState journey=
            runtime->second.tradeJourney;
        CHECK(journey.active);
        CHECK(journey.partner==secondId);
        CHECK(journey.originSettlement==runtimeOriginSettlement);
        CHECK(journey.destinationSettlement==runtimeDestinationSettlement);
        CHECK(journey.originPos.x==runtimeOrigin.x);
        CHECK(journey.originPos.y==runtimeOrigin.y);
        CHECK(journey.firstGives==MaterialKind::Wood);
        CHECK(journey.secondGives==MaterialKind::Stone);
        CHECK(journey.quantityEach==1);
        CHECK(!journey.returning);
        CHECK(!journey.exchanged);

        std::vector<std::uint8_t> bytes;
        CHECK(encodeSimulationSnapshot(
            inFlight,bytes,&error));
        CHECK(error.empty());
        SimulationStateSnapshot decoded;
        CHECK(decodeSimulationSnapshot(
            bytes,decoded,&error));
        CHECK(error.empty());
        const auto decodedRuntime=
            decoded.runtime.find(firstId);
        CHECK(decodedRuntime!=decoded.runtime.end());
        const TradeContextPayload decodedPayload=
            tradeContextPayload(
                decodedRuntime->second.pendingContext);
        CHECK(decodedPayload.partner==payload.partner);
        CHECK(decodedPayload.originSettlement==payload.originSettlement);
        CHECK(decodedPayload.destinationSettlement==payload.destinationSettlement);
        CHECK(decodedPayload.originPos.x==payload.originPos.x);
        CHECK(decodedPayload.originPos.y==payload.originPos.y);
        CHECK(decodedPayload.returning==payload.returning);

        const TradeJourneyState& decodedJourney=
            decodedRuntime->second.tradeJourney;
        CHECK(decodedJourney.active);
        CHECK(decodedJourney.partner==journey.partner);
        CHECK(decodedJourney.utility==journey.utility);
        CHECK(decodedJourney.originSettlement==journey.originSettlement);
        CHECK(decodedJourney.destinationSettlement==journey.destinationSettlement);
        CHECK(decodedJourney.originPos.x==journey.originPos.x);
        CHECK(decodedJourney.originPos.y==journey.originPos.y);
        CHECK(decodedJourney.firstGives==journey.firstGives);
        CHECK(decodedJourney.secondGives==journey.secondGives);
        CHECK(decodedJourney.quantityEach==journey.quantityEach);
        CHECK(decodedJourney.legStartedMinute==journey.legStartedMinute);
        CHECK(!decodedJourney.returning);
        CHECK(!decodedJourney.exchanged);

        std::vector<std::uint8_t> reencoded;
        CHECK(encodeSimulationSnapshot(
            decoded,reencoded,&error));
        CHECK(reencoded==bytes);

        // Survival may preempt the currently-running Trade context, but the
        // durable journey must survive. Once the urgent survival work has
        // finished, an idle runtime resumes the exact same journey.
        Simulation preemptedSimulation(
            decoded.world.seed,
            decoded.world.populationSeed,
            decoded.world.generationVersion,
            decoded.ruleset);
        CHECK(preemptedSimulation.restoreSnapshot(
            decoded,&error));
        CHECK(error.empty());

        Character* preemptedActor=nullptr;
        for(Character& resident:preemptedSimulation.world().characters){
            if(resident.id==firstId){
                preemptedActor=&resident;
                break;
            }
        }
        CHECK(preemptedActor!=nullptr);
        preemptedActor->needs.hunger=0.99;
        preemptedSimulation.step();

        SimulationStateSnapshot afterPreempt=
            preemptedSimulation.captureSnapshot();
        auto afterPreemptRuntime=
            afterPreempt.runtime.find(firstId);
        CHECK(afterPreemptRuntime!=afterPreempt.runtime.end());
        CHECK(afterPreemptRuntime->second.tradeJourney.active);
        CHECK(!afterPreemptRuntime->second.tradeJourney.returning);
        CHECK(afterPreemptRuntime->second.tradeJourney.partner==secondId);

        for(Character& resident:afterPreempt.world.characters){
            if(resident.id!=firstId) continue;
            resident.needs.hunger=0.05;
            resident.needs.thirst=0.05;
            resident.needs.sleep=0.05;
            resident.needs.bladder=0.05;
            resident.needs.hygiene=0.05;
        }
        afterPreemptRuntime->second.goal=Goal::Idle;
        afterPreemptRuntime->second.plan.clear();
        afterPreemptRuntime->second.actionIndex=0;
        afterPreemptRuntime->second.pendingContext.clear();
        afterPreemptRuntime->second.navigationRoute.clear();
        afterPreemptRuntime->second.navigationRouteIndex=0;
        afterPreemptRuntime->second.navigationHasTarget=false;
        afterPreemptRuntime->second.navigationArrived=false;
        afterPreemptRuntime->second.navigationRouteFailed=false;
        afterPreemptRuntime->second.penaltyUntilMinute=0;

        CHECK(preemptedSimulation.restoreSnapshot(
            afterPreempt,&error));
        CHECK(error.empty());
        preemptedSimulation.step();

        const PendingContextActionObservation resumedTrade=
            preemptedSimulation.observePendingContextAction(firstId);
        CHECK(resumedTrade.active);
        CHECK(resumedTrade.kind==ContextActionKind::Trade);
        CHECK(resumedTrade.targetResident==secondId);
        const SimulationStateSnapshot resumedSnapshot=
            preemptedSimulation.captureSnapshot();
        const auto resumedRuntime=
            resumedSnapshot.runtime.find(firstId);
        CHECK(resumedRuntime!=resumedSnapshot.runtime.end());
        CHECK(resumedRuntime->second.tradeJourney.active);
        CHECK(
            resumedRuntime->second.tradeJourney.firstGives
            ==MaterialKind::Wood);
        CHECK(
            resumedRuntime->second.tradeJourney.secondGives
            ==MaterialKind::Stone);
    }

    GridPos firstPosition{};
    CHECK(simulation.runtimePosition(
        firstId,firstPosition));
    CHECK(firstPosition.x==runtimeOrigin.x);
    CHECK(firstPosition.y==runtimeOrigin.y);

    simulation.step(); // First real travel minute.
    CHECK(simulation.runtimePosition(
        firstId,firstPosition));
    CHECK(
        firstPosition.x!=runtimeOrigin.x
        || firstPosition.y!=runtimeOrigin.y);
    CHECK(
        simulation.world().characters[0]
            .civilization.inventory.count(
                ItemKind::RawMaterial,MaterialKind::Wood)
        ==firstWoodBefore);

    bool exchanged=false;
    bool returningObserved=false;
    bool returned=false;
    const int maxRuntimeMinutes=3*24*60-10;
    for(int i=0;i<maxRuntimeMinutes;++i){
        simulation.step();

        if(!exchanged
           && interSettlementTradeFactCount(
                simulation.socialKnowledge(),
                runtimeOriginSettlement,
                runtimeDestinationSettlement)>0){
            exchanged=true;
            CHECK(std::count_if(
                coreTradeOutcomes.begin(),coreTradeOutcomes.end(),
                [&](const CoreContextOutcomeEvent& e){
                    return e.code==CoreContextOutcomeCode::TradeExchanged
                        &&e.target==secondId &&e.token!=0;
                })==1);
            CHECK(
                simulation.world().characters[0]
                    .civilization.inventory.count(
                        ItemKind::RawMaterial,MaterialKind::Wood)
                ==firstWoodBefore-1);
            CHECK(
                simulation.world().characters[0]
                    .civilization.inventory.count(
                        ItemKind::RawMaterial,MaterialKind::Stone)
                ==firstStoneBefore+1);

            const SimulationStateSnapshot duringReturn=
                simulation.captureSnapshot();
            const auto runtime=
                duringReturn.runtime.find(firstId);
            CHECK(runtime!=duringReturn.runtime.end());
            CHECK(runtime->second.pendingContext.active());
            CHECK(runtime->second.pendingContext.kind
                ==ContextActionKind::Trade);
            const TradeContextPayload payload=
                tradeContextPayload(
                    runtime->second.pendingContext);
            CHECK(payload.returning);
            CHECK(runtime->second.tradeJourney.active);
            CHECK(runtime->second.tradeJourney.returning);
            CHECK(runtime->second.tradeJourney.exchanged);
            CHECK(
                runtime->second.tradeJourney.firstGives
                ==MaterialKind::Wood);
            CHECK(
                runtime->second.tradeJourney.secondGives
                ==MaterialKind::Stone);

            std::vector<std::uint8_t> returnBytes;
            CHECK(encodeSimulationSnapshot(
                duringReturn,returnBytes,&error));
            CHECK(error.empty());
            SimulationStateSnapshot returnDecoded;
            CHECK(decodeSimulationSnapshot(
                returnBytes,returnDecoded,&error));
            CHECK(error.empty());
            const auto returnDecodedRuntime=
                returnDecoded.runtime.find(firstId);
            CHECK(returnDecodedRuntime!=returnDecoded.runtime.end());
            CHECK(returnDecodedRuntime->second.tradeJourney.active);
            CHECK(returnDecodedRuntime->second.tradeJourney.returning);
            CHECK(returnDecodedRuntime->second.tradeJourney.exchanged);

            std::vector<std::uint8_t> returnReencoded;
            CHECK(encodeSimulationSnapshot(
                returnDecoded,returnReencoded,&error));
            CHECK(returnReencoded==returnBytes);

            Simulation returnA(
                returnDecoded.world.seed,
                returnDecoded.world.populationSeed,
                returnDecoded.world.generationVersion,
                returnDecoded.ruleset);
            Simulation returnB(
                returnDecoded.world.seed,
                returnDecoded.world.populationSeed,
                returnDecoded.world.generationVersion,
                returnDecoded.ruleset);
            CHECK(returnA.restoreSnapshot(returnDecoded,&error));
            CHECK(error.empty());
            CHECK(returnB.restoreSnapshot(returnDecoded,&error));
            CHECK(error.empty());

            bool restoredReturned=false;
            for(int restoreMinute=0;
                restoreMinute<contextActionTimeoutMinutes(
                    ContextActionKind::Trade)+120;
                ++restoreMinute){
                returnA.step();
                returnB.step();

                const auto aSnapshot=returnA.captureSnapshot();
                const auto aRuntime=aSnapshot.runtime.find(firstId);
                CHECK(aRuntime!=aSnapshot.runtime.end());
                if(!aRuntime->second.tradeJourney.active){
                    GridPos restoredPosition{};
                    CHECK(returnA.runtimePosition(
                        firstId,restoredPosition));
                    CHECK(contextActionNearTarget(
                        restoredPosition,runtimeOrigin,1));
                    restoredReturned=true;
                    break;
                }
            }
            CHECK(restoredReturned);

            std::vector<std::uint8_t> returnABytes;
            std::vector<std::uint8_t> returnBBytes;
            CHECK(encodeSimulationSnapshot(
                returnA.captureSnapshot(),returnABytes,&error));
            CHECK(encodeSimulationSnapshot(
                returnB.captureSnapshot(),returnBBytes,&error));
            CHECK(returnABytes==returnBBytes);

            returningObserved=true;
        }

        if(exchanged){
            pending=
                simulation.observePendingContextAction(
                    firstId);
            if(!pending.active){
                CHECK(simulation.runtimePosition(
                    firstId,firstPosition));
                CHECK(contextActionNearTarget(
                    firstPosition,runtimeOrigin,1));
                returned=true;
                break;
            }
        }
    }

    CHECK(exchanged);
    CHECK(returningObserved);
    CHECK(returned);
    CHECK(std::count_if(
        coreTradeOutcomes.begin(),coreTradeOutcomes.end(),
        [&](const CoreContextOutcomeEvent& e){
            return e.code==CoreContextOutcomeCode::TradeExchanged;
        })==1);
    CHECK(std::count_if(
        coreTradeOutcomes.begin(),coreTradeOutcomes.end(),
        [&](const CoreContextOutcomeEvent& e){
            return e.code==CoreContextOutcomeCode::TradeReturned;
        })==1);

    const SettlementTradeNetworkObservation runtimeTradeNetwork=
        simulation.observeSettlementTradeNetwork();
    CHECK(runtimeTradeNetwork.routeCount==1);
    CHECK(runtimeTradeNetwork.exchangeEvidenceCount==1);
    CHECK(runtimeTradeNetwork.routes.front().firstSettlement
        ==std::min(
            runtimeOriginSettlement,
            runtimeDestinationSettlement));
    CHECK(runtimeTradeNetwork.routes.front().secondSettlement
        ==std::max(
            runtimeOriginSettlement,
            runtimeDestinationSettlement));

    std::cout
        << "C6-C inter-settlement travel trade and return passed"
        << " (one-way route cells=" << oneWayRouteLength << ")\n";
    return 0;
}
