#include "lifelens/CoreNavigation.h"
#include "lifelens/ArtifactInvention.h"
#include "lifelens/FamilyProgression.h"
#include "lifelens/PostpartumRecovery.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include <cassert>
#include <fstream>
#include <iostream>
#include <string>
#include "LegacySnapshotCombinations.h"
using namespace lifelens;
constexpr CharacterId Father=1,Mother=3;
constexpr int Slot=40*FamilyProgressionDayMinutes+FamilyProgressionDecisionMinuteOfDay;
enum class Case { Dating, Engaged, Married, Refusal, Defer, Withdraw, Kin, Minor, Separated, TooFar, NoConception };
static const char* name(Case c){
    switch(c){case Case::Dating:return "dating";case Case::Engaged:return "engaged";case Case::Married:return "married";
    case Case::Refusal:return "receiver-refuses";case Case::Defer:return "receiver-defers";
    case Case::Withdraw:return "proposer-withdraws";case Case::Kin:return "kin";
    case Case::Minor:return "minor";case Case::NoConception:return "chance-denies";case Case::Separated:return "separated";default:return "remote";}
}
static Character& resident(Simulation& s,CharacterId id){
    for(auto& c:s.world().characters)if(c.id==id)return c;
    std::abort();
}
static std::vector<std::uint8_t> encode(const Simulation& s){
    std::vector<std::uint8_t> b;std::string e;assert(encodeSimulationSnapshot(s.captureSnapshot(),b,&e));return b;
}
static void exportGuardProbe(const char* name,const std::vector<std::uint8_t>& bytes){
    if(const auto* prefix=std::getenv("LIFELENS_FAMILY_GUARDED_FIXTURE_PREFIX")){
        std::ofstream out(std::string(prefix)+name,std::ios::binary);
        out.write(reinterpret_cast<const char*>(bytes.data()),bytes.size());
        assert(out.good());
    }
}
static bool report(const std::vector<std::string>& logs,const std::string& tag,const std::string& result,
                   std::uint64_t token){
    const std::string tok=" token="+std::to_string(token)+" ";
    return std::any_of(logs.begin(),logs.end(),[&](const auto& x){
        return x.find(tag)!=std::string::npos&&x.find("actor=3 target=1")!=std::string::npos
            &&x.find(tok)!=std::string::npos&&x.find("result="+result)!=std::string::npos;
    });
}
static WorldSeed fixedSeed(bool success=true){
    for(WorldSeed s=1;s<1000;++s)
        if(const auto roll=deterministicFamilyRoll(s,Mother,Father,30/FamilyPregnancyAttemptIntervalDays);
           success ? roll<0.04 : roll>0.95)return s;
    std::abort();
}
static SimulationStateSnapshot setup(Case c,WorldSeed seed=0,int when=Slot){
    const int started=when-30*FamilyProgressionDayMinutes-20;
    Simulation s(seed?seed:fixedSeed(c!=Case::NoConception));s.setupNewGame();
    s.world().minute=when-1;
    auto& mother=resident(s,Mother);
    auto& father=resident(s,Father);
    assert(mother.sex==Sex::Female&&father.sex==Sex::Male);
    for(auto& a:s.world().characters){
        a.needs={0.02,0.02,0.02,0.02,0.02};
        a.emotion.anxiety=0;
    }
    for(auto* a:{&mother,&father}){
        a->lifeCondition.lifeGoalFamilyFocus=0.95;
        a->lifeCondition.physicalHealth=1.0;
        a->lifeCondition.reproductivePotential=1.0;
        a->genetics.healthPotential=0.95;
        a->personality.conscientiousness=0.93;
        a->personality.patience=0.90;
    }
    s.relationships().getOrCreate(Mother,Father); s.relationships().getOrCreate(Father,Mother);
    for(auto* r:{&s.relationships().getOrCreate(Mother,Father),&s.relationships().getOrCreate(Father,Mother)}){
        r->affection=r->trust=r->respect=r->comfort=r->familiarity=r->attraction=
            r->romanticInterest=r->sexualAttraction=r->commitment=0.95;
        r->conflict=r->jealousy=r->fear=r->grudge=0;
    }
    assert(s.romances().startDating(Mother,Father,Mother,started));
    if(c==Case::Engaged ||c==Case::Married ||c==Case::Separated)
        assert(s.romances().engage(Mother,Father,started+10));
    if(c==Case::Married ||c==Case::Separated){
        assert(s.romances().marry(Mother,Father,started+20));
        assert(s.genealogy().linkSpouses(Mother,Father));
    }
    if(c==Case::Separated)assert(s.romances().separate(Mother,Father,started+30));
    if(c==Case::Refusal){father.lifeCondition.lifeGoalFamilyFocus=0;father.personality.conscientiousness=0;}
    if(c==Case::Minor){
        father.hasBirthMinute=true;father.birthMinute =when-16*LifeMinutesPerYear;
        father.lifeStage=LifeStage::Teen;
    }
    if(c==Case::Kin)assert(s.genealogy().registerBirth(Mother,Father,2));
    if(c==Case::Defer)father.needs.hunger=0.83;
    GridPos at{};assert(s.runtimePosition(Father,at));
    GridPos walk{};bool found=false;
    for(const auto d:{GridPos{2,0},GridPos{0,2},GridPos{-2,0},GridPos{0,-2}}){
        GridPos p{at.x+d.x,at.y+d.y};std::vector<GridPos> route;
        if(coreGroundTraversable(s.world(),p)&&buildCoreGroundRoute(s.world(),p,at,1,route)&&!route.empty()){
            walk=p;found=true;break;
        }
    }
    assert(found);
    auto start=s.captureSnapshot();
    start.runtime.at(Mother).pos=c==Case::TooFar?GridPos{at.x+60,at.y+60}:walk;
    for(auto& row:start.runtime)if(row.first!=Mother)row.second.penaltyUntilMinute=when+35;
    return start;
}
#if !defined(EXPECT_CURRENT_MAIN)
constexpr CharacterId Child=9001, OtherParent=2;
static void restoreExact(Simulation& s,const std::vector<std::uint8_t>& bytes){
    SimulationStateSnapshot state;std::string error;
    if(!decodeSimulationSnapshot(bytes,state,&error)||!s.restoreSnapshot(state,&error)){
        std::cerr<<error<<'\n';
        std::abort();
    }
    assert(encode(s)==bytes);
}
static auto combinedFixture(){
    auto state=setup(Case::Dating);
    assert(OtherParent!=Mother&&OtherParent!=Father);
    for(auto& c:state.world.characters){
        if(c.id==OtherParent)c.alive=false;
        if(c.id!=Mother)continue;
        c.civilization.inventory=Inventory{};
        c.civilization.inventory.add({ItemKind::SimpleContainer,MaterialKind::Wood,1,.7,1});
        c.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Water,1,.7,1});
        c.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::PlantFood,1,.7,1});
    }
    Character child;
    child.id=Child;child.name="CombinedCareBaby";child.sex=Sex::Female;child.alive=true;
    child.hasBirthMinute=true;child.birthMinute=state.world.minute-60;
    child.lifeStage=LifeStage::Baby;
    // Mother is second: the fixture verifies portable provisions, not nursing.
    child.parentIds={OtherParent,Mother};child.civilization.character=Child;
    child.needs={.05,.05,.05,.05,.05};child.development.health=1;
    applyLifeStageProfile(child,LifeStage::Baby);
    state.world.characters.push_back(child);
    SimulationRuntimeSnapshot cr;cr.pos=state.runtime.at(Mother).pos;
    assert(state.runtime.emplace(Child,cr).second);
    assert(state.genealogy.registerBirth(Child,OtherParent,Mother));
    auto& direct=state.relationships.getOrCreate(Mother,Child);
    direct.affection=direct.commitment=direct.comfort=.95;
    return state;
}
static void checkFamilyDefersForLocalUrgentDirectCare(){
    // Both lanes branch from the same legitimately issued native token,
    // after that minute's real care scan; the local pair differs only in infant thirst.
    Simulation issuer{1};std::string error;
    assert(issuer.restoreSnapshot(combinedFixture(),&error));
    issuer.step();
    assert(issuer.world().minute==Slot);
    const auto proposal=issuer.observePendingContextAction(Mother);
    assert(proposal.active&&proposal.token&&proposal.kind==ContextActionKind::Social
        &&proposal.socialIntent==SocialIntent::FamilyPlanning&&proposal.targetResident==Father);
    const auto left=portableWaterCount(resident(issuer,Mother).civilization.inventory);
    if(left==0) resident(issuer,Mother).civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Water,1,.7,1});
    issuer.step(); // same token, after the regular care scan and before arrival
    assert(issuer.world().minute==Slot+1);
    assert(issuer.observePendingContextAction(Mother).token==proposal.token);
    const auto common=encode(issuer);
    assert(common[8]==SimulationSnapshotFamilyPlanningFormatVersion);
    assert(checkLegacySnapshotCombinations(common));
    exportGuardProbe("combined-pending.bin",common);

    for(const int scenario:{0,1,2}){
        const bool urgent=scenario==1;
        const bool distant=scenario==2;
        Simulation sim{1},replay{1};
        restoreExact(sim,common);
        if(urgent || distant)resident(sim,Child).needs.thirst=.96;
        if(distant){
            auto state=sim.captureSnapshot();
            const GridPos home=state.runtime.at(Child).pos;
            bool found=false;
            for(int x=-30;x<=30 && !found;++x)for(int y=-30;y<=30;++y){
                const GridPos far{home.x+x,home.y+y};
                if(!contextActionNearTarget(home,far,15)
                   && coreGroundTraversable(state.world,far)){
                    state.runtime.at(Child).pos=far;
                    found=true;
                    break;
                }
            }
            assert(found && sim.restoreSnapshot(state,&error));
        }
        const auto start=encode(sim);
        assert(start[8]==SimulationSnapshotFamilyPlanningFormatVersion);
        restoreExact(replay,start);
        const auto water=portableWaterCount(resident(sim,Mother).civilization.inventory);
        const auto food=resident(sim,Mother).civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::PlantFood);
        const auto thirst=resident(sim,Child).needs.thirst;
        assert(water==1&&food==1);
        std::vector<CoreContextOutcomeEvent> feed;
        std::vector<std::string> trace;
        sim.onEvent([&](const auto& e){trace.push_back(e);});
        sim.onCoreContextOutcome([&](const auto& e){
            if(e.kind==ContextActionKind::Parenting&&e.code==CoreContextOutcomeCode::ParentingPerformed
                &&e.actor==Mother&&e.target==Child)feed.push_back(e);
        });
        for(int minute=0;minute<8;++minute){
            sim.step();replay.step();
            assert(encode(sim)==encode(replay));
            if(urgent)assert(!sim.pregnancies().activeFor(Mother));
        }
        const auto end=encode(sim);
        assert(end[8]==SimulationSnapshotBinaryFormatVersion);
        assert(sim.observePendingContextAction(Mother).token!=proposal.token);
        if(urgent){
            assert(feed.size()==1&&feed.front().token!=0&&feed.front().token!=proposal.token);
            assert(resident(sim,Child).needs.thirst<thirst-.3);
            assert(portableWaterCount(resident(sim,Mother).civilization.inventory)==0);
            assert(resident(sim,Mother).civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==0);
            assert(report(trace,"CORE_FAMILY_PLANNING_RESULT","dependent-care-deferred",proposal.token));
            assert(!report(trace,"CORE_FAMILY_PLANNING_RECEIVER","accepted",proposal.token));
            assert(!report(trace,"CORE_FAMILY_PLANNING_RESULT","conceived",proposal.token));
        }else{
            assert(feed.empty());
            assert(!report(trace,"CORE_FAMILY_PLANNING_RESULT","dependent-care-deferred",proposal.token));
            const auto* pregnancy=sim.pregnancies().activeFor(Mother);
            assert(pregnancy&&pregnancy->geneticPartner==Father);
            assert(report(trace,"CORE_FAMILY_PLANNING_RECEIVER","accepted",proposal.token));
            assert(report(trace,"CORE_FAMILY_PLANNING_RECHECK","accepted",proposal.token));
            assert(report(trace,"CORE_FAMILY_PLANNING_RESULT","conceived",proposal.token));
        }
        if(!distant) exportGuardProbe(urgent?"combined-care-settled.bin":"combined-family-settled.bin",end);
        std::cout<<"urgent="<<(urgent || distant)<<" distant="<<distant<<" originalToken="<<proposal.token<<" careReceipts="<<feed.size()
                 <<" infantThirst="<<thirst<<"->"<<resident(sim,Child).needs.thirst
                 <<" conception="<<(sim.pregnancies().activeFor(Mother)!=nullptr)
                 <<" byteExactReplayEveryMinute=1\n";
    }
}


