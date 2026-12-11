#include "lifelens/CoreNavigation.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include <cassert>
#include <cstdlib>
#include <iostream>
#include <set>

using namespace lifelens;

static bool same(GridPos a,GridPos b){return a.x==b.x &&a.y==b.y;}
static int distance(GridPos a,GridPos b){
    return std::abs(a.x-b.x)+std::abs(a.y-b.y);
}

int main()
{
    // The actual seed 77 stream where the native audit found a dry deer
    // enter blocked terrain, not a tile merely classified as a water chunk.
    constexpr ChunkCoord chunk{25,32};
    const auto identity=makeWorldGenesisIdentity(77,0,4);
    const auto habitat=deriveWildlifeHabitat(identity,chunk);
    auto population=startWildlifePopulation(identity,habitat);
    const auto land=wildlifeLandAdmission(population);
    assert(land.hydrology.surfaceKind==SurfaceWaterKind::Stream);
    const GridPos before{812,1046}, formerWet{815,1049};
    assert(land.allows(before) &&!land.allows(formerWet));
    World reference(77,0,4);
    // Compare the derived resident contract cell for cell, including dry
    // stream banks and every freshwater footprint coordinate in this chunk.
    const auto origin=chunkOriginGrid(chunk);
    int dry=0,wet=0,splits=0,corners=0;
    for(int j=0;j<WildlifeCellsPerChunk;++j)for(int i=0;i<WildlifeCellsPerChunk;++i){
        const GridPos here{origin.x+i,origin.y+j};
        assert(land.allows(here)==coreGroundTraversable(reference,here));
        if(!land.allows(here)){++wet;continue;}
        ++dry;
        for(const auto d:WildlifeCardinalSteps){
            const GridPos adjacent{here.x+d.x,here.y+d.y};
            const GridPos beyond{here.x+2*d.x,here.y+2*d.y};
            if(chunkCoordForGrid(adjacent)==chunk &&!land.allows(adjacent)
               &&land.allows(beyond)){
                // Both endpoints may be dry but a two-cell flee must not
                // jump the blocked water cell in the middle.
                WildlifeAnimal hare;hare.position=here;
                assert(wildlifeLandAdvance(land,hare,d.x,d.y,2)==0);
                assert(same(hare.position,here));
                ++splits;
            }
        }
        const GridPos diagonal{here.x+1,here.y+1};
        if(land.allows(diagonal)
           &&(!land.allows({here.x+1,here.y}) ||!land.allows({here.x,here.y+1}))){
            assert(!wildlifeLandStepAllowed(land,here,diagonal));
            ++corners;
        }
    }
    assert(dry>0 &&wet>0 &&splits>0 &&corners>0);
    WildlifeAnimal dryControl;dryControl.position={802,1026};
    assert(wildlifeLandAdvance(land,dryControl,1,1,2)==2);
    assert(same(dryControl.position,{804,1028}));

    const auto checkSpawn=[&](WildlifeAnimal animal,WildlifeSpecies species){
        assert(animal.alive);
        assert(animal.species==species);
        if(species==WildlifeSpecies::FreshwaterFish){
            assert(same(animal.position,{origin.x+16,origin.y+16}));
            return false;
        }
        const auto offset=wildlifeHash(77,chunk,animal.id,0,0x504f534954494f4eULL);
        const GridPos proposed{origin.x+static_cast<int>(offset%32),
            origin.y+static_cast<int>((offset>>16U)%32)};
        assert(land.allows(animal.position));
        if(land.allows(proposed))assert(same(proposed,animal.position));
        return !land.allows(proposed);
    };
    // New v4 fish founders spread only within this stream's connected wet
    // component. The direct creator and newborn cases below stay centered.
    const auto wetCells=wildlifeConnectedWetCells(land.hydrology);
    assert(wetCells.size()>1);
    std::set<std::pair<int,int>> founderFishPositions;
    std::size_t founderFishCount=0;
    for(const auto& a:population.animals){
        if(a.species!=WildlifeSpecies::FreshwaterFish){
            checkSpawn(a,a.species);
            continue;
        }
        assert(a.alive);
        assert(std::any_of(wetCells.begin(),wetCells.end(),[&](GridPos p){
            return same(p,a.position);
        }));
        founderFishPositions.emplace(a.position.x,a.position.y);
        ++founderFishCount;
    }
    assert(founderFishCount>1);
    assert(founderFishPositions.size()==std::min(wetCells.size(),founderFishCount));
    int corrected=0;
    // The direct creator still centers fish. Deliberately vary its real
    // seeded land candidates until both wet and dry controls occur.
    for(const auto species:{WildlifeSpecies::Hare,WildlifeSpecies::Deer,
            WildlifeSpecies::Wolf,WildlifeSpecies::Tiger,WildlifeSpecies::FreshwaterFish}){
        for(int i=0;i<100;++i)
            corrected+=checkSpawn(wildlifeCreateAnimal(population,species,i%2==0),species);
    }
    assert(corrected>0 &&corrected<400);

    WildlifeAnimal stranded;stranded.species=WildlifeSpecies::Deer;
    stranded.position=formerWet;
    // A restored land animal may temporarily be stranded on a real water
    // cell. The daily food ledger must not debit the bank until it exits.
    GridPos bank{};
    assert(wildlifeNearestDryCell(land,formerWet,bank));
    assert(distance(formerWet,bank)<=2 &&land.allows(bank));
    stranded.id=wildlifeCreateAnimal(population,WildlifeSpecies::Deer,true).id;
    stranded.hunger01=0.5;
    ResourceNode plant{};
    plant.id=42;
    plant.material=MaterialKind::PlantFood;
    plant.quantity=plant.maxQuantity=6;
    plant.pos=bank;
    auto wetCase=population;
    wetCase.animals={stranded};
    std::vector<ResourceNode> wetStock{plant};
    const auto wetDay=stepWildlifeDay(wetCase,wetCase.dayIndex+1,{},&wetStock);
    assert(wetDay.advanced &&wetDay.foraged==0);
    assert(wetStock.front().quantity==6);
    assert(wetCase.animals.size()==1 &&same(wetCase.animals.front().position,formerWet));
    assert(wetCase.animals.front().hunger01>stranded.hunger01);
    auto dryCase=population;
    auto dryDeer=stranded; dryDeer.position=bank;
    dryCase.animals={dryDeer};
    std::vector<ResourceNode> dryStock{plant};
    const auto dryDay=stepWildlifeDay(dryCase,dryCase.dayIndex+1,{},&dryStock);
    assert(dryDay.advanced &&dryDay.foraged==1);
    assert(dryStock.front().quantity==3);
    assert(dryCase.animals.front().hunger01<dryDeer.hunger01);

    const auto checkExit=[&](){
        GridPos shore{};
        assert(wildlifeNearestDryCell(land,stranded.position,shore));
        const int hours=distance(shore,stranded.position);
        assert(hours>0);
        auto old=population;
        old.animals={stranded};
        for(int hour=1;hour<=hours;++hour){
            const auto previous=old.animals.front().position;
            assert(stepWildlifeHour(old,hour)==1);
            assert(distance(previous,old.animals.front().position)==1);
            assert(land.allows(old.animals.front().position)==(hour==hours));
        }
        return old.animals.front().position;
    };
    const auto exited=checkExit();
    assert(same(exited,checkExit()));

    // Controlled plant stock on the actual v4 seed-77 stream footprint.
    // Find a real two-cell split with both shores dry and the middle wet.
    GridPos grazer{}, submerged{}, opposite{};
    bool splitFound=false;
    for(int y=0;y<WildlifeCellsPerChunk &&!splitFound;++y)
        for(int x=0;x<WildlifeCellsPerChunk &&!splitFound;++x){
            const GridPos p{origin.x+x,origin.y+y};
            if(!land.allows(p))continue;
            for(const auto d:WildlifeCardinalSteps){
                const GridPos mid{p.x+d.x,p.y+d.y}, far{p.x+2*d.x,p.y+2*d.y};
                if(chunkCoordForGrid(mid)==chunk && !land.allows(mid) && land.allows(far)){
                    grazer=p; submerged=mid; opposite=far; splitFound=true; break;
                }
            }
        }
    assert(splitFound);
    auto feeding=population;
    auto fed=dryDeer; fed.position=grazer;
    feeding.animals={fed};
    ResourceNode across=plant, under=plant, local=plant;
    across.pos=opposite; under.pos=submerged; local.pos=grazer;
    under.id=43; local.id=44;
    std::vector<ResourceNode> blocked{across,under};
    assert(wildlifeConsumePlants(feeding,fed,blocked,1440)==0);
    assert(blocked[0].quantity==6 && blocked[1].quantity==6);
    assert(!wildlifeApproachPlants(feeding,fed,blocked,1440,{},land));
    blocked.push_back(local);
    assert(wildlifeConsumePlants(feeding,fed,blocked,1440)==3);
    assert(blocked[0].quantity==6 && blocked[1].quantity==6 && blocked[2].quantity==3);

    const auto bytes=[](const Simulation& sim){
        std::vector<std::uint8_t> encoded; std::string error;
        if(!encodeSimulationSnapshot(sim.captureSnapshot(),encoded,&error)){
            std::cerr << "game snapshot encode: " << error << '\n';
            std::abort();
        }
        return encoded;
    };
    const auto run=[&](ResourceNode source,int expected,bool fedExpected){
        // No residents or competing stock at the grazing boundary. Keep
        // canonical generated nodes in the save, but start them depleted.
        // The extra legacy test node holds 2/6 with one unit of regeneration.
        Simulation continuous(77,0,4);
        auto& world=continuous.world();
        world.wildlifeEnabled=true;
        world.materializeNaturalChunk(chunk);
        world.wildlifePopulations={feeding};
        world.minute=1439;
        source.quantity=2;
        source.renewable=true;
        source.regenerationPerDay=1;
        for(auto& node:world.resourceNodes){
            node.quantity=0;
            for(auto& tree:node.trees)tree.remainingWood=0;
        }
        world.resourceNodes.push_back(source);
        const auto nodeCount=world.resourceNodes.size();
        const auto saved=bytes(continuous);
        SimulationStateSnapshot decoded; std::string error;
        assert(decodeSimulationSnapshot(saved,decoded,&error));
        Simulation resumed(77,0,4);
        assert(resumed.restoreSnapshot(decoded,&error));
        assert(bytes(resumed)==saved);
        continuous.step(); resumed.step();
        assert(continuous.world().minute==1440 && continuous.world().resourceNodes.size()==nodeCount);
        assert(continuous.world().resourceNodes.back().id==source.id);
        assert(continuous.world().resourceNodes.back().quantity==expected);
        const double hunger=continuous.world().wildlifePopulations[0].animals[0].hunger01;
        assert(fedExpected ? hunger<fed.hunger01 : hunger>fed.hunger01);
        assert(bytes(continuous)==bytes(resumed));
    };
    run(across,3,false); // 2 - 0 + 1
    run(under,3,false);  // 2 - 0 + 1
    run(local,1,true);   // 2 - 2 + 1

    // Identical predators, hunter rolls and true v4 terrain. Two dry
    // endpoints with a submerged middle are not valid predator contact.
    // The same world with a reachable prey remains a real kill and meal.
    GridPos neighboringDry{};
    bool dryControlFound=false;
    for(const auto d:WildlifeCardinalSteps){
        const GridPos candidate{grazer.x+d.x,grazer.y+d.y};
        if(land.allows(candidate)){
            neighboringDry=candidate;
            dryControlFound=true;
            break;
        }
    }
    assert(dryControlFound);
    for(const auto predatorSpecies:{WildlifeSpecies::Wolf,WildlifeSpecies::Tiger}){
        auto pair=population;
        const double success=predatorSpecies==WildlifeSpecies::Wolf?0.40:0.54;
        WildlifeAnimal predator;
        for(int sample=0;sample<64;++sample){
            predator=wildlifeCreateAnimal(pair,predatorSpecies,true);
            if(wildlifeRoll(pair,predator.id,1,0x50524544415445ULL)<success) break;
        }
        assert(predator.alive &&wildlifeRoll(pair,predator.id,1,0x50524544415445ULL)<success);
        auto prey=wildlifeCreateAnimal(pair,WildlifeSpecies::Hare,true);
        predator.position=grazer;
        predator.hunger01=0.5;
        const auto checkPredation=[&](GridPos target,bool reaches){
            prey.position=target;
            pair.animals={predator,prey};
            auto native=pair;
            const auto result=stepWildlifeDay(native,1);
            assert(result.advanced &&result.predationDeaths==static_cast<int>(reaches));
            assert(native.animals.size()==(reaches?1:2));
            assert(native.animals.front().id==predator.id);
            assert(reaches?native.animals.front().hunger01<predator.hunger01
                          :native.animals.front().hunger01>predator.hunger01);
            if(!reaches) assert(native.animals.back().id==prey.id);

            Simulation continuous(77,0,4);
            auto& world=continuous.world();
            world.wildlifeEnabled=true;
            world.materializeNaturalChunk(chunk);
            world.wildlifePopulations={pair};
            world.minute=1439;
            const auto saved=bytes(continuous);
            SimulationStateSnapshot decoded;
            std::string error;
            assert(decodeSimulationSnapshot(saved,decoded,&error));
            Simulation resumed(77,0,4);
            assert(resumed.restoreSnapshot(decoded,&error));
            assert(bytes(resumed)==saved);
            continuous.step(); resumed.step();
            assert(continuous.world().minute==1440);
            const auto& after=continuous.world().wildlifePopulations.front();
            assert(after.animals.size()==native.animals.size());
            assert(after.animals.front().id==predator.id);
            assert(after.animals.front().hunger01==native.animals.front().hunger01);
            if(!reaches) assert(after.animals.back().id==prey.id);
            assert(bytes(continuous)==bytes(resumed));
        };
        checkPredation(opposite,false);
        checkPredation(neighboringDry,true);
    }
}
