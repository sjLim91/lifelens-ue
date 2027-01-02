#include <array>
#include <cmath>
#include <iostream>
#include <string>

#include "lifelens/Simulation.h"
#include "lifelens/CoreNavigation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/ResidentCognitiveCarePreference.h"
#include "lifelens/ResidentPredatorResponse.h"

using namespace lifelens;

#define CHECK(expr) do {     if(!(expr)){         std::cerr<<"CHECK failed: " #expr<<" line "<<__LINE__<<'\n';         return 1;     } } while(false)

static Character* findResident(Simulation& sim,CharacterId id)
{
    for(Character& resident:sim.world().characters){
        if(resident.id==id) return &resident;
    }
    return nullptr;
}

static int cognitiveCareChoiceTests()
{
    Simulation sim(909090);
    sim.setupNewGame();
    auto snap=sim.captureSnapshot();
    CHECK(snap.world.characters.size()>=2);
    const auto a=snap.world.characters[0].id;
    const auto b=snap.world.characters[1].id;
    auto& parentA=snap.world.characters[0];
    auto& parentB=snap.world.characters[1];

    // Two equally capable parents; the baseline uses the first valid
    // caregiver, while the single accepted AI intent can prefer the second.
    parentB.personality=parentA.personality;
    parentB.development=parentA.development;
    parentA.needs={0.02,0.02,0.02,0.02,0.02};
    parentB.needs=parentA.needs;
    parentA.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::PlantFood,5,0.8,1.0});
    parentB.civilization.inventory=parentA.civilization.inventory;

    Character child;
    child.id=998877;
    child.name="DependentChoice";
    child.sex=Sex::Female;
    child.alive=true;
    child.lifeStage=LifeStage::Toddler;
    child.hasBirthMinute=true;
    child.birthMinute=0;
    child.parentIds={a,b};
    child.civilization.character=child.id;
    applyLifeStageProfile(child,LifeStage::Toddler);
    child.needs={0.70,0.10,0.10,0.10,0.10};
    child.development.health=1.0;
    // Isolate physical feeding from a competing routine education opportunity.
    child.development.attachment=1.0;
    child.development.socialSkill=1.0;
    child.development.confidence=1.0;
    child.development.learningSupport=1.0;
    child.development.disciplineInternalization=1.0;
    snap.world.characters.push_back(child);
    CHECK(snap.genealogy.registerBirth(child.id,a,b));
    const GridPos home=snap.runtime[a].pos;
    snap.runtime[b].pos=home;
    SimulationRuntimeSnapshot babyRuntime;
    babyRuntime.pos=home;
    snap.runtime.emplace(child.id,babyRuntime);
    for(auto id:{a,b}){
        auto& runtime=snap.runtime[id];
        runtime.goal=Goal::Idle;
        runtime.plan.clear();
        runtime.pendingContext.clear();
        runtime.penaltyUntilMinute=0;
        auto& rel=snap.relationships.getOrCreate(id,child.id);
        rel.affection=0.9;
        rel.commitment=0.8;
        rel.comfort=0.9;
        rel.trust=0.9;
    }
    snap.world.minute=30;
    // Keep the real issued token pending until the external executor ACKs it.
    snap.world.externalPhysicalExecution=true;
    Simulation ordinary(909090);
    CHECK(ordinary.restoreSnapshot(snap));
    ordinary.step();
    const auto ordinaryA=ordinary.observePendingContextAction(a);
    const auto ordinaryB=ordinary.observePendingContextAction(b);
    const CharacterId baseline=ordinaryA.active
        &&ordinaryA.kind==ContextActionKind::Parenting ?a:
        (ordinaryB.active &&ordinaryB.kind==ContextActionKind::Parenting ?b:0);
    CHECK(baseline!=0);
    const CharacterId chosen=baseline==a?b:a;

    AcceptedCognitiveDecision thought;
    thought.actor=chosen;
    thought.target=child.id;
    thought.minute=snap.world.minute;
    thought.trigger=CognitiveTriggerKind::Reflection;
    thought.contextFingerprint=99221;
    thought.backendIdentity="local-model-test";
    thought.intent=CognitiveIntentKind::CareForDependent;
    thought.priority=1.0;
    thought.rationaleDigest="test-digest";
    CHECK(appendAcceptedCognitiveDecision(
        snap.acceptedCognitiveDecisions,thought,snap.world));
    CHECK(residentCognitiveCarePreference(
        snap.world,snap.acceptedCognitiveDecisions,
        snap.world.characters[baseline==a?0:1],child)==0.0);
    CHECK(residentCognitiveCarePreference(
        snap.world,snap.acceptedCognitiveDecisions,
        snap.world.characters[chosen==a?0:1],child)>0.0);
    Simulation selected(909090);
    CHECK(selected.restoreSnapshot(snap));
    Simulation replay(909090);
    CHECK(replay.restoreSnapshot(snap));
    selected.step();
    replay.step();
    const auto pending=selected.observePendingContextAction(chosen);
    CHECK(pending.active);
    CHECK(pending.kind==ContextActionKind::Parenting);
    CHECK(pending.targetResident==child.id);
    const auto& traces=selected.cognitiveCausalJournal();
    CHECK(!traces.empty() &&traces.back().accepted &&traces.back().origin.actor==chosen);
    CHECK(!traces.back().steps.empty() &&traces.back().steps.back().token==pending.token);
    CHECK(traces.back().steps.back().source==CognitiveTraceSource::Preference);
    CHECK(pending.token==
        replay.observePendingContextAction(chosen).token);
    const auto* liveChild=findResident(selected,child.id);
    CHECK(liveChild!=nullptr);
    CHECK(liveChild->needs.hunger>=0.65);
    CHECK(residentCognitiveCarePreference(
        selected.world(),snap.acceptedCognitiveDecisions,
        selected.world().characters[chosen==a?0:1],
        *liveChild)>0.0);

    const double hungerBefore=liveChild->needs.hunger;
    std::vector<CoreContextOutcomeEvent> verified;
    selected.onCoreContextOutcome([&](const CoreContextOutcomeEvent& event){
        verified.push_back(event);
    });
    CHECK(!selected.completeExternalContextAction(
        chosen,pending.token+1,home));
    CHECK(verified.empty()); // Wrong token cannot invent a result.
    CHECK(selected.completeExternalContextAction(chosen,pending.token,home));
    CHECK(replay.completeExternalContextAction(chosen,pending.token,home));
    CHECK(findResident(selected,child.id)->needs.hunger<hungerBefore);
    CHECK(verified.size()==1);
    CHECK(verified.front().actor==chosen);
    CHECK(verified.front().target==child.id);
    CHECK(verified.front().token==pending.token);
    CHECK(verified.front().kind==ContextActionKind::Parenting);
    CHECK(verified.front().code==CoreContextOutcomeCode::ParentingPerformed);
    CHECK(coreContextOutcomeActualSuccess(verified.front().code));
    CHECK(!coreContextOutcomeActualFailure(verified.front().code));
    CHECK(!selected.completeExternalContextAction(chosen,pending.token,home));
    CHECK(verified.size()==1); // No double credit for stale ACK.
    CHECK(selected.captureSnapshot().world.minute
        ==replay.captureSnapshot().world.minute);

    // The same person's newer unrelated idea cannot silently keep their
    // old preferred dependent target forever.
    thought.intent=CognitiveIntentKind::ExploreOpportunity;
    thought.target=0;
    auto changed=snap.acceptedCognitiveDecisions;
    changed.front()=thought;
    CHECK(residentCognitiveCarePreference(
        snap.world,changed,snap.world.characters[chosen==a?0:1],
        child)==0.0);
    return 0;
}

