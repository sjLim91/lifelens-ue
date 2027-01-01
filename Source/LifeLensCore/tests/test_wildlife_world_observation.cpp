#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/NaturalEcologyValidation.h"
#include "lifelens/WildlifeObservation.h"
#include "lifelens/WildlifePopulationCodec.h"
#include <cassert>
#include <iostream>
using namespace lifelens;
static std::vector<std::uint8_t> bytes(const Simulation& sim){
    std::vector<std::uint8_t> result; std::string error;
    assert(encodeSimulationSnapshot(sim.captureSnapshot(),result,&error)); return result;
}
// All three externally constructed v3 habitats are supported persisted
// inputs. In particular, older centered fish can survive decoding without a
// freshwater body; preserving their identity is distinct from observing Swim.
static void checkFishObservation(WorldSeed seed,bool localWet,bool ocean,bool wet,bool moveWet=false){
    WildlifeHabitat habitat;
    habitat.available=habitat.freshwaterAvailable=true;
    habitat.forage01=0.93; habitat.shelter01=0.83; habitat.moisture01=0.81;
    habitat.carryingCapacity={{22,10,3,22,2}};
    auto population=startWildlifePopulation(makeWorldGenesisIdentity(seed,0,3),habitat);
    const auto local=wildlifeHydrology(population);
    const auto center=surfaceWaterCenterGrid(local);
    const auto land=wildlifeLandAdmission(population);
    assert(land.ocean==ocean);
    assert(surfaceWaterGroundContainsGrid(local,center)==localWet);
    assert(surfaceWaterGroundContainsGrid(land.hydrology,center)==wet);
    if(moveWet){
        assert(wet && stepWildlifeHour(population,1)>0);
        assert(std::any_of(population.animals.begin(),population.animals.end(),[&](const auto& animal){
            return animal.alive && animal.species==WildlifeSpecies::FreshwaterFish
                && (animal.position.x!=center.x || animal.position.y!=center.y);
        }));
    }
    std::vector<std::uint8_t> before,after;
    assert(encodeWildlifePopulation(population,before));
    World world{seed,0,3};
    world.wildlifeEnabled=true;
    world.wildlifePopulations.resize(1);
    assert(decodeWildlifePopulation(before,world.wildlifePopulations.front()));
    const auto rng=world.rng;
    const auto minute=world.minute;
    const auto& restored=world.wildlifePopulations.front();
    std::ostringstream observation;
    appendWildlifeObservation(observation,world,{0,0},0);
    const auto json=observation.str();
    int fish=0,other=0;
    for(const auto& animal:restored.animals){
        const std::string key="\"id\":\"0:0:"+std::to_string(animal.id)+"\"";
        const auto start=json.find(key);
        assert(start!=std::string::npos && json.find(key,start+key.size())==std::string::npos);
        const auto end=json.find('}',start);
        assert(end!=std::string::npos);
        const auto row=json.substr(start,end-start);
        assert(row.find("\"species\":\""+std::string(wildlifeSpeciesName(animal.species))+"\"")!=std::string::npos);
        assert(row.find("\"gridX\":"+std::to_string(animal.position.x)+",")!=std::string::npos);
        assert(row.find("\"gridY\":"+std::to_string(animal.position.y)+",")!=std::string::npos);
        assert(row.find("\"ageDays\":"+std::to_string(animal.ageDays))!=std::string::npos);
        const bool fishContact=animal.species==WildlifeSpecies::FreshwaterFish;
        if(fishContact){
            ++fish;
            assert(surfaceWaterGroundContainsGrid(land.hydrology,animal.position)==wet);
            const std::string contact=std::string("\"freshwaterContact\":")+(wet ? "true" : "false");
            assert(row.find(contact)!=std::string::npos);
            if(!wet) assert(row.find("\"behavior\"")==std::string::npos);
            else assert(row.find("\"behavior\":\"Swim\"")!=std::string::npos);
        }else{
            ++other;
            assert(row.find("\"freshwaterContact\"")==std::string::npos);
            assert(row.find("\"behavior\":\""+std::string(wildlifeBehaviorName(
                wildlifeBehavior(restored,animal)))+"\"")!=std::string::npos);
        }
    }
    assert(fish==7);
    if(!ocean) assert(other>0);
    assert(encodeWildlifePopulation(restored,after) && before==after);
    assert(world.rng==rng && world.minute==minute);
    std::ostringstream replay;
    appendWildlifeObservation(replay,world,{0,0},0);
    assert(replay.str()==json);
}

int main(){
    checkFishObservation(24,false,false,false);
    checkFishObservation(125,true,true,false);
    checkFishObservation(377,true,false,true);
    checkFishObservation(377,true,false,true,true);
    Simulation sim{77,0,4}; sim.setupNewGame();
    assert(sim.world().wildlifeEnabled && !sim.world().wildlifePopulations.empty());
    assert(validNaturalEcology(sim.world()));
    const auto rng=sim.world().rng;
    const auto start=sim.world().initialStartRegionCoord;
    const auto count=sim.world().wildlifePopulations.size();
    sim.world().materializeNaturalChunk(start);
    assert(sim.world().wildlifePopulations.size()==count && sim.world().rng==rng);
    std::ostringstream observation; appendWildlifeObservation(observation,sim.world(),start,2);
    assert(observation.str().find("\"available\":true")!=std::string::npos);
    assert(observation.str().find("\"id\":")!=std::string::npos);
    assert(sim.world().rng==rng);
    assert(observation.str().find("behavior")!=std::string::npos);
    sim.runMinutes(1000); assert(validNaturalEcology(sim.world()));
    for(const auto& p:sim.world().wildlifePopulations) assert(p.dayIndex==sim.world().minute/(24*60));
    SimulationStateSnapshot restored; std::string error;
    auto encoded=bytes(sim); assert(decodeSimulationSnapshot(encoded,restored,&error));
    Simulation clone{77,0,4}; assert(clone.restoreSnapshot(restored,&error));
    assert(bytes(clone)==encoded);
    sim.runMinutes(3000); clone.runMinutes(3000); assert(bytes(sim)==bytes(clone));
    auto bad=sim.captureSnapshot(); bad.world.wildlifePopulations[0].worldSeed++;
    std::vector<std::uint8_t> rejected; assert(!encodeSimulationSnapshot(bad,rejected,&error));
    auto corrupt=encoded; corrupt.back()^=1; assert(!decodeSimulationSnapshot(corrupt,restored,&error));
    // Legacy v1 ecology has no wildlife. Restore and stepping must never invent it.
    auto legacy=sim.captureSnapshot(); legacy.world.wildlifeEnabled=false; legacy.world.wildlifePopulations.clear();
    assert(encodeSimulationSnapshot(legacy,encoded,&error));
    assert(decodeSimulationSnapshot(encoded,restored,&error));
    assert(!restored.world.wildlifeEnabled && restored.world.wildlifePopulations.empty());
    assert(clone.restoreSnapshot(restored,&error)); clone.runMinutes(1500);
    assert(!clone.world().wildlifeEnabled && clone.world().wildlifePopulations.empty());
    std::cout << "PASS Core wildlife lifecycle, read-only observation, save/replay, corruption and legacy restore\n";
}
