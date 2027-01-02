#include <set>
#include "lifelens/WildlifePopulationCodec.h"

#include <cassert>
#include <cstring>
#include <cstdlib>
#include <iostream>
#include <cmath>
#include <cstdint>
#include <limits>
#include <string>
#include <vector>

using namespace lifelens;

static void equalState(
    const WildlifePopulation& a,const WildlifePopulation& b)
{
    assert(a.worldSeed==b.worldSeed);
    assert(a.generationVersion==b.generationVersion);
    assert(a.dayIndex==b.dayIndex);
    assert(a.nextSerial==b.nextSerial);
    assert(a.habitat.available==b.habitat.available);
    assert(a.habitat.freshwaterAvailable==b.habitat.freshwaterAvailable);
    assert(a.habitat.geographicallyConditioned==b.habitat.geographicallyConditioned);
    assert(a.habitat.regionalWeatherApplied==b.habitat.regionalWeatherApplied);
    assert(a.habitat.coord==b.habitat.coord);
    assert(a.habitat.forage01==b.habitat.forage01);
    assert(a.habitat.shelter01==b.habitat.shelter01);
    assert(a.habitat.moisture01==b.habitat.moisture01);
    assert(a.habitat.carryingCapacity==b.habitat.carryingCapacity);
    assert(a.animals.size()==b.animals.size());
    for(std::size_t i=0;i<a.animals.size();++i){
        const auto& x=a.animals[i];
        const auto& y=b.animals[i];
        assert(x.id==y.id && x.species==y.species && x.sex==y.sex);
        assert(x.alive==y.alive && x.ageDays==y.ageDays);
        assert(x.position.x==y.position.x && x.position.y==y.position.y);
        assert(x.hunger01==y.hunger01);
    }
}

static WildlifePopulation create()
{
    const auto identity=makeWorldGenesisIdentity(874213954,0,3);
    WildlifeHabitat habitat;
    habitat.available=true;
    habitat.coord={4,-2};
    habitat.freshwaterAvailable=true;
    habitat.forage01=0.90;
    habitat.shelter01=0.80;
    habitat.moisture01=0.72;
    habitat.carryingCapacity={{24,11,3,28}};
    return startWildlifePopulation(identity,habitat);
}

static void invalidEncode(WildlifePopulation state)
{
    std::vector<std::uint8_t> output={1,2,3};
    std::string reason;
    assert(!encodeWildlifePopulation(state,output,&reason));
    assert(!reason.empty());
    assert((output==std::vector<std::uint8_t>{1,2,3}));
}

static WildlifePopulation legacyCenteredFish(
    const WorldGenesisIdentity& identity,const WildlifeHabitat& habitat)
{
    auto state=startWildlifePopulation(identity,habitat);
    const auto center=surfaceWaterCenterGrid(wildlifeHydrology(state));
    for(auto& animal:state.animals)
        if(animal.species==WildlifeSpecies::FreshwaterFish) animal.position=center;
    return state;
}

static void checkNewFishFounderPlacement(WorldSeed seed,ChunkCoord coord)
{
    const auto identity=makeWorldGenesisIdentity(seed,0,4);
    const auto habitat=deriveWildlifeHabitat(identity,coord);
    auto a=startWildlifePopulation(identity,habitat);
    equalState(a,startWildlifePopulation(identity,habitat));
    const auto component=wildlifeConnectedWetCells(wildlifeHydrology(a));
    const auto center=surfaceWaterCenterGrid(wildlifeHydrology(a));
    std::set<std::pair<int,int>> occupied;
    const auto fishCount=wildlifeAliveCount(a,WildlifeSpecies::FreshwaterFish);
    assert(fishCount>1 &&component.size()>1);
    for(const auto& animal:a.animals){
        if(animal.species!=WildlifeSpecies::FreshwaterFish)continue;
        assert(std::any_of(component.begin(),component.end(),[&](GridPos p){
            return p.x==animal.position.x&&p.y==animal.position.y;
        }));
        occupied.emplace(animal.position.x,animal.position.y);
    }
    assert(occupied.size()==std::min(component.size(),static_cast<std::size_t>(fishCount)));
    std::vector<std::uint8_t> bytes,reencoded;
    WildlifePopulation reopened{};
    assert(encodeWildlifePopulation(a,bytes));
    assert(decodeWildlifePopulation(bytes,reopened));
    equalState(a,reopened);
    assert(encodeWildlifePopulation(reopened,reencoded)&&bytes==reencoded);
    auto newborn=wildlifeCreateAnimal(a,WildlifeSpecies::FreshwaterFish,false);
    assert(newborn.position.x==center.x&&newborn.position.y==center.y&&newborn.ageDays==0);
}