static int provisionMustMatchEmergency(SimulationStateSnapshot baseline,
    CharacterId childId,ResourceNodeId waterNode,GridPos home)
{
    // Orphan fallback: one adult has food only, another can actually collect
    // water if equipped. Neither adult can nurse this Baby.
    const auto child=std::find_if(baseline.world.characters.begin(),baseline.world.characters.end(),
        [&](const Character& character){return character.id==childId;});
    CHECK(child!=baseline.world.characters.end());
    child->needs={.50,.96,.20,.18,.15};
    std::vector<CharacterId> carers;
    for(auto& actor:baseline.world.characters){
        if(actor.id==childId) continue;
        actor.alive=!isParentOf(actor,*child);
        if(!actor.alive) continue;
        carers.push_back(actor.id);
        actor.civilization.inventory=Inventory{};
        auto& runtime=baseline.runtime.at(actor.id);
        runtime.pos=home;
        runtime.plan.clear();
        runtime.actionIndex=0;
        runtime.goal=Goal::Idle;
        auto& bond=baseline.relationships.getOrCreate(actor.id,childId);
        bond.affection=bond.commitment=bond.comfort=.95;
    }
    CHECK(carers.size()==2);
    const auto foodActor=carers[0],waterActor=carers[1];
    for(auto& node:baseline.world.resourceNodes){
        if(node.material==MaterialKind::Water && node.id!=waterNode){
            node.quantity=0;
            node.regenerationPerDay=0;
        }
    }
    const auto stock=[&](const World& world){
        const auto it=std::find_if(world.resourceNodes.begin(),world.resourceNodes.end(),
            [&](const ResourceNode& node){return node.id==waterNode;});
        return it==world.resourceNodes.end()?-1:it->quantity;
    };
    const int originalStock=stock(baseline.world);
    CHECK(originalStock>0);

    for(const bool canFetch:{true,false}){
        auto state=baseline;
        auto equip=[&](CharacterId owner,ItemKind kind,MaterialKind material){
            for(auto& actor:state.world.characters) if(actor.id==owner)
                actor.civilization.inventory.add({kind,material,1,.7,1});
        };
        equip(foodActor,ItemKind::RawMaterial,MaterialKind::PlantFood);
        if(canFetch) equip(waterActor,ItemKind::SimpleContainer,MaterialKind::Unknown);
        Simulation sim(707070),replay(707070);
        std::vector<std::uint8_t> source;
        std::string error;
        SimulationStateSnapshot decoded;
        CHECK(encodeSimulationSnapshot(state,source,&error));
        CHECK(decodeSimulationSnapshot(source,decoded,&error));
        CHECK(sim.restoreSnapshot(state,&error) && replay.restoreSnapshot(decoded,&error));
        std::vector<CoreContextOutcomeEvent> feed;
        sim.onCoreContextOutcome([&](const CoreContextOutcomeEvent& event){
            if(event.kind==ContextActionKind::Parenting
                && event.code==CoreContextOutcomeCode::ParentingPerformed
                && event.target==childId) feed.push_back(event);
        });
        auto step=[&](){
            sim.step();
            replay.step();
            std::vector<std::uint8_t> a,b;
            return encodeSimulationSnapshot(sim.captureSnapshot(),a)
                && encodeSimulationSnapshot(replay.captureSnapshot(),b) && a==b;
        };
        CHECK(step());
        const auto route=sim.observePendingContextAction(waterActor);
        const bool matchingRoute=route.active && route.kind==ContextActionKind::Civilization
            && route.civilizationIntent==CivilizationIntent::Gather
            && route.material==MaterialKind::Water && route.resourceNode==waterNode;
        const double thirst=findResident(sim,childId)->needs.thirst;
        CHECK(thirst>=.96);
        CHECK(matchingRoute==canFetch);
        if(!canFetch){
            CHECK(feed.size()==1 && feed.front().actor==foodActor);
            CHECK(stock(sim.world())==originalStock);
            continue;
        }
        CHECK(feed.empty());
        bool acquired=false,delivered=false;
        for(int minute=0;minute<150 && !delivered;++minute){
            CHECK(step());
            if(portableWaterCount(findResident(sim,waterActor)->civilization.inventory)>0){
                CHECK(stock(sim.world())<originalStock);
                acquired=true;
            }
            delivered=std::any_of(feed.begin(),feed.end(),[&](const CoreContextOutcomeEvent& e){
                return e.actor==waterActor && e.token!=0;
            }) && findResident(sim,childId)->needs.thirst<thirst-.3;
        }
        CHECK(acquired && delivered);
        CHECK(stock(sim.world())==originalStock-1);
        CHECK(portableWaterCount(findResident(sim,waterActor)->civilization.inventory)==0);
    }
    return 0;
}

