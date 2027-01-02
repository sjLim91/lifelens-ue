#include <algorithm>
#include <cassert>
#include <iostream>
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

static void verifyActualSleepPredatorWitness()
{
    auto rules=DefaultSimulationRuleset;
    rules.needs.hungerPerMinute=rules.needs.thirstPerMinute=rules.needs.sleepPerMinute=0;
    rules.needs.bladderPerMinute=rules.needs.hygienePerMinute=0;
    Simulation setup{2,0,CurrentWorldGenerationVersion,rules};
    setup.setupNewGame();
    auto& w=setup.world();
    for(std::size_t i=1;i<w.characters.size();++i)w.characters[i].alive=false;
    w.facilities.clear();w.objects.clear();
    for(auto& p:w.wildlifePopulations)p.animals.clear();
    w.characters.front().needs={.01,.01,1.0,.01,.01};
    GridPos grid{};assert(setup.runtimePosition(1,grid));
    ConstructedFacility bed;
    bed.id=498821;bed.kind=FacilityKind::SleepingPlace;bed.pos=grid;bed.active=true;
    bed.state=FacilityState::Operational;bed.durability=1.0;bed.initiatedBy=1;bed.lastWorkedBy=1;
    bed.startedMinute=0;bed.completedMinute=0;
    const auto spec=facilityConstructionSpec(bed.kind);
    bed.requiredWork=spec.requiredWork;bed.constructionWork=bed.requiredWork;bed.requirements=spec.requirements;
    for(auto& req:bed.requirements)req.delivered=req.required;
    w.facilities.push_back(bed);
    setup.step();
    assert(setup.observeResidentPresentation(1).physicalGoal==Goal::Sleep
        &&setup.observeResidentPresentation(1).phase==PresentationActionPhase::Interacting);
    const auto checkpoint=setup.captureSnapshot();
    const auto memoryCount=[](const Character& c){
        int n=0;
        for(const auto& m:c.memory.entries){
            if(m.tags.size()==2&&m.tags[0]=="predator_encounter"){
                assert(m.source==MemorySource::DirectWitness && m.witnessed && m.sourceCharacter==c.id);
                ++n;
            }
        }
        return n;
    };
    const auto save=[](const Simulation& s){
        std::vector<std::uint8_t> bytes;std::string err;
        assert(encodeSimulationSnapshot(s.captureSnapshot(),bytes,&err));
        return bytes;
    };
    bool pass=true;
    for(const int arm:{0,1,2,3,4}){
        Simulation sim{2,0,CurrentWorldGenerationVersion,rules};
        auto state=checkpoint;
        if(arm==3){
            // An already awake resident with the same blocked escape may see.
            state.world.characters.front().needs.sleep=.02;
            auto& r=state.runtime.at(1);
            r.plan={{ActionType::Idle,0,40}};r.actionIndex=0;r.goal=Goal::Idle;
        }else if(arm==4){
            // An unrelated real urgent wake must also preserve the sighting.
            state.world.characters.front().needs.sleep=.6;
            state.world.characters.front().needs.thirst=1.0;
        }
        assert(sim.restoreSnapshot(state));
        auto& world=sim.world();
        world.wildlifeEnabled=true;
        for(auto& p:world.wildlifePopulations)p.animals.clear();
        const auto add=[&](GridPos pos){
            const auto coord=chunkCoordForGrid(pos);
            auto pop=std::find_if(world.wildlifePopulations.begin(),world.wildlifePopulations.end(),
                [coord](const WildlifePopulation& p){return p.habitat.coord==coord;});
            if(pop==world.wildlifePopulations.end()){
                assert(world.findGeneratedNaturalChunk(coord)!=nullptr);
                auto habitat=deriveWildlifeHabitat(world.genesisIdentity(),coord);
                habitat.available=true;
                const auto where=std::lower_bound(world.wildlifePopulations.begin(),
                    world.wildlifePopulations.end(),coord,
                    [](const WildlifePopulation& p,ChunkCoord c){return p.habitat.coord<c;});
                pop=world.wildlifePopulations.insert(where,
                    startWildlifePopulation(world.genesisIdentity(),habitat,world.minute/1440));
                pop->animals.clear();
            }
            pop->habitat.carryingCapacity[wildlifeSpeciesIndex(WildlifeSpecies::Tiger)]=4;
            auto tiger=wildlifeCreateAnimal(*pop,WildlifeSpecies::Tiger,true);
            tiger.position=pos;tiger.hunger01=0.2;assert(tiger.alive);
            pop->animals.push_back(tiger);
        };
        if(arm==1 ||arm==3 ||arm==4){
            // Block every strictly improving cardinal clearance with an
            // actual nearby live predator. No forced damage/hunger roll.
            for(const GridPos d:{GridPos{1,0},GridPos{-1,0},GridPos{0,1},GridPos{0,-1}}){
                const GridPos pos{grid.x+d.x,grid.y+d.y};
                if(coreGroundTraversable(world,pos))add(pos);
            }
        }else if(arm==2){add(grid);}
        const auto threat=observeResidentPredatorThreat(world,grid);
        GridPos escape{};
        const bool escapePossible=chooseResidentPredatorEscapeStep(world,grid,escape);
        assert(threat.detected==(arm!=0));
        assert(escapePossible==(arm==2));
        assert(!observeResidentPredatorContact(world,1,grid).found);
        const auto input=save(sim);
        SimulationStateSnapshot decoded;assert(decodeSimulationSnapshot(input,decoded));
        Simulation restored{2,0,CurrentWorldGenerationVersion,rules};assert(restored.restoreSnapshot(decoded));
        assert(save(restored)==input);
        const double before=world.characters.front().needs.sleep;
        const double injury=world.characters.front().health.injurySeverity;
        const int mem=memoryCount(world.characters.front());
        sim.step();restored.step();
        assert(save(sim)==save(restored));
        const auto& resident=sim.world().characters.front();
        const auto action=sim.observeResidentPresentation(1);
        const bool sleeping=action.physicalGoal==Goal::Sleep&&action.phase==PresentationActionPhase::Interacting;
        GridPos now{};assert(sim.runtimePosition(1,now));
        const int sightings=memoryCount(resident)-mem;
        std::cout<<"predator-sleep arm="<<arm<<" t="<<sim.world().minute
            <<" sleep="<<sleeping<<" recovery="<<(before-resident.needs.sleep)
            <<" sightings="<<sightings<<" pos=("<<now.x<<","<<now.y<<")"<<std::endl;
        assert(resident.health.injurySeverity==injury);
        if(arm==4){
            const auto& logs=sim.logs();
            const auto sight=std::find_if(logs.begin(),logs.end(),[](const auto& s){
                return s.find("직접 목격하고 대피")!=std::string::npos;
            });
            const auto wake=std::find_if(logs.begin(),logs.end(),[](const auto& s){
                return s.find("preempted current activity for critical survival need")!=std::string::npos;
            });
            assert(sight!=logs.end()&&wake!=logs.end()&&sight<wake);
        }
        if(arm==2 ||arm==3 ||arm==4){assert(!sleeping&&sightings==1);}else{
            assert(sleeping&&resident.needs.sleep<before&&sameGridPos(now,grid));
            pass &= sightings==0;
        }
    }
    assert(pass && "continued actual sleep must not produce a firsthand predator sighting");
}

int main()
{
    verifyActualSleepPredatorWitness();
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
