#include <algorithm>
#include <cassert>
#include <climits>
#include <string>
#include <vector>

#include "lifelens/ResidentPredatorResponse.h"
#include "lifelens/ResidentMind.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

static std::uint64_t injectPredator(
    Simulation& simulation,WildlifeSpecies species,GridPos position)
{
    for(auto& population:simulation.world().wildlifePopulations)
        population.animals.clear();
    const ChunkCoord chunk=chunkCoordForGrid(position);
    auto it=std::find_if(
        simulation.world().wildlifePopulations.begin(),
        simulation.world().wildlifePopulations.end(),
        [chunk](const WildlifePopulation& pop){
            return pop.habitat.coord==chunk;
        });
    assert(it!=simulation.world().wildlifePopulations.end());
    it->habitat.carryingCapacity[wildlifeSpeciesIndex(species)]=2;
    auto predator=wildlifeCreateAnimal(*it,species,true);
    predator.position=position;
    const auto animalId=predator.id;
    it->animals.push_back(predator);
    return animalId;
}

static const Character& residentById(const Simulation& simulation,CharacterId id)
{
    const auto& residents=simulation.world().characters;
    auto it=std::find_if(residents.begin(),residents.end(),
        [id](const Character& c){return c.id==id;});
    assert(it!=residents.end());
    return *it;
}