static int provenIsolatedProvisionFallback()
{
    // Real, unedited seed42 geometry. The full radius-1 interaction
    // neighborhood is inside one dry chunk; all four exit chunks are wet.
    // This is not a general assertion about a bounded route solver failure.
    Simulation origin(42);origin.setupNewGame();
    auto baseline=origin.captureSnapshot();
    const GridPos home{-2624,-3968},island{-2640,-4016},delayed{-2608,-3968};
    const auto targetChunk=chunkCoordForGrid(island);
    CHECK(coreGroundTraversable(baseline.world,island));
    const auto local=chunkLocalGrid(island);
    CHECK(local.x>0 && local.y>0
          && local.x+1<WorldChunkSpanGridCells && local.y+1<WorldChunkSpanGridCells);
    CHECK(!(chunkCoordForGrid(home)==targetChunk));
    for(const ChunkCoord adjacent:std::vector<ChunkCoord>{
            {targetChunk.x+1,targetChunk.y},{targetChunk.x-1,targetChunk.y},
            {targetChunk.x,targetChunk.y+1},{targetChunk.x,targetChunk.y-1}}){
        const GroundWaterAdmission ground(baseline.world.genesisIdentity(),adjacent);
        const auto corner=chunkOriginGrid(adjacent);
        for(int x=0;x<WorldChunkSpanGridCells;++x)
            for(int y=0;y<WorldChunkSpanGridCells;++y)
                CHECK(!ground.allows({corner.x+x,corner.y+y}));
    }
    std::vector<GridPos> route;
    CHECK(!buildCoreGroundRoute(baseline.world,home,island,1,route));
    CHECK(buildCoreGroundRoute(baseline.world,home,delayed,1,route));
    CHECK(route.size()>=14);

    const auto parent1=baseline.world.characters[0].id;
    const auto parent2=baseline.world.characters[1].id;
    const auto helper=baseline.world.characters[2].id;
    const auto other=baseline.world.characters[3].id;
    for(auto& r:baseline.world.characters){
        r.alive=r.id==helper || r.id==other;
        if(!r.alive) r.deathMinute=baseline.world.minute;
        r.needs={.04,.04,.04,.04,.04};
        r.civilization.inventory=Inventory{};
        auto& rt=baseline.runtime.at(r.id);
        rt.pos=home;rt.goal=Goal::Idle;rt.plan.clear();rt.actionIndex=0;
        rt.pendingContext.clear();
    }
    baseline.world.wildlifeEnabled=false;
    baseline.world.facilities.clear();baseline.world.storageSites.clear();
    baseline.world.primitiveSanitationSites.clear();
    for(auto& n:baseline.world.resourceNodes){
        if(n.material!=MaterialKind::PlantFood && n.material!=MaterialKind::Water) continue;
        n.quantity=0;n.regenerationPerDay=0;
    }
    Character child;
    child.id=9001;child.name="IsolatedProvisionChild";child.sex=Sex::Female;
    child.hasBirthMinute=true;child.birthMinute=baseline.world.minute;
    child.lifeStage=LifeStage::Baby;child.parentIds={parent1,parent2};
    child.civilization.character=child.id;child.development.health=1.0;
    applyLifeStageProfile(child,LifeStage::Baby);
    baseline.world.characters.push_back(child);
    CHECK(baseline.genealogy.registerBirth(child.id,parent1,parent2));
    baseline.runtime[child.id].pos=home;
    for(const auto id:{helper,other}){
        auto& bond=baseline.relationships.getOrCreate(id,child.id);
        bond.affection=bond.commitment=bond.comfort=.95;
    }

    const auto add=[&](Inventory& inventory,MaterialKind material){
        if(material==MaterialKind::Water)
            inventory.add({ItemKind::SimpleContainer,MaterialKind::Unknown,1,.7,1});
        inventory.add({ItemKind::RawMaterial,material,1,.7,1});
    };
    const auto stock=[](const Inventory& inv,MaterialKind material){
        return material==MaterialKind::Water ? portableWaterCount(inv)
            : inv.count(ItemKind::RawMaterial,material);
    };
    for(const auto principal:{MaterialKind::Water,MaterialKind::PlantFood}){
        const bool waterDominant=principal==MaterialKind::Water;
        const auto complement=waterDominant ? MaterialKind::PlantFood : MaterialKind::Water;
        for(const bool isolated:{true,false}){
            auto state=baseline;
            state.world.characters.back().needs=waterDominant
                ?Needs{.80,.96,.10,.10,.10}:Needs{.96,.80,.10,.10,.10};
            auto& carrier=state.world.characters[2];
            CHECK(carrier.id==helper);
            add(carrier.civilization.inventory,complement);
            StorageSite reserve;
            reserve.id=99001;reserve.pos=isolated?island:delayed;
            add(reserve.inventory,principal);
            state.world.storageSites.push_back(reserve);
            // A load-bearing artifact allows its owner to drink in place; it
            // cannot be moved out of storage as a loaded ordinary vessel.
            const bool twoSources=waterDominant && !isolated;
            if(twoSources){
                StorageSite closer;
                closer.id=99002;
                closer.pos={delayed.x-2,delayed.y};
                PhysicalArtifact bowl;
                bowl.id=9003;
                bowl.creator=helper;
                bowl.createdMinute=state.world.minute;
                bowl.design.parts.push_back({MaterialKind::Clay,ArtifactShape::Bowl,
                    ArtifactJoint::Integral,3});
                bowl.durability=measureArtifact(bowl.design).durability;
                closer.inventory.artifacts.push_back(bowl);
                closer.inventory.add({ItemKind::RawMaterial,MaterialKind::Water,1,.7,1});
                state.world.storageSites.push_back(closer);
            }
            std::vector<std::uint8_t> original;
            SimulationStateSnapshot decoded;
            CHECK(encodeSimulationSnapshot(state,original));
            CHECK(decodeSimulationSnapshot(original,decoded));
            Simulation sim(42),replay(42);
            CHECK(sim.restoreSnapshot(state) && replay.restoreSnapshot(decoded));
            int passes=0;
            sim.onCoreContextOutcome([&](const auto& e){
                if(e.target==child.id && e.actor==helper
                   && e.code==CoreContextOutcomeCode::ParentingPerformed
                   && sim.observePendingContextAction(e.actor).parentingAction==ParentingAction::Feed)
                    ++passes;
            });
            std::uint64_t initialToken=0;
            for(int t=0;t<12;++t){
                sim.step();replay.step();
                if(!isolated){
                    int matching=0;
                    for(const auto id:{helper,other}){
                        const auto pending=sim.observePendingContextAction(id);
                        if(!pending.active || pending.kind!=ContextActionKind::Civilization
                           || pending.civilizationIntent!=CivilizationIntent::Retrieve
                           || pending.material!=principal) continue;
                        if(!initialToken) initialToken=pending.token;
                        CHECK(pending.token==initialToken);
                        CHECK(pending.hasSpatialTarget && pending.storage==reserve.id && sameGridPos(pending.targetPos,delayed));
                        ++matching;
                    }
                    CHECK(matching==1);
                }
            }
            const auto* cared=findResident(sim,child.id);
            const auto* actualHelper=findResident(sim,helper);
            CHECK(cared!=nullptr && actualHelper!=nullptr);
            CHECK(passes==(isolated?1:0));
            CHECK(stock(actualHelper->civilization.inventory,complement)==(isolated?0:1));
            CHECK(stock(sim.world().storageSites.front().inventory,principal)==1);
            CHECK(waterDominant?cared->needs.thirst>=.96:cared->needs.hunger>=.96);
            const double supplement=waterDominant?cared->needs.hunger:cared->needs.thirst;
            CHECK(isolated?supplement<.50:supplement>=.80);
            if(twoSources){
                for(int t=12;t<80;++t){sim.step();replay.step();}
                const auto& usable=sim.world().storageSites.front().inventory;
                const auto& immovable=sim.world().storageSites.back().inventory;
                CHECK(passes==1);
                CHECK(rawWaterUnitCount(usable)==0);
                CHECK(usable.count(ItemKind::SimpleContainer,MaterialKind::Unknown,true)==0);
                CHECK(rawWaterUnitCount(immovable)==1);
                CHECK(immovable.artifacts.size()==1 && immovable.artifacts.front().id==9003);
                CHECK(findResident(sim,child.id)->needs.thirst<.80);
            }
            std::vector<std::uint8_t> a,b;
            CHECK(encodeSimulationSnapshot(sim.captureSnapshot(),a));
            CHECK(encodeSimulationSnapshot(replay.captureSnapshot(),b));
            CHECK(a==b);
        }
    }
    return 0;
}


