#include <algorithm>
#include <cassert>
#include <cstdint>
#include <iostream>
#include <string>
#include <vector>

#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/SimulationCalendar.h"

using namespace lifelens;

namespace {

bool containsLog(const std::vector<std::string>& logs,const std::string& token)
{
    for(const auto& line:logs){
        if(line.find(token)!=std::string::npos) return true;
    }
    return false;
}

bool hasResource(const World& world,MaterialKind material)
{
    for(const auto& node:world.resourceNodes){
        if(node.material==material && node.quantity>0) return true;
    }
    return false;
}

int resourceUnits(const World& world,MaterialKind material)
{
    int total=0;
    for(const auto& node:world.resourceNodes){
        if(node.material==material) total+=std::max(0,node.quantity);
    }
    return total;
}

int countLogs(const std::vector<std::string>& logs,const std::string& token)
{
    int count=0;
    for(const auto& line:logs){
        if(line.find(token)!=std::string::npos) ++count;
    }
    return count;
}

const Character* findResident(const World& world,CharacterId id)
{
    for(const auto& resident:world.characters){
        if(resident.id==id) return &resident;
    }
    return nullptr;
}

bool isLiveResourceAccess(
    const World& world,
    MaterialKind material,
    GridPos position)
{
    for(const ResourceNode& node:world.resourceNodes){
        if(node.id==0 || node.material!=material || node.quantity<0) continue;
        GridPos access{};
        if(resolveCivilizationResourceAccessGridPosition(
                world,node.id,access)
           && access.x==position.x
           && access.y==position.y){
            return true;
        }
    }
    return false;
}


std::vector<std::uint8_t> captureBytes(const Simulation& sim)
{
    std::vector<std::uint8_t> bytes;
    std::string error;
    assert(encodeSimulationSnapshot(sim.captureSnapshot(),bytes,&error));
    return bytes;
}

void restoreBytes(Simulation& sim,const std::vector<std::uint8_t>& bytes)
{
    SimulationStateSnapshot state;
    std::string error;
    assert(decodeSimulationSnapshot(bytes,state,&error));
    assert(sim.restoreSnapshot(state,&error));
}

void checkWorldObjectWaterReservation(Goal goal)
{
    // New Game has no Sink. Exercise the supported Drink and Wash paths by
    // actually reserving, reaching and starting Use before the last Water
    // unit is removed from the test actor's portable stock.
    constexpr WorldSeed seed=874213954;
    constexpr CharacterId actorId=3, nextId=2;
    constexpr ObjectId sinkId=500;
    constexpr int duration=8;
    const auto collectWater=[](Character& c){
        c.civilization.inventory.add({
            ItemKind::SimpleContainer,MaterialKind::Clay,1,0.5,1.0});
        c.civilization.inventory.add({
            ItemKind::RawMaterial,MaterialKind::Water,1,0.5,1.0});
    };
    const auto need=goal==Goal::Drink ? &Needs::thirst : &Needs::hygiene;
    assert(goal==Goal::Drink || goal==Goal::Wash);
    const auto personalResult=[goal](const Character& c,int since,const char* result){
        return std::count_if(c.memory.entries.begin(),c.memory.entries.end(),
            [&](const auto& e){
                return e.minute>=since && e.witnessed && e.who==c.id
                    && e.sourceCharacter==c.id && e.source==MemorySource::DirectWitness
                    && e.tags==std::vector<std::string>{"action_experience",goalName(goal),result};
            });
    };
    Simulation original(seed);
    original.setupNewGame();
    auto setup=original.captureSnapshot();
    for(auto& c:setup.world.characters){
        c.needs={0.05,0.05,0.05,0.05,0.05};
        while(c.civilization.inventory.remove(
            ItemKind::RawMaterial,MaterialKind::Water,1)) {}
        if(c.id==actorId){
            c.needs.*need=0.94;
            collectWater(c);
        }
    }
    for(auto& node:setup.world.resourceNodes)
        if(node.material==MaterialKind::Water) node.quantity=0;
    const auto sinkPos=setup.runtime.at(actorId).pos;
    setup.world.objects.push_back(
        {sinkId,ObjectKind::Sink,sinkPos,std::nullopt,{0,-0.085,0,0,-0.055},duration});
    assert(original.restoreSnapshot(setup));

    const auto ready=[&](){
        const auto state=original.captureSnapshot();
        const auto& r=state.runtime.at(actorId);
        return state.world.objects.back().reservedBy==actorId
            && r.goal==goal && r.actionIndex<r.plan.size()
            && r.plan[r.actionIndex].type==ActionType::Use
            && r.plan[r.actionIndex].objectId==sinkId
            && r.plan[r.actionIndex].remainingTicks==duration;
    };
    for(int i=0;i<15&&!ready();++i) original.step();
    assert(ready());
    const auto useReady=captureBytes(original);
    const int attempt=original.world().minute;
    auto& initial=*findResident(original.world(),actorId);
    const double needBefore=initial.needs.*need;

    // A valid saved Use can outlive its target, reservation or position.
    // Never consume new water, refund an earlier payment, apply another
    // facility's effects, or release another resident's reservation.
    enum class InvalidUse { OtherOwner, NoOwner, WrongKind, Moved };
    for(bool alreadyPaid:{false,true}) for(auto invalid:{InvalidUse::OtherOwner,
            InvalidUse::NoOwner,InvalidUse::WrongKind,InvalidUse::Moved}){
        Simulation stale(seed), replay(seed);
        restoreBytes(stale,useReady);
        if(alreadyPaid) stale.step();
        auto input=stale.captureSnapshot();
        auto& object=input.world.objects.back();
        switch(invalid){
            case InvalidUse::OtherOwner: object.reservedBy=nextId; break;
            case InvalidUse::NoOwner: object.reservedBy.reset(); break;
            case InvalidUse::WrongKind:
                object.kind=ObjectKind::Fridge;
                object.effectPerTick={-0.075,0,0,0,0}; break;
            case InvalidUse::Moved: input.runtime.at(actorId).pos.x+=4; break;
        }
        assert(stale.restoreSnapshot(input));
        const auto bytes=captureBytes(stale);
        restoreBytes(stale,bytes); restoreBytes(replay,bytes);
        const auto before=findResident(stale.world(),actorId)->needs;
        const auto when=stale.world().minute;
        stale.step(); replay.step();
        assert(captureBytes(stale)==captureBytes(replay));
        const auto& failed=*findResident(stale.world(),actorId);
        assert(portableWaterCount(failed.civilization.inventory)==(alreadyPaid ? 0 : 1));
        assert(failed.needs.*need>=before.*need);
        assert(failed.needs.hunger>=before.hunger);
        assert(personalResult(failed,when,"failure")==1);
        assert(personalResult(failed,when,"success")==0);
        const auto owner=stale.world().objects.back().reservedBy;
        if(invalid==InvalidUse::OtherOwner) assert(owner==nextId);
        else assert(!owner);
    }

    // Positive paid control: first contact spends exactly one carried Water
    // and grants the existing restoration effect. The normal lock remains.
    assert(portableWaterCount(initial.civilization.inventory)==1);
    original.step();
    const auto& paid=*findResident(original.world(),actorId);
    assert((paid.needs.*need)<needBefore);
    assert(portableWaterCount(paid.civilization.inventory)==0);
    assert(original.world().objects.back().reservedBy==actorId);

    // A compatibility Sink carries both supported recovery coefficients.
    // Compare its paid action against the same physical object with only
    // the non-selected recovery removed. Neither Wash nor Drink performs
    // the other action. The primary rate, cost and duration remain intact.
    const auto other=goal==Goal::Drink ? &Needs::hygiene : &Needs::thirst;
    const auto otherEffect=goal==Goal::Drink ? &NeedsDelta::hygiene : &NeedsDelta::thirst;
    for(double sideEffect:{0.0,0.006}){
        Simulation reference(seed), actual(seed);
        restoreBytes(reference,useReady);
        restoreBytes(actual,useReady);
        auto& referenceObject=reference.world().objects.back();
        referenceObject.effectPerTick.*otherEffect=sideEffect;
        if(sideEffect>0.0) actual.world().objects.back().effectPerTick.*otherEffect=sideEffect;
        for(int tick=0;tick<duration;++tick){
            reference.step();
            actual.step();
            const auto& expected=*findResident(reference.world(),actorId);
            const auto& taken=*findResident(actual.world(),actorId);
            assert(expected.needs.*other==taken.needs.*other);
            assert(expected.needs.*need==taken.needs.*need);
            assert(portableWaterCount(taken.civilization.inventory)==0);
            assert(actual.world().objects.back().reservedBy==actorId);
            if(tick==2){
                const auto checkpoint=captureBytes(actual);
                restoreBytes(actual,checkpoint);
                assert(captureBytes(actual)==checkpoint);
            }
        }
    }

    for(bool otherOwns:{true,false}){
        Simulation dry(seed);
        restoreBytes(dry,useReady);
        auto& people=dry.world().characters;
        auto& current=*std::find_if(people.begin(),people.end(),
             [](const Character& c){return c.id==actorId;});
        assert(consumePortableWater(current.civilization.inventory,1));
        assert(portableWaterCount(current.civilization.inventory)==0);
        if(otherOwns) dry.world().objects.back().reservedBy=nextId;

        const auto noWater=captureBytes(dry);
        Simulation replay(seed);
        restoreBytes(replay,noWater);
        dry.step();
        replay.step();
        assert(captureBytes(dry)==captureBytes(replay));
        const auto& failed=*findResident(dry.world(),actorId);
        assert((failed.needs.*need)>=needBefore);
        assert(portableWaterCount(failed.civilization.inventory)==0);
        assert(personalResult(failed,attempt,"failure")==1);
        assert(personalResult(failed,attempt,"success")==0);
        const auto& sink=dry.world().objects.back();
        if(otherOwns){
            assert(sink.reservedBy==nextId);
            continue;
        }
        assert(!sink.reservedBy); // Use failure skips Release; do not strand the Sink.

        // A second real resident with an actual unit can acquire and use it.
        auto next=dry.captureSnapshot();
        auto& peer=*std::find_if(next.world.characters.begin(),next.world.characters.end(),
            [](const Character& c){return c.id==nextId;});
        peer.needs={0.05,0.05,0.05,0.05,0.05};
        peer.needs.*need=0.94;
        collectWater(peer);
        next.runtime.at(nextId).pos=sinkPos;
        assert(dry.restoreSnapshot(next));
        restoreBytes(replay,captureBytes(dry));
        bool actualUse=false;
        for(int i=0;i<180&&!actualUse;++i){
            dry.step();
            replay.step();
            assert(captureBytes(dry)==captureBytes(replay));
            const auto state=dry.captureSnapshot();
            const auto& r=state.runtime.at(nextId);
            const auto& actor=*findResident(dry.world(),nextId);
            actualUse=state.world.objects.back().reservedBy==nextId
                && r.goal==goal && r.actionIndex<r.plan.size()
                && r.plan[r.actionIndex].type==ActionType::Use
                && r.plan[r.actionIndex].objectId==sinkId
                && portableWaterCount(actor.civilization.inventory)==0
                && (actor.needs.*need)<0.94;
        }
        assert(actualUse);
        const int paidMinute=dry.world().minute;
        for(int i=0;i<=duration;++i){
            dry.step();
            replay.step();
            assert(captureBytes(dry)==captureBytes(replay));
        }
        const auto& settled=*findResident(dry.world(),nextId);
        assert(portableWaterCount(settled.civilization.inventory)==0);
        assert(personalResult(settled,paidMinute,"success")==1);
        assert(!dry.world().objects.back().reservedBy);
    }
}

void checkReservedBedApproach()
{
    constexpr CharacterId actor=3, other=2;
    constexpr ObjectId bed=501;
    Simulation initial(874213954,0,CurrentWorldGenerationVersion);
    initial.setupNewGame();
    for(auto& c:initial.world().characters)
        c.needs={.31,.25,c.id==actor?.96:.15,.16,.18};
    GridPos origin{};assert(initial.runtimePosition(actor,origin));
    const GridPos target{origin.x+6,origin.y};
    std::vector<GridPos> route;
    assert(buildCoreGroundRoute(initial.world(),origin,target,0,route) && route.size()==6);
    initial.world().objects.push_back({bed,ObjectKind::Bed,target,std::nullopt,
        facilityUseEffectPerTick(Goal::Sleep),facilityUseDurationTicks(Goal::Sleep)});

    const auto isMoving=[&]{
        const auto state=initial.captureSnapshot();const auto& r=state.runtime.at(actor);
        return r.goal==Goal::Sleep && r.actionIndex<r.plan.size()
            && r.plan[r.actionIndex].type==ActionType::MoveTo && r.plan[r.actionIndex].objectId==bed
            && state.world.objects.back().reservedBy==actor;
    };
    for(int i=0;i<15 && !isMoving();++i)initial.step();
    assert(isMoving());
    const auto start=initial.captureSnapshot();
    for(int scenario=0;scenario<4;++scenario){
        auto input=start;auto& occupant=input.world.objects.back().reservedBy;
        // Self, different owner, vacant, different owner at arrival.
        if(scenario==1 || scenario==3)occupant=other;
        if(scenario==2)occupant.reset();
        if(scenario==3)input.runtime.at(actor).pos=target;
        Simulation run(1), mirror(2);
        assert(run.restoreSnapshot(input));restoreBytes(mirror,captureBytes(run));
        const auto before=run.captureSnapshot();const auto& previous=before.runtime.at(actor);
        const double pressure=findResident(run.world(),actor)->needs.sleep;
        run.step();mirror.step();assert(captureBytes(run)==captureBytes(mirror));
        const auto after=run.captureSnapshot();const auto& actual=after.runtime.at(actor);
        assert(after.world.objects.back().reservedBy==occupant);
        assert(findResident(run.world(),actor)->needs.sleep>=pressure);
        if(scenario==1){
            assert(sameGridPos(actual.pos,previous.pos));
            assert(actual.plan.empty() && !actual.navigationHasTarget);
        }else if(scenario==3){
            assert(sameGridPos(actual.pos,target) && actual.actionIndex<actual.plan.size()
                && actual.plan[actual.actionIndex].type==ActionType::Use);
        }else{
            assert(!sameGridPos(actual.pos,previous.pos) && actual.actionIndex<actual.plan.size()
                && actual.plan[actual.actionIndex].type==ActionType::MoveTo);
        }
    }
}

void checkWorldObjectRouteFailureReservation()
{
    // Unedited seed42 terrain: the compatibility Sink is on real dry land
    // across the barrier used in test_dependent_care_priority. A nearby
    // resident on the other shore can actually travel to it.
    constexpr WorldSeed seed=42;
    constexpr CharacterId actorId=3, peerId=2;
    constexpr ObjectId sinkId=501;
    constexpr int duration=4;
    constexpr GridPos origin{-2624,-3968}, target{-2640,-4016};
    Simulation trial(seed);
    trial.setupNewGame();
    auto setup=trial.captureSnapshot();
    assert(coreGroundTraversable(setup.world,origin));
    assert(coreGroundTraversable(setup.world,target));
    std::vector<GridPos> route;
    assert(!buildCoreGroundRoute(setup.world,origin,target,0,route));
    GridPos peerPos{};
    bool reachable=false;
    for(const auto offset:std::vector<GridPos>{{1,0},{-1,0},{0,1},{0,-1}}){
        peerPos={target.x+offset.x,target.y+offset.y};
        if(coreGroundTraversable(setup.world,peerPos)
           && buildCoreGroundRoute(setup.world,peerPos,target,0,route)){
            reachable=true;
            break;
        }
    }
    assert(reachable && route.size()==1);
    const auto addWater=[](Character& c){
        c.civilization.inventory.add({
            ItemKind::SimpleContainer,MaterialKind::Clay,1,0.5,1.0});
        c.civilization.inventory.add({
            ItemKind::RawMaterial,MaterialKind::Water,1,0.5,1.0});
    };
    for(auto& c:setup.world.characters){
        c.needs={0.05,0.05,0.05,0.05,0.05};
        if(c.id==actorId || c.id==peerId){
            c.civilization.inventory=Inventory{};
            addWater(c);
        }
        if(c.id==actorId) c.needs.thirst=0.94;
    }
    setup.runtime.at(actorId).pos=origin;
    setup.runtime.at(peerId).pos=peerPos;
    setup.world.objects.push_back(
        {sinkId,ObjectKind::Sink,target,std::nullopt,{0,-0.085,0,0,0},duration});
    assert(trial.restoreSnapshot(setup));
    bool reserved=false;
    for(int i=0;i<8 && !reserved;++i){
        trial.step();
        const auto current=trial.captureSnapshot();
        const auto& rt=current.runtime.at(actorId);
        reserved=current.world.objects.back().reservedBy==actorId
            && rt.goal==Goal::Drink && rt.actionIndex<rt.plan.size()
            && rt.plan[rt.actionIndex].type==ActionType::MoveTo
            && rt.plan[rt.actionIndex].objectId==sinkId;
    }
    assert(reserved);
    const auto moveReady=captureBytes(trial);
    for(bool otherOwns:{true,false}){
        Simulation run(seed), replay(seed);
        restoreBytes(run,moveReady);
        if(otherOwns) run.world().objects.back().reservedBy=peerId;
        restoreBytes(replay,captureBytes(run));
        run.enableSleepDiagnostics(true);
        const double thirst=findResident(run.world(),actorId)->needs.thirst;
        bool blocked=false;
        for(int i=0;i<150 && !blocked;++i){
            const int simulatedMinute=run.world().minute;
            run.step();
            replay.step();
            const auto evidence=run.observeSleepRuntimeDiagnostic(actorId);
            blocked=evidence.counters.lastFailureMinute==simulatedMinute
                && evidence.counters.lastFailedGoal==Goal::Drink
                && evidence.counters.lastFailureWasRoute;
        }
        assert(blocked);
        assert(captureBytes(run)==captureBytes(replay));
        const auto& failed=*findResident(run.world(),actorId);
        assert(failed.needs.thirst>=thirst);
        assert(portableWaterCount(failed.civilization.inventory)==1);
        const auto& sink=run.world().objects.back();
        if(otherOwns){
            assert(sink.reservedBy==peerId);
            continue;
        }
        assert(!sink.reservedBy); // Unreachable MoveTo, not an unpaid Use.

        auto next=run.captureSnapshot();
        auto& peer=*std::find_if(next.world.characters.begin(),next.world.characters.end(),
            [](const Character& c){return c.id==peerId;});
        peer.needs.thirst=0.94;
        assert(run.restoreSnapshot(next));
        restoreBytes(replay,captureBytes(run));
        bool used=false;
        for(int i=0;i<35 && !used;++i){
            run.step();
            replay.step();
            const auto& actor=*findResident(run.world(),peerId);
            GridPos current{};
            assert(run.runtimePosition(peerId,current));
            used=run.world().objects.back().reservedBy==peerId
                && sameGridPos(current,target)
                && portableWaterCount(actor.civilization.inventory)==0
                && actor.needs.thirst<0.94;
        }
        assert(used);
        for(int i=0;i<=duration;++i){
            run.step();
            replay.step();
        }
        assert(!run.world().objects.back().reservedBy);
        assert(captureBytes(run)==captureBytes(replay));
    }
}

void checkWorldObjectEatReservation()
{
    // The production new world has no Fridge; this is the supported smart
    // object compatibility route, not a naturally spawned facility.
    constexpr WorldSeed seed=874213954;
    constexpr CharacterId eaterId=3;
    constexpr CharacterId otherId=2;
    constexpr ObjectId mealId=500;
    const auto food=[](const Character& actor){
        return actor.civilization.inventory.count(
            ItemKind::RawMaterial,MaterialKind::PlantFood);
    };
    const auto countReceipt=[](const Character& actor,int since,const char* outcome){
        int found=0;
        for(const auto& event:actor.memory.entries){
            if(event.minute>=since && event.witnessed && event.who==actor.id
                && event.sourceCharacter==actor.id && event.source==MemorySource::DirectWitness
                && event.tags==std::vector<std::string>{"action_experience","Eat",outcome})
                ++found;
        }
        return found;
    };
    Simulation original(seed,0,CurrentWorldGenerationVersion);
    original.setupNewGame();
    for(auto& c:original.world().characters){
        c.needs={0.05,0.05,0.05,0.05,0.05};
        if(c.id==eaterId){
            c.needs.hunger=0.94;
            c.civilization.inventory.add(
                {ItemKind::RawMaterial,MaterialKind::PlantFood,1,0.5,1.0});
        }
    }
    GridPos pos{};
    assert(original.runtimePosition(eaterId,pos));
    original.world().objects.push_back(
        {mealId,ObjectKind::Fridge,pos,std::nullopt,{-0.075,0,0,0,0},9});

    // Exercise actual Reserve/Move first, rather than synthesizing an active
    // Use plan. Branch once the first Use is ready to charge its food.
    const auto useIsReady=[&](){
        const auto state=original.captureSnapshot();
        const auto& r=state.runtime.at(eaterId);
        return original.world().objects.front().reservedBy==eaterId
            && r.goal==Goal::Eat && r.actionIndex<r.plan.size()
            && r.plan[r.actionIndex].type==ActionType::Use
            && r.plan[r.actionIndex].objectId==mealId
            && r.plan[r.actionIndex].remainingTicks==9;
    };
    for(int i=0;i<15&&!useIsReady();++i) original.step();
    assert(useIsReady());
    const auto paidStart=captureBytes(original);
    const int attempt=original.world().minute;
    const Character* resident=findResident(original.world(),eaterId);
    assert(resident && food(*resident)>0);
    const int foodBefore=food(*resident);
    const double hungerBefore=resident->needs.hunger;

    // A saved meal stays payable only at the eater's own reachable Fridge.
    // Invalidating the second or later tick must not refund the original meal.
    for(bool alreadyPaid : {false,true}) for(int condition=0;condition<4;++condition){
        Simulation stale(seed), replay(seed);
        restoreBytes(stale,paidStart);
        if(alreadyPaid) stale.step();
        auto input=stale.captureSnapshot();
        SmartObject& object=input.world.objects.front();
        if(condition==0) object.reservedBy=otherId;
        if(condition==1) object.reservedBy.reset();
        if(condition==2) input.runtime.at(eaterId).pos.x+=4;
        if(condition==3){
            object.kind=ObjectKind::Sink;
            object.effectPerTick={0,-0.085,0,0,-0.055};
        }
        assert(stale.restoreSnapshot(input));
        const auto bytes=captureBytes(stale);
        restoreBytes(replay,bytes);
        const auto before=findResident(stale.world(),eaterId)->needs;
        const auto when=stale.world().minute;
        stale.step(); replay.step();
        const auto& c=*findResident(stale.world(),eaterId);
        assert(captureBytes(stale)==captureBytes(replay));
        assert(food(c)==foodBefore-(alreadyPaid?1:0));
        assert(c.needs.hunger>=before.hunger && c.needs.thirst>=before.thirst
            && c.needs.hygiene>=before.hygiene);
        assert(countReceipt(c,when,"failure")==1 && countReceipt(c,when,"success")==0);
        const auto owner=stale.world().objects.front().reservedBy;
        if(condition==0) assert(owner==otherId); else assert(!owner);
    }

    Simulation empty(seed);
    restoreBytes(empty,paidStart);
    auto& actors=empty.world().characters;
    auto& eater=*std::find_if(actors.begin(),actors.end(),
        [](const Character& c){return c.id==eaterId;});
    assert(eater.civilization.inventory.remove(ItemKind::RawMaterial,
        MaterialKind::PlantFood,foodBefore));
    const auto emptyStart=captureBytes(empty);

    // The losing action must not clear another owner's lock. If an object
    // disappears at the same boundary, the failed Use must still be harmless.
    for(bool anotherOwns:{true,false}){
        Simulation control(seed);
        restoreBytes(control,emptyStart);
        if(anotherOwns)
            control.world().objects.front().reservedBy=otherId;
        else
            control.world().objects.clear();
        control.step();
        const auto& c=*findResident(control.world(),eaterId);
        assert(food(c)==0 && c.needs.hunger>=hungerBefore);
        assert(countReceipt(c,attempt,"failure")==1);
        assert(countReceipt(c,attempt,"success")==0);
        if(anotherOwns) assert(control.world().objects.front().reservedBy==otherId);
        else assert(control.world().objects.empty());
    }

    for(bool paid:{true,false}){
        Simulation& live=paid?original:empty;
        Simulation restored(seed);
        const auto& input=paid?paidStart:emptyStart;
        restoreBytes(restored,input);
        bool otherReserved=false;
        for(int i=0;i<12;++i){
            const auto checkpoint=captureBytes(restored);
            restoreBytes(restored,checkpoint);
            live.step();
            restored.step();
            assert(captureBytes(live)==captureBytes(restored));
            const auto& world=live.world();
            const auto& c=*findResident(world,eaterId);
            if(i==0){
                if(paid){
                    assert(food(c)==foodBefore-1 && c.needs.hunger<hungerBefore);
                    assert(world.objects.front().reservedBy==eaterId);
                }else{
                    assert(food(c)==0 && c.needs.hunger>=hungerBefore);
                    assert(countReceipt(c,attempt,"failure")==1);
                    assert(countReceipt(c,attempt,"success")==0);
                    assert(!world.objects.front().reservedBy);
                    // Give an otherwise idle competitor a real paid reason to
                    // use the now-available object, equally in both replays.
                    for(Simulation* trial:{&live,&restored}){
                        auto& group=trial->world().characters;
                        auto& other=*std::find_if(group.begin(),group.end(),
                            [](const Character& candidate){return candidate.id==otherId;});
                        other.needs.hunger=0.94;
                        other.civilization.inventory.add(
                            {ItemKind::RawMaterial,MaterialKind::PlantFood,1,0.5,1.0});
                    }
                }
            }
            if(!paid){
                if(world.objects.front().reservedBy==otherId)
                    otherReserved=true;
            }
        }
        if(paid){
            const auto& c=*findResident(live.world(),eaterId);
            assert(food(c)==foodBefore-1);
            assert(countReceipt(c,attempt,"success")==1);
            assert(countReceipt(c,attempt,"failure")==0);
            assert(!live.world().objects.front().reservedBy);
        }else{
            assert(otherReserved);
        }
    }
}


void checkWorldObjectSleepOrToilet(Goal goal)
{
    constexpr CharacterId user=3,other=2;
    constexpr ObjectId id=501;
    Simulation initial(874213954,0,CurrentWorldGenerationVersion);
    initial.setupNewGame();
    for(auto& c:initial.world().characters){
        c.needs={0.31,0.25,0.15,0.16,0.18};
        if(c.id==user) (goal==Goal::Sleep?c.needs.sleep:c.needs.bladder)=0.96;
    }
    GridPos pos{}; assert(initial.runtimePosition(user,pos));
    initial.world().objects.push_back({id,objectKindFor(goal),pos,std::nullopt,
        facilityUseEffectPerTick(goal),facilityUseDurationTicks(goal)});
    const auto ready=[&]{
        const auto snap=initial.captureSnapshot();
        const auto& r=snap.runtime.at(user);
        return r.goal==goal &&r.actionIndex<r.plan.size() &&
            r.plan[r.actionIndex].type==ActionType::Use &&r.plan[r.actionIndex].objectId==id
            &&snap.world.objects.front().reservedBy==user;
    };
    for(int i=0;i<20&&!ready();++i)initial.step();
    assert(ready()); // Real planning, reservation, movement, not an injected token.
    for(int elapsed:{0,1}){
        if(elapsed){initial.step();assert(ready());}
        for(int scenario=0;scenario<5;++scenario){
            auto saved=initial.captureSnapshot();
            auto& o=saved.world.objects.front();
            if(scenario==1)saved.runtime.at(user).pos.x+=4;
            if(scenario==2)o.reservedBy=other;
            if(scenario==3)o.reservedBy.reset();
            if(scenario==4){
                o.kind=ObjectKind::Fridge;
                o.effectPerTick=facilityUseEffectPerTick(Goal::Eat);
            }
            Simulation run(2),mirror(3);
            assert(run.restoreSnapshot(saved));
            const auto original=captureBytes(run);
            restoreBytes(mirror,original);
            const auto before=findResident(run.world(),user)->needs;
            run.step();mirror.step();
            assert(captureBytes(run)==captureBytes(mirror));
            const auto after=findResident(run.world(),user)->needs;
            const auto relieve=goal==Goal::Sleep?after.sleep<before.sleep:after.bladder<before.bladder;
            assert(relieve==(scenario==0));
            assert(after.hunger>=before.hunger);
            if(scenario==0)assert(run.world().objects.front().reservedBy==user);
            else if(scenario==2)assert(run.world().objects.front().reservedBy==other);
            else assert(!run.world().objects.front().reservedBy);
        }
    }
}

} // namespace