static void testWitnessedWolfDrinkDetour()
{
    constexpr GridPos start{-371,1122}, wolfPosition{-367,1120};
    constexpr GridPos bank{-368,1128}, ordinaryFirst{-370,1122};
    constexpr GridPos safeFirst{-371,1123};
    constexpr int startMinute=3990;
    Simulation setup(17,0,4);
    setup.setupNewGame();
    auto& world=setup.world();
    world.materializeNaturalChunk(chunkCoordForGrid(start));
    world.materializeNaturalChunk(chunkCoordForGrid(bank));
    const auto actor=world.characters.front().id;
    const auto wolfId=injectPredator(setup,WildlifeSpecies::Wolf,ordinaryFirst);
    auto before=setup.captureSnapshot();
    before.world.minute=startMinute-1;
    before.runtime.at(actor).pos=start;
    for(auto& resident:before.world.characters)
        resident.needs={.01,.01,.01,.01,.01};
    assert(setup.restoreSnapshot(before));
    // Let real native evasion create the resident's prior direct-witness
    // record, then reset only the controlled positions/need for this trial.
    setup.step();
    assert(setup.world().minute==startMinute);
    assert(recentResidentPredatorSighting(residentById(setup,actor),startMinute,wolfId));
    auto initial=setup.captureSnapshot();
    initial.runtime.at(actor)=SimulationRuntimeSnapshot{};
    initial.runtime.at(actor).pos=start;
    auto water=std::find_if(initial.world.resourceNodes.begin(),
        initial.world.resourceNodes.end(),[&](const auto& n){
            GridPos access{};
            return n.material==MaterialKind::Water && n.quantity>1
                &&resolveCivilizationResourceAccessGridPosition(initial.world,n.id,access)
                &&sameGridPos(access,bank);
        });
    assert(water!=initial.world.resourceNodes.end());
    const auto waterId=water->id;
    const int initialQuantity=water->quantity;
    for(auto& population:initial.world.wildlifePopulations)
        for(auto& animal:population.animals)
            if(animal.id==wolfId){
                assert(chunkCoordForGrid(wolfPosition)==population.habitat.coord);
                animal.position=wolfPosition;
            }
    for(auto& resident:initial.world.characters)
        resident.needs=resident.id==actor?Needs{.01,.99,.01,.01,.01}:Needs{.01,.01,.01,.01,.01};

    const auto stock=[waterId](const Simulation& sim){
        const auto& nodes=sim.world().resourceNodes;
        return std::find_if(nodes.begin(),nodes.end(),
            [waterId](const auto& node){return node.id==waterId;})->quantity;
    };
    const auto bytes=[](const Simulation& sim){
        std::vector<std::uint8_t> data;
        assert(encodeSimulationSnapshot(sim.captureSnapshot(),data));
        return data;
    };
    const auto position=[actor](const Simulation& sim){
        GridPos actual{};
        assert(sim.runtimePosition(actor,actual));
        return actual;
    };
    GridPos first{};
    assert(chooseTargetwardCoreGroundStep(initial.world,start,bank,0,first));
    assert(sameGridPos(first,ordinaryFirst));
    assert(!observeResidentPredatorThreat(initial.world,start).detected);
    assert(observeResidentPredatorThreat(initial.world,ordinaryFirst).animalId==wolfId);
    assert(!observeResidentPredatorThreat(initial.world,safeFirst).detected);
    const auto perceptions=perceiveResidentEnvironment(
        initial.world,actor,start,{{actor,start}});
    assert(std::any_of(perceptions.begin(),perceptions.end(),[&](const auto& percept){
        return percept.minute==startMinute && percept.channel==PerceptionChannel::Vision
            &&percept.subject==PerceptionSubject::Animal &&percept.subjectId==wolfId
            &&percept.hasPosition &&sameGridPos(percept.position,wolfPosition);
    }));

    // Same physical threat and Vision, but no prior direct encounter for
    // this actor: admission stays ordinary; actual danger still forces escape.
    auto unknown=initial;
    for(auto& resident:unknown.world.characters)if(resident.id==actor)resident.memory.entries.clear();
    Simulation danger(17,0,4);
    assert(danger.restoreSnapshot(unknown));
    danger.step();
    assert(sameGridPos(position(danger),ordinaryFirst));
    assert(stock(danger)==initialQuantity);
    danger.step();
    assert(!danger.observeSleepRuntimeDiagnostic(actor).hasAction);
    for(int i=0;i<8 &&observeResidentPredatorThreat(danger.world(),position(danger)).detected;++i)
        danger.step();
    assert(!observeResidentPredatorThreat(danger.world(),position(danger)).detected);
    assert(stock(danger)==initialQuantity);
    assert(recentResidentPredatorSighting(residentById(danger,actor),danger.world().minute,wolfId));

    // Prior encounter but not a current Vision sample on this 5-minute
    // planning slot: must not borrow coordinates from older reports.
    auto betweenVisionSamples=initial;
    betweenVisionSamples.world.minute+=5;
    Simulation noCurrentVision(17,0,4);
    assert(noCurrentVision.restoreSnapshot(betweenVisionSamples));
    for(int i=0;i<4 &&sameGridPos(position(noCurrentVision),start);++i)
        noCurrentVision.step();
    assert(sameGridPos(position(noCurrentVision),ordinaryFirst));
    assert(stock(noCurrentVision)==initialQuantity);

    // No predator: ordinary direct access remains a paid physical drink.
    auto noWolf=initial;
    for(auto& population:noWolf.world.wildlifePopulations)population.animals.clear();
    Simulation ordinary(17,0,4);
    assert(ordinary.restoreSnapshot(noWolf));
    ordinary.step();
    assert(sameGridPos(position(ordinary),ordinaryFirst));
    for(int i=0;i<40 &&stock(ordinary)==initialQuantity;++i)ordinary.step();
    assert(stock(ordinary)==initialQuantity-1);
    assert(sameGridPos(position(ordinary),bank));

    // Prior direct encounter plus actual same-minute Vision selects the safe
    // approach to the same bank. Reopening the live route must be exact.
    Simulation safer(17,0,4),replay(17,0,4);
    assert(safer.restoreSnapshot(initial));
    safer.step();
    assert(sameGridPos(position(safer),safeFirst));
    assert(stock(safer)==initialQuantity);
    const auto firstSafeStep=bytes(safer);
    SimulationStateSnapshot state;
    assert(decodeSimulationSnapshot(firstSafeStep,state));
    assert(replay.restoreSnapshot(state));
    for(int i=0;i<40 &&stock(safer)==initialQuantity;++i){
        safer.step();
        replay.step();
        assert(bytes(safer)==bytes(replay));
        assert(!observeResidentPredatorThreat(safer.world(),position(safer)).detected);
    }
    assert(stock(safer)==initialQuantity-1);
    assert(sameGridPos(position(safer),bank));
    assert(residentById(safer,actor).needs.thirst<.8);
}