// These controlled v3 habitat inputs all reach the same day-one birth decision.
// Preserve existing adults and reject only offspring lacking freshwater.
static void checkFreshwaterBirthSite(WorldSeed seed,bool localWet,bool ocean,bool admitted)
{
    WildlifeHabitat habitat;
    habitat.available=habitat.freshwaterAvailable=true;
    habitat.forage01=0.93; habitat.shelter01=0.83; habitat.moisture01=0.81;
    habitat.carryingCapacity={{0,0,0,22,0}};
    auto state=startWildlifePopulation(makeWorldGenesisIdentity(seed,0,3),habitat);
    const auto hydrology=wildlifeHydrology(state);
    const auto center=surfaceWaterCenterGrid(hydrology);
    assert(surfaceWaterGroundContainsGrid(hydrology,center)==localWet);
    const auto land=wildlifeLandAdmission(state);
    assert(land.ocean==ocean);
    assert(surfaceWaterGroundContainsGrid(land.hydrology,center)==admitted);
    assert(state.animals.size()==7);
    const auto founders=state.animals;
    const auto next=state.nextSerial;
    std::vector<std::uint8_t> bytes,again;
    WildlifePopulation restored;
    assert(encodeWildlifePopulation(state,bytes));
    assert(decodeWildlifePopulation(bytes,restored));
    assert(encodeWildlifePopulation(restored,again) && bytes==again);

    const auto report=stepWildlifeDay(state,1);
    assert(report.advanced && report.naturalDeaths==0);
    assert(report.births==(admitted?1:0));
    assert(state.nextSerial==next+(admitted?1U:0U));
    assert(state.animals.size()==founders.size()+(admitted?1U:0U));
    for(std::size_t i=0;i<founders.size();++i){
        const auto& adult=state.animals[i];
        assert(adult.alive && adult.id==founders[i].id);
        assert(adult.ageDays==founders[i].ageDays+1);
        assert(adult.position.x==founders[i].position.x &&
               adult.position.y==founders[i].position.y);
    }
    if(admitted){
        const auto& child=state.animals.back();
        assert(child.alive && child.species==WildlifeSpecies::FreshwaterFish);
        assert(child.ageDays==0 && static_cast<std::uint32_t>(child.id)==next);
        assert(child.position.x==center.x && child.position.y==center.y);
    }
    assert(stepWildlifeDay(restored,1).births==report.births);
    equalState(state,restored);
    assert(encodeWildlifePopulation(state,bytes));
    assert(decodeWildlifePopulation(bytes,restored));
    assert(stepWildlifeDay(state,2).advanced && stepWildlifeDay(restored,2).advanced);
    assert(encodeWildlifePopulation(state,bytes));
    assert(encodeWildlifePopulation(restored,again) && bytes==again);
}

