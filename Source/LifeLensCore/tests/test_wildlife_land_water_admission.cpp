#include "lifelens/CoreNavigation.h"
#include <cassert>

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
    for(const auto& a:population.animals)checkSpawn(a,a.species);
    int corrected=0;
    // Production founders and births use this exact creator. Deliberately
    // vary its real seeded candidates until both wet and dry controls occur.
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
}