// Native-only late settlement: the production midnight food ledger, not an
// external hold, an injected token or an inventory edit, removes the resource
// between actual issue and actual arrival.
static int nativeFeedSettlementAcrossMidnight()
{
    constexpr std::uint64_t Seed=707070;
    constexpr CharacterId Baby=9091;
    constexpr int IssuedMinute=24*60-5;
    constexpr int Midnight=24*60;
    enum class Provision { RetainedFood, SpoilingFood, WaterOnly };
    struct AdultCosts { double sleep=0,bladder=0,hygiene=0,stress=0; };
    struct Outcome {
        int minute=-1,success=0,rejected=0;
        CharacterId caregiver=0;
        std::uint64_t token=0;
        GridPos position{},target{};
        AdultCosts costs{},atTickStart{};
        double childHunger=0,childThirst=0,childAttachment=0;
        int food=0,water=0,emptyContainers=0;
        bool reverseBond=false;
    };
    const auto food=[](const Character& actor){
        return actor.civilization.inventory.count(
            ItemKind::RawMaterial,MaterialKind::PlantFood);
    };
    const auto costs=[](const Character& actor){
        return AdultCosts{actor.needs.sleep,actor.needs.bladder,
            actor.needs.hygiene,actor.development.stress};
    };
    const auto needsStep=[](const Outcome& out){
        return AdultCosts{out.costs.sleep-out.atTickStart.sleep,
            out.costs.bladder-out.atTickStart.bladder,
            out.costs.hygiene-out.atTickStart.hygiene,
            out.costs.stress-out.atTickStart.stress};
    };
    const auto approximately=[](double a,double b){return std::abs(a-b)<1e-8;};
    const auto run=[&](Provision provision,Outcome& output)->int {
        Simulation sim(Seed,0,4),replay(Seed,0,4);
        sim.setupNewGame();
        auto input=sim.captureSnapshot();
        auto& world=input.world;
        world.minute=IssuedMinute;
        const auto parentA=world.characters.at(0).id;
        const auto carer=world.characters.at(1).id;
        const GridPos home=input.runtime.at(carer).pos;
        CHECK(coreGroundTraversable(world,home));
        const bool waterOnly=provision==Provision::WaterOnly;
        const bool spoils=provision==Provision::SpoilingFood;
        for(auto& resident:world.characters){
            resident.alive=resident.id==carer;
            resident.needs={.03,.03,.03,.03,.03};
            resident.civilization.inventory=Inventory{};
            if(resident.id!=carer) continue;
            if(waterOnly){
                resident.civilization.inventory.add(
                    {ItemKind::SimpleContainer,MaterialKind::Unknown,1,.7,1});
                resident.civilization.inventory.add(
                    {ItemKind::RawMaterial,MaterialKind::Water,1,.7,1});
            }else{
                resident.civilization.inventory.add(
                    {ItemKind::RawMaterial,MaterialKind::PlantFood,1,spoils?.10:.50,1});
            }
        }
        world.storageSites.clear();
        world.primitiveSanitationSites.clear();
        GridPos target{};
        bool found=false;
        // Chebyshev radius 1 accepts diagonal contact. Starting >= 8
        // cells away along one axis requires >=7 real steps to arrive,
        // while only 5 movement ticks are available before midnight.
        for(const int distance:{8,9,10,11,12}){
            const std::array<GridPos,4> sites{{
                {home.x+distance,home.y},{home.x-distance,home.y},
                {home.x,home.y+distance},{home.x,home.y-distance}}};
            for(const GridPos site:sites){
                std::vector<GridPos> route;
                if(coreGroundTraversable(world,site)
                    && buildCoreGroundRoute(world,home,site,1,route)
                    && route.size()>=7 && route.size()<=12){
                    target=site;
                    found=true;
                    break;
                }
            }
            if(found) break;
        }
        CHECK(found);
        Character baby;
        baby.id=Baby; baby.name="NativeMidnightFeed";
        baby.hasBirthMinute=true; baby.birthMinute=IssuedMinute;
        baby.alive=true; baby.lifeStage=LifeStage::Baby;
        baby.parentIds={parentA,carer}; baby.civilization.character=Baby;
        baby.needs=waterOnly?Needs{.05,.96,.10,.10,.10}:Needs{.96,.05,.10,.10,.10};
        baby.development.health=1.0; baby.development.attachment=.4;
        applyLifeStageProfile(baby,LifeStage::Baby);
        world.characters.push_back(baby);
        SimulationRuntimeSnapshot childRuntime;
        childRuntime.pos=target;
        input.runtime.emplace(Baby,childRuntime);
        CHECK(input.genealogy.registerBirth(Baby,parentA,carer));
        CHECK(sim.restoreSnapshot(input) && !sim.world().externalPhysicalExecution);
        const auto* initialAdult=findResident(sim,carer);
        const auto* initialChild=findResident(sim,Baby);
        CHECK(initialAdult && initialChild);
        CHECK(!nursingCareAvailable(sim.births(),*initialAdult,*initialChild,IssuedMinute));
        CHECK(!sim.relationships().find(Baby,carer));
        std::vector<std::uint8_t> original;
        CHECK(encodeSimulationSnapshot(sim.captureSnapshot(),original));
        SimulationStateSnapshot reloaded;
        CHECK(decodeSimulationSnapshot(original,reloaded) && replay.restoreSnapshot(reloaded));
        const auto step=[&](){
            sim.step();
            replay.step();
            std::vector<std::uint8_t> direct,reopened;
            return encodeSimulationSnapshot(sim.captureSnapshot(),direct)
                && encodeSimulationSnapshot(replay.captureSnapshot(),reopened)
                && direct==reopened;
        };
        CHECK(step());
        const auto issued=sim.observePendingContextAction(carer);
        CHECK(issued.active && issued.kind==ContextActionKind::Parenting
            && issued.parentingAction==ParentingAction::Feed && issued.targetResident==Baby
            && issued.issuedMinute==IssuedMinute && issued.hasSpatialTarget
            && sameGridPos(issued.targetPos,target));
        output.caregiver=carer; output.token=issued.token; output.target=target;
        const double startingAttachment=findResident(sim,Baby)->development.attachment;
        AdultCosts atTickStart;
        int routeFailure=0,selfPreemption=0;
        sim.onEvent([&](const std::string& line){
            routeFailure+=line.find("context action route failed")!=std::string::npos;
            selfPreemption+=line.find("preempted current activity for critical survival need")!=std::string::npos;
        });
        sim.onCoreContextOutcome([&](const CoreContextOutcomeEvent& e){
            if(e.actor!=carer||e.target!=Baby||e.token!=issued.token
                ||e.kind!=ContextActionKind::Parenting)return;
            const bool success=e.code==CoreContextOutcomeCode::ParentingPerformed;
            const bool failure=e.code==CoreContextOutcomeCode::ParentingRejected;
            if(!success&&!failure)return;
            output.success+=success; output.rejected+=failure;
            output.minute=sim.world().minute;
            sim.runtimePosition(carer,output.position);
            const auto& adult=*findResident(sim,carer);
            const auto& child=*findResident(sim,Baby);
            output.costs=costs(adult);
            output.atTickStart=atTickStart;
            output.childHunger=child.needs.hunger;
            output.childThirst=child.needs.thirst;
            output.childAttachment=child.development.attachment;
            output.food=food(adult);
            output.water=portableWaterCount(adult.civilization.inventory);
            output.emptyContainers=emptySimpleContainerCount(adult.civilization.inventory);
            output.reverseBond=sim.relationships().find(Baby,carer)!=nullptr;
        });
        bool observedPhysicalProgress=false;
        while(sim.world().minute<Midnight){
            const auto* adult=findResident(sim,carer);
            CHECK(adult && food(*adult)==(waterOnly?0:1));
            CHECK(portableWaterCount(adult->civilization.inventory)==(waterOnly?1:0));
            atTickStart=costs(*adult);
            CHECK(step());
            GridPos actual{};
            CHECK(sim.runtimePosition(carer,actual) && !gridWithinRadius(actual,target,1));
            observedPhysicalProgress=observedPhysicalProgress||!sameGridPos(actual,home);
            CHECK(sim.observePendingContextAction(carer).token==issued.token
                && output.success==0 && output.rejected==0);
        }
        CHECK(observedPhysicalProgress && sim.world().minute==Midnight);
        const auto* atBoundary=findResident(sim,carer);
        CHECK(atBoundary);
        CHECK(food(*atBoundary)==(spoils||waterOnly?0:1));
        CHECK(portableWaterCount(atBoundary->civilization.inventory)==(waterOnly?1:0));
        if(!spoils&&!waterOnly){
            CHECK(approximately(atBoundary->civilization.inventory.averagePlantFoodFreshness(),.415));
        }
        // Capture the actual native resolution of the ORIGINAL token before
        // its existing 45-minute parenting expiry, not a later retry.
        while(output.minute<0 && sim.world().minute<IssuedMinute+45){
            CHECK(sim.observePendingContextAction(carer).token==issued.token);
            atTickStart=costs(*findResident(sim,carer));
            CHECK(step());
        }
        CHECK(routeFailure==0 && selfPreemption==0);
        CHECK(output.minute>=Midnight && output.minute<IssuedMinute+45
            && gridWithinRadius(output.position,target,1)
            && sim.observePendingContextAction(carer).token!=issued.token);
        CHECK(output.success==(spoils?0:1) && output.rejected==(spoils?1:0));
        CHECK(output.food==0 && output.water==0
            && output.emptyContainers==(waterOnly?1:0));
        if(spoils){
            CHECK(output.childHunger>=.96 && output.childAttachment==startingAttachment
                && !output.reverseBond);
        }else{
            CHECK((waterOnly?output.childThirst:output.childHunger)<.65
                && output.childAttachment>startingAttachment && output.reverseBond);
            CHECK((waterOnly?output.childHunger:output.childThirst)>=.05);
        }
        CHECK(findResident(sim,Baby)->alive);
        return 0;
    };
    Outcome paidFood, spoiled, paidWater;
    CHECK(run(Provision::RetainedFood,paidFood)==0);
    CHECK(run(Provision::SpoilingFood,spoiled)==0);
    CHECK(run(Provision::WaterOnly,paidWater)==0);
    for(const auto& paid:{paidFood,paidWater}){
        CHECK(paid.caregiver==spoiled.caregiver && paid.minute==spoiled.minute
            && sameGridPos(paid.target,spoiled.target)
            && sameGridPos(paid.position,spoiled.position));
        // Remove normal same-step need/stress drift by matching the rejected
        // arm at the same minute, authority, and physical position.
        const auto p=needsStep(paid), r=needsStep(spoiled);
        CHECK(approximately(p.sleep-r.sleep,.018)
            && approximately(p.bladder-r.bladder,.008)
            && approximately(p.hygiene-r.hygiene,.005)
            && approximately(p.stress-r.stress,.006));
    }
    return 0;
}

