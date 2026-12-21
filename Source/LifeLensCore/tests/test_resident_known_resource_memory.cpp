#include <cassert>
#include <cmath>
#include <iostream>
#include <limits>
#include <string>

#include "lifelens/ResidentKnownResourceMemory.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

static ResourceNode node(ResourceNodeId id,GridPos position,int quantity=9)
{
    ResourceNode result;
    result.id=id;
    result.pos=position;
    result.material=MaterialKind::Wood;
    result.quantity=result.maxQuantity=quantity;
    return result;
}

int main()
{
    // Controlled sensor/codec fixtures, not natural recovery acceptance.
    World world;
    world.minute=100;
    Character resident;
    resident.id=1;
    world.characters.push_back(resident);
    resident.id=2;
    world.characters.push_back(resident);
    auto& actor=world.characters.front();
    const GridPos actual{-22,31};
    world.resourceNodes={node(100,actual),node(101,{-22,37}),node(102,{-22,38})};
    const auto unchangedStock=world.resourceNodes.front().quantity;
    assert(rememberResidentKnownLocalResources(world,actor,actual)==2);
    assert(world.resourceNodes.front().quantity==unchangedStock);
    auto known=residentKnownResources(actor,world.minute);
    assert(known.size()==2 &&known[0].nodeId==100 &&known[1].nodeId==101);
    assert(known[0].observedQuantity==9 &&known[0].position.x==-22
        &&known[0].position.y==31 &&known[0].minute==100);
    assert(known[0].confidence>0.0 &&known[0].confidence<0.60);
    assert(residentKnownResources(world.characters[1],world.minute).empty());
    const MemoryRecord original=actor.memory.entries.front();
    assert(original.source==MemorySource::Inferred &&!original.witnessed);

    // Recalling an out-of-sight site never refreshes its state from World.
    world.resourceNodes.front().quantity=0;
    ++world.minute;
    assert(rememberResidentKnownLocalResources(world,actor,{900,900})==0);
    known=residentKnownResources(actor,world.minute);
    assert(known.front().observedQuantity==9 &&known.front().minute==100);
    // A different resident's own record is independent. A nearer observer
    // can retire the spent tactical estimate, not other memories or minds.
    auto& other=world.characters[1];
    auto otherObservation=original;
    otherObservation.who=otherObservation.sourceCharacter=other.id;
    other.memory.add(otherObservation);
    actor.memory.add(original); // old duplicate must not resurface after recall
    MemoryRecord firsthand;
    firsthand.what="trusted previous completed gathering";
    firsthand.source=MemorySource::DirectWitness;
    firsthand.witnessed=true;
    firsthand.sourceCharacter=actor.id;
    firsthand.tags={"action_experience","Civilization:Gather:Wood","success"};
    actor.memory.add(firsthand);
    assert(rememberResidentKnownLocalResources(world,actor,actual)==0);
    known=residentKnownResources(actor,world.minute);
    assert(known.size()==1 &&known.front().nodeId==101);
    assert(residentKnownResources(other,world.minute).front().observedQuantity==9);
    assert(std::any_of(actor.memory.entries.begin(),actor.memory.entries.end(),
        [&](const auto& m){return m.what==firsthand.what &&m.witnessed;}));
    // Real stock recovery remains an ordinary positive observation.
    world.resourceNodes.front().quantity=4;
    ++world.minute;
    assert(rememberResidentKnownLocalResources(world,actor,actual)==1);
    known=residentKnownResources(actor,world.minute);
    assert(known.front().nodeId==100 &&known.front().observedQuantity==4
        &&known.front().minute==102);

    ResidentKnownResource parsed;
    assert(readResidentKnownResource(original,actor.id,100,parsed));
    assert(readResidentKnownResource(original,actor.id,1540,parsed));
    assert(!readResidentKnownResource(original,actor.id,1541,parsed));
    assert(!readResidentKnownResource(original,actor.id,99,parsed));
    assert(!readResidentKnownResource(original,2,100,parsed));
    for(int invalid=0;invalid<15;++invalid){
        auto corrupt=original;
        switch(invalid){
            case 0: corrupt.who=2; break;
            case 1: corrupt.sourceCharacter=2; break;
            case 2: corrupt.source=MemorySource::ToldByOther; break;
            case 3: corrupt.witnessed=true; break;
            case 4: corrupt.confidence=std::numeric_limits<double>::quiet_NaN(); break;
            case 5: corrupt.decayPerDay=std::numeric_limits<double>::infinity(); break;
            case 6: corrupt.tags[1]="node:18446744073709551616"; break;
            case 7: corrupt.tags[2]="material:99"; break;
            case 8: corrupt.tags[3]="quantity:0"; break;
            case 9: corrupt.where="grid:2147483648,0"; break;
            case 10: corrupt.where="grid:0,0,0"; break;
            case 11: corrupt.tags.push_back("model-proposal"); break;
            case 12: corrupt.what="model thinks a resource exists"; break;
            case 13: corrupt.tags[1]="node:00100"; break;
            case 14: corrupt.confidence=-0.01; break;
        }
        assert(!readResidentKnownResource(corrupt,actor.id,100,parsed));
    }

    const MemoryRecord& important=firsthand;
    // Observe genuinely local distinct sites in successive fixture positions;
    // bounded retention does not delete independent outcome records.
    for(int i=0;i<20;++i){
        ++world.minute;
        const GridPos position{i*20,0};
        world.resourceNodes={node(200+i,position)};
        assert(rememberResidentKnownLocalResources(world,actor,position)==1);
    }
    known=residentKnownResources(actor,world.minute);
    assert(known.size()==ResidentKnownResourceMemoryLimit);
    assert(known.front().nodeId==219 &&known.back().nodeId==208);
    assert(actor.memory.entries.size()==ResidentKnownResourceMemoryLimit+1);
    assert(std::any_of(actor.memory.entries.begin(),actor.memory.entries.end(),
        [&](const MemoryRecord& memory){return memory.what==important.what;}));
    // Four nearest facts remain the observation cap, regardless of density.
    world.resourceNodes.clear();
    for(int i=0;i<9;++i) world.resourceNodes.push_back(node(300+i,{0,0}));
    ++world.minute;
    assert(rememberResidentKnownLocalResources(world,actor,{0,0})==4);
    known=residentKnownResources(actor,world.minute);
    for(const auto& memory:known) assert(memory.nodeId<304);

    // Four ordinary positive facts win over a depleted-cache recheck. Empty
    // never appears as available in the standard sensor, and when one slot
    // later frees, only the exact living world's depleted node is rechecked.
    World busy;
    busy.minute=200;
    busy.characters.push_back(resident);
    auto& scanning=busy.characters.front();
    busy.resourceNodes={node(600,actual)};
    assert(rememberResidentKnownLocalResources(busy,scanning,actual)==1);
    busy.resourceNodes.front().quantity=0;
    busy.resourceNodes.front().pos={actual.x+1,actual.y};
    ++busy.minute;
    assert(rememberResidentKnownLocalResources(busy,scanning,actual)==0);
    assert(residentKnownResources(scanning,busy.minute).front().nodeId==600);
    busy.resourceNodes.front().pos=actual;
    for(int i=0;i<4;++i) busy.resourceNodes.push_back(node(601+i,actual));
    ++busy.minute;
    assert(observeLocalResourceProximity(busy,scanning.id,actual,6,4)
        .nearbyResources.size()==4);
    assert(rememberResidentKnownLocalResources(busy,scanning,actual)==4);
    assert(residentKnownResources(scanning,busy.minute).size()==5);
    busy.resourceNodes.pop_back();
    ++busy.minute;
    assert(rememberResidentKnownLocalResources(busy,scanning,actual)==0);
    const auto rechecked=residentKnownResources(scanning,busy.minute);
    assert(rechecked.size()==4 &&std::none_of(rechecked.begin(),rechecked.end(),
        [](const auto& memory){return memory.nodeId==600;}));

    // Generated v4 source authority also applies when the supported v1
    // civilization extension did not carry the live position. Sparse fixture
    // limits observations without changing a generated patch's identity.
    World legacy(4242001,0,4);
    legacy.minute=240;
    legacy.resourceNodes.clear(); // replace constructor compatibility stock, as setupNewGame does
    const auto start=legacy.establishInitialStartRegion();
    legacy.materializeNaturalChunk(start.region.coord);
    const auto generatedFood=std::find_if(
        legacy.resourceNodes.begin(),legacy.resourceNodes.end(),
        [](const ResourceNode& candidate){
            return candidate.material==MaterialKind::PlantFood
                &&candidate.renewable &&candidate.quantity>0;
        });
    assert(generatedFood!=legacy.resourceNodes.end());
    const ResourceNode authority=*generatedFood;
    const auto patchPosition=authority.pos;
    assert(perceptionGridDistance(patchPosition,{0,0})>8);
    legacy.characters={Character{}};
    auto& legacyActor=legacy.characters.front();
    legacyActor.id=1;
    const auto quantity=authority.quantity;
    legacy.resourceNodes={authority,node(4242,{0,0})};
    const auto observedAt=[&](GridPos position,ResourceNodeId id){
        const auto view=observeLocalResourceProximity(legacy,legacyActor.id,position);
        return std::any_of(view.nearbyResources.begin(),view.nearbyResources.end(),
            [&](const auto& fact){return fact.nodeId==id;});
    };
    assert(observedAt(patchPosition,authority.id));
    legacy.resourceNodes.front().pos={}; // omitted by v1 reader, not a movement
    assert(observedAt(patchPosition,authority.id));
    assert(!observedAt({patchPosition.x+9,patchPosition.y},authority.id));
    assert(!observedAt({0,0},authority.id));
    assert(observedAt({0,0},4242)); // unrelated real origin remains visible
    // Radius and true occlusion are measured at the recovered patch, not
    // at the origin. Use an existing opaque operational shelter in the ray.
    bool testedOcclusion=false;
    for(const GridPos direction:{GridPos{1,0},GridPos{-1,0},GridPos{0,1},GridPos{0,-1}}){
        GridPos near{patchPosition.x+2*direction.x,patchPosition.y+2*direction.y};
        if(!observedAt(near,authority.id)) continue;
        ConstructedFacility wall;
        wall.id=201; wall.kind=FacilityKind::Shelter;
        wall.state=FacilityState::Operational; wall.active=true;
        wall.pos={patchPosition.x+direction.x,patchPosition.y+direction.y};
        legacy.facilities.push_back(wall);
        assert(!residentHasLineOfSight(legacy,near,patchPosition));
        assert(!observedAt(near,authority.id));
        assert(observedAt(patchPosition,authority.id));
        legacy.facilities.clear();
        testedOcclusion=true;
        break;
    }
    assert(testedOcclusion);
    assert(rememberResidentKnownLocalResources(legacy,legacyActor,patchPosition)==1);
    auto recovered=residentKnownResources(legacyActor,legacy.minute);
    assert(recovered.size()==1 &&recovered.front().nodeId==authority.id
        &&recovered.front().position.x==patchPosition.x
        &&recovered.front().position.y==patchPosition.y
        &&recovered.front().observedQuantity==quantity);
    assert(legacy.resourceNodes.front().quantity==quantity
        &&legacy.resourceNodes.front().pos.x==0 &&legacy.resourceNodes.front().pos.y==0);
    legacy.resourceNodes.front().quantity=0;
    ++legacy.minute;
    assert(rememberResidentKnownLocalResources(legacy,legacyActor,patchPosition)==0);
    assert(residentKnownResources(legacyActor,legacy.minute).empty());
    legacy.resourceNodes.front().regenerateDay();
    assert(legacy.resourceNodes.front().quantity>0);
    ++legacy.minute;
    assert(rememberResidentKnownLocalResources(legacy,legacyActor,patchPosition)==1);
    assert(residentKnownResources(legacyActor,legacy.minute).front().observedQuantity
        ==legacy.resourceNodes.front().quantity);

    // Neither a wrong ID nor copied/mismatched metadata grants another
    // node the generated patch's remote position. Non-sentinel positions
    // use the same observation path as before even in a generated chunk.
    legacy.resourceNodes.front().id=4243;
    assert(!observedAt(patchPosition,4243));
    assert(observedAt({0,0},4243));
    legacy.resourceNodes.front().id=authority.id;
    legacy.resourceNodes.front().material=MaterialKind::Fiber;
    assert(!observedAt(patchPosition,authority.id));
    assert(observedAt({0,0},authority.id));
    legacy.resourceNodes.front()=authority;
    GridPos nonSentinel{0,1};
    legacy.resourceNodes.front().pos=nonSentinel;
    assert(observedAt(nonSentinel,authority.id));
    assert(!observedAt(patchPosition,authority.id));

    // This schema uses the existing validated MemoryRecord codec; no binary
    // format, legacy record interpretation or persistent Core field changes.
    Simulation simulation(42);
    simulation.setupNewGame();
    auto& savedActor=simulation.world().characters.front();
    auto savedMemory=original;
    savedMemory.who=savedMemory.sourceCharacter=savedActor.id;
    savedMemory.minute=simulation.world().minute;
    savedActor.memory.add(savedMemory);
    std::vector<std::uint8_t> bytes;
    std::string error;
    assert(encodeSimulationSnapshot(simulation.captureSnapshot(),bytes,&error));
    SimulationStateSnapshot decoded;
    assert(decodeSimulationSnapshot(bytes,decoded,&error));
    std::vector<std::uint8_t> reencoded;
    assert(encodeSimulationSnapshot(decoded,reencoded,&error));
    assert(reencoded==bytes);
    const auto restored=residentKnownResources(decoded.world.characters.front(),decoded.world.minute);
    assert(restored.size()==1 &&restored.front().nodeId==100
        &&restored.front().observedQuantity==9 &&restored.front().position.x==-22);
    std::cout<<"KNOWN_RESOURCE_MEMORY provenance=own bounded=12 sensor=6/4"
        <<" remote_stock=not_refreshed visible_depleted=retired horizon=1440 codec=equal\n";
}
