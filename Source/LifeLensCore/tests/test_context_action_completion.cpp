#include <algorithm>
#include <iostream>
#include <string>

#include "lifelens/LifeStage.h"
#include "lifelens/ActionExperienceLearning.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/WildlifePopulationCodec.h"

using namespace lifelens;

#define CHECK(expr) do { \
    if(!(expr)) { \
        std::cerr << "CHECK failed: " #expr << " at line " << __LINE__ << '\n'; \
        return 1; \
    } \
} while(false)

static Character* findCharacter(Simulation& sim,CharacterId id)
{
    for(auto& character:sim.world().characters) if(character.id==id) return &character;
    return nullptr;
}

static int totalResourceQuantity(const World& world)
{
    int total=0;
    for(const auto& node:world.resourceNodes) total+=node.quantity;
    return total;
}

static int totalInventoryUnits(const Character& character)
{
    return inventoryUnitCount(character.civilization.inventory);
}

static WildlifePopulation huntPopulation(WorldSeed seed,ChunkCoord coord= {0,0})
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

static void addHuntHare(WildlifePopulation& state,GridPos pos,double hunger=0.3)
{
    auto animal=wildlifeCreateAnimal(state,WildlifeSpecies::Hare,true);
    animal.position=pos;
    animal.hunger01=hunger;
    animal.sex=WildlifeSex::Male;
    state.animals.push_back(animal);
}