int main()
{
    CHECK(nativeFeedSettlementAcrossMidnight()==0);
    CHECK(provenIsolatedProvisionFallback()==0);
    CHECK(cognitiveCareChoiceTests()==0);
    Simulation sim(707070);
    sim.setupNewGame();
    SimulationStateSnapshot snapshot=sim.captureSnapshot();
    CHECK(snapshot.world.characters.size()>=2);

    const CharacterId gestationalParent=snapshot.world.characters[0].id;
    const CharacterId caregiver=snapshot.world.characters[1].id;

    // Keep exactly one living biological caregiver. It is deliberately not
    // the gestational parent, so this scenario must use real carried water.
    for(Character& resident:snapshot.world.characters){
        resident.needs={0.05,0.05,0.05,0.05,0.05};
        if(resident.id!=caregiver){
            resident.alive=false;
        }
    }
    Character* caregiverSnapshot=nullptr;
    for(Character& resident:snapshot.world.characters){
        if(resident.id==caregiver){
            caregiverSnapshot=&resident;
            break;
        }
    }
    CHECK(caregiverSnapshot!=nullptr);
    caregiverSnapshot->civilization.inventory.add({
        ItemKind::SimpleContainer,
        MaterialKind::Unknown,
        1,
        0.70,
        1.0
    });
    CHECK(emptySimpleContainerCount(
        caregiverSnapshot->civilization.inventory)==1);

    ResourceNodeId waterNode=0;
    GridPos waterAccess{};
    for(const ResourceNode& node:snapshot.world.resourceNodes){
        if(node.material!=MaterialKind::Water || node.quantity<=0) continue;
        if(resolveCivilizationResourceAccessGridPosition(
            snapshot.world,node.id,waterAccess)){
            waterNode=node.id;
            break;
        }
    }
    CHECK(waterNode!=0);

    const GridPos childHome{
        waterAccess.x+6,
        waterAccess.y
    };
    snapshot.runtime[caregiver].pos=childHome;
    snapshot.runtime[caregiver].goal=Goal::Idle;
    snapshot.runtime[caregiver].plan.clear();
    snapshot.runtime[caregiver].plan.push_back(
        {ActionType::Idle,0,120});

    Character child;
    child.id=9001;
    child.name="CarePriorityBaby";
    child.sex=Sex::Female;
    child.alive=true;
    child.hasBirthMinute=true;
    child.birthMinute=snapshot.world.minute;
    child.lifeStage=LifeStage::Baby;
    child.parentIds={gestationalParent,caregiver};
    child.civilization.character=child.id;
    child.needs={0.10,0.96,0.10,0.10,0.10};
    child.development.health=1.0;
    child.development.attachment=0.70;
    child.development.emotionalSecurity=0.70;
    applyLifeStageProfile(child,LifeStage::Baby);
    snapshot.world.characters.push_back(child);

    SimulationRuntimeSnapshot childRuntime;
    childRuntime.pos=childHome;
    snapshot.runtime.emplace(child.id,childRuntime);
    CHECK(snapshot.genealogy.registerBirth(
        child.id,gestationalParent,caregiver));

    auto& caregiverToChild=
        snapshot.relationships.getOrCreate(
            caregiver,child.id);
    caregiverToChild.affection=0.92;
    caregiverToChild.commitment=0.90;
    caregiverToChild.comfort=0.88;
    auto& childToCaregiver=
        snapshot.relationships.getOrCreate(
            child.id,caregiver);
    childToCaregiver.affection=0.80;
    childToCaregiver.comfort=0.82;

    std::string error;
    CHECK(provisionMustMatchEmergency(snapshot,child.id,waterNode,childHome)==0);
    CHECK(sim.restoreSnapshot(snapshot,&error));
    CHECK(error.empty());
    sim.setExternalPhysicalExecution(true);

    // Critical direct care must preempt the caregiver's low-priority plan and
    // schedule physical water acquisition. The child remains at home.
    sim.step();
    PendingContextActionObservation fetch=
        sim.observePendingContextAction(caregiver);
    CHECK(fetch.active);
    CHECK(fetch.kind==ContextActionKind::Civilization);
    CHECK(fetch.civilizationIntent==CivilizationIntent::Gather);
    CHECK(fetch.material==MaterialKind::Water);
    CHECK(fetch.resourceNode==waterNode);
    CHECK(fetch.hasSpatialTarget);
    CHECK(fetch.targetPos.x==waterAccess.x);
    CHECK(fetch.targetPos.y==waterAccess.y);

    GridPos childPos{};
    CHECK(sim.runtimePosition(child.id,childPos));
    CHECK(childPos.x==childHome.x && childPos.y==childHome.y);

    CHECK(sim.completeExternalContextAction(
        caregiver,fetch.token,fetch.targetPos));
    Character* liveCaregiver=findResident(sim,caregiver);
    CHECK(liveCaregiver!=nullptr);
    CHECK(portableWaterCount(
        liveCaregiver->civilization.inventory)==1);
    CHECK(sim.runtimePosition(child.id,childPos));
    CHECK(childPos.x==childHome.x && childPos.y==childHome.y);

    // The five-minute emergency cadence should now send the caregiver back to
    // the child and Feed using the carried water.
    for(int i=0;i<5;++i) sim.step();
    PendingContextActionObservation feed=
        sim.observePendingContextAction(caregiver);
    CHECK(feed.active);
    CHECK(feed.kind==ContextActionKind::Parenting);
    CHECK(feed.targetResident==child.id);
    CHECK(feed.parentingAction==ParentingAction::Feed);
    CHECK(feed.hasSpatialTarget);
    CHECK(feed.targetPos.x==childHome.x);
    CHECK(feed.targetPos.y==childHome.y);

    Character* liveChild=findResident(sim,child.id);
    CHECK(liveChild!=nullptr);
    // Same actually issued Feed reaches the child after compatible need has
    // disappeared. An available water unit must not cause a fake completion.
    Simulation late(1);CHECK(late.restoreSnapshot(sim.captureSnapshot()));
    auto* lateChild=findResident(late,child.id);
    auto* lateCaregiver=findResident(late,caregiver);
    CHECK(lateChild&&lateCaregiver);
    lateChild->needs.hunger=.05;lateChild->needs.thirst=.05;
    const auto beforeAttachment=lateChild->development.attachment;
    const auto beforeSleep=lateCaregiver->needs.sleep;
    int latePerformed=0;
    late.onCoreContextOutcome([&](const auto& e){
        if(e.token==feed.token&&e.code==CoreContextOutcomeCode::ParentingPerformed)++latePerformed;
    });
    CHECK(!late.completeExternalContextAction(caregiver,feed.token,childHome));
    CHECK(latePerformed==0);
    CHECK(portableWaterCount(lateCaregiver->civilization.inventory)==1);
    CHECK(lateChild->needs.thirst==.05&&lateChild->development.attachment==beforeAttachment);
    CHECK(lateCaregiver->needs.sleep==beforeSleep);
    const double thirstBefore=liveChild->needs.thirst;
    CHECK(sim.completeExternalContextAction(
        caregiver,feed.token,childHome));
    CHECK(liveChild->needs.thirst<thirstBefore);
    CHECK(portableWaterCount(
        liveCaregiver->civilization.inventory)==0);

    // A gestational parent can nurse a Baby without inventing carried water.
    Character nursingParent=*liveCaregiver;
    nursingParent.id=42;
    Character nursingBaby=*liveChild;
    nursingBaby.id=43;
    nursingBaby.parentIds={42,44};
    nursingBaby.lifeStage=LifeStage::Baby;
    CHECK(nursingCareAvailable(nursingParent,nursingBaby));
    nursingBaby.parentIds={44,42};
    CHECK(!nursingCareAvailable(nursingParent,nursingBaby));

    // Actual admission and receipt: food can be held while only thirst is
    // urgent. At the existing .05 intake threshold it is not a Feed.
    for(int lane=0;lane<4;++lane){
        Simulation trial(707070,0,4);trial.setupNewGame();
        auto input=trial.captureSnapshot();auto& w=input.world;
        const auto parentA=w.characters[0].id, parentB=w.characters[1].id;
        constexpr CharacterId babyId=9001;
        for(auto& c:w.characters){
            c.alive=c.id==parentB;c.needs={.03,.03,.03,.03,.03};
        }
        auto& carer=w.characters[1];carer.civilization.inventory=Inventory{};
        w.storageSites.clear();
        if(lane!=3)
            carer.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::PlantFood,1,.7,1});
        if(lane==2){
            carer.civilization.inventory.add({ItemKind::SimpleContainer,MaterialKind::Unknown,1,.7,1});
            carer.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Water,1,.7,1});
        }
        Character baby;baby.id=babyId;baby.name="ProvisionAuditBaby";baby.alive=true;
        baby.hasBirthMinute=true;baby.birthMinute=w.minute;baby.lifeStage=LifeStage::Baby;
        baby.parentIds={parentA,parentB};baby.civilization.character=babyId;
        baby.needs={lane==1?.80:.05,lane==1?.05:.96,.02,.02,.02};
        baby.development.health=1;applyLifeStageProfile(baby,LifeStage::Baby);
        w.characters.push_back(baby);
        SimulationRuntimeSnapshot runtime;
        runtime.pos=input.runtime.at(parentB).pos;input.runtime.emplace(babyId,runtime);
        CHECK(input.genealogy.registerBirth(babyId,parentA,parentB));
        CHECK(trial.restoreSnapshot(input));
        int feeds=0;
        trial.onEvent([&](const std::string& line){
            if(line.find("cared for ProvisionAuditBaby -> Feed")!=std::string::npos)++feeds;
        });
        trial.step();
        const auto* fed=findResident(trial,babyId);
        const auto* adult=findResident(trial,parentB);
        CHECK(fed&&adult);
        CHECK(feeds==((lane==1||lane==2)?1:0));
        CHECK(adult->civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::PlantFood)
            ==((lane==0||lane==2)?1:0));
        CHECK(portableWaterCount(adult->civilization.inventory)==0);
        if(lane==1)CHECK(fed->needs.hunger<.5&&fed->needs.thirst>=.05);
        else if(lane==2)CHECK(fed->needs.thirst<.66&&fed->needs.hunger>=.05);
        else CHECK(fed->needs.thirst>=.96&&fed->needs.hunger>=.05);
    }

    // Physical critical intake can outrank hygiene alone. Test nursing
    // and one carried water unit, not an invented resource or pending ACK.
    for(int lane=0;lane<6;++lane){
        Simulation source(707070,0,4);source.setupNewGame();
        auto state=source.captureSnapshot();
        auto& w=state.world;
        const CharacterId a=w.characters[0].id,b=w.characters[1].id;
        const CharacterId carer=lane==0||lane==3 ? a : b;
        constexpr CharacterId childId=9091;
        for(auto& c:w.characters){
            c.alive=c.id==carer;
            c.needs={.03,.03,.03,.03,.03};
            c.civilization.inventory=Inventory{};
            if(c.id==carer&&(lane==1||lane==4)){
                c.civilization.inventory.add({ItemKind::SimpleContainer,MaterialKind::Unknown,1,.7,1});
                c.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Water,1,.7,1});
            }
            if(c.id==carer&&lane==5)
                c.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::PlantFood,1,.7,1});
        }
        w.storageSites.clear();
        w.primitiveSanitationSites.clear();
        Character child;child.id=childId;child.name="CriticalIntake";child.alive=true;
        child.hasBirthMinute=true;child.birthMinute=w.minute;child.lifeStage=LifeStage::Baby;
        child.parentIds={a,b};child.civilization.character=childId;
        child.needs={lane==5?.97:.73,lane==5?.73:.97,lane==3?.99:.10,.88,1.0};
        child.development.health=1;applyLifeStageProfile(child,LifeStage::Baby);
        w.characters.push_back(child);
        SimulationRuntimeSnapshot childRuntime;
        childRuntime.pos=state.runtime.at(carer).pos;
        if(lane==4)childRuntime.pos.x+=8;
        state.runtime.emplace(childId,childRuntime);
        CHECK(state.genealogy.registerBirth(childId,a,b));
        std::vector<std::uint8_t> saved;
        CHECK(encodeSimulationSnapshot(state,saved));
        SimulationStateSnapshot decoded;
        CHECK(decodeSimulationSnapshot(saved,decoded));
        Simulation trial(707070,0,4),replay(707070,0,4);
        CHECK(trial.restoreSnapshot(state)&&replay.restoreSnapshot(decoded));
        int feeds=0,toilet=0,sleep=0;
        trial.onCoreContextOutcome([&](const auto& e){
            if(e.target!=childId||e.code!=CoreContextOutcomeCode::ParentingPerformed)return;
            const auto act=trial.observePendingContextAction(e.actor).parentingAction;
            if(act==ParentingAction::Feed)++feeds;
            if(act==ParentingAction::ToiletAssist)++toilet;
            if(act==ParentingAction::PutToSleep)++sleep;
        });
        trial.step();replay.step();
        const auto* after=findResident(trial,childId);
        const auto* adult=findResident(trial,carer);
        CHECK(after&&adult);
        if(lane==0||lane==1){
            CHECK(feeds==1&&toilet==0&&sleep==0);
            CHECK(after->needs.thirst<.70&&after->needs.hygiene>.95);
            CHECK(portableWaterCount(adult->civilization.inventory)==0);
        }else if(lane==5){
            CHECK(feeds==1&&toilet==0&&sleep==0);
            CHECK(after->needs.hunger<.70&&after->needs.thirst>=.73&&after->needs.hygiene>.95);
            CHECK(adult->civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==0);
        }else{
            CHECK(feeds==0&&after->needs.thirst>=.97);
            if(lane==2)CHECK(toilet==1);
            if(lane==3)CHECK(sleep==1);
            if(lane==4)CHECK(portableWaterCount(adult->civilization.inventory)==1);
        }
        std::vector<std::uint8_t> afterBytes,replayBytes;
        CHECK(encodeSimulationSnapshot(trial.captureSnapshot(),afterBytes));
        CHECK(encodeSimulationSnapshot(replay.captureSnapshot(),replayBytes));
        CHECK(afterBytes==replayBytes);
        if(lane!=3) continue;

        // Both arms have the same authorized Core action, but only one
        // delivers a matching physical receipt.
        Simulation acked(707070,0,4),unacked(707070,0,4);
        CHECK(acked.restoreSnapshot(state)&&unacked.restoreSnapshot(state));
        acked.setExternalPhysicalExecution(true);unacked.setExternalPhysicalExecution(true);
        acked.step();unacked.step();
        const auto pending=acked.observePendingContextAction(carer);
        CHECK(pending.active && pending.parentingAction==ParentingAction::PutToSleep);
        const GridPos contact=state.runtime.at(childId).pos;
        CHECK(!acked.completeExternalContextAction(carer,pending.token+1,contact));
        CHECK(!acked.completeExternalContextAction(carer,pending.token,{contact.x+8,contact.y}));
        CHECK(!acked.captureSnapshot().runtime.at(childId).dependentRest.active());
        const double before=findResident(acked,childId)->needs.sleep;
        CHECK(acked.completeExternalContextAction(carer,pending.token,contact));
        CHECK(!acked.completeExternalContextAction(carer,pending.token,contact));
        CHECK(acked.captureSnapshot().runtime.at(childId).dependentRest.active());
        CHECK(!unacked.captureSnapshot().runtime.at(childId).dependentRest.active());
        CHECK(findResident(acked,childId)->needs.sleep==before);
        CHECK(findResident(unacked,childId)->needs.sleep==before);

        auto resting=trial.captureSnapshot();
        const auto& rest=resting.runtime.at(childId).dependentRest;
        CHECK(rest.active() && rest.caregiver==carer);
        CHECK(rest.startedMinute+1==resting.world.minute);
        CHECK(rest.remainingMinutes>1 && after->needs.sleep>=.99);
        const GridPos bed=resting.runtime.at(childId).pos;
        const auto pose=trial.observeResidentPresentation(childId);
        CHECK(pose.active && pose.physicalGoal==Goal::Sleep && sameGridPos(bed,pose.targetGrid));
        CHECK(pose.phase==PresentationActionPhase::Interacting && pose.facilityId==0 && pose.objectId==0);
        CHECK(!decoded.runtime.at(childId).dependentRest.active());

        SimulationStateSnapshot live;
        CHECK(decodeSimulationSnapshot(afterBytes,live));
        CHECK(live.runtime.at(childId).dependentRest.active());
        std::vector<std::uint8_t> roundTrip;
        CHECK(encodeSimulationSnapshot(live,roundTrip) && roundTrip==afterBytes);
        auto invalid=live;
        ++invalid.runtime.at(childId).dependentRest.position.x;
        CHECK(!encodeSimulationSnapshot(invalid,roundTrip));
        CHECK(!replay.restoreSnapshot(invalid));
        invalid=live;
        auto& overlong=invalid.runtime.at(childId).dependentRest;
        overlong.remainingMinutes=MaximumSleepSessionMinutes;
        invalid.world.minute=overlong.startedMinute+2;
        CHECK(!encodeSimulationSnapshot(invalid,roundTrip));
        CHECK(!replay.restoreSnapshot(invalid));
        auto corrupt=afterBytes;
        CHECK(corrupt.size()>12);
        // Fixture has no artifact or resident production envelope.
        corrupt[corrupt.size()-12]=0xff;
        CHECK(!decodeSimulationSnapshot(corrupt,live));
        CHECK(live.runtime.at(childId).dependentRest.active());

        // Compare actual minute of rest to no active rest, with no saturation
        // or fresh caregiver decision hiding the actual change.
        for(auto& r:resting.world.characters)
            if(r.id==childId) r.needs={.05,.05,.80,.05,.05};
        auto without=resting;without.runtime.at(childId).dependentRest.clear();
        auto oldPlan=without;
        auto& old=oldPlan.runtime.at(childId);
        old.goal=Goal::Sleep;old.plan={{ActionType::EmergencyUse,0,20}};old.actionIndex=0;
        Simulation sleeper(707070,0,4),resumed(707070,0,4),awake(707070,0,4),legacy(707070,0,4);
        CHECK(sleeper.restoreSnapshot(resting));
        CHECK(encodeSimulationSnapshot(resting,roundTrip)&&decodeSimulationSnapshot(roundTrip,live));
        CHECK(resumed.restoreSnapshot(live)&&awake.restoreSnapshot(without));
        CHECK(encodeSimulationSnapshot(oldPlan,roundTrip)&&decodeSimulationSnapshot(roundTrip,oldPlan));
        CHECK(legacy.restoreSnapshot(oldPlan));
        sleeper.step();resumed.step();awake.step();legacy.step();
        CHECK(findResident(sleeper,childId)->needs.sleep<.80);
        CHECK(findResident(awake,childId)->needs.sleep>.80);
        CHECK(findResident(legacy,childId)->needs.sleep==findResident(awake,childId)->needs.sleep);
        CHECK(!legacy.captureSnapshot().runtime.at(childId).dependentRest.active());
        CHECK(sleeper.captureSnapshot().runtime.at(childId).dependentRest.remainingMinutes==rest.remainingMinutes-1);
        GridPos actual;CHECK(sleeper.runtimePosition(childId,actual)&&sameGridPos(actual,bed));
        CHECK(encodeSimulationSnapshot(sleeper.captureSnapshot(),afterBytes));
        CHECK(encodeSimulationSnapshot(resumed.captureSnapshot(),replayBytes)&&afterBytes==replayBytes);

        // Same authorized sleeping state on a five-minute-only scan.
        // High sleep deficit alone must not wake the Baby for routine Feed;
        // real dehydration must still outrank that already-served sleep.
        auto window=resting;
        window.world.minute=(rest.startedMinute/30)*30+5;
        if(window.world.minute<=rest.startedMinute) window.world.minute+=30;
        CHECK(window.world.minute%5==0 && window.world.minute%30!=0);
        // The control advances the clock without running the preceding
        // rest ticks; retain only the remaining legal session budget.
        auto& controlledRest=window.runtime.at(childId).dependentRest;
        controlledRest.remainingMinutes-=window.world.minute-resting.world.minute;
        CHECK(controlledRest.remainingMinutes>0);
        for(auto& r:window.world.characters)
            if(r.id==childId) r.needs={.05,.54,.99,.05,.05};
        auto thirsty=window;
        for(auto& r:thirsty.world.characters)
            if(r.id==childId) r.needs.thirst=.96;
        // Withholding the actual receipt on an external runner lets us
        // observe exactly which physical action was scheduled.
        Simulation routine(707070,0,4),needsWater(707070,0,4);
        CHECK(routine.restoreSnapshot(window)&&needsWater.restoreSnapshot(thirsty));
        routine.setExternalPhysicalExecution(true);
        needsWater.setExternalPhysicalExecution(true);
        routine.step();needsWater.step();
        const auto normalCare=routine.observePendingContextAction(carer);
        CHECK(!normalCare.active || normalCare.kind!=ContextActionKind::Parenting);
        CHECK(routine.captureSnapshot().runtime.at(childId).dependentRest.active());
        const auto emergency=needsWater.observePendingContextAction(carer);
        CHECK(emergency.active && emergency.kind==ContextActionKind::Parenting
              && emergency.targetResident==childId && emergency.parentingAction==ParentingAction::Feed);
        // Execute known real feeding, then confirm the next clock tick
        // cannot credit prior sleep; the held action is not a remote effect.
        CHECK(needsWater.completeExternalContextAction(carer,emergency.token,bed));
        CHECK(!needsWater.captureSnapshot().runtime.at(childId).dependentRest.active());
        CHECK(findResident(needsWater,childId)->needs.thirst<.60);
        Simulation physical(707070,0,4);
        CHECK(physical.restoreSnapshot(thirsty));
        physical.step();
        CHECK(findResident(physical,childId)->needs.thirst<.60);
        CHECK(!physical.captureSnapshot().runtime.at(childId).dependentRest.active());
        CHECK(findResident(physical,childId)->needs.sleep>.99);
        const double afterFeed=findResident(needsWater,childId)->needs.sleep;
        needsWater.step();
        CHECK(findResident(needsWater,childId)->needs.sleep>afterFeed);

        // A real Core threat at the child's actual tile interrupts before
        // credit, even when the competing physical needs are low.
        Simulation threatened(707070,0,4);
        CHECK(threatened.restoreSnapshot(resting));
        auto& wild=threatened.world();
        wild.wildlifeEnabled=true;
        const auto chunk=chunkCoordForGrid(bed);
        auto nearby=std::find_if(wild.wildlifePopulations.begin(),wild.wildlifePopulations.end(),
            [&](const WildlifePopulation& population){return population.habitat.coord==chunk;});
        CHECK(nearby!=wild.wildlifePopulations.end());
        nearby->habitat.carryingCapacity[wildlifeSpeciesIndex(WildlifeSpecies::Tiger)]=2;
        auto tiger=wildlifeCreateAnimal(*nearby,WildlifeSpecies::Tiger,true);
        tiger.position={bed.x+1,bed.y};
        tiger.hunger01=.30;
        nearby->animals.push_back(tiger);
        CHECK(observeResidentPredatorThreat(wild,bed).detected);
        threatened.step();
        CHECK(!threatened.captureSnapshot().runtime.at(childId).dependentRest.active());
        CHECK(findResident(threatened,childId)->needs.sleep>.80);

        // Existing urgent hydration stops before any new credit and cannot
        // be converted back into sleeping by a save/restore.
        auto urgent=sleeper.captureSnapshot();
        for(auto& r:urgent.world.characters)
            if(r.id==childId) r.needs={.05,.99,.40,.05,.05};
        auto stopped=urgent;stopped.runtime.at(childId).dependentRest.clear();
        CHECK(sleeper.restoreSnapshot(urgent)&&awake.restoreSnapshot(stopped));
        sleeper.step();awake.step();
        CHECK(!sleeper.captureSnapshot().runtime.at(childId).dependentRest.active());
        CHECK(findResident(sleeper,childId)->needs.sleep==findResident(awake,childId)->needs.sleep);
        CHECK(encodeSimulationSnapshot(sleeper.captureSnapshot(),afterBytes));
        CHECK(decodeSimulationSnapshot(afterBytes,live)&&resumed.restoreSnapshot(live));
        resumed.step();awake.step();
        CHECK(!resumed.captureSnapshot().runtime.at(childId).dependentRest.active());
        CHECK(findResident(resumed,childId)->needs.sleep==findResident(awake,childId)->needs.sleep);
    }

    // An already-issued Feed that no longer matches at execution must not
    // create bonding, caregiver effort or physiological relief by itself.
    ParentingContext foodOnly;
    foodOnly.foodAvailable=true;foodOnly.waterAvailable=false;
    Relationship adultToChild,childToAdult;
    nursingBaby.parentIds={nursingParent.id};
    nursingBaby.needs={.05,.96,.02,.02,.02};
    const auto caregiverSleep=nursingParent.needs.sleep;
    const auto attachment=nursingBaby.development.attachment;
    const auto initialAffection=adultToChild.affection;
    CHECK(applyParentingAction(nursingParent,nursingBaby,adultToChild,childToAdult,
        ParentingAction::Feed,foodOnly)==ParentingResult::UnavailableResources);
    CHECK(nursingParent.needs.sleep==caregiverSleep);
    CHECK(nursingBaby.development.attachment==attachment);
    CHECK(adultToChild.affection==initialAffection);
    CHECK(nursingBaby.needs.hunger==.05&&nursingBaby.needs.thirst==.96);

    std::cout
        <<"P0-B dependent care priority and physical provisioning passed\n";
    return 0;
}
