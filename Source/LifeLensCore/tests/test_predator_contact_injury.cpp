#include <algorithm>
#include <cassert>
#include <climits>
#include <string>
#include <vector>

#include "lifelens/HealthSnapshotCodec.h"
#include "lifelens/ResidentPredatorResponse.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/WildlifePopulationCodec.h"

using namespace lifelens;

static std::uint64_t injectHungryContactTiger(Simulation& sim)
{
    auto& world=sim.world();
    assert(world.wildlifeEnabled);
    const CharacterId actor=world.characters.front().id;
    GridPos location{};
    assert(sim.runtimePosition(actor,location));
    const ChunkCoord chunk=chunkCoordForGrid(location);
    for(auto& pop:world.wildlifePopulations) pop.animals.clear();
    auto it=std::find_if(world.wildlifePopulations.begin(),
        world.wildlifePopulations.end(),[chunk](const WildlifePopulation& p){
            return p.habitat.coord==chunk;
        });
    assert(it!=world.wildlifePopulations.end());
    auto& population=*it;
    population.habitat.carryingCapacity[
        wildlifeSpeciesIndex(WildlifeSpecies::Tiger)]=2;

    // Find a real deterministic strike roll for a stable Core seed and hour.
    // No arbitrary force-hit flag is available in runtime or production.
    for(int attempt=0;attempt<128;++attempt){
        auto animal=wildlifeCreateAnimal(
            population,WildlifeSpecies::Tiger,true);
        animal.position={location.x+1,location.y};
        animal.hunger01=1.0;
        const double roll=wildlifeRoll(
            population,animal.id,world.minute/60,
            ResidentPredatorAttackDomain^actor);
        if(roll>=0.70) continue;
        const auto id=animal.id;
        population.animals.push_back(animal);
        return id;
    }
    assert(false && "unable to find a deterministic genuine strike roll");
    return 0;
}

static int attackMemoryCount(
    const Character& resident,std::uint64_t predatorId)
{
    int count=0;
    for(const auto& memory:resident.memory.entries){
        if(memory.tags.size()!=2
           ||memory.tags[0]!="predator_contact_injury"
           ||memory.tags[1]!=std::to_string(predatorId)) continue;
        ++count;
        assert(memory.source==MemorySource::DirectWitness);
        assert(memory.witnessed);
        assert(memory.sourceCharacter==resident.id);
        assert(memory.what.find("호랑이")!=std::string::npos);
    }
    return count;
}

static void testLegacyWetPredatorCannotStrikeFromStream()
{
    // Actual generated stream bank: the same live tiger is one cardinal
    // cell from the dry resident in both cases; only terrain admission differs.
    constexpr ChunkCoord chunk{25,32};
    constexpr GridPos residentPosition{816,1038};
    constexpr GridPos strandedPosition{816,1039};
    constexpr GridPos dryPosition{817,1038};
    World world(77,0,4);
    world.minute=480;
    world.wildlifeEnabled=true;
    world.materializeNaturalChunk(chunk);
    auto& population=world.wildlifePopulations.front();
    population.animals.clear();
    assert(coreGroundTraversable(world,residentPosition));
    assert(!coreGroundTraversable(world,strandedPosition));
    assert(coreGroundTraversable(world,dryPosition));
    assert(manhattan(residentPosition,strandedPosition)==1);
    assert(manhattan(residentPosition,dryPosition)==1);

    Character resident;
    resident.id=1;
    WildlifeAnimal tiger;
    for(int attempt=0;attempt<128;++attempt){
        auto candidate=wildlifeCreateAnimal(population,WildlifeSpecies::Tiger,true);
        if(candidate.alive &&wildlifeRoll(population,candidate.id,world.minute/60,
             ResidentPredatorAttackDomain^resident.id)<0.62){
            tiger=candidate;
            break;
        }
    }
    assert(tiger.id!=0);
    tiger.hunger01=0.95;
    tiger.position=strandedPosition;
    population.animals.push_back(tiger);

    // A supported population checkpoint must keep this historical position
    // verbatim so it can leave under the existing hourly movement routine.
    std::vector<std::uint8_t> bytes;
    assert(encodeWildlifePopulation(population,bytes));
    WildlifePopulation restored;
    assert(decodeWildlifePopulation(bytes,restored));
    assert(sameGridPos(restored.animals.front().position,strandedPosition));
    population=std::move(restored);

    const auto sight=observeResidentPredatorThreat(world,residentPosition);
    assert(sight.detected &&sight.animalId==tiger.id);
    rememberResidentPredatorSighting(resident,world.minute,sight);
    assert(!observeResidentPredatorContact(world,resident.id,residentPosition).found);
    assert(!applyResidentPredatorContactInjury(world,resident,residentPosition));
    assert(resident.health.accidentEpisodes==0);
    assert(attackMemoryCount(resident,tiger.id)==0);

    population.animals.front().position=residentPosition;
    assert(!observeResidentPredatorContact(world,resident.id,strandedPosition).found);
    population.animals.front().position=dryPosition;
    assert(observeResidentPredatorContact(world,resident.id,residentPosition).found);
    assert(applyResidentPredatorContactInjury(world,resident,residentPosition));
    assert(resident.health.accidentEpisodes==1);
    assert(attackMemoryCount(resident,tiger.id)==1);

    population.animals.clear();
    GridPos escape{};
    assert(recentResidentPredatorSighting(resident,world.minute,tiger.id));
    assert(!observeResidentPredatorThreat(world,residentPosition).detected);
    assert(!chooseResidentPredatorEscapeStep(world,residentPosition,escape));

    // P12 cumulative accident counter: a valid saved HealthState at INT_MAX
    // must saturate on a real new strike instead of wrapping negative, which
    // invalidates later saves through validHealthState.
    WildlifeAnimal nextTiger;
    for(int attempt=0;attempt<128;++attempt){
        auto candidate=wildlifeCreateAnimal(population,WildlifeSpecies::Tiger,true);
        if(candidate.alive &&wildlifeRoll(population,candidate.id,540/60,
             ResidentPredatorAttackDomain^resident.id)<0.70){
            nextTiger=candidate;
            break;
        }
    }
    assert(nextTiger.id!=0);
    nextTiger.hunger01=1.0;
    nextTiger.position=dryPosition;
    population.animals.push_back(nextTiger);
    world.minute=540;
    resident.health.accidentEpisodes=INT_MAX;
    assert(applyResidentPredatorContactInjury(world,resident,residentPosition));
    assert(resident.health.accidentEpisodes==INT_MAX);
    assert(validHealthState(resident.health));
}

