#include <iostream>
#include <string>
#include <vector>

#include "lifelens/CivilizationDecision.h"
#include "lifelens/CivilizationSpatial.h"
#include "lifelens/CoreNavigation.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

#define CHECK(expr) do { \
    if(!(expr)) { \
        std::cerr << "CHECK failed: " #expr << " at line " << __LINE__ << '\n'; \
        return 1; \
    } \
} while(false)

static const ResourceNode* findResourceById(const World& world, ResourceNodeId id)
{
    for(const auto& node : world.resourceNodes){
        if(node.id == id) return &node;
    }
    return nullptr;
}

static ResourceNode* findResourceById(World& world, ResourceNodeId id)
{
    for(auto& node : world.resourceNodes){
        if(node.id == id) return &node;
    }
    return nullptr;
}


static const StorageSite* findStorageById(const World& world, StorageId id)
{
    for(const auto& storage : world.storageSites){
        if(storage.id == id) return &storage;
    }
    return nullptr;
}

int main()
{
    constexpr WorldSeed Seed = 20260916;
    constexpr PopulationSeed Population = 424242;

    // An older/malformed pending record may retain a valid issued site and
    // coordinate but omit its spatial authority. Restore must preserve the
    // world, then execution must refuse that token rather than grant remote
    // research or construction. Normal issued routes still reach the site.
    {
        Simulation origin(9201);
        origin.setupNewGame();
        auto state=origin.captureSnapshot();
        auto& actor=state.world.characters.front();
        const auto id=actor.id;
        auto& runtime=state.runtime.at(id);
        const GridPos start=runtime.pos;
        const GridPos target{start.x+12,start.y};
        std::vector<GridPos> route;
        CHECK(coreGroundTraversable(state.world,target));
        CHECK(buildCoreGroundRoute(state.world,start,target,0,route));
        CHECK(!contextActionNearTarget(start,target,1));
        CHECK(manhattan(start,target)<=SettlementServiceRadiusGrid);
        state.world.minute=720;
        state.world.externalPhysicalExecution=false;
        for(auto& c:state.world.characters) if(c.id!=id) c.alive=false;
        actor.needs={.1,.1,.1,.1,.1};
        actor.health=HealthState{};
        for(auto k:{TechniqueId::SharpFlake,TechniqueId::ChippedStoneTool,
            TechniqueId::FireMaking,TechniqueId::FiberCordage,
            TechniqueId::SimpleContainer,TechniqueId::DesignatedSanitationArea})
            actor.civilization.knowledge.learn(k,KnowledgeLevel::Reproducible,.92);
        actor.civilization.learningSkill=.92;
        actor.personality.curiosity=.95;
        actor.personality.patience=.9;
        PrimitiveSanitationSite site;
        site.id=1; site.establishedBy=id; site.establishedMinute=700;
        site.pos=target; site.useCount=2;
        CHECK(validPrimitiveSanitationSite(site));
        state.world.primitiveSanitationSites={site};
        runtime.plan.clear(); runtime.actionIndex=0; runtime.goal=Goal::Idle;
        runtime.pendingContext.clear(); runtime.navigationRoute.clear();
        runtime.navigationRouteIndex=0; runtime.navigationHasTarget=false;
        runtime.navigationArrived=false;

        for(const bool craft:{false,true}) for(const bool spatial:{false,true}){
            auto fixture=state;
            auto& c=fixture.world.characters.front();
            if(craft) c.civilization.knowledge.learn(
                TechniqueId::DugSanitationPit,KnowledgeLevel::Reproducible,.92);
            const auto beforeKnowledge=c.civilization.knowledge.level(TechniqueId::DugSanitationPit);
            const double beforeLearning=c.civilization.learningSkill;
            const double beforeCrafting=c.civilization.craftingSkill;
            auto& pending=fixture.runtime.at(id).pendingContext;
            pending.token=fixture.nextContextActionToken++;
            const auto token=pending.token;
            pending.kind=ContextActionKind::Civilization;
            pending.issuedMinute=fixture.world.minute;
            pending.hasSpatialTarget=spatial;
            pending.sanitationSiteId=site.id;
            pending.targetPos=target;
            pending.civilization.intent=craft?CivilizationIntent::Craft:CivilizationIntent::Experiment;
            if(!craft) pending.civilization.experiment=ExperimentKind::DigSanitationPit;
            pending.civilization.technique=TechniqueId::DugSanitationPit;

            std::vector<std::uint8_t> bytes,restoredBytes;
            std::string error;
            SimulationStateSnapshot decoded;
            CHECK(encodeSimulationSnapshot(fixture,bytes,&error));
            CHECK(decodeSimulationSnapshot(bytes,decoded,&error));
            Simulation probe(9201);
            CHECK(probe.restoreSnapshot(decoded,&error));
            CHECK(encodeSimulationSnapshot(probe.captureSnapshot(),restoredBytes,&error));
            CHECK(bytes==restoredBytes);
            bool settled=false;
            for(int i=0;i<40;++i){
                probe.step();
                const auto current=probe.captureSnapshot();
                const auto& r=current.runtime.at(id);
                const auto& resident=current.world.characters.front();
                const auto& actualSite=current.world.primitiveSanitationSites.front();
                settled=r.pendingContext.token!=token;
                if(!spatial || !settled){
                    CHECK(resident.civilization.knowledge.level(TechniqueId::DugSanitationPit)==beforeKnowledge);
                    CHECK(resident.civilization.learningSkill==beforeLearning);
                    CHECK(resident.civilization.craftingSkill==beforeCrafting);
                    CHECK(actualSite.improvementWork==0.0);
                }
                if(!spatial){
                    CHECK(settled && sameGridPos(r.pos,start));
                    break;
                }
                if(settled){
                    CHECK(contextActionNearTarget(r.pos,target,1));
                    CHECK(!sameGridPos(r.pos,start));
                    if(craft){
                        CHECK(actualSite.improvementWork>0.0);
                        CHECK(resident.civilization.craftingSkill>beforeCrafting);
                    }else{
                        CHECK(resident.civilization.knowledge.level(TechniqueId::DugSanitationPit)>beforeKnowledge);
                        CHECK(resident.civilization.learningSkill>beforeLearning);
                    }
                    break;
                }
            }
            CHECK(settled);
        }
    }

    // A Retrieve may move before its deadline, but not after it.
    // Use a small routed storage fixture; 119 minutes still grants movement.
    {
        Simulation route(Seed, Population);
        route.setupNewGame();
        const CharacterId id=route.world().characters.front().id;
        GridPos start{};
        CHECK(route.runtimePosition(id,start));
        GridPos target{};
        bool reachable=false;
        for(GridPos p : {GridPos{start.x+8,start.y},GridPos{start.x-8,start.y},
                         GridPos{start.x,start.y+8},GridPos{start.x,start.y-8}}){
            std::vector<GridPos> path;
            if(buildCoreGroundRoute(route.world(),start,p,1,path) && path.size()>=4){
                target=p;
                reachable=true;
                break;
            }
        }
        CHECK(reachable);
        constexpr StorageId store=9002;
        route.world().storageSites.push_back(StorageSite{});
        auto& depot=route.world().storageSites.back();
        depot.id=store;
        depot.pos=target;
        depot.inventory.add({ItemKind::RawMaterial,MaterialKind::Wood,3,0.5,1.0});

        const auto origin=route.captureSnapshot();
        for(const int age : {119,120}){
            auto fixture=origin;
            auto& pending=fixture.runtime.at(id).pendingContext;
            pending.token=fixture.nextContextActionToken++;
            pending.issuedMinute=fixture.world.minute-age;
            pending.kind=ContextActionKind::Civilization;
            pending.civilization.intent=CivilizationIntent::Retrieve;
            pending.civilization.storage=store;
            pending.civilization.item=ItemKind::RawMaterial;
            pending.civilization.material=MaterialKind::Wood;
            pending.civilization.quantity=1;
            pending.hasSpatialTarget=true;
            pending.targetPos=target;
            CHECK(contextActionExpired(pending,fixture.world.minute)==(age==120));
            Simulation probe(Seed, Population);
            std::string error;
            if(!probe.restoreSnapshot(fixture,&error)){
                std::cerr << error << '\n';
                return 1;
            }
            const int before=probe.world().characters.front().civilization.inventory.count(
                ItemKind::RawMaterial,MaterialKind::Wood);
            probe.step();
            const auto state=probe.captureSnapshot();
            const auto& runtime=state.runtime.at(id);
            CHECK(probe.world().minute==fixture.world.minute+1);
            if(age==119){
                CHECK(runtime.pendingContext.token==pending.token);
                CHECK(runtime.navigationHasTarget && sameGridPos(runtime.navigationTarget,target));
                CHECK(!sameGridPos(runtime.pos,start));
            }else{
                CHECK(!runtime.pendingContext.active());
                CHECK(sameGridPos(runtime.pos,start));
                CHECK(!runtime.navigationHasTarget && runtime.navigationRoute.empty());
            }
            const auto* originalStorage=findStorageById(probe.world(),store);
            CHECK(originalStorage && originalStorage->inventory.count(
                ItemKind::RawMaterial,MaterialKind::Wood)==3);
            CHECK(probe.world().characters.front().civilization.inventory.count(
                ItemKind::RawMaterial,MaterialKind::Wood)==before);
            CHECK(!probe.observeResidentCivilizationActivity(id).success);
        }

        // Reproduce a genuinely issued water Retrieve, then compare only its
        // saved route ownership at the existing deadline. These are controlled
        // save boundaries, not naturally occurring expiry counts.
        {
            constexpr WorldSeed waterSeed=9123403;
            constexpr StorageId waterDepot=991201;
            auto rules=DefaultSimulationRuleset;
            rules.needs.hungerPerMinute=rules.needs.thirstPerMinute=0;
            rules.needs.sleepPerMinute=rules.needs.bladderPerMinute=rules.needs.hygienePerMinute=0;
            Simulation source(waterSeed,0,CurrentWorldGenerationVersion,rules);
            source.setupNewGame();
            auto& world=source.world();
            auto& actor=world.characters.front();
            const auto resident=actor.id;
            for(auto& c:world.characters) if(c.id!=resident){
                c.alive=false;c.deathMinute=world.minute;
            }
            // Deplete actual generated patches; preserve their identity and
            // maximum quantities so the input is a valid supported snapshot.
            for(auto& node:world.resourceNodes){
                Inventory consumed;node.harvest(node.quantity,consumed);
                node.regenerationPerDay=0;
            }
            world.storageSites.clear();
            while(actor.civilization.inventory.remove(ItemKind::RawMaterial,MaterialKind::Water,1)){}
            while(actor.civilization.inventory.remove(ItemKind::SimpleContainer,MaterialKind::Unknown,1,true)){}
            actor.needs={.01,.01,.01,.01,.95};
            GridPos startCell{},depotCell{};
            CHECK(source.runtimePosition(resident,startCell));
            bool found=false;
            for(auto d:{GridPos{1,0},GridPos{-1,0},GridPos{0,1},GridPos{0,-1}}){
                const GridPos p{startCell.x+4*d.x,startCell.y+4*d.y};
                std::vector<GridPos> route;
                if(coreGroundTraversable(world,p)&&buildCoreGroundRoute(world,startCell,p,1,route)
                   &&route.size()>=2){depotCell=p;found=true;break;}
            }
            CHECK(found);
            StorageSite storage;storage.id=waterDepot;storage.pos=depotCell;
            storage.inventory.add({ItemKind::SimpleContainer,MaterialKind::Clay,1,.5,1});
            storage.inventory.add({ItemKind::RawMaterial,MaterialKind::Water,1,.5,1});
            world.storageSites.push_back(storage);
            SimulationStateSnapshot issued;
            bool active=false;
            for(int i=0;i<20;++i){
                source.step();
                const auto p=source.observePendingContextAction(resident);
                if(p.active&&p.civilizationIntent==CivilizationIntent::Retrieve){
                    issued=source.captureSnapshot();active=true;break;
                }
            }
            CHECK(active);
            const auto& initial=issued.runtime.at(resident);
            CHECK(initial.pendingContext.hasSpatialTarget&&sameGridPos(initial.pendingContext.targetPos,depotCell));
            CHECK(initial.pendingContext.civilization.material==MaterialKind::Water);
            CHECK(initial.pendingContext.civilization.storage==waterDepot);
            const auto token=initial.pendingContext.token;
            GridPos alternate{};
            found=false;
            for(auto d:{GridPos{1,0},GridPos{-1,0},GridPos{0,1},GridPos{0,-1}}){
                const GridPos p{initial.pos.x+4*d.x,initial.pos.y+4*d.y};
                std::vector<GridPos> route;
                if(!sameGridPos(p,depotCell)&&coreGroundTraversable(issued.world,p)
                   &&buildCoreGroundRoute(issued.world,initial.pos,p,1,route)&&!route.empty()){
                    alternate=p;found=true;break;
                }
            }
            CHECK(found);
            const auto bytes=[&](const Simulation& sim){
                std::vector<std::uint8_t> result;
                if(!encodeSimulationSnapshot(sim.captureSnapshot(),result)) result.clear();
                return result;
            };
            int violations=0;
            for(int mode:{0,1,2})for(int owner:{0,1,2,3}){
                auto input=issued;
                auto& r=input.runtime.at(resident);
                r.pendingContext.issuedMinute=input.world.minute-contextActionTimeoutMinutes(r.pendingContext.kind);
                r.navigationHasTarget=true;r.navigationArrived=false;r.navigationRouteFailed=false;
                r.navigationTarget=owner==1?alternate:depotCell;
                r.navigationArrivalRadius=owner==2?0:1;r.navigationRouteIndex=0;
                CHECK(buildCoreGroundRoute(input.world,r.pos,r.navigationTarget,r.navigationArrivalRadius,r.navigationRoute));
                CHECK(!r.navigationRoute.empty());
                r.plan.clear();r.actionIndex=0;
                if(owner==3){r.goal=Goal::Drink;r.plan={{ActionType::EmergencyUse,0,3}};}
                std::vector<std::uint8_t> frozen;SimulationStateSnapshot decoded;
                CHECK(encodeSimulationSnapshot(input,frozen)&&decodeSimulationSnapshot(frozen,decoded));
                Simulation live(waterSeed,0,CurrentWorldGenerationVersion,rules);
                CHECK(live.restoreSnapshot(decoded));live.setExternalPhysicalExecution(mode!=0);
                if(mode==2){CHECK(!live.completeExternalContextAction(resident,token,r.pos));}
                else live.step();
                const auto after=live.captureSnapshot();
                const auto& out=after.runtime.at(resident);
                CHECK(!out.pendingContext.active()&&sameGridPos(out.pos,r.pos));
                const auto* actualDepot=findStorageById(after.world,waterDepot);
                CHECK(actualDepot&&actualDepot->inventory.count(ItemKind::RawMaterial,MaterialKind::Water)==1);
                const auto& inventory=after.world.characters.front().civilization.inventory;
                CHECK(inventory.count(ItemKind::RawMaterial,MaterialKind::Water)==0);
                const bool sameRoute=out.navigationRoute.size()==r.navigationRoute.size()
                    &&std::equal(out.navigationRoute.begin(),out.navigationRoute.end(),r.navigationRoute.begin(),
                        [](GridPos a,GridPos b){return sameGridPos(a,b);});
                const bool samePlan=out.plan.size()==r.plan.size()
                    &&std::equal(out.plan.begin(),out.plan.end(),r.plan.begin(),[](const Action& a,const Action& b){
                        return a.type==b.type&&a.objectId==b.objectId&&a.remainingTicks==b.remainingTicks;
                    })&&out.actionIndex==r.actionIndex&&out.goal==r.goal;
                CHECK(samePlan);
                const bool retained=out.navigationHasTarget&&sameGridPos(out.navigationTarget,r.navigationTarget)
                    &&out.navigationArrivalRadius==r.navigationArrivalRadius&&sameRoute
                    &&out.navigationRouteIndex==r.navigationRouteIndex;
                const bool correct=owner==0?(!out.navigationHasTarget&&out.navigationRoute.empty()):retained;
                if(!correct) ++violations;
                const auto saved=bytes(live);CHECK(!saved.empty());
                if(mode==2){
                    CHECK(!live.completeExternalContextAction(resident,token,r.pos));
                    CHECK(bytes(live)==saved);
                }
                Simulation same(waterSeed,0,CurrentWorldGenerationVersion,rules);
                CHECK(decodeSimulationSnapshot(saved,decoded)&&same.restoreSnapshot(decoded));
                CHECK(bytes(same)==saved);
                live.step();same.step();
                CHECK(!bytes(live).empty()&&bytes(live)==bytes(same));
            }
            // Last valid minute: actual contact can pay once, remote contact
            // grants nothing, and an empty source grants neither water nor a
            // container. Preserve these distinct existing settlement paths.
            for(int lane:{0,1,2}){
                auto input=issued;auto& r=input.runtime.at(resident);
                r.pendingContext.issuedMinute=input.world.minute-119;
                if(lane!=1){
                    r.pos=depotCell;r.navigationRoute.clear();r.navigationRouteIndex=0;
                    r.navigationHasTarget=true;r.navigationTarget=depotCell;r.navigationArrivalRadius=1;
                    r.navigationArrived=true;r.navigationRouteFailed=false;
                }
                auto site=std::find_if(input.world.storageSites.begin(),input.world.storageSites.end(),
                    [&](const StorageSite& s){return s.id==waterDepot;});
                CHECK(site!=input.world.storageSites.end());
                if(lane==2) CHECK(site->inventory.remove(ItemKind::RawMaterial,MaterialKind::Water,1));
                std::vector<std::uint8_t> frozen;SimulationStateSnapshot decoded;
                CHECK(encodeSimulationSnapshot(input,frozen)&&decodeSimulationSnapshot(frozen,decoded));
                Simulation live(waterSeed,0,CurrentWorldGenerationVersion,rules);
                CHECK(live.restoreSnapshot(decoded));live.setExternalPhysicalExecution(true);
                CHECK(live.completeExternalContextAction(resident,token,r.pos)==(lane==0));
                const auto after=live.captureSnapshot();
                CHECK(after.runtime.at(resident).pendingContext.active()==(lane==1));
                const auto* actualDepot=findStorageById(after.world,waterDepot);CHECK(actualDepot);
                CHECK(actualDepot->inventory.count(ItemKind::RawMaterial,MaterialKind::Water)==(lane==1?1:0));
                const auto& inventory=after.world.characters.front().civilization.inventory;
                CHECK(inventory.count(ItemKind::RawMaterial,MaterialKind::Water)==(lane==0?1:0));
                CHECK(inventory.count(ItemKind::SimpleContainer,MaterialKind::Clay)==(lane==0?1:0));
                const auto saved=bytes(live);CHECK(!saved.empty());
                CHECK(!live.completeExternalContextAction(resident,token,r.pos)&&bytes(live)==saved);
                Simulation same(waterSeed,0,CurrentWorldGenerationVersion,rules);
                CHECK(decodeSimulationSnapshot(saved,decoded)&&same.restoreSnapshot(decoded));
                CHECK(bytes(same)==saved);
            }
            std::cout<<"issued Retrieve expiry ownership violations "<<violations<<"/12\n";
            CHECK(violations==0);
        }

        // A loaded construction trip may take its last valid step at 119,
        // then must release that route before any movement at 120.
        auto delivery=origin;
        delivery.world.storageSites.clear();
        delivery.world.facilities.push_back(makeFacilityConstructionSite(
            1,FacilityKind::WorkSurface,target,id,delivery.world.minute-120));
        delivery.world.characters.front().civilization.inventory.add(
            {ItemKind::RawMaterial,MaterialKind::Wood,1,0.5,1.0});
        auto& trip=delivery.runtime.at(id).pendingContext;
        trip.token=delivery.nextContextActionToken++;
        trip.issuedMinute=delivery.world.minute-119;
        trip.kind=ContextActionKind::Civilization;
        trip.hasSpatialTarget=true;
        trip.targetPos=target;
        auto& order=trip.civilization;
        order.intent=CivilizationIntent::Craft;
        order.facilityAction=FacilityBuildAction::DeliverMaterial;
        order.facilityKind=FacilityKind::WorkSurface;
        order.facility=1;
        order.hasFacilityTarget=true;
        order.facilityTargetPos=target;
        order.material=MaterialKind::Wood;
        order.quantity=1;
        Simulation haul(Seed,Population);
        std::string error;
        CHECK(haul.restoreSnapshot(delivery,&error));
        haul.step();
        const auto edge=haul.captureSnapshot().runtime.at(id);
        CHECK(edge.pendingContext.token==trip.token && edge.navigationHasTarget);
        CHECK(!sameGridPos(edge.pos,start));
        CHECK(contextActionExpired(edge.pendingContext,haul.world().minute));
        haul.step();
        const auto released=haul.captureSnapshot().runtime.at(id);
        CHECK(!released.pendingContext.active());
        CHECK(!released.navigationHasTarget && released.navigationRoute.empty());
        CHECK(sameGridPos(released.pos,edge.pos));
        CHECK(haul.world().characters.front().civilization.inventory.count(
            ItemKind::RawMaterial,MaterialKind::Wood)==1);
        const auto* demand=findFacilityRequirement(
            haul.world().facilities.front(),MaterialKind::Wood);
        CHECK(demand && demand->delivered==0);
        CHECK(!haul.observeResidentCivilizationActivity(id).success);

        // Work owns an approach to its facility with radius one. Under each
        // Core entry path, expiry must not consume or reroute a different
        // target, a different radius, or an existing physical emergency.
        std::vector<GridPos> approach;
        CHECK(buildCoreGroundRoute(origin.world,start,target,1,approach));
        CHECK(approach.size()>=2);
        const auto contact=approach.back(), prior=approach[approach.size()-2];
        for(const int owner : {0,1,2}) for(const int mode : {0,1,2}){
            auto st=delivery;
            auto& project=st.world.facilities.front();
            for(auto& req:project.requirements) req.delivered=req.required;
            project.state=FacilityState::UnderConstruction;
            project.constructionWork=0.5;
            auto& rt=st.runtime.at(id);
            rt.pos=prior;
            rt.navigationHasTarget=true;rt.navigationTarget=owner==0?contact:target;
            rt.navigationArrivalRadius=owner==2?1:0;
            rt.navigationRoute={contact};rt.navigationRouteIndex=0;
            if(owner==2){
                rt.goal=Goal::Drink;
                rt.plan={{ActionType::EmergencyUse,0,4}};rt.actionIndex=0;
            }
            auto& pending=rt.pendingContext;
            pending.issuedMinute=st.world.minute-120;
            pending.civilization.facilityAction=FacilityBuildAction::Work;
            pending.civilization.material=MaterialKind::Unknown;
            pending.civilization.quantity=0;pending.civilization.facilityWork=2.0;
            Simulation sim(Seed,Population);
            CHECK(sim.restoreSnapshot(st,&error));
            if(mode!=0) sim.setExternalPhysicalExecution(true);
            if(mode==2) CHECK(!sim.completeExternalContextAction(id,pending.token,prior));
            else sim.step();
            auto final=sim.captureSnapshot();
            const auto& r=final.runtime.at(id);
            CHECK(!r.pendingContext.active()&&sameGridPos(r.pos,prior));
            CHECK(r.navigationHasTarget&&sameGridPos(r.navigationTarget,rt.navigationTarget));
            CHECK(r.navigationArrivalRadius==rt.navigationArrivalRadius);
            CHECK(r.navigationRoute.size()==1&&sameGridPos(r.navigationRoute[0],contact));
            CHECK(r.navigationRouteIndex==0);
            CHECK(r.plan.size()==rt.plan.size());
            if(owner==2) CHECK(r.plan[0].type==ActionType::EmergencyUse&&r.plan[0].remainingTicks==4);
            CHECK(final.world.facilities.front().constructionWork==project.constructionWork);
            CHECK(st.world.characters.front().civilization.craftingSkill==final.world.characters.front().civilization.craftingSkill);
        }

        // A planner-issued portable Drink has no destination. Compare only
        // the actor's live step and carried stock. The valid emergency arm
        // keeps its own drink plan while the Work token retires; every other
        // expired self-owned Work arm settles in place before navigation
        // without paying labor. The last permitted Work minute still pays.
        enum class DrinkCase { Issued, NoPlan, Completed, Spent, OldFourTicks, OtherStep, OtherGoal, WrongObject, NoWater, LastValid };
        for(const auto arm : {DrinkCase::Issued,DrinkCase::NoPlan,DrinkCase::Completed,
                DrinkCase::Spent,DrinkCase::OldFourTicks,DrinkCase::OtherStep,DrinkCase::OtherGoal,
                DrinkCase::WrongObject,DrinkCase::NoWater,DrinkCase::LastValid}){
            auto st=delivery;
            auto& site=st.world.facilities.front();
            for(auto& req:site.requirements) req.delivered=req.required;
            site.state=FacilityState::UnderConstruction;
            site.constructionWork=0.5;
            st.world.objects.clear();
            auto& actor=st.world.characters.front();
            actor.civilization.inventory={};
            actor.civilization.inventory.add({ItemKind::SimpleContainer,MaterialKind::Clay,1,1.,1.});
            actor.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Water,1,1.,1.});
            auto& rt=st.runtime.at(id);
            rt.pos=arm==DrinkCase::LastValid?contact:start;
            rt.goal=Goal::Drink;
            rt.plan=buildPlan(st.world,actor,Goal::Drink,rt.pos);
            CHECK(rt.plan.size()==1 && rt.plan[0].type==ActionType::EmergencyUse);
            CHECK(rt.plan[0].objectId==0 && rt.plan[0].remainingTicks==emergencyUseDurationTicks(Goal::Drink));
            rt.actionIndex=0;
            if(arm==DrinkCase::NoPlan) rt.plan.clear();
            if(arm==DrinkCase::Completed) rt.actionIndex=rt.plan.size();
            if(arm==DrinkCase::Spent) rt.plan[0].remainingTicks=0;
            if(arm==DrinkCase::OldFourTicks) rt.plan[0].remainingTicks=4;
            if(arm==DrinkCase::OtherStep) rt.plan[0].type=ActionType::Idle;
            if(arm==DrinkCase::OtherGoal) rt.goal=Goal::Wash;
            if(arm==DrinkCase::WrongObject) rt.plan[0].objectId=1;
            if(arm==DrinkCase::NoWater) CHECK(consumePortableWater(actor.civilization.inventory));
            rt.navigationRoute.clear();rt.navigationRouteIndex=0;rt.navigationTarget={};
            rt.navigationHasTarget=false;rt.navigationArrivalRadius=0;rt.navigationArrived=false;rt.navigationRouteFailed=false;
            auto& pending=rt.pendingContext;
            pending.issuedMinute=st.world.minute-(arm==DrinkCase::LastValid?119:120);
            pending.civilization.facilityAction=FacilityBuildAction::Work;
            pending.civilization.material=MaterialKind::Unknown;
            pending.civilization.quantity=0;pending.civilization.facilityWork=2.0;
            for(const int mode : {0,1,2}){
                // The non-owning controls concern autonomous navigation only.
                if(mode!=0 && arm!=DrinkCase::Issued) continue;
                Simulation sim(Seed,Population);
                CHECK(sim.restoreSnapshot(st,&error));
                if(mode) sim.setExternalPhysicalExecution(true);
                if(mode==2) CHECK(!sim.completeExternalContextAction(id,pending.token,rt.pos));
                else sim.step();
                auto final=sim.captureSnapshot();
                const auto& r=final.runtime.at(id);
                if(arm==DrinkCase::LastValid){
                    CHECK(final.world.facilities.front().constructionWork>site.constructionWork);
                }else if(arm==DrinkCase::Issued){
                    CHECK(!r.pendingContext.active() && !r.navigationHasTarget && sameGridPos(r.pos,rt.pos));
                    CHECK(r.goal==Goal::Drink && r.actionIndex==0 && r.plan.size()==1);
                    CHECK(r.plan[0].type==ActionType::EmergencyUse && r.plan[0].remainingTicks==rt.plan[0].remainingTicks);
                    CHECK(final.world.facilities.front().constructionWork==site.constructionWork);
                    CHECK(portableWaterCount(final.world.characters.front().civilization.inventory)==1);
                    if(mode==0){
                        sim.step();
                        CHECK(portableWaterCount(sim.world().characters.front().civilization.inventory)==0);
                    }
                }else{
                    // No qualifying emergency Drink: the expired self-owned
                    // Work trip settles before navigation, in place, without
                    // crediting labor or discarding the actor's own plan.
                    CHECK(!r.pendingContext.active() && sameGridPos(r.pos,rt.pos));
                    CHECK(!r.navigationHasTarget && r.navigationRoute.empty());
                    CHECK(r.goal==rt.goal && r.actionIndex==rt.actionIndex
                          && r.plan.size()==rt.plan.size());
                    CHECK(final.world.facilities.front().constructionWork==site.constructionWork);
                }
            }
        }

        // A Work token reaching its exact construction site at 119 still
        // pays real labor. The same trip at 120 must not move or pay at all.
        {
        std::vector<GridPos> workRoute;
        CHECK(buildCoreGroundRoute(origin.world,start,target,1,workRoute));
        CHECK(workRoute.size()>=2);
        const GridPos beforeContact=workRoute[workRoute.size()-2];
        const GridPos contact=workRoute.back();
        CHECK(!contextActionNearTarget(beforeContact,target,1));
        CHECK(contextActionNearTarget(contact,target,1));
        for(const int age : {119,120}){
            auto work=delivery;
            auto& site=work.world.facilities.front();
            for(auto& demand:site.requirements) demand.delivered=demand.required;
            site.state=FacilityState::UnderConstruction;
            site.constructionWork=0.5;
            const double previousWork=site.constructionWork;
            site.lastWorkedBy=work.world.characters.at(1).id;
            const auto previousWorker=site.lastWorkedBy;
            auto& residentState=work.runtime.at(id);
            residentState.pos=beforeContact;
            residentState.navigationHasTarget=true;
            residentState.navigationTarget=target;
            residentState.navigationArrivalRadius=1;
            residentState.navigationRoute={contact};
            residentState.pendingContext.issuedMinute=work.world.minute-age;
            auto& task=residentState.pendingContext.civilization;
            task.facilityAction=FacilityBuildAction::Work;
            task.material=MaterialKind::Unknown;
            task.quantity=0;
            task.facilityWork=2.0;
            const auto beforeSkill=work.world.characters.front().civilization.craftingSkill;

            Simulation worker(Seed,Population);
            CHECK(worker.restoreSnapshot(work,&error));
            worker.step();
            const auto settled=worker.captureSnapshot();
            const auto& after=settled.runtime.at(id);
            const auto& project=settled.world.facilities.front();
            CHECK(!after.pendingContext.active());
            CHECK(!after.navigationHasTarget && after.navigationRoute.empty());
            CHECK(facilityMaterialsComplete(project));
            CHECK(settled.world.characters.front().civilization.inventory.count(
                ItemKind::RawMaterial,MaterialKind::Wood)==1);
            CHECK(worker.observeResidentCivilizationActivity(id).success==(age==119));
            if(age==119){
                CHECK(sameGridPos(after.pos,contact));
                CHECK(project.lastWorkedBy==id && project.constructionWork>previousWork);
                CHECK(settled.world.characters.front().civilization.craftingSkill>beforeSkill);
            }else{
                CHECK(sameGridPos(after.pos,beforeContact));
                CHECK(project.lastWorkedBy==previousWorker && project.constructionWork==previousWork);
                CHECK(settled.world.characters.front().civilization.craftingSkill==beforeSkill);
            }
        }
        }
    }


    // Controlled copy of two natural seed-42 work-surface coordinates.
    // The closer surface is operational but has no outward radius-one route
    // from this dry bank; the other surface and the basic hand recipe work.
    World craftWorld(42,0,4);
    const GridPos crafterPosition{-567,-1038};
    Character crafter;
    crafter.id=3;
    crafter.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Clay,3,1.0,1.0});
    crafter.civilization.knowledge.learn(
        TechniqueId::SimpleContainer,KnowledgeLevel::Reproducible,1.0);
    ConstructedFacility nearer;
    nearer.id=6;
    nearer.kind=FacilityKind::WorkSurface;
    nearer.state=FacilityState::Operational;
    nearer.active=true;
    nearer.pos={-568,-1043};
    ConstructedFacility farther=nearer;
    farther.id=7;
    farther.pos={-588,-1038};
    craftWorld.facilities={nearer,farther};
    std::vector<GridPos> route;
    CHECK(coreGroundTraversable(craftWorld,crafterPosition));
    CHECK(!buildCoreGroundRoute(craftWorld,crafterPosition,nearer.pos,1,route));
    CHECK(buildCoreGroundRoute(craftWorld,crafterPosition,farther.pos,1,route));
    const auto chooseContainer=[&](){
        return bestCraftDecisionAtPosition(
            craftWorld,crafter,crafterPosition,nullptr,TechniqueId::SimpleContainer);
    };
    const auto surfaceCraft=chooseContainer();
    CHECK(surfaceCraft.intent==CivilizationIntent::Craft);
    CHECK(surfaceCraft.hasFacilityTarget && surfaceCraft.facility==farther.id);
    CHECK(sameGridPos(surfaceCraft.facilityTargetPos,farther.pos));
    craftWorld.facilities.front().pos=crafterPosition;
    CHECK(chooseContainer().facility==nearer.id);
    craftWorld.facilities={nearer};
    const auto handCraft=chooseContainer();
    CHECK(handCraft.intent==CivilizationIntent::Craft && !handCraft.hasFacilityTarget);
    CHECK(!civilizationContextRequiresSpatialTarget(handCraft));
    CHECK(handCraft.facility==0 && handCraft.quantity==surfaceCraft.quantity);
    CHECK(handCraft.material==surfaceCraft.material && handCraft.item==surfaceCraft.item);
    CHECK(crafter.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Clay)==3);

    Simulation first(Seed, Population);
    Simulation second(Seed, Population);
    first.setupNewGame();
    second.setupNewGame();

    CHECK(first.world().generatedNaturalChunks.size() == 2);
    CHECK(second.world().generatedNaturalChunks.size() == 2);
    CHECK(!first.world().resourceNodes.empty());
    CHECK(first.world().resourceNodes.size() == second.world().resourceNodes.size());

    // The materialized ResourceNode must preserve the exact generated patch
    // position, and same seeds must generate the same authoritative targets.
    const GeneratedNaturalChunk& firstChunk = first.world().generatedNaturalChunks.front();
    CHECK(!firstChunk.resourcePatches.empty());
    // Current worlds should resolve the owning generated patch through the
    // ResourceNode position's chunk instead of scanning every materialized
    // chunk. A legacy/mismatched node position must still fall back to the
    // immutable generated patch identity.
    const NaturalResourcePatch& positionProbePatch=
        firstChunk.resourcePatches.front();
    ResourceNode* positionProbeNode=
        findResourceById(first.world(), positionProbePatch.nodeId);
    CHECK(positionProbeNode != nullptr);
    const NaturalResourcePatch* directPatch=
        findGeneratedNaturalResourcePatch(first.world(), *positionProbeNode);
    CHECK(directPatch != nullptr);
    CHECK(directPatch->nodeId == positionProbePatch.nodeId);
    CHECK(directPatch->pos.x == positionProbePatch.pos.x);
    CHECK(directPatch->pos.y == positionProbePatch.pos.y);

    const GridPos savedProbePosition=positionProbeNode->pos;
    positionProbeNode->pos={
        savedProbePosition.x + WorldChunkSpanGridCells * 32,
        savedProbePosition.y + WorldChunkSpanGridCells * 32
    };
    const NaturalResourcePatch* legacyFallbackPatch=
        findGeneratedNaturalResourcePatch(first.world(), *positionProbeNode);
    CHECK(legacyFallbackPatch != nullptr);
    CHECK(legacyFallbackPatch->nodeId == positionProbePatch.nodeId);
    CHECK(legacyFallbackPatch->pos.x == positionProbePatch.pos.x);
    CHECK(legacyFallbackPatch->pos.y == positionProbePatch.pos.y);

    GridPos fallbackResolved{};
    CHECK(resolveCivilizationResourceGridPosition(
        first.world(), positionProbePatch.nodeId, fallbackResolved));
    CHECK(fallbackResolved.x == positionProbePatch.pos.x);
    CHECK(fallbackResolved.y == positionProbePatch.pos.y);
    positionProbeNode->pos=savedProbePosition;

    for(const auto& patch : firstChunk.resourcePatches){
        const ResourceNode* firstNode = findResourceById(first.world(), patch.nodeId);
        const ResourceNode* secondNode = findResourceById(second.world(), patch.nodeId);
        CHECK(firstNode != nullptr);
        CHECK(secondNode != nullptr);
        CHECK(firstNode->pos.x == patch.pos.x);
        CHECK(firstNode->pos.y == patch.pos.y);
        CHECK(secondNode->pos.x == patch.pos.x);
        CHECK(secondNode->pos.y == patch.pos.y);

        GridPos resolved{};
        CHECK(resolveCivilizationResourceGridPosition(first.world(), patch.nodeId, resolved));
        CHECK(resolved.x == patch.pos.x);
        CHECK(resolved.y == patch.pos.y);
    }

    // Generated v2 Water stays at the hydrology center as resource authority,
    // while Gather resolves to a deterministic dry-bank access position.
    bool checkedAnyWaterAccess = false;
    bool checkedNonWaterAccess = false;
    ResourceNodeId checkedWaterNodeId = 0;
    GridPos firstWaterAccess{};
    ChunkCoord checkedWaterChunk{};
    for(const auto& chunk : first.world().generatedNaturalChunks){
        for(const auto& patch : chunk.resourcePatches){
            GridPos exact{};
            GridPos access{};
            CHECK(resolveCivilizationResourceGridPosition(
                first.world(), patch.nodeId, exact));
            CHECK(resolveCivilizationResourceAccessGridPosition(
                first.world(), patch.nodeId, access));

            if(patch.material == MaterialKind::Water){
                const HydrologyFacts facts =
                    deriveHydrologyFacts(first.world().genesisIdentity(), chunk.coord);
                CHECK(isFreshSurfaceWater(facts));
                const GridPos waterCenter = surfaceWaterCenterGrid(facts);
                CHECK(exact.x == waterCenter.x);
                CHECK(exact.y == waterCenter.y);
                CHECK(surfaceWaterGroundContainsGrid(facts, exact));
                CHECK(!surfaceWaterGroundContainsGrid(facts, access));
                CHECK(chunkCoordForGrid(access) == chunk.coord);

                const std::vector<NaturalPhysicalObstacle> obstacles =
                    deriveNaturalPhysicalObstacles(chunk);
                for(const NaturalPhysicalObstacle& obstacle : obstacles){
                    CHECK(obstacle.grid.x != access.x || obstacle.grid.y != access.y);
                }
                for(const ConstructedFacility& facility : first.world().facilities){
                    CHECK(facility.pos.x != access.x || facility.pos.y != access.y);
                }

                GridPos replayAccess{};
                CHECK(resolveCivilizationResourceAccessGridPosition(
                    second.world(), patch.nodeId, replayAccess));
                CHECK(replayAccess.x == access.x);
                CHECK(replayAccess.y == access.y);

                if(!checkedAnyWaterAccess){
                    checkedWaterNodeId = patch.nodeId;
                    firstWaterAccess = access;
                    checkedWaterChunk = chunk.coord;
                }
                checkedAnyWaterAccess = true;
            }else{
                const HydrologyFacts facts =
                    deriveHydrologyFacts(first.world().genesisIdentity(), chunk.coord);
                CHECK(!surfaceWaterGroundContainsGrid(facts, access));
                CHECK(chunkCoordForGrid(access) == chunk.coord);

                const std::vector<NaturalPhysicalObstacle> obstacles =
                    deriveNaturalPhysicalObstacles(chunk);
                for(const NaturalPhysicalObstacle& obstacle : obstacles){
                    CHECK(obstacle.grid.x != access.x || obstacle.grid.y != access.y);
                }
                for(const ConstructedFacility& facility : first.world().facilities){
                    CHECK(facility.pos.x != access.x || facility.pos.y != access.y);
                }

                GridPos replayAccess{};
                CHECK(resolveCivilizationResourceAccessGridPosition(
                    second.world(), patch.nodeId, replayAccess));
                CHECK(replayAccess.x == access.x);
                CHECK(replayAccess.y == access.y);
                checkedNonWaterAccess = true;
            }
        }
    }
    CHECK(checkedAnyWaterAccess);
    CHECK(checkedNonWaterAccess);

    // If the preferred dry bank later becomes occupied by a constructed
    // facility, the same Water ResourceNode must deterministically resolve to
    // another dry, materialized, obstacle-free bank cell instead of becoming
    // permanently unreachable.
    CHECK(checkedWaterNodeId != 0);
    // Direct hydration and external completion use the same bank identity.
    // A restored stale node position must not override generated authority.
    {
        World restored=first.world();
        auto* source=findResourceById(restored,checkedWaterNodeId);
        CHECK(source && naturalWaterNodeAtAccess(restored,firstWaterAccess)==source);
        const auto oldPos=source->pos;
        source->pos={oldPos.x+WorldChunkSpanGridCells*8,oldPos.y};
        CHECK(naturalWaterNodeAtAccess(restored,firstWaterAccess)==source);
        CHECK(!naturalWaterNodeAtAccess(restored,source->pos));
        source->quantity=0;
        CHECK(!naturalWaterNodeAtAccess(restored,firstWaterAccess));
    }
    {
        World legacy(47,0,1);
        const GridPos cell{4,5};
        ResourceNode original{901,MaterialKind::Water,2,3,false,0,cell};
        ResourceNode smaller=original; smaller.id=34;
        ResourceNode depleted=original; depleted.id=2; depleted.quantity=0;
        ResourceNode other=original; other.id=1; other.material=MaterialKind::Clay;
        legacy.resourceNodes={original,depleted,other,smaller};
        CHECK(naturalWaterNodeAtAccess(legacy,cell)==&legacy.resourceNodes.back());
        legacy.resourceNodes.back().quantity=0;
        CHECK(naturalWaterNodeAtAccess(legacy,cell)==&legacy.resourceNodes.front());
        CHECK(!naturalWaterNodeAtAccess(legacy,{cell.x+1,cell.y}));
    }
    ConstructedFacility waterBankBlocker;
    waterBankBlocker.id = 990001;
    waterBankBlocker.pos = firstWaterAccess;
    first.world().facilities.push_back(waterBankBlocker);

    GridPos reroutedWaterAccess{};
    CHECK(resolveCivilizationResourceAccessGridPosition(
        first.world(), checkedWaterNodeId, reroutedWaterAccess));
    CHECK(
        reroutedWaterAccess.x != firstWaterAccess.x
        || reroutedWaterAccess.y != firstWaterAccess.y);
    CHECK(chunkCoordForGrid(reroutedWaterAccess) == checkedWaterChunk);
    CHECK(!naturalWaterNodeAtAccess(first.world(),firstWaterAccess));
    CHECK(naturalWaterNodeAtAccess(first.world(),reroutedWaterAccess)
          ==findResourceById(first.world(),checkedWaterNodeId));
    const HydrologyFacts reroutedWaterFacts =
        deriveHydrologyFacts(first.world().genesisIdentity(), checkedWaterChunk);
    CHECK(!surfaceWaterGroundContainsGrid(
        reroutedWaterFacts, reroutedWaterAccess));
    for(const ConstructedFacility& facility : first.world().facilities){
        CHECK(
            facility.pos.x != reroutedWaterAccess.x
            || facility.pos.y != reroutedWaterAccess.y);
    }
    if(const GeneratedNaturalChunk* waterChunk =
            first.world().findGeneratedNaturalChunk(checkedWaterChunk)){
        for(const NaturalPhysicalObstacle& obstacle :
                deriveNaturalPhysicalObstacles(*waterChunk)){
            CHECK(
                obstacle.grid.x != reroutedWaterAccess.x
                || obstacle.grid.y != reroutedWaterAccess.y);
        }
    }

    // The temporary blocker exists only to exercise bank re-resolution.
    // Do not leak an intentionally incomplete fixture into the unrelated
    // snapshot-persistence assertions below.
    CHECK(!first.world().facilities.empty());
    // A non-Water resource that lands inside the water footprint must also
    // resolve to a deterministic dry interaction point instead of becoming an
    // unreachable/invisible gathering target.
    ResourceNode blockedStone;
    blockedStone.id = 990002;
    blockedStone.material = MaterialKind::Stone;
    blockedStone.quantity = 10;
    blockedStone.maxQuantity = 10;
    blockedStone.pos = surfaceWaterCenterGrid(reroutedWaterFacts);
    first.world().resourceNodes.push_back(blockedStone);

    GridPos blockedStoneAccess{};
    CHECK(resolveCivilizationResourceAccessGridPosition(
        first.world(), blockedStone.id, blockedStoneAccess));
    CHECK(
        blockedStoneAccess.x != blockedStone.pos.x
        || blockedStoneAccess.y != blockedStone.pos.y);
    CHECK(chunkCoordForGrid(blockedStoneAccess) == checkedWaterChunk);
    CHECK(!surfaceWaterGroundContainsGrid(
        reroutedWaterFacts, blockedStoneAccess));
    for(const ConstructedFacility& facility : first.world().facilities){
        CHECK(
            facility.pos.x != blockedStoneAccess.x
            || facility.pos.y != blockedStoneAccess.y);
    }
    first.world().resourceNodes.pop_back();

    CHECK(first.world().facilities.back().id == waterBankBlocker.id);
    first.world().facilities.pop_back();

    // Storage is also a Core-owned spatial entity. Presentation should only
    // consume this resolved GridPos, never guess a nearby scenery object.
    const GridPos center = first.world().initialStartRegionCenterGrid();
    StorageSite storage;
    storage.id = 9001;
    storage.pos = {center.x + 5, center.y - 3};
    storage.inventory.add({ItemKind::RawMaterial, MaterialKind::Wood, 4, 0.5, 1.0});
    first.world().storageSites.push_back(storage);

    GridPos storageResolved{};
    CHECK(resolveCivilizationStorageGridPosition(first.world(), storage.id, storageResolved));
    CHECK(storageResolved.x == storage.pos.x);
    CHECK(storageResolved.y == storage.pos.y);

    // P0 living-causality guard: resource and stock changes are only legal at
    // the authoritative physical target. A caller cannot mutate the world from
    // an unrelated position even when it knows the correct entity id.
    Character& actor = first.world().characters.front();
    actor.civilization.character = actor.id;

    GridPos gatherTarget{};
    CHECK(resolveCivilizationResourceAccessGridPosition(
        first.world(), checkedWaterNodeId, gatherTarget));
    ResourceNode* gatherNode = nullptr;
    for(auto& node : first.world().resourceNodes){
        if(node.id == checkedWaterNodeId){
            gatherNode = &node;
            break;
        }
    }
    CHECK(gatherNode != nullptr);
    CHECK(gatherNode->quantity > 0);

    CivilizationUtilityDecision gatherDecision;
    gatherDecision.intent = CivilizationIntent::Gather;
    gatherDecision.resourceNode = checkedWaterNodeId;
    gatherDecision.item = ItemKind::RawMaterial;
    gatherDecision.material = MaterialKind::Water;
    gatherDecision.quantity = 1;

    actor.civilization.inventory.add({
        ItemKind::SimpleContainer, MaterialKind::Clay, 1, 0.5, 1.0});
    CHECK(emptySimpleContainerCount(actor.civilization.inventory) >= 1);

    const int waterBeforeGather = actor.civilization.inventory.count(
        ItemKind::RawMaterial, MaterialKind::Water);
    const int nodeBeforeGather = gatherNode->quantity;
    const GridPos remoteGatherPos{gatherTarget.x + 20, gatherTarget.y + 20};
    const CivilizationExecutionResult remoteGather =
        executeCivilizationDecisionAtPosition(
            first.world(), actor, gatherDecision, remoteGatherPos);
    CHECK(!remoteGather.executed);
    CHECK(gatherNode->quantity == nodeBeforeGather);
    CHECK(actor.civilization.inventory.count(
        ItemKind::RawMaterial, MaterialKind::Water) == waterBeforeGather);

    const CivilizationExecutionResult localGather =
        executeCivilizationDecisionAtPosition(
            first.world(), actor, gatherDecision, gatherTarget);
    CHECK(localGather.executed && localGather.success);
    CHECK(gatherNode->quantity < nodeBeforeGather);
    CHECK(actor.civilization.inventory.count(
        ItemKind::RawMaterial, MaterialKind::Water) > waterBeforeGather);

    CivilizationUtilityDecision storeDecision;
    storeDecision.intent = CivilizationIntent::Store;
    storeDecision.storage = storage.id;
    storeDecision.item = ItemKind::RawMaterial;
    storeDecision.material = MaterialKind::Water;
    storeDecision.quantity = 1;

    const int carriedBeforeStore = actor.civilization.inventory.count(
        ItemKind::RawMaterial, MaterialKind::Water);
    const int storedBeforeStore = first.world().storageSites.back().inventory.count(
        ItemKind::RawMaterial, MaterialKind::Water);
    const GridPos remoteStoragePos{storageResolved.x + 20, storageResolved.y + 20};
    const CivilizationExecutionResult remoteStore =
        executeCivilizationDecisionAtPosition(
            first.world(), actor, storeDecision, remoteStoragePos);
    CHECK(!remoteStore.executed);
    CHECK(actor.civilization.inventory.count(
        ItemKind::RawMaterial, MaterialKind::Water) == carriedBeforeStore);
    CHECK(first.world().storageSites.back().inventory.count(
        ItemKind::RawMaterial, MaterialKind::Water) == storedBeforeStore);

    const CivilizationExecutionResult localStore =
        executeCivilizationDecisionAtPosition(
            first.world(), actor, storeDecision, storageResolved);
    CHECK(localStore.executed && localStore.success);
    CHECK(actor.civilization.inventory.count(
        ItemKind::RawMaterial, MaterialKind::Water) == carriedBeforeStore - 1);
    CHECK(first.world().storageSites.back().inventory.count(
        ItemKind::RawMaterial, MaterialKind::Water) == storedBeforeStore + 1);

    CivilizationUtilityDecision retrieveDecision;
    retrieveDecision.intent = CivilizationIntent::Retrieve;
    retrieveDecision.storage = storage.id;
    retrieveDecision.item = ItemKind::RawMaterial;
    retrieveDecision.material = MaterialKind::Water;
    retrieveDecision.quantity = 1;

    const int carriedBeforeRetrieve = actor.civilization.inventory.count(
        ItemKind::RawMaterial, MaterialKind::Water);
    const int storedBeforeRetrieve = first.world().storageSites.back().inventory.count(
        ItemKind::RawMaterial, MaterialKind::Water);
    const CivilizationExecutionResult remoteRetrieve =
        executeCivilizationDecisionAtPosition(
            first.world(), actor, retrieveDecision, remoteStoragePos);
    CHECK(!remoteRetrieve.executed);
    CHECK(actor.civilization.inventory.count(
        ItemKind::RawMaterial, MaterialKind::Water) == carriedBeforeRetrieve);
    CHECK(first.world().storageSites.back().inventory.count(
        ItemKind::RawMaterial, MaterialKind::Water) == storedBeforeRetrieve);

    const CivilizationExecutionResult localRetrieve =
        executeCivilizationDecisionAtPosition(
            first.world(), actor, retrieveDecision, storageResolved);
    CHECK(localRetrieve.executed && localRetrieve.success);
    CHECK(actor.civilization.inventory.count(
        ItemKind::RawMaterial, MaterialKind::Water) == carriedBeforeRetrieve + 1);
    CHECK(first.world().storageSites.back().inventory.count(
        ItemKind::RawMaterial, MaterialKind::Water) == storedBeforeRetrieve - 1);

    GridPos actorPosition{};
    CHECK(first.runtimePosition(actor.id, actorPosition));
    const SettlementFacilitySiteOpportunity sleepSite =
        chooseSettlementFacilitySite(
            first.world(), actor.id, FacilityKind::SleepingPlace, actorPosition);
    CHECK(sleepSite.available);

    CivilizationUtilityDecision planSleep;
    planSleep.intent = CivilizationIntent::Craft;
    planSleep.facilityKind = FacilityKind::SleepingPlace;
    planSleep.facilityAction = FacilityBuildAction::Plan;
    planSleep.hasFacilityTarget = true;
    planSleep.facilityTargetPos = sleepSite.pos;

    const std::size_t facilitiesBeforeRemotePlan = first.world().facilities.size();
    const GridPos remoteFacilityPos{
        sleepSite.pos.x + 20,
        sleepSite.pos.y + 20
    };
    const CivilizationExecutionResult remotePlan =
        executeCivilizationDecisionAtPosition(
            first.world(), actor, planSleep, remoteFacilityPos);
    CHECK(!remotePlan.executed);
    CHECK(first.world().facilities.size() == facilitiesBeforeRemotePlan);

    const CivilizationExecutionResult localPlan =
        executeCivilizationDecisionAtPosition(
            first.world(), actor, planSleep, sleepSite.pos);
    CHECK(localPlan.executed && localPlan.success);
    CHECK(first.world().facilities.size() == facilitiesBeforeRemotePlan + 1);

    // Unknown ids must never fabricate a spatial target.
    GridPos missing{};
    CHECK(!resolveCivilizationResourceGridPosition(first.world(), 0, missing));
    CHECK(!resolveCivilizationResourceGridPosition(first.world(), 999999999ULL, missing));
    CHECK(!resolveCivilizationResourceAccessGridPosition(first.world(), 0, missing));
    CHECK(!resolveCivilizationResourceAccessGridPosition(first.world(), 999999999ULL, missing));
    CHECK(!resolveCivilizationStorageGridPosition(first.world(), 0, missing));
    CHECK(!resolveCivilizationStorageGridPosition(first.world(), 999999999ULL, missing));

    // Snapshot v2 persists both entity positions, while generated resource
    // resolution still agrees with the immutable natural-patch position.
    std::vector<std::uint8_t> bytes;
    std::string error;
    CHECK(encodeSimulationSnapshot(first.captureSnapshot(), bytes, &error));
    CHECK(error.empty());

    SimulationStateSnapshot decoded;
    CHECK(decodeSimulationSnapshot(bytes, decoded, &error));
    CHECK(error.empty());

    const StorageSite* decodedStorage = findStorageById(decoded.world, storage.id);
    CHECK(decodedStorage != nullptr);
    CHECK(decodedStorage->pos.x == storage.pos.x);
    CHECK(decodedStorage->pos.y == storage.pos.y);

    for(const auto& patch : decoded.world.generatedNaturalChunks.front().resourcePatches){
        const ResourceNode* node = findResourceById(decoded.world, patch.nodeId);
        CHECK(node != nullptr);
        CHECK(node->pos.x == patch.pos.x);
        CHECK(node->pos.y == patch.pos.y);

        GridPos resolved{};
        CHECK(resolveCivilizationResourceGridPosition(decoded.world, patch.nodeId, resolved));
        CHECK(resolved.x == patch.pos.x);
        CHECK(resolved.y == patch.pos.y);
    }

    Simulation restored(1);
    CHECK(restored.restoreSnapshot(decoded, &error));
    CHECK(error.empty());

    const StorageSite* restoredStorage = findStorageById(restored.world(), storage.id);
    CHECK(restoredStorage != nullptr);
    CHECK(restoredStorage->pos.x == storage.pos.x);
    CHECK(restoredStorage->pos.y == storage.pos.y);

    std::cout << "civilization spatial targets passed\n";
    return 0;
}