static void checkBirthGates(){
    // The fixture positions residents and begins an already-existing
    // pregnancy so the real birth algorithm emits its own BirthBook entry.
    // Neither the boundary nor the later independent choice forces a result.
    WorldSeed seed=1;
    constexpr int birthSlot=Slot+PregnancyGestationMinutes;
    constexpr int nextSlot=birthSlot+FamilyPregnancyAttemptIntervalDays*FamilyProgressionDayMinutes;
    while(deterministicFamilyRoll(seed,Mother,Father,30/FamilyPregnancyAttemptIntervalDays)>=0.05
       ||deterministicFamilyRoll(seed,Mother,Father,37/FamilyPregnancyAttemptIntervalDays)>=0.05)
        assert(++seed<10000);
    Simulation boundary{1};std::string error;
    assert(boundary.restoreSnapshot(setup(Case::Married,seed,birthSlot),&error));
    std::vector<std::string> events;
    boundary.onEvent([&](const std::string& e){events.push_back(e);});
    assert(boundary.pregnancies().start(Mother,Father,birthSlot-PregnancyGestationMinutes));
    boundary.step();
    assert(boundary.world().minute==birthSlot &&boundary.births().all().size()==1);
    const auto receipt=boundary.births().all().front();
    assert(receipt.parentA==Mother &&receipt.parentB==Father&&receipt.birthMinute==birthSlot);
    assert(!boundary.pregnancies().activeFor(Mother));
    assert(!boundary.observePendingContextAction(Mother).active);
    assert(std::any_of(events.begin(),events.end(),[&](const auto& e){
        return e.find("CORE_FAMILY_PLANNING_POSTPARTUM actor=3 target=1 child="
            +std::to_string(receipt.childId))!=std::string::npos
            &&e.find("phase=before-issue")!=std::string::npos;
    }));

    auto later=boundary.captureSnapshot();
    later.world.minute=nextSlot-1;
    for(auto& c:later.world.characters){
        c.needs={0.02,0.02,0.02,0.02,0.02};
        if(c.id==Father||c.id==Mother){c.health={};c.lifeCondition.physicalHealth=1.0;}
    }
    for(auto& [id,runtime]:later.runtime)if(id!=Mother)runtime.penaltyUntilMinute=nextSlot+30;
    assert(boundary.restoreSnapshot(later,&error));
    assert(!observePostpartumRecovery(boundary.births(),resident(boundary,Mother),nextSlot).blocksConception());
    assert(!boundary.pregnancies().activeFor(Mother));
    boundary.step();
    const auto renewed=boundary.observePendingContextAction(Mother);
    assert(renewed.active&&renewed.socialIntent==SocialIntent::FamilyPlanning);
    assert(!boundary.pregnancies().activeFor(Mother));
    for(int n=0;n<14&&!boundary.pregnancies().activeFor(Mother);++n)boundary.step();
    const auto* conceived=boundary.pregnancies().activeFor(Mother);
    assert(conceived&&conceived->geneticPartner==Father);
    assert(report(events,"CORE_FAMILY_PLANNING_RECEIVER","accepted",renewed.token));
    assert(report(events,"CORE_FAMILY_PLANNING_RECHECK","accepted",renewed.token));
    assert(report(events,"CORE_FAMILY_PLANNING_RESULT","conceived",renewed.token));

    // Counterfactual: after the same proposal has been issued, an existing
    // gestation reaches its due boundary before the proposed action resolves.
    // Produce the actual receipt via the normal birth transition.
    Simulation duringTravel{1};
    assert(duringTravel.restoreSnapshot(setup(Case::Married,seed,birthSlot),&error));
    std::vector<std::string> travelingEvents;
    duringTravel.onEvent([&](const auto& e){travelingEvents.push_back(e);});
    duringTravel.step();
    const auto inFlight=duringTravel.observePendingContextAction(Mother);
    assert(inFlight.active&&inFlight.socialIntent==SocialIntent::FamilyPlanning);
    assert(duringTravel.pregnancies().start(Mother,Father,birthSlot+1-PregnancyGestationMinutes));
    duringTravel.step();
    assert(duringTravel.births().all().size()==1);
    assert(duringTravel.births().all().front().birthMinute==birthSlot+1);
    assert(!duringTravel.pregnancies().activeFor(Mother));
    auto afterBirth=duringTravel.captureSnapshot();

    // The untouched trajectory may already stop travel through genuine
    // survival preemption. Preserve and prove that stricter existing gate.
    for(int n=0;n<10&&duringTravel.observePendingContextAction(Mother).token==inFlight.token;++n)
        duringTravel.step();
    assert(!duringTravel.pregnancies().activeFor(Mother));
    assert(std::any_of(travelingEvents.begin(),travelingEvents.end(),[](const auto& e){
        return e.find("preempted current activity for critical survival need")!=std::string::npos;
    }));

    // A second controlled arm relieves immediate physical needs after the
    // same real delivery, so the still-live interaction reaches its own
    // execution guard. The birth record, minute, route and token are intact.
    for(auto& c:afterBirth.world.characters)
        if(c.id==Mother ||c.id==afterBirth.births.all().front().childId)
            c.needs={0.02,0.02,0.02,0.02,0.02};
    Simulation relieved{1};
    assert(relieved.restoreSnapshot(afterBirth,&error));
    std::vector<std::string> relievedEvents;
    relieved.onEvent([&](const std::string& e){relievedEvents.push_back(e);});
    for(int n=0;n<10&&relieved.observePendingContextAction(Mother).token==inFlight.token;++n)
        relieved.step();
    assert(!relieved.pregnancies().activeFor(Mother));
    assert(report(relievedEvents,"CORE_FAMILY_PLANNING_RESULT","postpartum-recovery",inFlight.token));
    assert(!report(relievedEvents,"CORE_FAMILY_PLANNING_RECEIVER","accepted",inFlight.token));
    std::cout<<"postpartum actual birth at slot deferred; survival and in-flight birth guards checked; later healthy reciprocal route eligible\n";
}
#endif