static void checkCompatibleWaterReader(WorldSeed seed,ChunkCoord coord)
{
    const auto identity=makeWorldGenesisIdentity(seed,0,4);
    const auto hydrology=deriveHydrologyFacts(identity,coord);
    const auto center=surfaceWaterCenterGrid(hydrology);
    const auto connected=wildlifeConnectedWetCells(hydrology);
    assert(connected.size()>1);
    auto state=legacyCenteredFish(identity,deriveWildlifeHabitat(identity,coord));
    auto checkLegacyCenter=[&](){
        int count=0;
        for(const auto& animal:state.animals){
            if(animal.species!=WildlifeSpecies::FreshwaterFish)continue;
            assert(animal.position.x==center.x &&animal.position.y==center.y);
            ++count;
        }
        assert(count>=2);
    };
    checkLegacyCenter();
    std::vector<std::uint8_t> bytes,reencoded;
    WildlifePopulation reading{};
    assert(encodeWildlifePopulation(state,bytes));
    assert(decodeWildlifePopulation(bytes,reading));
    assert(encodeWildlifePopulation(reading,reencoded) &&reencoded==bytes);
    equalState(state,reading); // Loading historical stacked fish never moves them.
    auto it=std::find_if(state.animals.begin(),state.animals.end(),[](const auto& animal){
        return animal.species==WildlifeSpecies::FreshwaterFish;
    });
    assert(it!=state.animals.end());
    const auto offset=connected[1];
    it->position=offset;
    assert(encodeWildlifePopulation(state,bytes));
    assert(decodeWildlifePopulation(bytes,reading));
    equalState(state,reading);
    assert(encodeWildlifePopulation(reading,reencoded) &&reencoded==bytes);
    const auto origin=chunkOriginGrid(coord);
    bool foundDry=false;
    for(int y=0;y<WildlifeCellsPerChunk &&!foundDry;++y)
        for(int x=0;x<WildlifeCellsPerChunk &&!foundDry;++x){
            const GridPos cell{origin.x+x,origin.y+y};
            if(surfaceWaterGroundContainsGrid(hydrology,cell))continue;
            foundDry=true;
            it->position=cell;
        }
    assert(foundDry);
    invalidEncode(state);
}

static void checkWaterWriter(
    WorldSeed seed,WorldGenerationVersion generation,ChunkCoord coord,
    SurfaceWaterKind kind,bool singleton=false)
{
    const auto identity=makeWorldGenesisIdentity(seed,0,generation);
    const auto h=deriveHydrologyFacts(identity,coord);
    assert(h.surfaceKind==kind);
    const auto component=wildlifeConnectedWetCells(h);
    assert(singleton ? component.size()==1 : component.size()>1);
    const auto legacy=legacyCenteredFish(identity,deriveWildlifeHabitat(identity,coord));
    const auto fishCount=wildlifeAliveCount(legacy,WildlifeSpecies::FreshwaterFish);
    assert(fishCount>=2);
    const auto center=surfaceWaterCenterGrid(h);
    std::vector<std::uint8_t> legacyBytes,currentBytes,reencoded;
    assert(encodeWildlifePopulation(legacy,legacyBytes));
    WildlifePopulation a,b;
    assert(decodeWildlifePopulation(legacyBytes,a));
    assert(decodeWildlifePopulation(legacyBytes,b));
    equalState(a,legacy);equalState(b,legacy);
    assert(stepWildlifeHour(a,1)==stepWildlifeHour(b,1));
    equalState(a,b);
    assert(wildlifeAliveCount(a,WildlifeSpecies::FreshwaterFish)==fishCount);
    bool moved=false;
    for(std::size_t i=0;i<a.animals.size();++i){
        const auto& fish=a.animals[i];
        if(fish.species!=WildlifeSpecies::FreshwaterFish)continue;
        const auto& before=legacy.animals[i];
        assert(fish.id==before.id &&fish.alive==before.alive
            &&fish.sex==before.sex &&fish.ageDays==before.ageDays
            &&fish.hunger01==before.hunger01);
        const auto distance=std::abs(fish.position.x-center.x)+std::abs(fish.position.y-center.y);
        assert(distance<=1);
        moved=moved||distance==1;
        assert(chunkCoordForGrid(fish.position)==coord);
        assert(std::any_of(component.begin(),component.end(),[&](GridPos cell){
            return cell.x==fish.position.x &&cell.y==fish.position.y;
        }));
    }
    assert(moved!=singleton);
    assert(encodeWildlifePopulation(a,currentBytes));
    assert(decodeWildlifePopulation(currentBytes,b));
    equalState(a,b);
    assert(encodeWildlifePopulation(b,reencoded) &&reencoded==currentBytes);
    stepWildlifeHour(a,2);stepWildlifeHour(b,2);
    equalState(a,b);
}