int main()
{
    // Social intent is visible while pending, but the actual social outcome is
    // not applied until the matching token is acknowledged near the target.
    {
        Simulation sim(777);
        sim.setupSocialDemo();
        sim.world().resourceNodes.clear();
        sim.world().storageSites.clear();
        for(auto& character:sim.world().characters){
            character.needs={0.05,0.05,0.05,0.05,0.05};
        }
        sim.setExternalPhysicalExecution(true);

        PendingContextActionObservation pending;
        for(int minute=0;minute<10 && !pending.active;++minute){
            sim.step();
            for(const auto& resident:sim.world().characters){
                const auto candidate=sim.observePendingContextAction(resident.id);
                if(candidate.active && candidate.kind==ContextActionKind::Social){
                    pending=candidate;
                    break;
                }
            }
        }
        CHECK(pending.active);
        CHECK(pending.token!=0);
        CHECK(pending.targetResident!=0);

        Character* actor=findCharacter(sim,pending.actor);
        Character* target=findCharacter(sim,pending.targetResident);
        CHECK(actor!=nullptr && target!=nullptr);
        const std::size_t actorMemoryBefore=actor->memory.entries.size();
        const std::size_t targetMemoryBefore=target->memory.entries.size();
        const EmotionState actorEmotionBefore=actor->emotion;

        GridPos actorPos{};
        GridPos targetPos{};
        CHECK(sim.runtimePosition(pending.actor,actorPos));
        CHECK(sim.runtimePosition(pending.targetResident,targetPos));

        const ResidentPresentationObservation presentation=
            sim.observeResidentPresentation(pending.actor);
        CHECK(presentation.active);
        CHECK(presentation.kind==PresentationActionKind::Social);
        CHECK(presentation.socialIntent==pending.socialIntent);
        if(pending.socialIntent==SocialIntent::Avoid){
            CHECK(!presentation.hasTargetGrid);
            const bool separated=
                actorPos.x!=targetPos.x || actorPos.y!=targetPos.y;
            CHECK(presentation.phase==(
                separated
                    ? PresentationActionPhase::Idle
                    : PresentationActionPhase::Moving));
        }
        GridPos completionPos=targetPos;
        if(pending.socialIntent==SocialIntent::Avoid) completionPos.x+=1;

        CHECK(!sim.completeExternalContextAction(
            pending.actor,pending.token+1,completionPos));
        CHECK(sim.observePendingContextAction(pending.actor).active);
        CHECK(actor->memory.entries.size()==actorMemoryBefore);
        CHECK(target->memory.entries.size()==targetMemoryBefore);

        // Unfinished authoritative movement/context must survive save/restore.
        const SimulationStateSnapshot pendingSnapshot=sim.captureSnapshot();
        Simulation restored(1);
        std::string restoreError;
        CHECK(restored.restoreSnapshot(pendingSnapshot,&restoreError));
        CHECK(restoreError.empty());
        const auto restoredPending=
            restored.observePendingContextAction(pending.actor);
        CHECK(restoredPending.active);
        CHECK(restoredPending.token==pending.token);
        CHECK(restoredPending.kind==pending.kind);

        CHECK(sim.completeExternalContextAction(
            pending.actor,pending.token,completionPos));
        CHECK(!sim.observePendingContextAction(pending.actor).active);
        if(pending.socialIntent==SocialIntent::Avoid){
            const bool emotionChanged=
                actor->emotion.fear!=actorEmotionBefore.fear
                || actor->emotion.anxiety!=actorEmotionBefore.anxiety
                || actor->emotion.relief!=actorEmotionBefore.relief;
            CHECK(emotionChanged);
        }else{
            CHECK(target->memory.entries.size()>targetMemoryBefore);
        }
    }

    // Gather owns a real Core target. Resource/inventory mutation occurs only
    // after arrival ACK, never at decision time.
    {
        Simulation sim(4242001);
        sim.setupNewGame();
        sim.setExternalPhysicalExecution(true);
        CHECK(!sim.world().resourceNodes.empty());

        Character& actor=sim.world().characters.front();
        actor.needs={0.05,0.05,0.05,0.05,0.05};
        actor.personality.curiosity=1.0;
        actor.personality.openness=1.0;
        actor.personality.adaptability=1.0;
        actor.personality.patience=1.0;
        actor.civilization.gatheringSkill=1.0;
        for(std::size_t i=1;i<sim.world().characters.size();++i){
            sim.world().characters[i].alive=false;
            sim.world().characters[i].deathMinute=sim.world().minute;
        }

        const int resourcesBefore=totalResourceQuantity(sim.world());
        const int inventoryBefore=totalInventoryUnits(actor);

        sim.step();
        const PendingContextActionObservation pending=
            sim.observePendingContextAction(actor.id);
        CHECK(pending.active);
        CHECK(pending.kind==ContextActionKind::Civilization);
        CHECK(pending.civilizationIntent==CivilizationIntent::Gather);
        CHECK(pending.resourceNode!=0);
        CHECK(pending.hasSpatialTarget);
        CHECK(totalResourceQuantity(sim.world())==resourcesBefore);
        CHECK(totalInventoryUnits(actor)==inventoryBefore);

        GridPos wrong=pending.targetPos;
        wrong.x+=3;
        CHECK(!sim.completeExternalContextAction(actor.id,pending.token,wrong));
        CHECK(sim.observePendingContextAction(actor.id).active);
        CHECK(totalResourceQuantity(sim.world())==resourcesBefore);
        CHECK(totalInventoryUnits(actor)==inventoryBefore);

        CHECK(sim.completeExternalContextAction(
            actor.id,pending.token,pending.targetPos));
        CHECK(!sim.observePendingContextAction(actor.id).active);
        CHECK(totalResourceQuantity(sim.world())<resourcesBefore);
        CHECK(totalInventoryUnits(actor)>inventoryBefore);
    }

    // Direct-care children wait for a real caregiver interaction. ToiletAssist
    // changes bladder state and deposits waste only after the caregiver arrives.
    {
        Simulation sim(20202);
        sim.setupNewGame();
        SimulationStateSnapshot snapshot=sim.captureSnapshot();
        const CharacterId parentA=snapshot.world.characters[0].id;
        const CharacterId parentB=snapshot.world.characters[2].id;

        Character child;
        child.id=99;
        child.name="ContextBaby";
        child.sex=Sex::Female;
        child.hasBirthMinute=true;
        child.birthMinute=snapshot.world.minute;
        child.lifeStage=LifeStage::Baby;
        child.parentIds={parentA,parentB};
        child.civilization.character=child.id;
        child.needs={0.01,0.01,0.01,0.99,0.01};
        child.development.attachment=0.90;
        child.development.confidence=0.80;
        child.development.socialSkill=0.20;
        child.development.emotionalSecurity=0.90;
        child.development.health=1.0;
        applyLifeStageProfile(child,LifeStage::Baby);
        snapshot.world.characters.push_back(child);

        SimulationRuntimeSnapshot childRuntime;
        childRuntime.pos=snapshot.runtime[parentB].pos;
        snapshot.runtime.emplace(child.id,childRuntime);
        CHECK(snapshot.genealogy.registerBirth(child.id,parentA,parentB));
        for(CharacterId parent:{parentA,parentB}){
            Relationship& toChild=snapshot.relationships.getOrCreate(parent,child.id);
            toChild.affection=0.95;
            toChild.commitment=0.95;
            toChild.comfort=0.95;
            Relationship& toParent=snapshot.relationships.getOrCreate(child.id,parent);
            toParent.affection=0.95;
            toParent.comfort=0.95;
        }

        std::string error;
        CHECK(sim.restoreSnapshot(snapshot,&error));
        CHECK(error.empty());
        sim.setExternalPhysicalExecution(true);
        const double bladderBefore=findCharacter(sim,child.id)->needs.bladder;
        const std::size_t residueBefore=sim.world().environmentalResidues.all().size();

        sim.step();
        PendingContextActionObservation pending;
        for(CharacterId parent:{parentA,parentB}){
            const auto candidate=sim.observePendingContextAction(parent);
            if(candidate.active && candidate.kind==ContextActionKind::Parenting){
                pending=candidate;
                break;
            }
        }
        CHECK(pending.active);
        CHECK(pending.parentingAction==ParentingAction::ToiletAssist);
        CHECK(findCharacter(sim,child.id)->needs.bladder>=bladderBefore);
        CHECK(sim.world().environmentalResidues.all().size()==residueBefore);

        GridPos childPos{};
        CHECK(sim.runtimePosition(child.id,childPos));
        CHECK(sim.completeExternalContextAction(
            pending.actor,pending.token,childPos));
        CHECK(findCharacter(sim,child.id)->needs.bladder<bladderBefore);
        CHECK(sim.world().environmentalResidues.all().size()==residueBefore+1);
        CHECK(!sim.observePendingContextAction(pending.actor).active);

        // Real context completion, without any audit subscriber, must become
        // the caregiver's own durable experience. A second ACK is not another
        // lived success, and care remains authoritative rather than learned
        // away by a failed optional cognitive preference.
        Character* caregiver=findCharacter(sim,pending.actor);
        CHECK(caregiver!=nullptr);
        const double learned=learnedActionDisposition(
            *caregiver,"CoreContext:Parenting");
        CHECK(learned>1.0);
        CHECK(!sim.completeExternalContextAction(
            pending.actor,pending.token,childPos));
        CHECK(learnedActionDisposition(
            *caregiver,"CoreContext:Parenting")==learned);
    }

    // An ambiguous hunt target (an id collision across owning populations)
    // cancels the issued token, but only the hunt's own recorded approach
    // route belongs to that token. A newer unrelated route, an independent
    // physical plan, or a different arrival radius must survive the cancel.
    {
        Simulation sim(77,0,4);
        sim.setupNewGame();
        sim.setExternalPhysicalExecution(true);
        auto& w=sim.world();
        const CharacterId id=w.characters.front().id;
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
        CHECK(sim.runtimePosition(id,from));
        auto prey=huntPopulation(w.seed,chunkCoordForGrid(from));
        addHuntHare(prey,from);
        w.wildlifePopulations={prey};
        sim.step();
        const auto pending=sim.observePendingContextAction(id);
        CHECK(pending.active);
        CHECK(pending.civilizationIntent==CivilizationIntent::Hunt);
        const auto issued=sim.captureSnapshot();
        GridPos distant{},unrelated{};
        bool foundDistant=false,foundUnrelated=false;
        std::vector<GridPos> path;
        for(GridPos p : {GridPos{from.x+8,from.y},GridPos{from.x-8,from.y},
                         GridPos{from.x,from.y+8},GridPos{from.x,from.y-8}}){
            if(chunkCoordForGrid(p)==chunkCoordForGrid(from)
               &&coreGroundTraversable(w,p)
               &&buildCoreGroundRoute(w,from,p,1,path)&&path.size()>=4){
                distant=p;
                foundDistant=true;
                break;
            }
        }
        CHECK(foundDistant);
        for(int dx=-3;dx<=3 && !foundUnrelated;++dx){
            for(int dy=-3;dy<=3 && !foundUnrelated;++dy){
                const GridPos p{from.x+dx,from.y+dy};
                if((dx==0 && dy==0) || sameGridPos(p,distant) || sameGridPos(p,from)) continue;
                if(coreGroundTraversable(w,p) && buildCoreGroundRoute(w,from,p,0,path)){
                    unrelated=p;
                    foundUnrelated=true;
                }
            }
        }
        CHECK(foundUnrelated);
        // owner 0: the hunt's own radius-one approach route.
        // owner 1: an unrelated newer navigation target.
        // owner 2: an independent physical plan alongside the hunt token.
        // owner 3: the same endpoint with a different arrival radius.
        for(int owner=0;owner<4;++owner){
            auto fixture=issued;
            auto& r=fixture.runtime.at(id);
            auto& action=r.pendingContext;
            action.issuedMinute=fixture.world.minute;
            action.hasSpatialTarget=true;
            action.targetPos=distant;
            r.navigationTarget=owner==1?unrelated:distant;
            r.navigationHasTarget=true;
            r.navigationArrivalRadius=owner==3?0:1;
            r.navigationRoute={{from.x+1,from.y}};
            r.navigationRouteIndex=0;
            r.navigationArrived=false;
            r.navigationRouteFailed=false;
            if(owner==2){
                r.goal=Goal::Drink;
                r.plan={{ActionType::EmergencyUse,0,3}};
                r.actionIndex=0;
            }
            const std::size_t planBefore=r.plan.size();
            const Goal goalBefore=r.goal;
            Simulation probe(1);
            std::string error;
            CHECK(probe.restoreSnapshot(fixture,&error));
            CHECK(error.empty());
            probe.setExternalPhysicalExecution(true);
            // Restored valid animals cannot share an id across populations;
            // duplicate the live prey record only after validation to model
            // the ambiguous lookup this defensive branch cancels.
            CHECK(!probe.world().wildlifePopulations.empty());
            auto duplicate=probe.world().wildlifePopulations.front();
            duplicate.animals.clear();
            for(const auto& animal:probe.world().wildlifePopulations.front().animals)
                if(animal.id==action.civilization.resourceNode) duplicate.animals.push_back(animal);
            CHECK(!duplicate.animals.empty());
            probe.world().wildlifePopulations.push_back(duplicate);
            CHECK(!probe.completeExternalContextAction(id,action.token,from));
            const auto after=probe.captureSnapshot();
            const auto& result=after.runtime.at(id);
            CHECK(!result.pendingContext.active());
            CHECK(result.goal==goalBefore);
            CHECK(result.plan.size()==planBefore);
            if(owner==0){
                CHECK(!result.navigationHasTarget);
                CHECK(result.navigationRoute.empty());
            }else{
                CHECK(result.navigationHasTarget);
                CHECK(sameGridPos(result.navigationTarget,
                    owner==1?unrelated:distant));
                CHECK(result.navigationArrivalRadius==(owner==3?0:1));
                CHECK(result.navigationRoute.size()==1);
                CHECK(sameGridPos(result.navigationRoute.front(),
                    GridPos{from.x+1,from.y}));
                CHECK(result.navigationRouteIndex==0);
            }
            if(owner==2){
                CHECK(result.plan.size()==1);
                CHECK(result.plan.front().type==ActionType::EmergencyUse);
            }
            CHECK(after.world.characters.front().civilization.inventory.count(
                ItemKind::RawMaterial,MaterialKind::PlantFood)==0);
        }
    }


    // A restored legacy or crafted save can keep a Hunt token whose prey no
    // longer resolves while the resident already travels an independent route.
    // Native invalid-prey retirement clears only the hunt's own recorded
    // approach: an unrelated destination, a different arrival radius or an
    // independent physical plan survives with the token retired. A valid Hunt
    // token keeps hunting, and the retired state round-trips deterministically.
    {
        Simulation sim(77,0,4);
        sim.setupNewGame();
        sim.setExternalPhysicalExecution(true);
        auto& w=sim.world();
        const CharacterId id=w.characters.front().id;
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
        CHECK(sim.runtimePosition(id,from));
        auto prey=huntPopulation(w.seed,chunkCoordForGrid(from));
        addHuntHare(prey,from);
        w.wildlifePopulations={prey};
        sim.step();
        const auto pending=sim.observePendingContextAction(id);
        CHECK(pending.active);
        CHECK(pending.civilizationIntent==CivilizationIntent::Hunt);
        const auto issued=sim.captureSnapshot();
        GridPos distant{},unrelated{};
        bool foundDistant=false,foundUnrelated=false;
        std::vector<GridPos> path;
        for(GridPos p : {GridPos{from.x+8,from.y},GridPos{from.x-8,from.y},
                         GridPos{from.x,from.y+8},GridPos{from.x,from.y-8}}){
            if(coreGroundTraversable(w,p)
               &&buildCoreGroundRoute(w,from,p,1,path)&&path.size()>=4){
                distant=p;foundDistant=true;break;
            }
        }
        CHECK(foundDistant);
        for(int dx=-3;dx<=3 && !foundUnrelated;++dx){
            for(int dy=-3;dy<=3 && !foundUnrelated;++dy){
                const GridPos p{from.x+dx,from.y+dy};
                if((dx==0 && dy==0) || sameGridPos(p,distant) || sameGridPos(p,from)) continue;
                if(coreGroundTraversable(w,p) && buildCoreGroundRoute(w,from,p,0,path)){
                    unrelated=p;foundUnrelated=true;
                }
            }
        }
        CHECK(foundUnrelated);
        auto prepared=[&](){
            auto fixture=issued;
            for(auto& resident:fixture.world.characters)
                resident.needs={0.05,0.05,0.05,0.05,0.05};
            return fixture;
        };
        // A still-resolvable prey keeps the Hunt token and its own approach.
        {
            auto valid=prepared();
            auto& r=valid.runtime.at(id);
            r.pendingContext.issuedMinute=valid.world.minute;
            r.pendingContext.hasSpatialTarget=true;
            r.pendingContext.targetPos=from;
            r.navigationTarget=from;
            r.navigationHasTarget=true;
            r.navigationArrivalRadius=1;
            r.navigationRoute.clear();
            r.navigationRouteIndex=0;
            r.navigationArrived=false;
            r.navigationRouteFailed=false;
            r.plan.clear();
            r.actionIndex=0;
            r.goal=Goal::Idle;
            Simulation probe(1);
            std::string error;
            CHECK(probe.restoreSnapshot(valid,&error));
            CHECK(error.empty());
            probe.setExternalPhysicalExecution(false);
            probe.step();
            const auto after=probe.captureSnapshot();
            CHECK(after.runtime.at(id).pendingContext.active());
        }
        // owner 0: the hunt's own radius-one approach route.
        // owner 1: an unrelated newer navigation destination.
        // owner 2: an independent physical plan alongside the hunt token.
        // owner 3: the same endpoint with a different arrival radius.
        for(int owner=0;owner<4;++owner){
            auto fixture=prepared();
            auto& r=fixture.runtime.at(id);
            auto& action=r.pendingContext;
            action.issuedMinute=fixture.world.minute;
            action.hasSpatialTarget=true;
            action.targetPos=distant;
            action.civilization.resourceNode=123456789;
            r.navigationTarget=owner==1?unrelated:distant;
            r.navigationHasTarget=true;
            r.navigationArrivalRadius=owner==3?0:1;
            r.navigationRoute={{from.x+1,from.y}};
            r.navigationRouteIndex=0;
            r.navigationArrived=false;
            r.navigationRouteFailed=false;
            r.plan.clear();
            r.actionIndex=0;
            r.goal=Goal::Idle;
            if(owner==2){
                r.goal=Goal::Drink;
                r.plan={{ActionType::EmergencyUse,0,3}};
                r.actionIndex=0;
            }
            const std::size_t planBefore=r.plan.size();
            const Goal goalBefore=r.goal;
            Simulation probe(1);
            std::string error;
            CHECK(probe.restoreSnapshot(fixture,&error));
            CHECK(error.empty());
            probe.setExternalPhysicalExecution(false);
            probe.step();
            const auto after=probe.captureSnapshot();
            const auto& result=after.runtime.at(id);
            CHECK(!result.pendingContext.active());
            CHECK(result.goal==goalBefore);
            CHECK(result.plan.size()==planBefore);
            if(owner==0){
                CHECK(!result.navigationHasTarget);
                CHECK(result.navigationRoute.empty());
            }else{
                CHECK(result.navigationHasTarget);
                CHECK(sameGridPos(result.navigationTarget,owner==1?unrelated:distant));
                CHECK(result.navigationArrivalRadius==(owner==3?0:1));
                CHECK(result.navigationRoute.size()==1);
                CHECK(sameGridPos(result.navigationRoute.front(),GridPos{from.x+1,from.y}));
                CHECK(result.navigationRouteIndex==0);
            }
            if(owner==2) CHECK(result.plan.front().type==ActionType::EmergencyUse);
            CHECK(after.world.characters.front().civilization.inventory.count(
                ItemKind::RawMaterial,MaterialKind::PlantFood)==0);
            // Restore/re-encode determinism after the retirement.
            std::vector<std::uint8_t> saved;
            CHECK(encodeSimulationSnapshot(after,saved,&error));
            SimulationStateSnapshot reloaded;
            CHECK(decodeSimulationSnapshot(saved,reloaded,&error));
            Simulation restored(1);
            CHECK(restored.restoreSnapshot(reloaded,&error));
            restored.setExternalPhysicalExecution(false);
            Simulation direct(1);
            CHECK(direct.restoreSnapshot(after,&error));
            direct.setExternalPhysicalExecution(false);
            restored.step();
            direct.step();
            std::vector<std::uint8_t> restoredBytes,directBytes;
            CHECK(encodeSimulationSnapshot(restored.captureSnapshot(),restoredBytes,&error));
            CHECK(encodeSimulationSnapshot(direct.captureSnapshot(),directBytes,&error));
            CHECK(restoredBytes==directBytes);
        }
    }

    std::cout << "context action completion acknowledgement passed\n";
    return 0;
}
