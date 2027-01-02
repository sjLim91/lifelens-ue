#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/WildlifePopulationCodec.h"
#include <cassert>
#include <cstdlib>
#include <iostream>
#include <map>
#include <vector>

using namespace lifelens;

static WildlifePopulation population(WorldSeed seed,ChunkCoord coord={0,0})
{
    WildlifeHabitat habitat;
    habitat.available=true;
    habitat.coord=coord;
    habitat.forage01=1.0;
    habitat.shelter01=0.8;
    habitat.carryingCapacity={{24,12,4,0,2}};
    auto state=startWildlifePopulation(makeWorldGenesisIdentity(seed,0,4),habitat);
    state.animals.clear();
    return state;
}

static void addHare(WildlifePopulation& state,GridPos pos,double hunger=0.3)
{
    auto animal=wildlifeCreateAnimal(state,WildlifeSpecies::Hare,true);
    animal.position=pos;
    animal.hunger01=hunger;
    animal.sex=WildlifeSex::Male; // no births in stock-accounting fixtures
    state.animals.push_back(animal);
}

int main()
{
    // Actual stock is shared; duplicate day calls cannot consume it twice.
    {
        auto state=population(91);
        for(int i=0;i<3;++i) addHare(state,{10,10});
        std::vector<ResourceNode> plants={
            {1,MaterialKind::PlantFood,5,5,true,1,{10,10}}};
        const auto result=stepWildlifeDay(state,1,{},&plants);
        assert(result.advanced &&result.foraged==3 &&plants[0].quantity==2);
        assert(!stepWildlifeDay(state,1,{},&plants).advanced);
        assert(plants[0].quantity==2);
        // No remote grazing; no food synthesized from habitat.forage01=1.
        for(auto& animal:state.animals) animal.position={0,0};
        assert(stepWildlifeDay(state,2,{},&plants).foraged==0);
        assert(plants[0].quantity==2);
        // Finite fiber supports food competition without converting it to
        // a resident inventory stack.
        plants={{2,MaterialKind::Fiber,1,1,true,1,{0,0}}};
        assert(wildlifeConsumePlants(state,state.animals[0],plants,2880)==1);
        assert(wildlifeConsumePlants(state,state.animals[1],plants,2880)==0);
        assert(plants[0].quantity==0);
    }
    // A depleted habitat causes actual hunger and mortality despite its
    // unchanged procedural carrying capacity. No artificial culling is used.
    {
        auto hungry=population(91);
        for(int i=0;i<8;++i) addHare(hungry,{10,10},0.85);
        std::vector<ResourceNode> empty;
        auto day1=stepWildlifeDay(hungry,1,{},&empty);
        auto day2=stepWildlifeDay(hungry,2,{},&empty);
        assert(day1.foraged==0 &&day1.births==0);
        assert(day2.naturalDeaths==8 &&hungry.animals.empty());
    }
    // Deer browse young regrowth, never consume mature timber. Tree/node
    // accounting and the existing sapling regeneration path stay consistent.
    {
        auto state=population(91);
        auto deer=wildlifeCreateAnimal(state,WildlifeSpecies::Deer,true);
        deer.position={10,10};
        std::vector<ResourceNode> wood={
            {3,MaterialKind::Wood,8,8,true,1,{10,10}}};
        wood[0].ensureTrees();
        assert(wildlifeConsumePlants(state,deer,wood,1440)==0);
        wood[0].trees[0].bornMinute=0;
        assert(wildlifeConsumePlants(state,deer,wood,1440)==1);
        assert(wood[0].quantity==7 &&wood[0].trees[0].remainingWood==0);
        int total=0;
        for(const auto& tree:wood[0].trees) total+=tree.remainingWood;
        assert(total==wood[0].quantity);
        wood[0].ecologyMinute=1440;
        wood[0].regenerateDay();
        assert(wood[0].quantity==8);
        assert(wood[0].trees[0].bornMinute==1440);
        assert(wildlifeConsumePlants(state,deer,wood,wood[0].ecologyMinute)==1);
    }
    // Hungry herbivores move physically toward a real plant, with no jump,
    // chunk crossing or water shortcut. Empty source cannot relieve hunger.
    {
        World world(4242001,0,4);
        const auto landChunk=world.initialStartRegion().region.coord;
        const auto landOrigin=chunkOriginGrid(landChunk);
        auto state=population(world.seed,landChunk);
        GridPos start{},end{};
        bool found=false;
        for(int x=landOrigin.x+2;x<landOrigin.x+27 &&!found;++x)
            for(int y=landOrigin.y+2;y<landOrigin.y+29 &&!found;++y){
                bool land=true;
                for(int dx=0;dx<=4;++dx)
                    land=land &&coreGroundTraversable(world,{x+dx,y});
                if(land){start={x,y};end={x+4,y};found=true;}
            }
        assert(found);
        addHare(state,start,0.6);
        std::vector<ResourceNode> plants={
            {4,MaterialKind::Fiber,10,10,true,1,end}};
        const double hunger=state.animals[0].hunger01;
        assert(stepWildlifeHour(state,1,{},&plants)==1);
        assert(state.animals[0].position.x==start.x+1);
        assert(state.animals[0].position.y==start.y);
        assert(state.animals[0].hunger01==hunger);
        auto negative=population(world.seed,{-1,-1});
        addHare(negative,{-1,-1},0.6);
        plants[0].pos={0,0}; // neighbouring chunk is not this population's stock
        assert(wildlifeConsumePlants(negative,negative.animals[0],plants,1440)==0);
    }

    World world(4242001,0,4);
    world.resourceNodes.clear();
    world.storageSites.clear();
    world.wildlifeEnabled=true;
    const auto landChunk=world.initialStartRegion().region.coord;
    const auto landOrigin=chunkOriginGrid(landChunk);
    GridPos position{};
    bool found=false;
    for(int x=landOrigin.x+2;x<landOrigin.x+29 &&!found;++x)
        for(int y=landOrigin.y+2;y<landOrigin.y+29 &&!found;++y)
            if(coreGroundTraversable(world,{x,y})
               &&coreGroundTraversable(world,{x+1,y})){
                position={x,y};found=true;
            }
    assert(found);
    auto state=population(world.seed,landChunk);
    addHare(state,{position.x+1,position.y});
    world.wildlifePopulations={state};
    Character actor;
    actor.id=1;
    actor.civilization.character=actor.id;
    actor.civilization.gatheringSkill=1.0;
    actor.needs={0.9,0.05,0.05,0.05,0.05};

    const auto decision=urgentSurvivalProvisionDecisionAtPosition(world,actor,position);
    assert(decision.intent==CivilizationIntent::Hunt);
    assert(decision.resourceNode==state.animals.front().id);
    // Planning is read-only. A child, satiated resident or resident already
    // carrying edible provisions does not get a speculative hunt.
    assert(world.wildlifePopulations[0].animals.size()==1);
    auto child=actor;child.lifeStage=LifeStage::Child;
    assert(bestHuntDecisionAtPosition(world,child,position).intent==CivilizationIntent::None);
    auto fed=actor;fed.needs.hunger=0.1;
    assert(bestHuntDecisionAtPosition(world,fed,position).intent==CivilizationIntent::None);
    fed=actor;
    fed.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::PlantFood,1,0.5,1.0});
    assert(bestHuntDecisionAtPosition(world,fed,position).intent==CivilizationIntent::None);
    // Distance gates are rechecked at completion, not only during planning.
    assert(!executeCivilizationDecisionAtPosition(
        world,actor,decision,{position.x+20,position.y}).executed);
    const auto initialHunger=actor.needs.hunger;
    bool caught=false;
    for(int attempt=0;attempt<64 &&!caught;++attempt){
        world.minute=500+20*attempt;
        const auto result=executeCivilizationDecisionAtPosition(
            world,actor,decision,position);
        assert(result.executed);
        if(!result.success){
            assert(actor.needs.hunger==initialHunger);
            assert(world.wildlifePopulations[0].animals.size()==1);
        }else{
            caught=true;
            assert(result.event.type==CivilizationEventType::Hunted);
            assert(actor.needs.hunger<initialHunger);
            assert(world.wildlifePopulations[0].animals.empty());
        }
    }
    assert(caught);
    bool failureObserved=false;
    for(int attempt=0;attempt<128 &&!failureObserved;++attempt){
        auto failureWorld=world;
        auto failureActor=actor;
        failureActor.needs.hunger=initialHunger;
        failureWorld.wildlifePopulations={state};
        failureWorld.minute=500+20*attempt;
        const auto result=executeCivilizationDecisionAtPosition(
            failureWorld,failureActor,decision,position);
        if(result.executed &&!result.success){
            failureObserved=true;
            assert(result.event.type==CivilizationEventType::HuntFailed);
            assert(failureActor.needs.hunger==initialHunger);
            assert(failureWorld.wildlifePopulations[0].animals.size()==1);
        }
    }
    assert(failureObserved);
    const auto after=actor.needs.hunger;
    assert(!executeCivilizationDecisionAtPosition(world,actor,decision,position).executed);
    assert(actor.needs.hunger==after);
    assert(actor.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood)==0); // no fake plant/meat
    assert(validWildlifePopulation(world.wildlifePopulations[0]));
    // Deer require a real surviving tool. Predators/fish are not free food.
    assert(!residentCanHuntSpecies(actor,WildlifeSpecies::Deer));
    actor.civilization.inventory.add({ItemKind::SharpFlake,MaterialKind::Flint,1,0.8,1.0});
    assert(residentCanHuntSpecies(actor,WildlifeSpecies::Deer));
    assert(!residentCanHuntSpecies(actor,WildlifeSpecies::Tiger));
    assert(!residentCanHuntSpecies(actor,WildlifeSpecies::FreshwaterFish));
    {
        auto threat=wildlifeCreateAnimal(world.wildlifePopulations[0],WildlifeSpecies::Wolf,true);
        threat.position=position;
        world.wildlifePopulations[0].animals.push_back(threat);
        assert(!subsistenceHuntSafe(world,position));
        world.wildlifePopulations[0].animals.clear();
    }

    // The resident danger window crosses both axes and negative ownership seams.
    // No local target lookup may silently remove a real predator at distance 8.
    {
        World edgeWorld(77,0,4);
        edgeWorld.wildlifeEnabled=true;
        for(WildlifeSpecies kind:{WildlifeSpecies::Wolf,WildlifeSpecies::Tiger}){
            auto edge=population(edgeWorld.seed,{-1,0});
            edge.habitat.carryingCapacity[wildlifeSpeciesIndex(kind)]=1;
            auto predator=wildlifeCreateAnimal(edge,kind,true);
            predator.position={-1,3};
            edge.animals.push_back(predator);
            assert(validWildlifePopulation(edge));
            edgeWorld.wildlifePopulations={population(edgeWorld.seed,{-3,-3}),edge,
                                           population(edgeWorld.seed,{1,1})};
            assert(!subsistenceHuntSafe(edgeWorld,{3,-1}));  // 4+4
            assert(subsistenceHuntSafe(edgeWorld,{4,-1}));   // 5+4
            assert(!subsistenceHuntSafe(edgeWorld,{-1,11})); // exactly eight
            assert(subsistenceHuntSafe(edgeWorld,{-1,12}));
        }
    }

    GridPos wetEdgeHunter{},wetEdgePrey{},dryEdgeHunter{},dryEdgePrey{};
    // Controlled hunter/prey positions across actual seed-77 terrain. This is
    // a contact fixture, not evidence that either resident selected the site.
    {
        World coastWorld(77,0,4);
        coastWorld.wildlifeEnabled=true;
        const auto identity=coastWorld.genesisIdentity();
        GridPos blockedFrom{},blockedTo{},dryFrom{},dryTo{};
        bool blocked=false,clear=false;
        for(int cy=-3;cy<=0 &&!(blocked&&clear);++cy){
            for(int cx=0;cx<=2 &&!(blocked&&clear);++cx){
                const ChunkCoord chunk{cx,cy};
                const GroundWaterAdmission land(identity,chunk);
                const auto origin=chunkOriginGrid(chunk);
                for(int y=0;y<WildlifeCellsPerChunk-1 &&!(blocked&&clear);++y){
                    for(int x=0;x<WildlifeCellsPerChunk-1 &&!(blocked&&clear);++x){
                        for(int k=0;k<2;++k){
                            const GridPos from{origin.x+x+k,origin.y+y};
                            const GridPos to{origin.x+x+1-k,origin.y+y+1};
                            if(!land.allows(from)||!land.allows(to)) continue;
                            const bool corners=land.allows({from.x,to.y})
                                &&land.allows({to.x,from.y});
                            if(corners&&!clear){dryFrom=from;dryTo=to;clear=true;}
                            if(!corners&&!blocked){blockedFrom=from;blockedTo=to;blocked=true;}
                        }
                    }
                }
            }
        }
        assert(blocked&&clear);
        wetEdgeHunter=blockedFrom;wetEdgePrey=blockedTo;
        dryEdgeHunter=dryFrom;dryEdgePrey=dryTo;
        const auto setup=[&](GridPos target){
            auto herd=population(coastWorld.seed,chunkCoordForGrid(target));
            addHare(herd,target);
            coastWorld.wildlifePopulations={herd};
            return herd.animals[0].id;
        };
        auto hunter=actor;
        hunter.needs.hunger=0.90;
        const auto blockedId=setup(blockedTo);
        const double hunger=hunter.needs.hunger;
        const auto rng=coastWorld.rng;
        const auto toolBefore=inspectGatherTool(hunter.civilization.inventory,MaterialKind::Hide);
        const auto stacksBefore=hunter.civilization.inventory.stacks().size();
        assert(toolBefore.available);
        for(int i=0;i<16;++i){
            coastWorld.minute=500+i*20;
            const auto denied=completeSubsistenceHunt(coastWorld,hunter,blockedId,blockedFrom);
            if(denied.attempted){
                std::cerr << "wet corner attempted: from=(" << blockedFrom.x << ',' << blockedFrom.y
                    << ") to=(" << blockedTo.x << ',' << blockedTo.y << ")\n";
                std::abort();
            }
            assert(!denied.caught && denied.hungerRelief==0.0);
            assert(coastWorld.wildlifePopulations[0].animals.size()==1);
            assert(hunter.needs.hunger==hunger && coastWorld.rng==rng);
            const auto toolAfter=inspectGatherTool(hunter.civilization.inventory,MaterialKind::Hide);
            assert(toolAfter.available && toolAfter.durabilityBefore==toolBefore.durabilityBefore);
            assert(hunter.civilization.inventory.stacks().size()==stacksBefore);
        }
        const auto clearId=setup(dryTo);
        bool caughtDry=false;
        for(int i=0;i<64&&!caughtDry;++i){
            coastWorld.minute=500+i*20;
            const auto result=completeSubsistenceHunt(coastWorld,hunter,clearId,dryFrom);
            assert(result.attempted);
            caughtDry=result.caught;
        }
        assert(caughtDry && coastWorld.wildlifePopulations[0].animals.empty());
        assert(hunter.needs.hunger<hunger);
        assert(hunter.civilization.inventory.count(
            ItemKind::RawMaterial,MaterialKind::PlantFood)==0);
        const auto retry=completeSubsistenceHunt(coastWorld,hunter,clearId,dryFrom);
        assert(!retry.attempted&&!retry.caught);
        std::cout << "seed77 wet corner rejected: (" << blockedFrom.x << ',' << blockedFrom.y
            << ")→(" << blockedTo.x << ',' << blockedTo.y << "); dry diagonal caught: ("
            << dryFrom.x << ',' << dryFrom.y << ")→(" << dryTo.x << ',' << dryTo.y << ")\n";
    }

    // Real seed-77 water facts on chunk seams; actor and prey placement is
    // controlled. Test the public execution result, not only the helper.
    {
        World geography(77,0,4);
        const auto identity=geography.genesisIdentity();
        std::map<ChunkCoord,GroundWaterAdmission> cache;
        const auto dry=[&](GridPos p){
            const auto coord=chunkCoordForGrid(p);
            auto it=cache.find(coord);
            if(it==cache.end()) it=cache.try_emplace(coord,identity,coord).first;
            return it->second.allows(p);
        };
        struct SeamPair { GridPos from{},to{};bool found=false; };
        SeamPair wetCorner,dryDiagonal,dryCardinal;
        const auto record=[&](GridPos from,GridPos to){
            if(chunkCoordForGrid(from)==chunkCoordForGrid(to)||!dry(from)||!dry(to)) return;
            const bool diagonal=from.x!=to.x&&from.y!=to.y;
            const bool clear=!diagonal||(dry({from.x,to.y})&&dry({to.x,from.y}));
            auto& pair=!diagonal?dryCardinal:(clear?dryDiagonal:wetCorner);
            if(!pair.found) pair={from,to,true};
        };
        const auto ready=[&]{return wetCorner.found&&dryDiagonal.found&&dryCardinal.found;};
        for(int cy=-8;cy<=8&&!ready();++cy)for(int cx=-8;cx<=8&&!ready();++cx){
            const auto start=chunkOriginGrid({cx,cy});
            for(int i=0;i<WildlifeCellsPerChunk&&!ready();++i){
                const GridPos east{start.x+WildlifeCellsPerChunk-1,start.y+i};
                const GridPos south{start.x+i,start.y+WildlifeCellsPerChunk-1};
                for(int shift=-1;shift<=1;++shift){
                    record(east,{east.x+1,east.y+shift});
                    record(south,{south.x+shift,south.y+1});
                }
            }
        }
        if(!ready()){
            std::cerr << "seed77 seam search wet=" << wetCorner.found
                << " diagonal=" << dryDiagonal.found << " cardinal=" << dryCardinal.found << '\n';
            std::abort();
        }
        const auto run=[&](SeamPair pair,bool loaded,bool expectAttempt){
            World targetWorld(77,0,4);
            const auto fromChunk=chunkCoordForGrid(pair.from),toChunk=chunkCoordForGrid(pair.to);
            if(loaded){
                // No seeded herds added: enable wildlife after materialization,
                // then add only the same controlled hare as in the unobserved case.
                targetWorld.materializeNaturalChunk(fromChunk);
                targetWorld.materializeNaturalChunk(toChunk);
                assert(targetWorld.findGeneratedNaturalChunk(fromChunk));
                assert(targetWorld.findGeneratedNaturalChunk(toChunk));
            }else{
                assert(!targetWorld.findGeneratedNaturalChunk(fromChunk));
                assert(!targetWorld.findGeneratedNaturalChunk(toChunk));
            }
            targetWorld.wildlifeEnabled=true;
            auto herd=population(targetWorld.seed,toChunk);
            addHare(herd,pair.to);
            const auto hareId=herd.animals.front().id;
            targetWorld.wildlifePopulations={herd};
            auto hunter=actor;
            hunter.needs.hunger=.9;
            // Exactly one valuable cutting edge so an incorrectly admitted
            // hunt would pay wear even if the deterministic hunt roll missed.
            hunter.civilization.inventory=Inventory{};
            hunter.civilization.inventory.add({ItemKind::SharpFlake,MaterialKind::Flint,1,.8,1.0});
            CivilizationUtilityDecision hunt;
            hunt.intent=CivilizationIntent::Hunt;
            hunt.resourceNode=hareId;
            const auto rng=targetWorld.rng;
            for(int i=0;i<12;++i){
                targetWorld.minute=500+i*20;
                const auto result=executeCivilizationDecisionAtPosition(
                    targetWorld,hunter,hunt,pair.from);
                assert(targetWorld.rng==rng);
                if(!expectAttempt){
                    assert(!result.executed&&!result.success&&result.event.quantity==0);
                    assert(targetWorld.wildlifePopulations[0].animals.size()==1);
                    assert(targetWorld.wildlifePopulations[0].animals.front().id==hareId);
                    assert(hunter.needs.hunger==.9);
                    const auto& stacks=hunter.civilization.inventory.stacks();
                    assert(stacks.size()==1 && stacks.front().kind==ItemKind::SharpFlake);
                    assert(stacks.front().material==MaterialKind::Flint && stacks.front().quantity==1);
                    assert(stacks.front().quality==.8 && stacks.front().durability==1.0);
                    continue;
                }
                assert(result.executed);
                assert(result.event.type==(result.success?CivilizationEventType::Hunted
                    :CivilizationEventType::HuntFailed));
                assert(result.event.quantity==(result.success?1:0));
                assert(hunter.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Unknown,true)==0);
                if(result.success){
                    assert(hunter.needs.hunger<.9);
                    assert(targetWorld.wildlifePopulations[0].animals.empty());
                    return i;
                }
            }
            assert(!expectAttempt);
            return -1;
        };
        for(const auto pair:{wetCorner,dryDiagonal,dryCardinal}){
            const bool expect=pair.from.x!=wetCorner.from.x||pair.from.y!=wetCorner.from.y
                ||pair.to.x!=wetCorner.to.x||pair.to.y!=wetCorner.to.y;
            const int unloaded=run(pair,false,expect);
            const int loaded=run(pair,true,expect);
            assert(loaded==unloaded);
            std::cout << "seed77 seam " << (expect?"admitted ":"blocked ")
                << "(" << pair.from.x << ',' << pair.from.y << ") to ("
                << pair.to.x << ',' << pair.to.y << "), result=" << loaded << '\n';
        }
    }

    // Production handoff uses real resources too, not only standalone tests.
    // Fixture starts one minute before the authoritative daily boundary.
    {
        Simulation sim(77,0,4);
        sim.setupNewGame();
        auto& w=sim.world();
        for(auto& resident:w.characters){
            resident.alive=false;
            resident.deathMinute=w.minute;
        }
        w.minute=1439;
        const auto coord=w.initialStartRegionCoord;
        const auto origin=chunkOriginGrid(coord);
        const GridPos plantPos{origin.x+5,origin.y+5};
        auto grazers=population(w.seed,coord);
        addHare(grazers,plantPos);
        w.wildlifePopulations={grazers};
        w.resourceNodes={{1,MaterialKind::Fiber,5,5,false,0,plantPos}};
        sim.step();
        assert(w.minute==1440);
        assert(w.resourceNodes[0].quantity==4);
        assert(w.wildlifePopulations[0].dayIndex==1);
    }

    // Actual Simulation scheduling -> pending token -> early/remote/stale ACK
    // rejection -> elapsed work -> single result, with binary continuation.
    {
        Simulation sim(77,0,4);
        sim.setupNewGame();
        sim.setExternalPhysicalExecution(true);
        auto& w=sim.world();
        const auto id=w.characters.front().id;
        for(auto& resident:w.characters){
            resident.needs={0.05,0.05,0.05,0.05,0.05};
            if(resident.id!=id){resident.alive=false;resident.deathMinute=w.minute;}
        }
        auto& hunter=w.characters.front();
        hunter.needs.hunger=0.98;
        hunter.civilization.inventory=Inventory{};
        for(auto& node:w.resourceNodes){
            Inventory discarded;
            node.harvest(node.quantity,discarded);
            node.regenerationPerDay=0;
        }
        w.storageSites.clear();
        GridPos from{};
        assert(sim.runtimePosition(id,from));
        auto prey=population(w.seed,chunkCoordForGrid(from));
        addHare(prey,from);
        w.wildlifePopulations={prey};
        sim.step();
        const auto pending=sim.observePendingContextAction(id);
        assert(pending.active &&pending.civilizationIntent==CivilizationIntent::Hunt);
        assert(!sim.completeExternalContextAction(id,pending.token,from)); // too early
        sim.runMinutes(20);
        // Critical hunger must preserve the same food-acquisition token,
        // rather than cancel/reissue it every minute before work can finish.
        assert(sim.observePendingContextAction(id).token==pending.token);
        assert(!sim.completeExternalContextAction(id,pending.token+1,from));
        const auto saved=sim.captureSnapshot();
        std::vector<std::uint8_t> bytes;
        std::string error;
        assert(encodeSimulationSnapshot(saved,bytes,&error));
        SimulationStateSnapshot decoded;
        assert(decodeSimulationSnapshot(bytes,decoded,&error));
        Simulation resumed(1);
        assert(resumed.restoreSnapshot(decoded,&error));
        resumed.setExternalPhysicalExecution(true);
        assert(resumed.observePendingContextAction(id).civilizationIntent==CivilizationIntent::Hunt);
        // The scheduler issued the token above. Move only its existing prey to
        // a reachable distant cell in the saved world, then compare the last
        // valid minute with the existing timeout, using native Core movement.
        GridPos distant{};
        bool reachable=false;
        for(GridPos p : {GridPos{from.x+8,from.y},GridPos{from.x-8,from.y},
                         GridPos{from.x,from.y+8},GridPos{from.x,from.y-8}}){
            std::vector<GridPos> path;
            if(chunkCoordForGrid(p)==chunkCoordForGrid(from)
               &&coreGroundTraversable(w,p)
               &&buildCoreGroundRoute(w,from,p,1,path)&&path.size()>=4){
                distant=p;reachable=true;break;
            }
        }
        assert(reachable);
        // Advance the common input to a real movement opportunity; on
        // difficult ground an off-cadence minute legitimately has no step.
        Simulation travelInput(1);
        assert(travelInput.restoreSnapshot(decoded,&error));
        travelInput.setExternalPhysicalExecution(true);
        for(int i=0;i<10;++i){
            const auto& traveler=travelInput.world().characters.front();
            const int interval=std::max(1,coreGroundStepIntervalMinutes(travelInput.world(),from)
                +static_cast<int>(std::lround(2*(1-healthFunctionalCapacity01(traveler.health)))));
            if(travelInput.world().minute%interval==0) break;
            travelInput.step();
        }
        const auto travelSave=travelInput.captureSnapshot();
        for(int age : {119,120}){
            auto fixture=travelSave;
            auto& action=fixture.runtime.at(id).pendingContext;
            action.issuedMinute=fixture.world.minute-age;
            auto& animal=fixture.world.wildlifePopulations.front().animals.front();
            assert(animal.id==action.civilization.resourceNode);
            animal.position=distant;
            const auto animalId=animal.id;
            Simulation probe(1);
            assert(probe.restoreSnapshot(fixture,&error));
            probe.setExternalPhysicalExecution(false);
            probe.step();
            const auto afterStep=probe.captureSnapshot();
            const auto& actual=afterStep.runtime.at(id);
            const auto* live=findSubsistenceAnimal(afterStep.world,animalId);
            std::cout<<"hunt travel age="<<age<<" active="<<actual.pendingContext.active()
                     <<" pos=("<<actual.pos.x<<","<<actual.pos.y<<") start=("
                     <<from.x<<","<<from.y<<")"<<std::endl;
            assert(live && sameGridPos(live->position,distant));
            assert(afterStep.world.characters.front().civilization.inventory.count(
                ItemKind::RawMaterial,MaterialKind::PlantFood)==0);
            if(age==119){
                assert(actual.pendingContext.token==pending.token);
                assert(actual.navigationHasTarget && sameGridPos(actual.navigationTarget,distant));
                assert(!sameGridPos(actual.pos,from));
            }else{
                assert(!actual.pendingContext.active() && sameGridPos(actual.pos,from));
                assert(!actual.navigationHasTarget && actual.navigationRoute.empty());
            }
            std::vector<std::uint8_t> first,roundtrip;
            assert(encodeSimulationSnapshot(afterStep,first,&error));
            SimulationStateSnapshot reread;
            assert(decodeSimulationSnapshot(first,reread,&error));
            Simulation continued(1);
            assert(continued.restoreSnapshot(reread,&error));
            assert(encodeSimulationSnapshot(continued.captureSnapshot(),roundtrip,&error));
            assert(first==roundtrip);
        }
        // The three ways of settling a real expired hunt agree about route
        // ownership. No expired action moves a hunter, takes prey or pays food.
        for(int mode:{0,1,2})for(int owner:{0,1,2,3}){
            auto fixture=travelSave;
            auto& r=fixture.runtime.at(id);auto& a=r.pendingContext;
            a.issuedMinute=fixture.world.minute-contextActionTimeoutMinutes(a.kind);
            a.hasSpatialTarget=true;a.targetPos=distant;
            auto& prey=fixture.world.wildlifePopulations.front().animals.front();
            prey.position=distant;
            r.navigationTarget=owner==1?GridPos{from.x+1,from.y+1}:distant;
            // The animal can happen to move onto the other endpoint: a new
            // position does not retroactively make it the old token's route.
            if(owner==1)prey.position=r.navigationTarget;
            r.navigationHasTarget=true;r.navigationArrivalRadius=owner==3?0:1;
            r.navigationRoute={{from.x+1,from.y}};r.navigationRouteIndex=0;
            if(owner==2){r.goal=Goal::Drink;r.plan={{ActionType::EmergencyUse,0,3}};r.actionIndex=0;}
            std::vector<std::uint8_t> input;assert(encodeSimulationSnapshot(fixture,input,&error));
            SimulationStateSnapshot loaded;assert(decodeSimulationSnapshot(input,loaded,&error));
            Simulation probe(1);assert(probe.restoreSnapshot(loaded,&error));
            probe.setExternalPhysicalExecution(mode!=0);
            if(mode==2)assert(!probe.completeExternalContextAction(id,a.token,from));
            else probe.step();
            const auto after=probe.captureSnapshot();const auto& result=after.runtime.at(id);
            assert(!result.pendingContext.active() &&sameGridPos(result.pos,from));
            assert(findSubsistenceAnimal(after.world,prey.id));
            assert(after.world.characters.front().civilization.inventory.count(
                ItemKind::RawMaterial,MaterialKind::PlantFood)==0);
            assert(result.navigationHasTarget==(owner!=0));
            assert(result.navigationRoute.size()==(owner==0?0u:1u));
            if(owner!=0){
                assert(sameGridPos(result.navigationTarget,r.navigationTarget));
                assert(sameGridPos(result.navigationRoute.front(),r.navigationRoute.front()));
                assert(result.navigationArrivalRadius==r.navigationArrivalRadius);
                assert(result.plan.size()==r.plan.size());
            }
        }
        // Same issued hunt, real seed-77 shore geometry. Only the controlled
        // prey/actor positions and owning herd change; external ACK must not
        // erase a live token or teach a failed attempt before physical contact.
        for(bool wetCorner:{true,false}){
            auto fixture=travelSave;
            auto& rt=fixture.runtime.at(id);
            const GridPos start=wetCorner?wetEdgeHunter:dryEdgeHunter;
            const GridPos preyPos=wetCorner?wetEdgePrey:dryEdgePrey;
            fixture.world.materializeNaturalChunk(chunkCoordForGrid(preyPos));
            auto herd=population(fixture.world.seed,chunkCoordForGrid(preyPos));
            addHare(herd,preyPos);
            const auto preyId=herd.animals.front().id;
            fixture.world.wildlifePopulations={herd};
            rt.pos=start;
            rt.pendingContext.targetPos=preyPos;
            rt.pendingContext.civilization.resourceNode=preyId;
            const auto token=rt.pendingContext.token;
            Simulation bridge(1);
            if(!bridge.restoreSnapshot(fixture,&error)){std::cerr<<"hunt fixture restore: "<<error<<std::endl;std::abort();}
            bridge.setExternalPhysicalExecution(true);
            const auto before=bridge.captureSnapshot();
            if(wetCorner){
                // This real blocked diagonal approaches at radius zero; a
                // radius-one route to the same cell has different ownership.
                for(int radius:{0,1})for(int mode:{0,1,2}){
                    auto expired=before;auto& h=expired.runtime.at(id);
                    h.pendingContext.issuedMinute=expired.world.minute
                        -contextActionTimeoutMinutes(h.pendingContext.kind);
                    h.navigationTarget=preyPos;h.navigationHasTarget=true;
                    h.navigationArrivalRadius=radius;h.navigationRoute={preyPos};
                    h.navigationRouteIndex=0;
                    Simulation edge(1);assert(edge.restoreSnapshot(expired,&error));
                    edge.setExternalPhysicalExecution(mode!=0);
                    if(mode==2)assert(!edge.completeExternalContextAction(id,token,start));
                    else edge.step();
                    const auto out=edge.captureSnapshot();
                    assert(!out.runtime.at(id).pendingContext.active());
                    assert(out.runtime.at(id).navigationHasTarget==(radius==1));
                    assert(findSubsistenceAnimal(out.world,preyId));
                }
            }
            const bool settled=bridge.completeExternalContextAction(id,token,start);
            assert(settled==!wetCorner);
            if(!wetCorner){
                assert(!bridge.observePendingContextAction(id).active);
                continue;
            }
            assert(bridge.observePendingContextAction(id).token==token);
            std::vector<std::uint8_t> original,rejected;
            assert(encodeSimulationSnapshot(before,original,&error));
            assert(encodeSimulationSnapshot(bridge.captureSnapshot(),rejected,&error));
            assert(original==rejected);
            // Legacy snapshots can contain a land animal on a wet cell.
            // Do not spend a movement step or issue a new hunt for it.
            auto submerged=before;
            auto& submergedPrey=submerged.world.wildlifePopulations.front().animals.front();
            const GridPos edgeA{start.x,preyPos.y},edgeB{preyPos.x,start.y};
            const GridPos wet=!coreGroundTraversable(submerged.world,edgeA)?edgeA:edgeB;
            assert(!coreGroundTraversable(submerged.world,wet));
            submergedPrey.position=wet;
            assert(bestHuntDecisionAtPosition(submerged.world,submerged.world.characters.front(),start)
                .intent==CivilizationIntent::None);
            Simulation shore(1);assert(shore.restoreSnapshot(submerged,&error));
            shore.setExternalPhysicalExecution(false);shore.step();
            const auto noHunt=shore.captureSnapshot();
            assert(!noHunt.runtime.at(id).pendingContext.active());
            assert(sameGridPos(noHunt.runtime.at(id).pos,start));
            assert(findSubsistenceAnimal(noHunt.world,preyId));
            // The native path must take a real ground step before settlement.
            Simulation native(1),restored(1);
            assert(native.restoreSnapshot(before,&error));
            SimulationStateSnapshot reread;
            assert(decodeSimulationSnapshot(rejected,reread,&error));
            assert(restored.restoreSnapshot(reread,&error));
            native.setExternalPhysicalExecution(false);
            restored.setExternalPhysicalExecution(false);
            GridPos prev=start;
            bool completed=false;
            for(int t=0;t<12&&!completed;++t){
                native.step();restored.step();
                const auto state=native.captureSnapshot();
                const auto& live=state.runtime.at(id);
                const auto p=live.pos;
                assert(std::abs(p.x-prev.x)+std::abs(p.y-prev.y)<=1);
                assert(coreGroundTraversable(state.world,p));
                if(!subsistenceHuntContact(state.world,p,preyPos)){
                    assert(live.pendingContext.token==token);
                    assert(findSubsistenceAnimal(state.world,preyId));
                }
                completed=live.pendingContext.token!=token;
                if(completed){
                    assert(!sameGridPos(p,start) && !sameGridPos(p,preyPos));
                    assert(subsistenceHuntContact(state.world,p,preyPos));
                    const auto event=native.observeResidentCivilizationActivity(id).eventType;
                    assert(event==CivilizationEventType::Hunted ||event==CivilizationEventType::HuntFailed);
                }
                std::vector<std::uint8_t> a,b;
                assert(encodeSimulationSnapshot(state,a,&error));
                assert(encodeSimulationSnapshot(restored.captureSnapshot(),b,&error));
                assert(a==b);
                prev=p;
            }
            assert(completed);
        }
        assert(sim.completeExternalContextAction(id,pending.token,from));
        assert(resumed.completeExternalContextAction(id,pending.token,from));
        assert(!sim.completeExternalContextAction(id,pending.token,from));
        assert(sim.world().wildlifePopulations[0].animals.size()
            ==resumed.world().wildlifePopulations[0].animals.size());
        assert(sim.world().characters.front().needs.hunger
            ==resumed.world().characters.front().needs.hunger);
    }

    // Delegated physical execution must refresh the SAME live prey and retire
    // an unavailable hunt exactly like the native tick. A stale issued point
    // cannot strand the external executor or block a real approach.
    {
        const auto externalHunt=[&](Simulation& ext,CharacterId& id)->PendingContextActionObservation{
            ext.setupNewGame();
            ext.setExternalPhysicalExecution(true);
            auto& w=ext.world();
            id=w.characters.front().id;
            for(auto& resident:w.characters){
                resident.needs={0.05,0.05,0.05,0.05,0.05};
                if(resident.id!=id){resident.alive=false;resident.deathMinute=w.minute;}
            }
            auto& hunter=w.characters.front();
            hunter.needs.hunger=0.98;
            hunter.civilization.inventory=Inventory{};
            for(auto& node:w.resourceNodes){
                Inventory discarded;
                node.harvest(node.quantity,discarded);
                node.regenerationPerDay=0;
            }
            w.storageSites.clear();
            GridPos from{};
            assert(ext.runtimePosition(id,from));
            auto prey=population(w.seed,chunkCoordForGrid(from));
            addHare(prey,from);
            w.wildlifePopulations={prey};
            ext.step();
            return ext.observePendingContextAction(id);
        };
        {
            Simulation ext(77,0,4);
            CharacterId id=0;
            const auto issued=externalHunt(ext,id);
            assert(issued.active && issued.hasSpatialTarget
                && issued.civilizationIntent==CivilizationIntent::Hunt);
            auto& w=ext.world();
            GridPos from{};
            assert(ext.runtimePosition(id,from));
            GridPos moved{},ack{};
            bool found=false;
            for(int dy=-3;dy<=3&&!found;++dy)for(int dx=-3;dx<=3&&!found;++dx){
                if(std::abs(dx)+std::abs(dy)<2) continue;
                const GridPos candidate{from.x+dx,from.y+dy};
                if(!coreGroundTraversable(w,candidate)) continue;
                for(const GridPos d:{GridPos{1,0},GridPos{-1,0},
                                     GridPos{0,1},GridPos{0,-1}}){
                    const GridPos adjacent{candidate.x+d.x,candidate.y+d.y};
                    if(coreGroundTraversable(w,adjacent)
                       &&subsistenceHuntContact(w,adjacent,candidate)){
                        moved=candidate;ack=adjacent;found=true;break;
                    }
                }
            }
            assert(found);
            w.wildlifePopulations.front().animals.front().position=moved;
            ext.runMinutes(20);
            const auto refreshed=ext.observePendingContextAction(id);
            assert(refreshed.active && refreshed.token==issued.token);
            assert(sameGridPos(refreshed.targetPos,moved));
            std::vector<std::uint8_t> bytes;
            std::string error;
            const auto saved=ext.captureSnapshot();
            assert(encodeSimulationSnapshot(saved,bytes,&error));
            SimulationStateSnapshot decoded;
            assert(decodeSimulationSnapshot(bytes,decoded,&error));
            Simulation restored(1);
            assert(restored.restoreSnapshot(decoded,&error));
            restored.setExternalPhysicalExecution(true);
            assert(sameGridPos(restored.observePendingContextAction(id).targetPos,moved));
            const double hungerBefore=ext.world().characters.front().needs.hunger;
            assert(ext.completeExternalContextAction(id,refreshed.token,ack));
            assert(!ext.observePendingContextAction(id).active);
            assert(!ext.completeExternalContextAction(id,refreshed.token,ack));
            const auto event=ext.observeResidentCivilizationActivity(id).eventType;
            assert(event==CivilizationEventType::Hunted ||event==CivilizationEventType::HuntFailed);
            if(event==CivilizationEventType::Hunted){
                assert(ext.world().wildlifePopulations.front().animals.empty());
                assert(ext.world().characters.front().needs.hunger<hungerBefore);
            }else{
                assert(ext.world().wildlifePopulations.front().animals.size()==1);
                assert(ext.world().characters.front().needs.hunger==hungerBefore);
            }
            assert(ext.world().characters.front().civilization.inventory.count(
                ItemKind::RawMaterial,MaterialKind::PlantFood)==0);
        }
        {
            Simulation ext(77,0,4);
            CharacterId id=0;
            const auto issued=externalHunt(ext,id);
            assert(issued.active && issued.civilizationIntent==CivilizationIntent::Hunt);
            ext.world().wildlifePopulations.front().animals.clear();
            ext.step();
            assert(!ext.observePendingContextAction(id).active);
            assert(ext.world().characters.front().civilization.inventory.count(
                ItemKind::RawMaterial,MaterialKind::PlantFood)==0);
            std::vector<std::uint8_t> bytes;
            std::string error;
            assert(encodeSimulationSnapshot(ext.captureSnapshot(),bytes,&error));
        }
    }
    std::cout<<"wildlife food web and resident subsistence passed\n";
}