static void checkFreshwaterVacancyRelay()
{
    constexpr ChunkCoord lake{16,35};
    const auto identity=makeWorldGenesisIdentity(2,0,4);
    auto initial=startWildlifePopulation(identity,deriveWildlifeHabitat(identity,lake));
    const auto land=wildlifeLandAdmission(initial);
    assert(land.hydrology.surfaceKind==SurfaceWaterKind::Lake);
    const auto wet=wildlifeConnectedWetCells(land.hydrology);
    const auto distance=[](GridPos a,GridPos b){
        return std::abs(a.x-b.x)+std::abs(a.y-b.y);
    };
    GridPos origin{};
    bool found=false;
    for(const auto candidate:wet){
        if(std::any_of(wet.begin(),wet.end(),[&](GridPos p){return distance(candidate,p)==2;})){
            origin=candidate;found=true;break;
        }
    }
    assert(found);
    initial.animals.clear();
    const auto add=[&](GridPos cell){
        auto fish=wildlifeCreateAnimal(initial,WildlifeSpecies::FreshwaterFish,true,land);
        fish.position=cell;
        initial.animals.push_back(fish);
    };
    // Actual seed lake geometry, controlled fish placement: every wet
    // adjacent cell is occupied once, the starting cell twice. Other wet
    // cells are real vacancies and no initial legacy strict step is legal.
    add(origin);add(origin);
    for(const auto p:wet)if(distance(origin,p)==1)add(p);
    assert(initial.animals.size()>2&&validWildlifePopulation(initial));
    std::vector<std::uint8_t> before,after,resumedBytes;
    assert(encodeWildlifePopulation(initial,before));
    WildlifePopulation continuous=initial,restored;
    assert(decodeWildlifePopulation(before,restored));
    const int moved=stepWildlifeHour(continuous,1);
    if(moved!=2){
        std::cerr << "seed2 Lake plateau: expected two cardinal steps, got " << moved << '\n';
        std::abort();
    }
    assert(stepWildlifeHour(restored,1)==moved);
    assert(continuous.animals.size()==initial.animals.size());
    int shifted=0;
    for(std::size_t i=0;i<initial.animals.size();++i){
        const auto& a=initial.animals[i];
        const auto& b=continuous.animals[i];
        assert(a.id==b.id &&a.species==b.species &&a.sex==b.sex
            &&a.hunger01==b.hunger01 &&a.ageDays==b.ageDays &&b.alive);
        const int d=distance(a.position,b.position);
        assert(d<=1);
        shifted+=d;
        assert(std::any_of(wet.begin(),wet.end(),[&](GridPos p){return distance(p,b.position)==0;}));
        assert(std::count_if(continuous.animals.begin(),continuous.animals.end(),
            [&](const WildlifeAnimal& c){return distance(c.position,b.position)==0;})==1);
    }
    assert(shifted==moved);
    assert(encodeWildlifePopulation(continuous,after) &&after!=before);
    assert(encodeWildlifePopulation(restored,resumedBytes) &&resumedBytes==after);
    assert(stepWildlifeHour(continuous,2)==0);
    assert(stepWildlifeHour(restored,2)==0);
    equalState(continuous,restored);
    std::cout << "seed2 lake relay moved " << moved << " fish one cell each without overlap\n";
}