int main()
{
    testLegacyWetPredatorCannotStrikeFromStream();
    Simulation sim(77,0,4),replay(77,0,4);
    sim.setupNewGame();
    replay.setupNewGame();
    const CharacterId actor=sim.world().characters.front().id;
    GridPos first{},second{};
    assert(sim.runtimePosition(actor,first));
    assert(replay.runtimePosition(actor,second));
    assert(sameGridPos(first,second));
    const auto tigerId=injectHungryContactTiger(sim);
    assert(injectHungryContactTiger(replay)==tigerId);
    const auto contact=observeResidentPredatorContact(
        sim.world(),actor,first);
    assert(contact.found &&contact.animalId==tigerId);
    assert(contact.distance==1);
    assert(contact.hunger01==1.0 &&contact.roll<0.70);

    // Real Core minute transition: injury, witnessed memory and locomotion
    // are all sourced from the same actual animal and resident coordinates.
    const double before=sim.world().characters.front().health.injurySeverity;
    const int episodes=sim.world().characters.front().health.accidentEpisodes;
    sim.step();
    replay.step();
    const Character& injured=sim.world().characters.front();
    const Character& same=replay.world().characters.front();
    assert(injured.health.injurySeverity>before);
    assert(injured.health.injurySeverity==same.health.injurySeverity);
    assert(injured.health.accidentEpisodes==episodes+1);
    assert(injured.health.accidentEpisodes==same.health.accidentEpisodes);
    assert(injured.health.lastAccidentMinute==480);
    assert(injured.emotion.fear>0.0);
    assert(attackMemoryCount(injured,tigerId)==1);
    assert(attackMemoryCount(same,tigerId)==1);

    // The Core injury persists and impairs locomotion rather than merely
    // swapping a display animation without physical effect.
    assert(healthFunctionalCapacity01(injured.health)
        <healthFunctionalCapacity01(HealthState{}));
    const double after=injured.health.injurySeverity;
    sim.step();
    assert(sim.world().characters.front().health.injurySeverity==after);
    assert(attackMemoryCount(sim.world().characters.front(),tigerId)==1);

    // Observing a predator is not an injury. No strike without close, alive,
    // sufficiently hungry animals AND the physical hourly event boundary.
    Simulation witness(77,0,4);
    witness.setupNewGame();
    const auto contactId=injectHungryContactTiger(witness);
    auto& candidate=witness.world().wildlifePopulations;
    WildlifeAnimal* animal=nullptr;
    for(auto& pop:candidate)
        for(auto& a:pop.animals)
            if(a.id==contactId) animal=&a;
    assert(animal!=nullptr);
    const GridPos actorPos=first;
    auto& resident=witness.world().characters.front();
    animal->hunger01=0.20;
    assert(!applyResidentPredatorContactInjury(
        witness.world(),resident,actorPos));
    animal->hunger01=1.0;
    animal->position.x+=20;
    assert(!applyResidentPredatorContactInjury(
        witness.world(),resident,actorPos));
    animal->position=first;
    animal->alive=false;
    assert(!applyResidentPredatorContactInjury(
        witness.world(),resident,actorPos));
    animal->alive=true;
    witness.world().minute=481;
    assert(!applyResidentPredatorContactInjury(
        witness.world(),resident,actorPos));
    assert(resident.health.accidentEpisodes==0);
    assert(attackMemoryCount(resident,contactId)==0);

    // Keep the artificial one-cell predator fixture OUT of the production
    // snapshot validator: its manually injected wildlife world is not a
    // normally generated world. Check persistence in an intact NEW GAME,
    // using the exact HealthState/MemoryState that real Core contact produced.
    // This tests serialization of actual outcome data without weakening any
    // wildlife population or Core snapshot validity contract.
    Simulation persistence(77,0,4);
    persistence.setupNewGame();
    auto& persistedResident=persistence.world().characters.front();
    assert(persistedResident.id==actor);
    persistedResident.health=injured.health;
    persistedResident.memory=injured.memory;
    persistedResident.emotion=injured.emotion;
    std::vector<std::uint8_t> bytes;
    std::string error;
    assert(encodeSimulationSnapshot(
        persistence.captureSnapshot(),bytes,&error));
    SimulationStateSnapshot state;
    assert(decodeSimulationSnapshot(bytes,state,&error));
    Simulation restored(77,0,4);
    assert(restored.restoreSnapshot(state,&error));
    assert(restored.world().characters.front().health.injurySeverity==after);
    assert(restored.world().characters.front().health.accidentEpisodes
        ==episodes+1);
    assert(attackMemoryCount(restored.world().characters.front(),tigerId)==1);

    return 0;
}