int main()
{
    GridPos boundary{};
    assert(!checkedResidentEscapeNeighbor(
        {INT_MAX,0},{1,0},boundary));
    assert(!checkedResidentEscapeNeighbor(
        {INT_MIN,0},{-1,0},boundary));
    assert(!checkedResidentEscapeNeighbor(
        {0,INT_MAX},{0,1},boundary));
    assert(!checkedResidentEscapeNeighbor(
        {0,INT_MIN},{0,-1},boundary));
    assert(checkedResidentEscapeNeighbor(
        {INT_MAX-1,INT_MIN+1},{1,-1},boundary));
    assert(boundary.x==INT_MAX &&boundary.y==INT_MIN);
    // The observer needs an actual live predator in the same local region,
    // not a decorative tiger mesh or an inferred/witnessed rumour.
    Simulation sim(77,0,4),replay(77,0,4);
    sim.setupNewGame();
    replay.setupNewGame();
    const CharacterId actor=sim.world().characters.front().id;
    GridPos initial{},initialCopy{};
    assert(sim.runtimePosition(actor,initial));
    assert(replay.runtimePosition(actor,initialCopy));
    assert(sameGridPos(initial,initialCopy));

    // Construct a local predator at the same real Core grid position.
    const GridPos tigerPosition{initial.x+2,initial.y};
    const auto tigerId=injectPredator(sim,WildlifeSpecies::Tiger,tigerPosition);
    assert(tigerId==injectPredator(
        replay,WildlifeSpecies::Tiger,tigerPosition));
    const auto threat=observeResidentPredatorThreat(sim.world(),initial);
    assert(threat.detected);
    assert(threat.animalId==tigerId);
    assert(threat.species==WildlifeSpecies::Tiger);
    assert(threat.distance==2);

    GridPos firstEscape{};
    assert(chooseResidentPredatorEscapeStep(sim.world(),initial,firstEscape));
    assert(coreGroundTraversable(sim.world(),firstEscape));
    assert(manhattan(initial,firstEscape)==1);
    assert(residentPredatorDistance(firstEscape,tigerPosition)>2);

    // One minute is insufficient on some terrains, but Core navigation must
    // eventually move the actual resident away, subject to weather and health.
    std::int64_t maxDistance=2;
    for(int minute=0;minute<24;++minute){
        sim.step();
        replay.step();
        GridPos current{},other{};
        assert(sim.runtimePosition(actor,current));
        assert(replay.runtimePosition(actor,other));
        assert(sameGridPos(current,other));
        maxDistance=std::max(maxDistance,
            residentPredatorDistance(current,tigerPosition));
    }
    assert(maxDistance>2);
    assert(sim.world().minute==504);
    const Character& resident=residentById(sim,actor);
    const Character& other=residentById(replay,actor);
    assert(resident.emotion.fear>0.0);
    assert(resident.emotion.fear==other.emotion.fear);
    int firsthand=0;
    for(const MemoryRecord& memory:resident.memory.entries){
        if(memory.tags.size()!=2
           ||memory.tags[0]!="predator_encounter") continue;
        ++firsthand;
        assert(memory.tags[1]==std::to_string(tigerId));
        assert(memory.source==MemorySource::DirectWitness);
        assert(memory.witnessed);
        assert(memory.sourceCharacter==actor);
        assert(memory.minute>=480);
        assert(memory.what.find("호랑이")!=std::string::npos);
    }
    assert(firsthand==1);
    assert(other.memory.entries.size()==resident.memory.entries.size());
    assert(recentResidentPredatorSighting(resident,504,tigerId));
    assert(!recentResidentPredatorSighting(resident,541,tigerId));

    // The animal's real absence, death, or a wildlife-disabled legacy world
    // must not manufacture an encounter or move a resident.
    World wildlifeFree(77,0,4);
    wildlifeFree.wildlifeEnabled=true;
    assert(!observeResidentPredatorThreat(wildlifeFree,initial).detected);
    assert(!chooseResidentPredatorEscapeStep(
        wildlifeFree,initial,firstEscape));
    wildlifeFree.wildlifeEnabled=false;
    assert(!observeResidentPredatorThreat(wildlifeFree,initial).detected);

    // Direct evidence must survive the existing binary snapshot truth;
    // replaying the exact same saved state must reproduce locomotion.
    std::vector<std::uint8_t> binary,binaryCopy;
    std::string error;
    assert(encodeSimulationSnapshot(sim.captureSnapshot(),binary,&error));
    assert(encodeSimulationSnapshot(replay.captureSnapshot(),binaryCopy,&error));
    assert(binary==binaryCopy);
    SimulationStateSnapshot state;
    assert(decodeSimulationSnapshot(binary,state,&error));
    Simulation restored(77,0,4);
    assert(restored.restoreSnapshot(state,&error));
    assert(restored.world().characters.front().emotion.fear
        ==resident.emotion.fear);
    assert(restored.world().characters.front().memory.entries.size()
        ==resident.memory.entries.size());

    testWitnessedWolfDrinkDetour();
    return 0;
}