// Historical centered fish in externally assembled habitats are valid saved
// entities even when the generated chunk has no surface freshwater. Opening
// the save must preserve them, but that exception is not a feeding receipt.
static void checkRestoredFishForaging(const WildlifePopulation& initial,
    bool wet,int expectedFish,int expectedFed)
{
    std::vector<std::uint8_t> bytes,reencoded;
    WildlifePopulation restored;
    assert(encodeWildlifePopulation(initial,bytes));
    assert(decodeWildlifePopulation(bytes,restored));
    assert(encodeWildlifePopulation(restored,reencoded) && bytes==reencoded);
    equalState(initial,restored);
    const auto water=wildlifeHydrology(restored);
    assert(isFreshSurfaceWater(water)==wet);

    std::vector<ResourceNode> landStock;
    assert(stepWildlifeDay(restored,1,{},&landStock).advanced);
    int fish=0,fed=0;
    for(const auto& prior:initial.animals){
        if(prior.species!=WildlifeSpecies::FreshwaterFish)continue;
        ++fish;
        assert(surfaceWaterGroundContainsGrid(water,prior.position)==wet);
        const auto now=std::find_if(restored.animals.begin(),restored.animals.end(),
            [&](const WildlifeAnimal& a){return a.id==prior.id;});
        assert(now!=restored.animals.end() && now->alive);
        assert(now->position.x==prior.position.x && now->position.y==prior.position.y);
        const bool earned=wet && wildlifeRoll(initial,prior.id,1,0x464f52414745ULL)<0.68;
        assert(std::abs(now->hunger01-(earned?0.005:0.285))<1e-12);
        if(now->hunger01<prior.hunger01)++fed;
    }
    assert(fish==expectedFish && fed==expectedFed && landStock.empty());
}

// The owned-chunk bound is measured against origins that can sit near
// INT_MIN. Subtracting them in int overflowed, so an animal at INT_MAX
// bypassed the chunk check on save, load and restore.
static void checkOwnedChunkBoundaryOverflow()
{
    constexpr int MinChunk=std::numeric_limits<int>::min()/WildlifeCellsPerChunk+1;
    constexpr int MaxChunk=std::numeric_limits<int>::max()/WildlifeCellsPerChunk-1;
    const ChunkCoord coord{MinChunk,MinChunk};
    const GridPos origin=chunkOriginGrid(coord);
    WildlifePopulation state;
    state.worldSeed=777331;
    state.generationVersion=2;
    state.dayIndex=3;
    state.nextSerial=2;
    state.habitat.available=true;
    state.habitat.coord=coord;
    state.habitat.freshwaterAvailable=false;
    state.habitat.forage01=0.5;
    state.habitat.shelter01=0.5;
    state.habitat.moisture01=0.5;
    state.habitat.carryingCapacity={{1,0,0,0,0}};
    WildlifeAnimal animal;
    animal.id=(wildlifeHash(state.worldSeed,coord,0,0,0x4944454e54495459ULL)
               &0xffffffff00000000ULL)|1ULL;
    animal.species=WildlifeSpecies::Hare;
    animal.sex=WildlifeSex::Female;
    animal.position=origin;
    animal.ageDays=1;
    animal.hunger01=0.25;
    animal.alive=true;
    state.animals.push_back(animal);
    assert(validWildlifePopulation(state));
    std::vector<std::uint8_t> bytes;
    assert(encodeWildlifePopulation(state,bytes));

    // In-memory animals far above the chunk origin must be rejected, not wrap.
    for(int axis=0;axis<2;++axis){
        auto far=state;
        far.animals.front().position.x=axis==0?std::numeric_limits<int>::max():origin.x;
        far.animals.front().position.y=axis==1?std::numeric_limits<int>::max():origin.y;
        assert(!validWildlifePopulation(far));
        invalidEncode(far);
    }

    // A well-formed binary image from a valid save, patched to that position
    // and re-checksummed, must be rejected atomically by the decoder.
    constexpr std::size_t AnimalStart=4+4+8+4+8+4+4+4+4+8*3+4*5+4;
    auto crafted=bytes;
    const int maxX=std::numeric_limits<int>::max();
    std::memcpy(crafted.data()+AnimalStart+10,&maxX,sizeof(maxX));
    const std::uint64_t checksum=wildlife_binary_detail::checksum(crafted,crafted.size()-8);
    for(int i=0;i<8;++i)
        crafted[crafted.size()-8+i]=static_cast<std::uint8_t>(checksum>>(i*8));
    WildlifePopulation decoded;
    decoded.worldSeed=123;
    std::string error;
    assert(!decodeWildlifePopulation(crafted,decoded,&error));
    assert(!error.empty());
    assert(decoded.worldSeed==123);

    // In-chunk animals at the extreme valid chunk edges remain acceptable.
    auto edge=state;
    edge.habitat.coord={MaxChunk,MinChunk};
    edge.animals.front().id=(wildlifeHash(edge.worldSeed,edge.habitat.coord,0,0,0x4944454e54495459ULL)
                             &0xffffffff00000000ULL)|1ULL;
    const GridPos edgeOrigin=chunkOriginGrid(edge.habitat.coord);
    edge.animals.front().position={edgeOrigin.x+WildlifeCellsPerChunk-1,
                                   edgeOrigin.y+WildlifeCellsPerChunk-1};
    assert(validWildlifePopulation(edge));
    assert(encodeWildlifePopulation(edge,bytes));
    assert(decodeWildlifePopulation(bytes,decoded));
    equalState(edge,decoded);
}