int main()
{
    checkWorldObjectWaterReservation(Goal::Drink);
    checkWorldObjectWaterReservation(Goal::Wash);
    checkWorldObjectEatReservation();
    checkWorldObjectSleepOrToilet(Goal::UseToilet);
    checkWorldObjectSleepOrToilet(Goal::Sleep);
    checkReservedBedApproach();
    checkWorldObjectRouteFailureReservation();
    // C1-D durable subsistence: perishable PlantFood ages at the authoritative
    // daily boundary. Organized storage slows spoilage but never freezes food.
    SimulationRuleset spoilRules=DefaultSimulationRuleset;
    spoilRules.needs.hungerPerMinute=0.0;
    spoilRules.needs.thirstPerMinute=0.0;
    spoilRules.needs.sleepPerMinute=0.0;
    spoilRules.needs.bladderPerMinute=0.0;
    spoilRules.needs.hygienePerMinute=0.0;
    Simulation spoilage(
        4241999,0,CurrentWorldGenerationVersion,spoilRules);
    spoilage.setupNewGame();
    // Preserve normal world invariants so snapshot validation remains valid.
    // Spoilage itself is isolated below by invoking only Inventory aging.
    spoilage.world().storageSites.clear();
    Character& foodOwner=spoilage.world().characters.front();
    foodOwner.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::PlantFood,1,0.50,1.0});
    StorageSite foodStore;
    foodStore.id=99001;
    foodStore.pos=spoilage.world().initialStartRegionCenterGrid();
    foodStore.inventory.add({
        ItemKind::RawMaterial,MaterialKind::PlantFood,1,0.50,1.0});
    spoilage.world().storageSites.push_back(foodStore);

    // Isolate spoilage authority from autonomous Eat/Retrieve decisions.
    // Simulation::step invokes these exact Inventory transitions at the daily
    // boundary; the regression should test freshness, not AI consumption.
    for(int day=0;day<2;++day){
        foodOwner.civilization.inventory.agePlantFoodOneDay(0.085);
        spoilage.world().storageSites[0].inventory.agePlantFoodOneDay(0.045);
    }
    assert(foodOwner.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood)==1);
    assert(spoilage.world().storageSites[0].inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood)==1);
    assert(foodOwner.civilization.inventory.averagePlantFoodFreshness()
        <spoilage.world().storageSites[0].inventory.averagePlantFoodFreshness());

    std::vector<std::uint8_t> spoilBytes;
    std::string spoilError;
    assert(encodeSimulationSnapshot(
        spoilage.captureSnapshot(),spoilBytes,&spoilError));
    SimulationStateSnapshot spoilDecoded;
    assert(decodeSimulationSnapshot(
        spoilBytes,spoilDecoded,&spoilError));
    assert(spoilDecoded.world.characters.front().civilization.inventory
        .averagePlantFoodFreshness()
        ==foodOwner.civilization.inventory.averagePlantFoodFreshness());
    assert(spoilDecoded.world.storageSites[0].inventory
        .averagePlantFoodFreshness()
        ==spoilage.world().storageSites[0].inventory.averagePlantFoodFreshness());

    for(int day=0;day<3;++day){
        foodOwner.civilization.inventory.agePlantFoodOneDay(0.085);
        spoilage.world().storageSites[0].inventory.agePlantFoodOneDay(0.045);
    }
    assert(foodOwner.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood)==0);
    assert(spoilage.world().storageSites[0].inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood)==1);

    // Legacy SmartObjects are interaction locations, never free provisions.
    // This also locks future well/sink presentation against "walk there and
    // magically drink" regressions.
    SimulationRuleset provisionRules=DefaultSimulationRuleset;
    provisionRules.needs.hungerPerMinute=0.0;
    provisionRules.needs.thirstPerMinute=0.0;
    provisionRules.needs.sleepPerMinute=0.0;
    provisionRules.needs.bladderPerMinute=0.0;
    provisionRules.needs.hygienePerMinute=0.0;
    Simulation provisionProbe(
        9123401,0,CurrentWorldGenerationVersion,provisionRules);
    provisionProbe.setupDemo();
    provisionProbe.world().resourceNodes.clear();
    provisionProbe.world().storageSites.clear();
    Character& provisionActor=provisionProbe.world().characters.front();
    provisionActor.needs={0.01,0.90,0.01,0.01,0.01};
    while(provisionActor.civilization.inventory.remove(
        ItemKind::RawMaterial,MaterialKind::Water,1)) {}
    while(provisionActor.civilization.inventory.remove(
        ItemKind::SimpleContainer,MaterialKind::Unknown,1,true)) {}

    assert(portableWaterCount(provisionActor.civilization.inventory)==0);
    assert(!actionAvailableFor(
        provisionProbe.world(),provisionActor,Goal::Drink));
    assert(buildPlan(
        provisionProbe.world(),provisionActor,Goal::Drink,{}).empty());

    // A loose Water stack without a physical container is not a portable
    // provision and must not enable Drink/Wash.
    provisionActor.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::Water,1,0.5,1.0});
    assert(rawWaterUnitCount(provisionActor.civilization.inventory)==1);
    assert(portableWaterCount(provisionActor.civilization.inventory)==0);
    assert(!actionAvailableFor(
        provisionProbe.world(),provisionActor,Goal::Drink));
    assert(!actionAvailableFor(
        provisionProbe.world(),provisionActor,Goal::Wash));

    // Once a real container exists, the same Water becomes portable. Drinking
    // consumes Water while leaving the now-empty container behind.
    provisionActor.civilization.inventory.add({
        ItemKind::SimpleContainer,MaterialKind::Clay,1,0.5,1.0});
    assert(portableWaterCount(provisionActor.civilization.inventory)==1);
    assert(actionAvailableFor(
        provisionProbe.world(),provisionActor,Goal::Drink));

    const double thirstBeforeDrink=provisionActor.needs.thirst;
    for(int minute=0;
        minute<90
        && portableWaterCount(provisionActor.civilization.inventory)>0;
        ++minute){
        provisionProbe.step();
    }
    assert(portableWaterCount(provisionActor.civilization.inventory)==0);
    assert(simpleContainerCount(provisionActor.civilization.inventory)==1);
    assert(provisionActor.needs.thirst<thirstBeforeDrink);

    // Refill the existing empty container and verify portable washing consumes
    // only the Water, not the container.
    provisionActor.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::Water,1,0.5,1.0});
    provisionActor.needs={0.01,0.01,0.01,0.01,0.90};
    const double hygieneBeforeWash=provisionActor.needs.hygiene;
    for(int minute=0;
        minute<90
        && portableWaterCount(provisionActor.civilization.inventory)>0;
        ++minute){
        provisionProbe.step();
    }
    assert(portableWaterCount(provisionActor.civilization.inventory)==0);
    assert(simpleContainerCount(provisionActor.civilization.inventory)==1);
    assert(provisionActor.needs.hygiene<hygieneBeforeWash);

    // Pre-container survival uses the source directly. No Water or container is
    // fabricated into inventory merely because the resident drinks or washes.
    Simulation directWater(9123402);
    directWater.setupNewGame();
    directWater.world().characters.resize(1);
    Character& directActor=directWater.world().characters.front();
    const CharacterId directActorId=directActor.id;
    while(directActor.civilization.inventory.remove(
        ItemKind::RawMaterial,MaterialKind::Water,1)) {}
    while(directActor.civilization.inventory.remove(
        ItemKind::SimpleContainer,MaterialKind::Unknown,1,true)) {}

    GridPos directStart{};
    assert(directWater.runtimePosition(directActorId,directStart));
    assert(hasResource(directWater.world(),MaterialKind::Water));

    directActor.needs={0.01,0.93,0.01,0.01,0.01};
    const double directThirstBefore=directActor.needs.thirst;
    bool sawDirectDrink=false;
    for(int minute=0;minute<SimulationMinutesPerDay
        && directActor.needs.thirst>=directThirstBefore;++minute){
        const double thirstBeforeStep=directActor.needs.thirst;
        directWater.step();
        const ResidentPresentationObservation observed=
            directWater.observeResidentPresentation(directActorId);
        if(observed.active
           && observed.kind==PresentationActionKind::Physical
           && observed.physicalGoal==Goal::Drink
           && observed.directNaturalWaterSource){
            sawDirectDrink=true;
            assert(observed.phase!=PresentationActionPhase::Idle);
            if(observed.phase==PresentationActionPhase::Moving){
                // Walking toward the real source is not drinking. Normal need
                // pressure may increase thirst, but movement must not reduce it.
                assert(directActor.needs.thirst+1e-12>=thirstBeforeStep);
            }
        }
    }
    assert(sawDirectDrink);
    assert(directActor.needs.thirst<directThirstBefore);
    GridPos directDrinkPosition{};
    assert(directWater.runtimePosition(directActorId,directDrinkPosition));
    assert(isLiveResourceAccess(
        directWater.world(),MaterialKind::Water,directDrinkPosition));
    assert(rawWaterUnitCount(directActor.civilization.inventory)==0);
    assert(simpleContainerCount(directActor.civilization.inventory)==0);

    directActor.needs={0.01,0.01,0.01,0.01,0.93};
    const double directHygieneBefore=directActor.needs.hygiene;
    const int waterUnitsBeforeDirectWash=
        resourceUnits(directWater.world(),MaterialKind::Water);
    bool sawDirectWash=false;
    for(int minute=0;minute<SimulationMinutesPerDay
        && directActor.needs.hygiene>=directHygieneBefore;++minute){
        directWater.step();
        const ResidentPresentationObservation observed=
            directWater.observeResidentPresentation(directActorId);
        if(observed.active
           && observed.kind==PresentationActionKind::Physical
           && observed.physicalGoal==Goal::Wash
           && observed.directNaturalWaterSource){
            sawDirectWash=true;
        }
    }
    assert(sawDirectWash);
    assert(directActor.needs.hygiene<directHygieneBefore);
    assert(resourceUnits(directWater.world(),MaterialKind::Water)
        < waterUnitsBeforeDirectWash);
    assert(rawWaterUnitCount(directActor.civilization.inventory)==0);
    assert(simpleContainerCount(directActor.civilization.inventory)==0);

    // An urgent hygiene need with no usable water is an acquisition problem,
    // not a reason to idle or socialize. Start between the 15-minute
    // civilization ticks: the resident must request real stored Water at the
    // next ordinary five-minute planning boundary, then actually consume that
    // Water while washing.
    SimulationRuleset hygieneRules=DefaultSimulationRuleset;
    hygieneRules.needs.hungerPerMinute=0.0;
    hygieneRules.needs.thirstPerMinute=0.0;
    hygieneRules.needs.sleepPerMinute=0.0;
    hygieneRules.needs.bladderPerMinute=0.0;
    hygieneRules.needs.hygienePerMinute=0.0;
    Simulation hygieneProvision(
        9123403,0,CurrentWorldGenerationVersion,hygieneRules);
    hygieneProvision.setupNewGame();
    hygieneProvision.world().minute=1;
    hygieneProvision.world().characters.resize(1);
    hygieneProvision.world().resourceNodes.clear();
    hygieneProvision.world().storageSites.clear();

    Character& hygieneActor=hygieneProvision.world().characters.front();
    const CharacterId hygieneActorId=hygieneActor.id;
    while(hygieneActor.civilization.inventory.remove(
        ItemKind::RawMaterial,MaterialKind::Water,1)) {}
    while(hygieneActor.civilization.inventory.remove(
        ItemKind::SimpleContainer,MaterialKind::Unknown,1,true)) {}
    hygieneActor.needs={0.01,0.01,0.01,0.01,0.95};

    GridPos hygieneStart{};
    assert(hygieneProvision.runtimePosition(hygieneActorId,hygieneStart));
    StorageSite hygieneWaterStorage;
    hygieneWaterStorage.id=991201;
    hygieneWaterStorage.pos={hygieneStart.x+2,hygieneStart.y};
    hygieneWaterStorage.inventory.add({
        ItemKind::SimpleContainer,MaterialKind::Clay,1,0.5,1.0});
    hygieneWaterStorage.inventory.add({
        ItemKind::RawMaterial,MaterialKind::Water,1,0.5,1.0});
    hygieneProvision.world().storageSites.push_back(hygieneWaterStorage);

    bool sawUrgentHygieneWaterRetrieve=false;
    for(int minute=0;minute<6 && !sawUrgentHygieneWaterRetrieve;++minute){
        hygieneProvision.step();
        const ResidentPresentationObservation observed=
            hygieneProvision.observeResidentPresentation(hygieneActorId);
        if(observed.active
           && observed.kind==PresentationActionKind::Civilization
           && observed.civilizationIntent==CivilizationIntent::Retrieve
           && observed.civilizationMaterial==MaterialKind::Water){
            sawUrgentHygieneWaterRetrieve=true;
        }
    }
    assert(sawUrgentHygieneWaterRetrieve);

    for(int minute=0;minute<60
        && portableWaterCount(hygieneActor.civilization.inventory)==0;
        ++minute){
        hygieneProvision.step();
    }
    assert(portableWaterCount(hygieneActor.civilization.inventory)==1);

    const double hygieneBeforeStoredWash=hygieneActor.needs.hygiene;
    bool sawStoredWaterWash=false;
    for(int minute=0;minute<60
        && hygieneActor.needs.hygiene>=hygieneBeforeStoredWash;
        ++minute){
        hygieneProvision.step();
        const ResidentPresentationObservation observed=
            hygieneProvision.observeResidentPresentation(hygieneActorId);
        if(observed.active
           && observed.kind==PresentationActionKind::Physical
           && observed.physicalGoal==Goal::Wash){
            sawStoredWaterWash=true;
            assert(!observed.directNaturalWaterSource);
        }
    }
    assert(sawStoredWaterWash);
    assert(hygieneActor.needs.hygiene<hygieneBeforeStoredWash);
    assert(portableWaterCount(hygieneActor.civilization.inventory)==0);
    assert(simpleContainerCount(hygieneActor.civilization.inventory)==1);

    // Worst-case regression: a resident reaches urgent hunger/thirst without a
    // carried provision. This used to deadlock because urgent Needs suppressed
    // all civilization while Eat/Drink were unavailable with empty inventory.
    Simulation urgent(4242001);
    urgent.setupNewGame();
    assert(hasResource(urgent.world(),MaterialKind::Water));
    assert(hasResource(urgent.world(),MaterialKind::PlantFood));

    urgent.world().characters.resize(1);
    Character& actor=urgent.world().characters.front();
    const CharacterId actorId=actor.id;
    const std::string actorName=actor.name;
    actor.needs={0.92,0.96,0.05,0.05,0.05};
    assert(actor.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Water)==0);
    assert(actor.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood)==0);

    int criticalInactiveStreak=0;
    int maxCriticalInactiveStreak=0;
    bool sawCriticalProvisionPresentation=false;
    for(int minute=0;
        minute<SimulationMinutesPerDay
        && (
            !containsLog(
                urgent.logs(),
                actorName+" completed Drink via emergency fallback")
            || !containsLog(
                urgent.logs(),
                actorName+" completed Eat via emergency fallback")
        );
        ++minute){
        urgent.step();
        const ResidentPresentationObservation observed=
            urgent.observeResidentPresentation(actorId);
        const bool criticalNow=
            actor.needs.hunger>=CriticalSurvivalPreemptThreshold
            || actor.needs.thirst>=CriticalSurvivalPreemptThreshold;
        if(criticalNow && !observed.active){
            ++criticalInactiveStreak;
            maxCriticalInactiveStreak=std::max(
                maxCriticalInactiveStreak,criticalInactiveStreak);
        }else{
            criticalInactiveStreak=0;
        }
        if(criticalNow
           && observed.active
           && observed.kind==PresentationActionKind::Civilization
           && (
               observed.civilizationMaterial==MaterialKind::PlantFood
               || observed.civilizationMaterial==MaterialKind::Water
           )){
            sawCriticalProvisionPresentation=true;
            assert(observed.phase!=PresentationActionPhase::Idle);
        }
    }

    // The normal planner cadence is five simulated minutes. Critical survival
    // may wait only within that bounded cadence; it must never disappear into
    // a long inactive/Idle state while acquisition is actually in progress.
    assert(maxCriticalInactiveStreak<=5);
    assert(sawCriticalProvisionPresentation);
    assert(!containsLog(urgent.logs(),actorName+" -> Civilization Gather Water"));
    assert(containsLog(urgent.logs(),actorName+" completed Drink via emergency fallback"));
    assert(containsLog(urgent.logs(),actorName+" -> Civilization Gather PlantFood"));
    assert(containsLog(urgent.logs(),actorName+" completed Eat via emergency fallback"));

    const Character* recovered=findResident(urgent.world(),actorId);
    assert(recovered!=nullptr);
    assert(recovered->needs.hunger<0.92);
    assert(recovered->needs.thirst<0.96);

    // Urgent carried provisions must beat sleep/social/civilization work.
    // This protects survival when settlement bedding changes alter timing.
    Simulation urgentPriority(874213955);
    urgentPriority.setupNewGame();
    urgentPriority.world().characters.resize(1);
    Character& priorityActor=urgentPriority.world().characters.front();
    const std::string priorityName=priorityActor.name;
    priorityActor.needs={0.75,0.10,0.95,0.10,0.10};
    priorityActor.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::PlantFood,1,0.5,1.0});
    urgentPriority.step();
    assert(containsLog(
        urgentPriority.logs(),
        priorityName+" -> Eat"));

    // Regression for the long-run toilet restart loop: if bladder is already
    // saturated while Hunger becomes critical and food is carried, survival
    // preemption must transition into Eat. It must not cancel UseToilet and
    // immediately choose UseToilet again just because bladder has the larger
    // raw need value.
    SimulationRuleset carriedPreemptRules=DefaultSimulationRuleset;
    carriedPreemptRules.needs.hungerPerMinute=0.0;
    carriedPreemptRules.needs.thirstPerMinute=0.0;
    carriedPreemptRules.needs.sleepPerMinute=0.0;
    carriedPreemptRules.needs.bladderPerMinute=0.0;
    carriedPreemptRules.needs.hygienePerMinute=0.0;
    Simulation carriedPreempt(
        8742139551,0,CurrentWorldGenerationVersion,carriedPreemptRules);
    carriedPreempt.setupNewGame();
    carriedPreempt.world().characters.resize(1);
    Character& carriedActor=carriedPreempt.world().characters.front();
    const CharacterId carriedId=carriedActor.id;
    const std::string carriedName=carriedActor.name;
    carriedActor.needs={0.10,0.10,0.10,1.0,0.10};

    carriedPreempt.step();
    ResidentPresentationObservation carriedToilet=
        carriedPreempt.observeResidentPresentation(carriedId);
    assert(carriedToilet.active);
    assert(carriedToilet.kind==PresentationActionKind::Physical);
    assert(carriedToilet.physicalGoal==Goal::UseToilet);

    carriedActor.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::PlantFood,1,0.5,1.0});
    const std::size_t toiletStartsBeforeCritical=countLogs(
        carriedPreempt.logs(),
        carriedName+" -> UseToilet");
    carriedActor.needs.hunger=1.0;
    carriedPreempt.step();

    // Eat is a one-minute physical action and can fully complete inside this
    // same simulation step, so post-step presentation may already be idle.
    // Verify the causal contract instead: survival preempted the toilet,
    // planner did not restart the toilet, and the carried food was actually
    // consumed to reduce Hunger.
    assert(containsLog(
        carriedPreempt.logs(),
        carriedName+" preempted current activity for critical survival need"));
    assert(containsLog(
        carriedPreempt.logs(),
        carriedName+" -> Eat"));
    assert(countLogs(
        carriedPreempt.logs(),
        carriedName+" -> UseToilet")==toiletStartsBeforeCritical);
    assert(carriedActor.needs.hunger<1.0);
    assert(
        carriedActor.civilization.inventory.count(
            ItemKind::RawMaterial,
            MaterialKind::PlantFood)==0);

    // Critical survival preempts an already-active sanitation loop. Recreate
    // the long-run failure shape: hunger reaches 100%, remote storage contains
    // food, a real nearby food node exists, and the resident is already using
    // the outdoor toilet fallback. The next few ticks must transition into the
    // nearby authoritative Gather rather than Idle/toilet repetition.
    SimulationRuleset preemptRules=DefaultSimulationRuleset;
    preemptRules.needs.hungerPerMinute=0.0;
    preemptRules.needs.thirstPerMinute=0.0;
    preemptRules.needs.sleepPerMinute=0.0;
    preemptRules.needs.bladderPerMinute=0.0;
    preemptRules.needs.hygienePerMinute=0.0;
    Simulation preemptProbe(
        874213956,0,CurrentWorldGenerationVersion,preemptRules);
    preemptProbe.setupNewGame();
    preemptProbe.world().characters.resize(1);
    preemptProbe.world().resourceNodes.clear();
    preemptProbe.world().storageSites.clear();

    Character& preemptActor=preemptProbe.world().characters.front();
    const CharacterId preemptId=preemptActor.id;
    preemptActor.needs={0.10,0.10,0.10,0.95,0.10};

    GridPos preemptPos{};
    assert(preemptProbe.runtimePosition(preemptId,preemptPos));

    ResourceNode nearbyFood;
    nearbyFood.id=990801;
    nearbyFood.material=MaterialKind::PlantFood;
    nearbyFood.quantity=6;
    nearbyFood.maxQuantity=6;
    nearbyFood.pos={preemptPos.x+2,preemptPos.y};
    preemptProbe.world().resourceNodes.push_back(nearbyFood);

    StorageSite impossibleRemoteFood;
    impossibleRemoteFood.id=990701;
    impossibleRemoteFood.pos={
        preemptPos.x+SettlementServiceRadiusGrid+20,
        preemptPos.y};
    impossibleRemoteFood.inventory.add({
        ItemKind::RawMaterial,MaterialKind::PlantFood,3,0.5,1.0});
    preemptProbe.world().storageSites.push_back(impossibleRemoteFood);

    preemptProbe.step();
    ResidentPresentationObservation toiletPresentation=
        preemptProbe.observeResidentPresentation(preemptId);
    assert(toiletPresentation.active);
    assert(toiletPresentation.kind==PresentationActionKind::Physical);
    assert(toiletPresentation.physicalGoal==Goal::UseToilet);

    preemptActor.needs.hunger=1.0;
    bool sawLocalFoodGather=false;
    bool sawIdleWhileCritical=false;
    for(int minute=0;minute<6 && !sawLocalFoodGather;++minute){
        preemptProbe.step();
        const ResidentPresentationObservation observed=
            preemptProbe.observeResidentPresentation(preemptId);
        if(observed.active
           && observed.kind==PresentationActionKind::Civilization
           && observed.civilizationIntent==CivilizationIntent::Gather
           && observed.civilizationMaterial==MaterialKind::PlantFood
           && observed.civilizationResourceNode==nearbyFood.id){
            sawLocalFoodGather=true;
        }
        if(observed.active
           && observed.kind==PresentationActionKind::Physical
           && observed.physicalGoal==Goal::Idle
           && preemptActor.needs.hunger>=CriticalSurvivalPreemptThreshold){
            sawIdleWhileCritical=true;
        }
    }
    assert(sawLocalFoodGather);
    assert(!sawIdleWhileCritical);

    // Long-run frontier exhaustion: if every chunk in the ordinary
    // six-chunk search envelope is already known/depleted, critical hunger
    // must still pre-empt an active toilet plan and move into an expanded
    // PlantFood Explore instead of returning to toilet/Idle.
    SimulationRuleset frontierRules=DefaultSimulationRuleset;
    frontierRules.needs.hungerPerMinute=0.0;
    frontierRules.needs.thirstPerMinute=0.0;
    frontierRules.needs.sleepPerMinute=0.0;
    frontierRules.needs.bladderPerMinute=0.0;
    frontierRules.needs.hygienePerMinute=0.0;
    Simulation frontierProbe(
        874213957,0,CurrentWorldGenerationVersion,frontierRules);
    frontierProbe.setupNewGame();
    frontierProbe.world().characters.resize(1);
    frontierProbe.world().resourceNodes.clear();
    frontierProbe.world().storageSites.clear();
    frontierProbe.world().generatedNaturalChunks.clear();

    Character& frontierActor=frontierProbe.world().characters.front();
    const CharacterId frontierId=frontierActor.id;
    frontierActor.needs={0.10,0.10,0.10,0.95,0.10};

    GridPos frontierPos{};
    assert(frontierProbe.runtimePosition(frontierId,frontierPos));
    const ChunkCoord frontierCenter=chunkCoordForGrid(frontierPos);
    for(int dx=-ResourceExplorationMaxRadiusChunks;
        dx<=ResourceExplorationMaxRadiusChunks;++dx){
        for(int dy=-ResourceExplorationMaxRadiusChunks;
            dy<=ResourceExplorationMaxRadiusChunks;++dy){
            GeneratedNaturalChunk generated;
            generated.coord={frontierCenter.x+dx,frontierCenter.y+dy};
            frontierProbe.world().generatedNaturalChunks.push_back(generated);
        }
    }
    std::sort(
        frontierProbe.world().generatedNaturalChunks.begin(),
        frontierProbe.world().generatedNaturalChunks.end(),
        [](const GeneratedNaturalChunk& a,const GeneratedNaturalChunk& b){
            return a.coord<b.coord;
        });

    frontierProbe.step();
    ResidentPresentationObservation frontierToilet=
        frontierProbe.observeResidentPresentation(frontierId);
    assert(frontierToilet.active);
    assert(frontierToilet.kind==PresentationActionKind::Physical);
    assert(frontierToilet.physicalGoal==Goal::UseToilet);

    frontierActor.needs.hunger=1.0;
    bool sawExpandedExplore=false;
    bool returnedToToiletWhileCritical=false;
    for(int minute=0;minute<8 && !sawExpandedExplore;++minute){
        frontierProbe.step();
        const ResidentPresentationObservation observed=
            frontierProbe.observeResidentPresentation(frontierId);
        if(observed.active
           && observed.kind==PresentationActionKind::Civilization
           && observed.civilizationIntent==CivilizationIntent::Explore
           && observed.civilizationMaterial==MaterialKind::PlantFood){
            sawExpandedExplore=true;
        }
        if(observed.active
           && observed.kind==PresentationActionKind::Physical
           && observed.physicalGoal==Goal::UseToilet
           && frontierActor.needs.hunger>=CriticalSurvivalPreemptThreshold){
            returnedToToiletWhileCritical=true;
        }
    }
    assert(sawExpandedExplore);
    assert(!returnedToToiletWhileCritical);

    // Long-run scarcity self-care: missing food must not monopolize every
    // planning boundary when immediately actionable Sleep/Bladder/Hygiene is
    // even more severe. Provision acquisition still wins exact ties and takes
    // over once those bounded self-care pressures fall.
    SimulationRuleset selfCareRules=DefaultSimulationRuleset;
    selfCareRules.needs.hungerPerMinute=0.0;
    selfCareRules.needs.thirstPerMinute=0.0;
    selfCareRules.needs.sleepPerMinute=0.0;
    selfCareRules.needs.bladderPerMinute=0.0;
    selfCareRules.needs.hygienePerMinute=0.0;
    Simulation selfCareProbe(
        874213958,0,CurrentWorldGenerationVersion,selfCareRules);
    selfCareProbe.setupNewGame();
    selfCareProbe.world().characters.resize(1);
    selfCareProbe.world().storageSites.clear();

    Character& selfCareActor=selfCareProbe.world().characters.front();
    const CharacterId selfCareId=selfCareActor.id;
    const std::string selfCareName=selfCareActor.name;
    while(selfCareActor.civilization.inventory.remove(
        ItemKind::RawMaterial,MaterialKind::PlantFood,1)) {}
    for(auto& node:selfCareProbe.world().resourceNodes){
        if(node.material==MaterialKind::PlantFood) node.quantity=0;
    }

    // One real carried water unit makes Wash immediately actionable without
    // turning hygiene into a second missing-water acquisition problem.
    selfCareActor.civilization.inventory.add({
        ItemKind::SimpleContainer,MaterialKind::Unknown,1,0.7,1.0});
    selfCareActor.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::Water,1,0.5,1.0});
    selfCareActor.needs={0.91,0.10,1.0,1.0,1.0};

    GridPos selfCarePos{};
    assert(selfCareProbe.runtimePosition(selfCareId,selfCarePos));
    const CivilizationUtilityDecision missingFood=
        urgentSurvivalProvisionDecisionAtPosition(
            selfCareProbe.world(),selfCareActor,selfCarePos);
    assert(missingFood.intent==CivilizationIntent::Explore);
    assert(missingFood.material==MaterialKind::PlantFood);

    double minimumSleep=selfCareActor.needs.sleep;
    double minimumBladder=selfCareActor.needs.bladder;
    double minimumHygiene=selfCareActor.needs.hygiene;
    for(int minute=0;minute<180;++minute){
        selfCareProbe.step();
        minimumSleep=std::min(minimumSleep,selfCareActor.needs.sleep);
        minimumBladder=std::min(minimumBladder,selfCareActor.needs.bladder);
        minimumHygiene=std::min(minimumHygiene,selfCareActor.needs.hygiene);
        if(minimumSleep<0.99
           && minimumBladder<0.80
           && minimumHygiene<0.90){
            break;
        }
    }

    assert(containsLog(
        selfCareProbe.logs(),selfCareName+" -> UseToilet"));
    assert(containsLog(
        selfCareProbe.logs(),selfCareName+" -> Sleep"));
    assert(containsLog(
        selfCareProbe.logs(),selfCareName+" -> Wash"));
    assert(minimumBladder<0.80);
    assert(minimumSleep<0.99);
    assert(minimumHygiene<0.90);

    // P05: urgent survival provision selection must measure the real distance
    // of a valid extreme GridPos node. A planted PlantFood node exactly 2^31
    // cells away on x once wrapped to INT_MIN in int Chebyshev subtraction and
    // std::abs(INT_MIN) stayed negative, so it passed the nearby-resource
    // screen with distance 0 and beat the adjacent known food node.
    {
        World farWorld(874213954,7,CurrentWorldGenerationVersion);
        farWorld.minute=480;
        Character farActor;
        farActor.id=1;
        farActor.alive=true;
        farActor.needs.hunger=1.0;
        farActor.needs.thirst=0.05;
        farActor.needs.sleep=0.05;
        farActor.needs.bladder=0.05;
        farActor.needs.hygiene=0.05;
        farWorld.characters.push_back(farActor);
        const GridPos farActorPos=farWorld.initialStartRegionCenterGrid();
        ResourceNode nearFood;
        nearFood.id=990001;
        nearFood.material=MaterialKind::PlantFood;
        nearFood.quantity=nearFood.maxQuantity=5;
        bool nearFoodPlaced=false;
        for(const int r:{1,2,3,4,5,6}){
            for(const GridPos off:{GridPos{r,0},GridPos{-r,0},GridPos{0,r},GridPos{0,-r},
                                   GridPos{r,r},GridPos{-r,r},GridPos{r,-r},GridPos{-r,-r}}){
                nearFood.pos={farActorPos.x+off.x,farActorPos.y+off.y};
                farWorld.resourceNodes.push_back(nearFood);
                GridPos access{};
                std::vector<GridPos> route;
                if(resolveCivilizationResourceAccessGridPosition(farWorld,nearFood.id,access)
                   &&buildCoreGroundRoute(farWorld,farActorPos,access,1,route)){
                    nearFoodPlaced=true;
                    break;
                }
                farWorld.resourceNodes.pop_back();
            }
            if(nearFoodPlaced) break;
        }
        assert(nearFoodPlaced);
        ResourceNode farFood;
        farFood.id=990002;
        farFood.material=MaterialKind::PlantFood;
        farFood.quantity=farFood.maxQuantity=5;
        const std::int64_t farX=static_cast<std::int64_t>(farActorPos.x)>=0
            ?static_cast<std::int64_t>(farActorPos.x)-2147483648LL
            :static_cast<std::int64_t>(farActorPos.x)+2147483648LL;
        farFood.pos={static_cast<int>(farX),farActorPos.y};
        farWorld.resourceNodes.insert(farWorld.resourceNodes.begin(),farFood);
        const CivilizationUtilityDecision food=
            urgentSurvivalProvisionDecisionAtPosition(farWorld,farActor,farActorPos,false);
        assert(food.intent==CivilizationIntent::Gather);
        assert(food.material==MaterialKind::PlantFood);
        assert(food.resourceNode==nearFood.id);
    }

    // Controlled needs-only reproduction of the natural day-202 failure:
    // critical, directly available Drink must not be displaced by comparing
    // Toilet with the weaker missing-food provision. No water or result is
    // granted; the selected Drink must reach and consume a real source.
    Simulation criticalDrink(874213955);
    criticalDrink.setupNewGame();
    const CharacterId thirstyId=criticalDrink.world().characters.front().id;
    const std::string thirstyName=criticalDrink.world().characters.front().name;
    auto& thirsty=criticalDrink.world().characters.front();
    assert(thirsty.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood)==0);
    assert(portableWaterCount(thirsty.civilization.inventory)==0);
    thirsty.needs={0.93,1.0,0.70,0.99,0.30};
    const int waterBefore=resourceUnits(criticalDrink.world(),MaterialKind::Water);
    criticalDrink.step();
    assert(criticalDrink.captureSnapshot().runtime.at(thirstyId).goal==Goal::Drink);
    assert(!criticalDrink.observePendingContextAction(thirstyId).active);
    const std::string drank=thirstyName+" completed Drink via emergency fallback";
    for(int minute=0;minute<120 &&!containsLog(criticalDrink.logs(),drank);++minute)
        criticalDrink.step();
    assert(containsLog(criticalDrink.logs(),drank));
    const Character* relieved=findResident(criticalDrink.world(),thirstyId);
    assert(relieved &&relieved->alive &&relieved->needs.thirst<0.80);
    GridPos drankAt{};
    assert(criticalDrink.runtimePosition(thirstyId,drankAt));
    assert(isLiveResourceAccess(criticalDrink.world(),MaterialKind::Water,drankAt));
    assert(resourceUnits(criticalDrink.world(),MaterialKind::Water)<waterBefore);

    // Production-like natural New Game: over the first four simulation days,
    // every founder must prove actual food/water acquisition and consumption.
    // Toilet remains an outdoor fallback until a real sanitation affordance is
    // developed, and therefore must leave authoritative environmental residue.
    Simulation natural(874213954);
    natural.setupNewGame();

    std::vector<std::pair<CharacterId,std::string>> founders;
    for(const auto& resident:natural.world().characters){
        founders.push_back({resident.id,resident.name});
    }
    assert(founders.size()==4);

    natural.runMinutes(4*24*60);

    for(const auto& founder:founders){
        const Character* resident=findResident(natural.world(),founder.first);
        assert(resident!=nullptr);
        assert(resident->alive);

        const std::string prefix=founder.second+" ";
        assert(containsLog(natural.logs(),prefix+"completed Drink via emergency fallback"));
        assert(containsLog(natural.logs(),prefix+"-> Civilization Gather PlantFood"));
        assert(containsLog(natural.logs(),prefix+"completed Eat via emergency fallback"));

        // These bounds are deliberately loose: the resident may be nearing the
        // next meal/drink at the exact day-four sample, but must not be pinned at
        // the hard clamp by an acquisition deadlock.
        assert(resident->needs.hunger<0.999);
        // A single day-four sample may land exactly at the thirst clamp just
        // before the next decision tick. Prove recurrent survival instead:
        // each founder must have completed direct-source Drink repeatedly.
        assert(countLogs(
            natural.logs(),
            prefix+"completed Drink via emergency fallback")>=2);
    }

    const EnvironmentObservation environment=natural.observeEnvironment();
    assert(environment.humanWasteResidues>0);
    assert(containsLog(natural.logs(),"completed UseToilet via emergency fallback"));

    std::cout << "early survival provisioning + outdoor sanitation passed\n";
    return 0;
}