int main(int argc,char** argv){
    if(argc==2){
        auto starts=setup(Case::Married);
        Simulation legacy{1};std::string err;
        if(!legacy.restoreSnapshot(starts,&err)){std::cerr<<err<<"\n";return 2;}
        const auto b=encode(legacy);std::ofstream f(argv[1],std::ios::binary);
        f.write(reinterpret_cast<const char*>(b.data()),b.size());return f?0:2;
    }
    if(argc==3){
        std::ifstream old(argv[2],std::ios::binary);
        const std::vector<std::uint8_t> b((std::istreambuf_iterator<char>(old)),{});
        Simulation legacy{1};std::string error;SimulationStateSnapshot saved;
        assert(decodeSimulationSnapshot(b,saved,&error)&&legacy.restoreSnapshot(saved,&error));
        assert(encode(legacy)==b);
        assert(b[8]==SimulationSnapshotBinaryFormatVersion);
        auto forged=b;
        forged[8]=SimulationSnapshotFamilyPlanningFormatVersion;
        assert(!decodeSimulationSnapshot(forged,saved,&error));
    }
#if defined(EXPECT_CURRENT_MAIN)
    for(auto c:{Case::Dating,Case::Married,Case::Refusal}){
        Simulation s{1};std::string error;assert(s.restoreSnapshot(setup(c),&error));s.step();
        const bool conceived=s.pregnancies().activeFor(Mother)!=nullptr;
        assert(conceived==(c==Case::Married));
        std::cout<<name(c)<<" current-main-conceived="<<conceived<<"\n";
    }
#else
    int conceptionMinute=-1;
    for(auto c:{Case::Dating,Case::Engaged,Case::Married,Case::Refusal,Case::Defer,Case::Withdraw,
                Case::Kin,Case::Minor,Case::Separated,Case::TooFar,Case::NoConception}){
        Simulation s{1};std::string error;assert(s.restoreSnapshot(setup(c),&error));
        std::vector<std::string> events,replayEvents;
        s.onEvent([&](const std::string& e){events.push_back(e);});
        GridPos origin{};assert(s.runtimePosition(Mother,origin));
        s.step();assert(s.world().minute==Slot);
        assert(s.pregnancies().activeFor(Mother)==nullptr);
        const auto proposal=s.observePendingContextAction(Mother);
        if(c==Case::Kin ||c==Case::Minor ||c==Case::Separated ||c==Case::TooFar){
            assert(!proposal.active);
            std::cout<<name(c)<<" no-token\n";continue;
        }
        assert(proposal.active&&proposal.kind==ContextActionKind::Social
            &&proposal.socialIntent==SocialIntent::FamilyPlanning &&proposal.targetResident==Father);
        assert(!s.observeResidentPresentation(Mother).active);
        Simulation external{1};assert(external.restoreSnapshot(s.captureSnapshot(),&error));
        external.setExternalPhysicalExecution(true);
        GridPos target{};assert(s.runtimePosition(Father,target));
        assert(!external.completeExternalContextAction(Mother,proposal.token,target));
        assert(!external.pregnancies().activeFor(Mother));
        if(c==Case::Withdraw)resident(s,Mother).lifeCondition.lifeGoalFamilyFocus=0.0;
        GridPos inTransit=origin;
        for(int wait=0;wait<3&&sameGridPos(inTransit,origin);++wait){
            s.step();
            assert(s.runtimePosition(Mother,inTransit));
        }
        assert(!sameGridPos(inTransit,origin));
        assert(s.observePendingContextAction(Mother).token==proposal.token);
        assert(!s.pregnancies().activeFor(Mother));
        const auto saved=encode(s);SimulationStateSnapshot decoded;Simulation replay{1};
        assert(saved[8]==SimulationSnapshotFamilyPlanningFormatVersion);
        auto unguarded=saved;
        unguarded[8]=SimulationSnapshotBinaryFormatVersion;
        assert(!decodeSimulationSnapshot(unguarded,decoded,&error));
        assert(decodeSimulationSnapshot(saved,decoded,&error)&&replay.restoreSnapshot(decoded,&error));
        if(c==Case::Dating){
            exportGuardProbe("pending.bin",saved);
            auto artifacts=s.captureSnapshot();
            const ArtifactDesign design{{{MaterialKind::Flint,ArtifactShape::Edge,ArtifactJoint::Integral,1},
                {MaterialKind::Wood,ArtifactShape::Rod,ArtifactJoint::Bound,2},
                {MaterialKind::Fiber,ArtifactShape::Cord,ArtifactJoint::Bound,1}}};
            PhysicalArtifact a;
            a.id=123; a.creator=Mother; a.createdMinute=artifacts.world.minute;
            a.design=design; a.durability=measureArtifact(design).durability;
            for(auto& resident:artifacts.world.characters)
                if(resident.id==Mother)resident.civilization.inventory.artifacts.push_back(a);
            std::vector<std::uint8_t> withArtifact;
            assert(encodeSimulationSnapshot(artifacts,withArtifact,&error));
            assert(withArtifact[8]==SimulationSnapshotFamilyPlanningFormatVersion);
            SimulationStateSnapshot loadedArtifact;
            Simulation artifactReplay{1};
            assert(decodeSimulationSnapshot(withArtifact,loadedArtifact,&error)
                   &&artifactReplay.restoreSnapshot(loadedArtifact,&error));
            assert(encode(artifactReplay)==withArtifact);
            exportGuardProbe("pending-artifact.bin",withArtifact);
        }
        replay.onEvent([&](const std::string& e){replayEvents.push_back(e);});
        assert(encode(replay)==saved);
        for(int n=0;n<14&&s.observePendingContextAction(Mother).token==proposal.token;++n){
            s.step();replay.step();
        }
        assert(encode(replay)==encode(s));
        const auto settled=encode(s);
        assert(settled[8]==SimulationSnapshotBinaryFormatVersion);
        if(c==Case::Dating)exportGuardProbe("settled.bin",settled);
        const auto* pregnancy=s.pregnancies().activeFor(Mother);
        const bool positive=c==Case::Dating||c==Case::Engaged||c==Case::Married;
        GridPos end{};assert(s.runtimePosition(Mother,end));
        assert(!sameGridPos(origin,end));
        assert(report(events,"CORE_FAMILY_PLANNING_RECEIVER",
            c==Case::Refusal?"refused":c==Case::Defer?"deferred":"accepted",proposal.token));
        if(c==Case::Withdraw)assert(report(events,"CORE_FAMILY_PLANNING_RECHECK","refused",proposal.token));
        assert((pregnancy!=nullptr)==positive);
        if(c==Case::NoConception) assert(report(events,"CORE_FAMILY_PLANNING_RESULT","no-conception",proposal.token));
        if(positive){
            assert(pregnancy->geneticPartner==Father);
            assert(report(events,"CORE_FAMILY_PLANNING_RESULT","conceived",proposal.token));
            if(conceptionMinute<0)conceptionMinute=pregnancy->conceptionMinute;
            else assert(pregnancy->conceptionMinute==conceptionMinute);
            if(c==Case::Dating){
                const auto* pair=s.romances().findActivePair(Mother,Father);
                assert(pair&&pair->stage==RomanceStage::Dating&&pair->marriedMinute<0);
                assert(s.genealogy().relationBetween(Mother,Father)!=KinshipType::Spouse);
                const int due=pregnancy->dueMinute;
                // Unit boundary: advance clock directly to the existing
                // birth transition, not a natural 280-day survival claim.
                s.world().minute=due-1;
                s.step();
                assert(!s.pregnancies().activeFor(Mother));
                assert(!s.births().all().empty());
                const auto& birth=s.births().all().back();
                assert(birth.parentA==Mother&&birth.parentB==Father);
                assert(s.genealogy().isDirectParent(Mother,birth.childId)
                    && s.genealogy().isDirectParent(Father,birth.childId));
            }
        }
        if(!positive){
            // Reach the same boundary at which a successful pregnancy
            // would become due. The prior choice must not produce a child.
            s.world().minute=Slot+3+PregnancyGestationMinutes-1;
            s.step();
            assert(!s.pregnancies().activeFor(Mother)&&s.births().all().empty());
            assert(s.world().characters.size()==4);
        }
        std::cout<<name(c)<<" token="<<proposal.token<<" conceived="<<positive
            <<" byte-identical-replay=1 actual-grid-motion=1\n";
    }
    checkBirthGates();
    checkFamilyDefersForLocalUrgentDirectCare();
#endif
}