int main()
{
    {
        WildlifeHabitat legacy;
        legacy.available=true;
        legacy.freshwaterAvailable=true;
        legacy.forage01=0.93; legacy.shelter01=0.83; legacy.moisture01=0.81;
        legacy.carryingCapacity={{22,10,3,22,2}};
        checkRestoredFishForaging(startWildlifePopulation(
            makeWorldGenesisIdentity(1,0,3),legacy),false,7,0);
        checkRestoredFishForaging(create(),true,9,6);
    }
    checkNewFishFounderPlacement(42,{-18,-33});
    checkNewFishFounderPlacement(874213955,{-23,-5});
    checkNewFishFounderPlacement(77,{25,32});
    checkFreshwaterVacancyRelay();
    checkFreshwaterBirthSite(24,false,false,false); // Dry legacy chunk.
    checkFreshwaterBirthSite(125,true,true,false); // Local wet mask beneath macro-ocean.
    checkFreshwaterBirthSite(377,true,false,true); // Real freshwater birth remains eligible.
    checkCompatibleWaterReader(42,{-18,-33});
    checkCompatibleWaterReader(874213955,{-23,-5});
    checkWaterWriter(874213955,4,{-23,-5},SurfaceWaterKind::River);
    checkWaterWriter(42,4,{-18,-33},SurfaceWaterKind::Stream);
    checkWaterWriter(2,4,{16,35},SurfaceWaterKind::Lake);
    checkWaterWriter(17,4,{-12,35},SurfaceWaterKind::Wetland);
    checkWaterWriter(8,3,{69,-88},SurfaceWaterKind::Spring,true);
    auto original=create();
    assert(validWildlifePopulation(original));
    std::vector<std::uint8_t> bytes,otherBytes;
    assert(encodeWildlifePopulation(original,bytes));
    assert(bytes.size()<WildlifeMaxBinaryBytes);
    assert(encodeWildlifePopulation(original,otherBytes));
    assert(bytes==otherBytes);
    WildlifePopulation restored{};
    assert(decodeWildlifePopulation(bytes,restored));
    equalState(original,restored);
    // Original V1 population binary keeps exact four-species ordinal and data.
    {
        auto old=bytes;
        old[4]=1;
        constexpr std::size_t offset=4+4+8+4+8+4+4+4+4+8+8+8+4*4;
        old.erase(old.begin()+offset,old.begin()+offset+4);
        old.resize(old.size()-8);
        const auto checksum=wildlife_binary_detail::checksum(old,old.size());
        for(int i=0;i<8;++i)old.push_back(
            static_cast<std::uint8_t>(checksum>>(i*8)));
        WildlifePopulation upgraded;
        assert(decodeWildlifePopulation(old,upgraded));
        assert(upgraded.habitat.carryingCapacity[4]==0);
        equalState(original,upgraded);
        assert(encodeWildlifePopulation(upgraded,otherBytes));
        assert(otherBytes[4]==WildlifeBinaryFormatVersion);
    }
    assert(stepWildlifeDay(original,1).advanced);
    assert(stepWildlifeDay(restored,1).advanced);
    equalState(original,restored);

    // Full long-run checkpoint/restart: same entities and decisions.
    for(int day=2;day<=1000;++day){
        assert(stepWildlifeDay(original,day).advanced);
        if(day%17==0){
            std::vector<std::uint8_t> saved;
            assert(encodeWildlifePopulation(restored,saved));
            WildlifePopulation checkpoint;
            assert(decodeWildlifePopulation(saved,checkpoint));
            restored=std::move(checkpoint);
        }
        assert(stepWildlifeDay(restored,day).advanced);
        equalState(original,restored);
    }
    const auto previous=restored;
    std::vector<std::uint8_t> snapshot;
    assert(encodeWildlifePopulation(restored,snapshot));
    assert(decodeWildlifePopulation(snapshot,restored));
    equalState(previous,restored);

    // Errors are atomic: not even the time/seed/serial can be partially read
    // over a live population when decode rejects bytes.
    auto reject=[&](std::vector<std::uint8_t> bad){
        WildlifePopulation output=previous;
        std::string error;
        assert(!decodeWildlifePopulation(bad,output,&error));
        assert(!error.empty());
        equalState(previous,output);
    };
    reject({});
    reject({1,2,3});
    auto tampered=snapshot;
    tampered[0]='X';
    reject(tampered);
    tampered=snapshot;
    tampered[4]=42; // binary schema version
    reject(tampered);
    tampered=snapshot;
    tampered[tampered.size()/2]^=1U;
    reject(tampered);
    tampered=snapshot;
    tampered.pop_back();
    reject(tampered);
    tampered=snapshot;
    tampered.push_back(0);
    reject(tampered);
    tampered.assign(WildlifeMaxBinaryBytes+1,0);
    reject(tampered);

    auto wrong=previous;
    wrong.worldSeed=0;
    invalidEncode(wrong);
    wrong=previous;
    wrong.generationVersion=0;
    invalidEncode(wrong);
    wrong=previous;
    wrong.dayIndex=-1;
    invalidEncode(wrong);
    wrong=previous;
    wrong.nextSerial=0;
    invalidEncode(wrong);
    wrong=previous;
    wrong.habitat.geographicallyConditioned=true;
    invalidEncode(wrong);
    wrong=previous;
    wrong.habitat.regionalWeatherApplied=true;
    invalidEncode(wrong);
    wrong=previous;
    wrong.habitat.forage01=std::numeric_limits<double>::quiet_NaN();
    invalidEncode(wrong);
    wrong=previous;
    wrong.habitat.carryingCapacity[0]=-1;
    invalidEncode(wrong);
    wrong=previous;
    wrong.habitat.carryingCapacity[0]=257;
    invalidEncode(wrong);
    wrong=previous;
    wrong.habitat.freshwaterAvailable=false;
    invalidEncode(wrong);
    wrong=previous;
    wrong.habitat.available=false;
    invalidEncode(wrong);
    wrong=previous;
    wrong.habitat.coord.x=std::numeric_limits<int>::max();
    invalidEncode(wrong);

    if(!previous.animals.empty()){
        wrong=previous;
        wrong.animals.push_back(wrong.animals.front());
        invalidEncode(wrong);
        wrong=previous;
        wrong.animals.front().species=static_cast<WildlifeSpecies>(255);
        invalidEncode(wrong);
        wrong=previous;
        wrong.animals.front().hunger01=std::numeric_limits<double>::infinity();
        invalidEncode(wrong);
        wrong=previous;
        wrong.animals.front().position.x=4000000;
        invalidEncode(wrong);
    }

    checkOwnedChunkBoundaryOverflow();

    // Empty but valid, with explicit unavailable status, is round-trippable.
    auto empty=create();
    empty.habitat.available=false;
    empty.habitat.carryingCapacity={{0,0,0,0}};
    empty.animals.clear();
    assert(encodeWildlifePopulation(empty,bytes));
    assert(decodeWildlifePopulation(bytes,restored));
    equalState(empty,restored);
    assert(!stepWildlifeDay(restored,1).advanced);
    return 0;
}
