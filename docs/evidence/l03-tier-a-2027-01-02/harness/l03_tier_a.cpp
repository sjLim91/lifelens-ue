// L03 Phase 2-A Tier A — independent shadow observation harness.
// Built OUTSIDE product source. Compiles against unmodified origin/main
// LifeLensCore public headers/library only. No product code, save format,
// or policy changes. All observation is read-only via public Core APIs.
//
// Modes:
//   fixture       <seed> <outbase>           : construct reconstructed base pregnancy save
//   group-start   <startin> <group> <out>    : apply group input fixture, write start.bin
//   run           <startin> <group> <ON|OFF> <outdir> <minutes> <ck1,ck2,...>
//   verify        <startin> <steps> <outbin> : restore file, step N, write encoded snapshot
//   digest        <startin>                  : print encode(decode(bytes)) equality + sha256
//
// group: IDLE | EAT | SLEEP | NOFOOD | PP_IDLE | PP_EAT | PP_NOFOOD
#include <algorithm>
#include <array>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <map>
#include <optional>
#include <sstream>
#include <string>
#include <vector>

#include "lifelens/PostpartumRecovery.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

// ------------------------- SHA-256 -------------------------
namespace sha {
struct Ctx {
    std::uint32_t h[8];
    std::uint64_t len=0;
    std::uint8_t buf[64];
    std::size_t n=0;
};
static const std::uint32_t K[64]={
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2};
static inline std::uint32_t rotr(std::uint32_t x,int n){return (x>>n)|(x<<(32-n));}
static void block(Ctx& c,const std::uint8_t* p){
    std::uint32_t w[64];
    for(int i=0;i<16;++i) w[i]=(std::uint32_t)p[i*4]<<24|(std::uint32_t)p[i*4+1]<<16|(std::uint32_t)p[i*4+2]<<8|p[i*4+3];
    for(int i=16;i<64;++i){
        std::uint32_t s0=rotr(w[i-15],7)^rotr(w[i-15],18)^(w[i-15]>>3);
        std::uint32_t s1=rotr(w[i-2],17)^rotr(w[i-2],19)^(w[i-2]>>10);
        w[i]=w[i-16]+s0+w[i-7]+s1;
    }
    std::uint32_t a=c.h[0],b=c.h[1],cc=c.h[2],d=c.h[3],e=c.h[4],f=c.h[5],g=c.h[6],h=c.h[7];
    for(int i=0;i<64;++i){
        std::uint32_t S1=rotr(e,6)^rotr(e,11)^rotr(e,25);
        std::uint32_t ch=(e&f)^((~e)&g);
        std::uint32_t t1=h+S1+ch+K[i]+w[i];
        std::uint32_t S0=rotr(a,2)^rotr(a,13)^rotr(a,22);
        std::uint32_t maj=(a&b)^(a&cc)^(b&cc);
        std::uint32_t t2=S0+maj;
        h=g;g=f;f=e;e=d+t1;d=cc;cc=b;b=a;a=t1+t2;
    }
    c.h[0]+=a;c.h[1]+=b;c.h[2]+=cc;c.h[3]+=d;c.h[4]+=e;c.h[5]+=f;c.h[6]+=g;c.h[7]+=h;
}
static std::string hash(const std::uint8_t* data,std::size_t size){
    Ctx c{{0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19},0,{0},0};
    std::uint64_t bits=static_cast<std::uint64_t>(size)*8;
    std::size_t i=0;
    for(;i+64<=size;i+=64) block(c,data+i);
    std::uint8_t tail[128]={0};
    std::size_t rem=size-i;
    for(std::size_t j=0;j<rem;++j) tail[j]=data[i+j];
    tail[rem]=0x80;
    std::size_t total=rem+1+8<=64?64:128;
    for(int j=0;j<8;++j) tail[total-1-j]=(std::uint8_t)(bits>>(8*j));
    block(c,tail);
    if(total==128) block(c,tail+64);
    static const char* d="0123456789abcdef";
    std::string s; s.reserve(64);
    for(int j=0;j<8;++j){ for(int b=3;b>=0;--b){ std::uint8_t v=(c.h[j]>>(b*8))&0xff; s.push_back(d[v>>4]); s.push_back(d[v&15]); } }
    return s;
}
static std::string hash(const std::vector<std::uint8_t>& b){ return hash(b.data(),b.size()); }
static std::string hashFile(const std::string& path){
    std::ifstream f(path,std::ios::binary);
    if(!f) return "";
    std::vector<std::uint8_t> b((std::istreambuf_iterator<char>(f)),{});
    return hash(b);
}
} // namespace sha

static double nowSec(){
    return std::chrono::duration<double>(std::chrono::steady_clock::now().time_since_epoch()).count();
}

static std::vector<std::uint8_t> readBytes(const std::string& path){
    std::ifstream f(path,std::ios::binary);
    if(!f){ std::cerr<<"cannot read "<<path<<"\n"; std::exit(2); }
    return std::vector<std::uint8_t>((std::istreambuf_iterator<char>(f)),{});
}
static void writeBytes(const std::string& path,const std::vector<std::uint8_t>& b){
    std::ofstream f(path,std::ios::binary);
    if(!f){ std::cerr<<"cannot write "<<path<<"\n"; std::exit(2); }
    f.write(reinterpret_cast<const char*>(b.data()),static_cast<std::streamsize>(b.size()));
}
static std::vector<std::uint8_t> encodeSim(const Simulation& sim){
    std::vector<std::uint8_t> b; std::string err;
    if(!encodeSimulationSnapshot(sim.captureSnapshot(),b,&err)){
        std::cerr<<"encode failed: "<<err<<"\n"; std::exit(3);
    }
    return b;
}
static Simulation restoreSim(const std::vector<std::uint8_t>& bytes){
    SimulationStateSnapshot snap; std::string err;
    if(!decodeSimulationSnapshot(bytes,snap,&err)){ std::cerr<<"decode failed: "<<err<<"\n"; std::exit(4); }
    Simulation sim(snap.world.seed,snap.world.populationSeed,snap.world.generationVersion,snap.ruleset);
    if(!sim.restoreSnapshot(snap,&err)){ std::cerr<<"restore failed: "<<err<<"\n"; std::exit(5); }
    return sim;
}
static const Character* mom(const Simulation& sim){ return findObservedCharacter(sim.world(),4); }
static int foodCount(const Character& c){ return c.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::PlantFood); }
static int waterCount(const Character& c){ return portableWaterCount(c.civilization.inventory); }
static int containerCount(const Character& c){ return simpleContainerCount(c.civilization.inventory); }
static long long waterNodeStock(const Simulation& sim){
    long long total=0;
    for(const auto& n:sim.world().resourceNodes) if(n.material==MaterialKind::Water) total+=n.quantity;
    return total;
}
static long long foodNodeStock(const Simulation& sim){
    long long total=0;
    for(const auto& n:sim.world().resourceNodes) if(n.material==MaterialKind::PlantFood) total+=n.quantity;
    return total;
}
static const char* presKindName(PresentationActionKind k){
    switch(k){
        case PresentationActionKind::None: return "None";
        case PresentationActionKind::Physical: return "Physical";
        case PresentationActionKind::Social: return "Social";
        case PresentationActionKind::Civilization: return "Civilization";
        case PresentationActionKind::Parenting: return "Parenting";
        case PresentationActionKind::KnowledgeTeaching: return "KnowledgeTeaching";
        case PresentationActionKind::Trade: return "Trade";
    }
    return "?";
}
static const char* phaseName(PresentationActionPhase p){
    switch(p){ case PresentationActionPhase::Idle: return "Idle"; case PresentationActionPhase::Moving: return "Moving"; case PresentationActionPhase::Interacting: return "Interacting"; }
    return "?";
}
static const char* ctxKindName(ContextActionKind k){
    switch(k){
        case ContextActionKind::None: return "None";
        case ContextActionKind::Social: return "Social";
        case ContextActionKind::Parenting: return "Parenting";
        case ContextActionKind::KnowledgeTeaching: return "KnowledgeTeaching";
        case ContextActionKind::Civilization: return "Civilization";
        case ContextActionKind::Trade: return "Trade";
    }
    return "?";
}
static const char* civIntentNameSafe(CivilizationIntent v){ return civilizationIntentName(v); }
static const char* parentingName(ParentingAction a){
    switch(a){
        case ParentingAction::Feed: return "Feed";
        case ParentingAction::PutToSleep: return "PutToSleep";
        case ParentingAction::Bathe: return "Bathe";
        case ParentingAction::ToiletAssist: return "ToiletAssist";
        case ParentingAction::Hold: return "Hold";
        case ParentingAction::Play: return "Play";
        case ParentingAction::Educate: return "Educate";
        case ParentingAction::Discipline: return "Discipline";
        case ParentingAction::Comfort: return "Comfort";
        case ParentingAction::HealthCare: return "HealthCare";
    }
    return "?";
}
static const char* postpartumName(PostpartumRecoveryPhase p){
    switch(p){
        case PostpartumRecoveryPhase::NoBirthReceipt: return "NoBirthReceipt";
        case PostpartumRecoveryPhase::MinimumRecovery: return "MinimumRecovery";
        case PostpartumRecoveryPhase::NeedsSupport: return "NeedsSupport";
        case PostpartumRecoveryPhase::Recovered: return "Recovered";
    }
    return "?";
}

// Apply a controlled group input fixture through existing persisted world fields.
// Never writes Needs, HealthState, PregnancyState, BirthBook or RNG.
static void applyGroupInput(Simulation& sim,const std::string& group){
    if(group=="IDLE"||group=="PP_IDLE") return;
    if(group=="EAT"||group=="PP_EAT"){
        Character* m=nullptr;
        for(auto& c:sim.world().characters) if(c.id==4) m=&c;
        if(m==nullptr){ std::cerr<<"no mother\n"; std::exit(6); }
        // Provisioning via existing carried inventory fields.
        ItemStack food; food.kind=ItemKind::RawMaterial; food.material=MaterialKind::PlantFood;
        food.quantity=120; food.quality=1.0; food.durability=1.0;
        ItemStack water; water.kind=ItemKind::RawMaterial; water.material=MaterialKind::Water;
        water.quantity=120; water.quality=0.5; water.durability=1.0;
        ItemStack container; container.kind=ItemKind::SimpleContainer; container.material=MaterialKind::Unknown;
        container.quantity=120; container.quality=0.5; container.durability=1.0;
        m->civilization.inventory.add(food);
        m->civilization.inventory.add(water);
        m->civilization.inventory.add(container);
        return;
    }
    if(group=="SLEEP"){
        const Character* m=mom(sim);
        if(m==nullptr){ std::cerr<<"no mother\n"; std::exit(6); }
        GridPos pos{}; if(!sim.runtimePosition(4,pos)){ std::cerr<<"no runtime pos\n"; std::exit(6); }
        const FacilityConstructionSpec spec=facilityConstructionSpec(FacilityKind::Shelter);
        ConstructedFacility shelter;
        shelter.id=99002;
        shelter.kind=FacilityKind::Shelter;
        shelter.state=FacilityState::Operational;
        shelter.pos=pos;
        shelter.initiatedBy=4;
        shelter.lastWorkedBy=4;
        shelter.startedMinute=sim.world().minute;
        shelter.completedMinute=sim.world().minute;
        shelter.requiredWork=spec.requiredWork;
        shelter.constructionWork=spec.requiredWork;
        shelter.durability=1.0;
        shelter.active=true;
        for(auto req:spec.requirements){ req.delivered=req.required; shelter.requirements.push_back(req); }
        sim.world().facilities.push_back(shelter);
        return;
    }
    if(group=="NOFOOD"||group=="PP_NOFOOD"){
        // Deplete accessible natural PlantFood stock (existing world input):
        // every PlantFood resource node quantity becomes 0; no food stock is created.
        for(auto& n:sim.world().resourceNodes) if(n.material==MaterialKind::PlantFood) n.quantity=0;
        return;
    }
    std::cerr<<"unknown group "<<group<<"\n"; std::exit(7);
}

static int cmdFixture(const std::string& seedStr,const std::string& outDir){
    WorldSeed seed=std::strtoull(seedStr.c_str(),nullptr,10);
    std::string mk="mkdir -p '"+outDir+"'"; if(std::system(mk.c_str())!=0) return 8;
    Simulation sim(seed,0,CurrentWorldGenerationVersion);
    sim.setupNewGame();
    if(sim.world().characters.size()<4){ std::cerr<<"unexpected founder count\n"; return 9; }
    const Character* f=findObservedCharacter(sim.world(),4);
    const Character* p=findObservedCharacter(sim.world(),2);
    if(f==nullptr||p==nullptr||f->sex!=Sex::Female||p->sex!=Sex::Male){
        std::cerr<<"sex/id contract mismatch seed="<<seed<<"\n"; return 9;
    }
    const int conceptionMinute=sim.world().minute;
    PregnancyState* st=sim.pregnancies().start(4,2,conceptionMinute);
    if(st==nullptr){ std::cerr<<"pregnancy start failed\n"; return 9; }
    auto bytes=encodeSim(sim);
    writeBytes(outDir+"/base_start.bin",bytes);
    std::ofstream meta(outDir+"/base_meta.txt");
    meta<<"seed="<<seed<<"\nconception_minute="<<conceptionMinute<<"\ndue_minute="<<st->dueMinute
        <<"\ngestational_parent=4\ngenetic_partner=2\nfounders="<<sim.world().characters.size()
        <<"\ngeneration_version="<<CurrentWorldGenerationVersion
        <<"\nfood_nodes="<<foodNodeStock(sim)<<"\nwater_node_stock="<<waterNodeStock(sim)
        <<"\nfacilities="<<sim.world().facilities.size()<<"\nobjects="<<sim.world().objects.size()
        <<"\nbase_start_sha256="<<sha::hash(bytes)<<"\nbase_start_bytes="<<bytes.size()<<"\n";
    std::cout<<"base_start_sha256="<<sha::hash(bytes)<<" bytes="<<bytes.size()<<" conception="<<conceptionMinute<<" due="<<st->dueMinute<<"\n";
    return 0;
}

static int cmdGroupStart(const std::string& inFile,const std::string& group,const std::string& outFile){
    auto bytes=readBytes(inFile);
    Simulation sim=restoreSim(bytes);
    applyGroupInput(sim,group);
    auto out=encodeSim(sim);
    writeBytes(outFile,out);
    std::cout<<"group_start_sha256="<<sha::hash(out)<<" bytes="<<out.size()<<"\n";
    return 0;
}

static std::string jnum(double v){
    std::ostringstream o; o<<std::setprecision(17)<<v; return o.str();
}

struct RunConfig {
    std::string startFile;
    std::string group;
    bool on=true;
    std::string outDir;
    int minutes=43200;
    std::vector<int> checkpoints;
};

static int cmdRun(const RunConfig& cfg){
    std::string mk="mkdir -p '"+cfg.outDir+"'"; if(std::system(mk.c_str())!=0) return 8;
    auto startBytes=readBytes(cfg.startFile);
    Simulation sim=restoreSim(startBytes);
    const WorldSeed seed=sim.world().seed;
    const int startMinute=sim.world().minute;
    const std::string startSha=sha::hash(startBytes);
    const Character* m0=mom(sim);
    if(m0==nullptr){ std::cerr<<"no mother\n"; return 10; }
    const std::string motherName=m0->name;

    // Events captured for this step only.
    std::vector<std::string> stepEvents;
    int evMeal=0, evDrink=0, evWake=0, evBirth=0, evDeath=0;
    int evCareMother=0, evCareRejectMother=0, evFeedMother=0;
    int evCareAny=0, evFeedAny=0, evRejectAny=0;
    std::ofstream outcomes;
    std::ofstream evfile;
    if(cfg.on){
        outcomes.open(cfg.outDir+"/outcomes.csv");
        outcomes<<"minute,actor,target,kind,code,parenting_action\n";
        evfile.open(cfg.outDir+"/events_filtered.log");
        sim.onEvent([&](const std::string& line){
            stepEvents.push_back(line);
            if(line.find(motherName+" completed Eat")!=std::string::npos) ++evMeal;
            if(line.find(motherName+" completed Drink")!=std::string::npos) ++evDrink;
            if(line.find(motherName+" woke from Sleep")!=std::string::npos) ++evWake;
            if(line.find("birth: ")!=std::string::npos) ++evBirth;
            if(line.find(" died")!=std::string::npos||line.find("death")!=std::string::npos||line.find("fatal")!=std::string::npos) ++evDeath;
            if(line.find(motherName)!=std::string::npos || line.find("birth: ")!=std::string::npos
               || line.find(" died")!=std::string::npos || line.find("death")!=std::string::npos || line.find("fatal")!=std::string::npos){
                evfile<<line<<"\n";
            }
        });
        sim.onCoreContextOutcome([&](const CoreContextOutcomeEvent& e){
            const auto p=sim.observePendingContextAction(e.actor);
            const int pa=(p.active&&p.kind==ContextActionKind::Parenting)?(int)p.parentingAction:-1;
            outcomes<<e.minute<<","<<e.actor<<","<<e.target<<","<<ctxKindName(e.kind)<<","<<coreContextOutcomeCodeName(e.code)<<","<<pa<<"\n";
            if(e.code==CoreContextOutcomeCode::ParentingPerformed){ ++evCareAny; if(pa==(int)ParentingAction::Feed) ++evFeedAny; if(e.actor==4){ ++evCareMother; if(pa==(int)ParentingAction::Feed) ++evFeedMother; } }
            if(e.code==CoreContextOutcomeCode::ParentingRejected){ ++evRejectAny; if(e.actor==4) ++evCareRejectMother; }
        });
        sim.enableSleepDiagnostics(true);
    }

    // Baseline aggregate trackers.
    long long totalMeals=0,totalDrinks=0,totalWake=0,totalBirth=0,totalDeath=0;
    long long totalSleepMin=0,totalSleepProtected=0,totalSleepOutdoor=0,totalSleepExposed=0;
    long long totalFatigueSleep=0,totalWorkInteract=0,totalWorkMoving=0;
    long long totalCareMin=0,totalCareEv=0,totalFeedEv=0,totalCareRejectEv=0;
    long long totalCareAny=0,totalFeedAny=0,totalRejectAny=0,totalTeach=0,totalSocial=0,totalTrade=0,totalIdle=0;
    long long totalEatGoal=0,totalDrinkGoal=0,totalSleepGoal=0,totalToilet=0,totalWash=0;
    long long totalFailedPlans=0;
    long long totalPregNew=0;

    std::optional<SimulationStateSnapshot> last;
    int prevRec[3]={0,0,0};
    long long prevFailed=0;
    double prevGross=0;

    std::ofstream csv;
    auto writeCsvHeader=[&](){
        csv<<"minute,day,min_of_day,alive,goal,pres_kind,pres_phase,pend_kind,civ_intent,pend_material,parenting_action,social_intent,"
              "meal_event,drink_event,wake_event,care_event,feed_event,care_reject_event,birth_event,death_event,"
              "h,thirst,sleep,bladder,hygiene,hs,pathogen,illness,injury,envstress,"
              "food_cnt,water_cnt,containers,water_node_stock,food_node_stock,"
              "preg_active,preg_stage,preg_health,preg_fatigue,preg_nutrition,preg_stress,"
              "lane,lane_detail,sleep_rec_delta,sleep_protected_delta,sleep_outdoor_delta,sleep_exposed_delta,"
              "failedplan_delta,"
              "body_weight_g,food_mass_g,water_ml,energy_intake_kJ,energy_expenditure_kJ,nutrient_composition,milk_volume_mL,fetal_state\n";
    };
    if(cfg.on){ csv.open(cfg.outDir+"/minute_ledger.csv"); writeCsvHeader(); }

    // Write a ledger row for the current authoritative state.
    auto emitRow=[&](int minute,int mealEv,int drinkEv,int wakeEv,int careEv,int feedEv,int rejectEv,int birthEv,int deathEv,
                     int recDelta[3],long long failDelta,double grossDelta){
        const auto* c=mom(sim);
        const auto pr=sim.observeResidentPresentation(4);
        const auto pc=sim.observePendingContextAction(4);
        const auto ro=sim.observeResident(4);
        const auto* preg=sim.pregnancies().activeFor(4);
        bool pregAny=false; PregnancyState lastPreg{};
        if(!sim.pregnancies().all().empty()){ lastPreg=sim.pregnancies().all().back(); pregAny=lastPreg.gestationalParent==4; }

        std::string lane; std::string detail;
        if(pc.active && pc.kind==ContextActionKind::Parenting){ lane="Care"; detail=parentingName(pc.parentingAction); }
        else if(pc.active && pc.kind==ContextActionKind::Civilization){ lane="Work"; detail=std::string(civIntentNameSafe(pc.civilizationIntent))+":"+materialName(pc.material); }
        else if(pc.active && pc.kind==ContextActionKind::Social){ lane="Social"; detail=""; }
        else if(pc.active && pc.kind==ContextActionKind::KnowledgeTeaching){ lane="Teaching"; detail=""; }
        else if(pc.active && pc.kind==ContextActionKind::Trade){ lane="Trade"; detail=""; }
        else if(pr.active && pr.kind==PresentationActionKind::Physical){
            lane=goalName(pr.physicalGoal); detail="";
        } else if(pr.active && pr.kind==PresentationActionKind::Civilization){
            lane="Work"; detail=std::string(civIntentNameSafe(pr.civilizationIntent))+":"+materialName(pr.civilizationMaterial);
        } else if(pr.active && pr.kind==PresentationActionKind::Parenting){ lane="Care"; detail=parentingName(pr.parentingAction); }
        else if(pr.active && pr.kind==PresentationActionKind::Social){ lane="Social"; detail=""; }
        else if(pr.active && pr.kind==PresentationActionKind::KnowledgeTeaching){ lane="Teaching"; detail=""; }
        else if(pr.active && pr.kind==PresentationActionKind::Trade){ lane="Trade"; detail=""; }
        else if(ro.activityKind==ObservedActivityKind::Social){ lane="Social"; detail=""; }
        else { lane="Idle"; detail=""; }

        // Track aggregate lanes/actions for summary.
        if(lane=="Care"){ ++totalCareMin; }
        else if(lane=="Work"){ if(pr.phase==PresentationActionPhase::Interacting) ++totalWorkInteract; else ++totalWorkMoving; }
        else if(lane=="Teaching") ++totalTeach;
        else if(lane=="Social") ++totalSocial;
        else if(lane=="Trade") ++totalTrade;
        else if(lane=="Eat") ++totalEatGoal;
        else if(lane=="Drink") ++totalDrinkGoal;
        else if(lane=="Sleep") ++totalSleepGoal;
        else if(lane=="UseToilet") ++totalToilet;
        else if(lane=="Wash") ++totalWash;
        else if(lane=="Idle") ++totalIdle;

        if(cfg.on){
            auto f6=[](double v){ std::ostringstream o; o<<std::fixed<<std::setprecision(6)<<v; return o.str(); };
            csv<<minute<<","<<minute/1440<<","<<minute%1440<<","<<(c&&c->alive?1:0)<<","
               <<goalName(ro.physicalGoal)<<","<<presKindName(pr.kind)<<","<<phaseName(pr.phase)<<","
               <<ctxKindName(pc.active?pc.kind:ContextActionKind::None)<<","
               <<(pc.active&&pc.kind==ContextActionKind::Civilization?civIntentNameSafe(pc.civilizationIntent):"None")<<","
               <<(pc.active&&pc.kind==ContextActionKind::Civilization?materialName(pc.material):"Unknown")<<","
               <<(pc.active&&pc.kind==ContextActionKind::Parenting?parentingName(pc.parentingAction):"None")<<","
               <<(int)pr.socialIntent<<","
               <<mealEv<<","<<drinkEv<<","<<wakeEv<<","<<careEv<<","<<feedEv<<","<<rejectEv<<","<<birthEv<<","<<deathEv<<","
               <<(c?f6(c->needs.hunger):"unknown")<<","<<(c?f6(c->needs.thirst):"unknown")<<","<<(c?f6(c->needs.sleep):"unknown")<<","
               <<(c?f6(c->needs.bladder):"unknown")<<","<<(c?f6(c->needs.hygiene):"unknown")<<","
               <<(c?healthStageName(healthStage(c->health)):"dead")<<","
               <<(c?f6(c->health.pathogenLoad):"unknown")<<","<<(c?f6(c->health.illnessSeverity):"unknown")<<","
               <<(c?f6(c->health.injurySeverity):"unknown")<<","<<(c?f6(c->health.environmentalStress01):"unknown")<<","
               <<(c?foodCount(*c):-1)<<","<<(c?waterCount(*c):-1)<<","<<(c?containerCount(*c):-1)<<","
               <<waterNodeStock(sim)<<","<<foodNodeStock(sim)<<","
               <<(preg?1:0)<<","<<(preg?(int)preg->stage:(pregAny?(int)lastPreg.stage:-1))<<","
               <<(preg?f6(preg->health):"unknown")<<","<<(preg?f6(preg->fatigue):"unknown")<<","
               <<(preg?f6(preg->nutrition):"unknown")<<","<<(preg?f6(preg->stress):"unknown")<<","
               <<lane<<","<<detail<<","
               <<recDelta[0]+recDelta[1]+recDelta[2]<<","<<recDelta[0]<<","<<recDelta[1]<<","<<recDelta[2]<<","
               <<failDelta<<","
               <<"unknown,unknown,unknown,unknown,unknown,unknown,unknown,unknown\n";
            (void)grossDelta;
        }
    };

    int recDelta[3]={0,0,0};
    long long failDelta=0;
    emitRow(startMinute,0,0,0,0,0,0,0,0,recDelta,0,0);

    std::ofstream ckmeta(cfg.outDir+"/checkpoints.txt");
    ckmeta<<"start_minute="<<startMinute<<"\nstart_sha256="<<startSha<<"\n";
    std::ostringstream ckjson;
    ckjson<<"{";
    bool firstCk=true;
    auto ckSet=std::vector<int>(cfg.checkpoints.begin(),cfg.checkpoints.end());
    std::sort(ckSet.begin(),ckSet.end());

    auto captureCheckpoint=[&](int offset){
        auto snap=encodeSim(sim);
        char buf[64]; std::snprintf(buf,sizeof(buf),"ck_%d.bin",offset);
        std::string fn=cfg.outDir+"/"+buf;
        writeBytes(fn,snap);
        std::string h=sha::hash(snap);
        ckmeta<<"ck="<<offset<<" minute="<<sim.world().minute<<" sha256="<<h<<" bytes="<<snap.size()<<"\n";
        if(cfg.on){
            const auto* c=mom(sim);
            const auto* preg=sim.pregnancies().activeFor(4);
            PostpartumRecoveryObservation pp{};
            if(c) pp=observePostpartumRecovery(sim.births(),*c,sim.world().minute);
            int alive=0; for(const auto& x:sim.world().characters) if(x.alive) ++alive;
            if(!firstCk) ckjson<<",";
            firstCk=false;
            ckjson<<"\"ck_"<<offset<<"\":{\"minute\":"<<sim.world().minute
                  <<",\"sha256\":\""<<h<<"\",\"bytes\":"<<snap.size()
                  <<",\"mother_alive\":"<<(c&&c->alive?1:0)
                  <<",\"hunger\":"<<(c?jnum(c->needs.hunger):"null")
                  <<",\"thirst\":"<<(c?jnum(c->needs.thirst):"null")
                  <<",\"sleep\":"<<(c?jnum(c->needs.sleep):"null")
                  <<",\"bladder\":"<<(c?jnum(c->needs.bladder):"null")
                  <<",\"hygiene\":"<<(c?jnum(c->needs.hygiene):"null")
                  <<",\"health_stage\":\""<<(c?healthStageName(healthStage(c->health)):"dead")<<"\""
                  <<",\"preg_active\":"<<(preg?1:0)
                  <<",\"preg_stage\":"<<(preg?(int)preg->stage:-1)
                  <<",\"preg_health\":"<<(preg?jnum(preg->health):"null")
                  <<",\"preg_fatigue\":"<<(preg?jnum(preg->fatigue):"null")
                  <<",\"preg_nutrition\":"<<(preg?jnum(preg->nutrition):"null")
                  <<",\"preg_stress\":"<<(preg?jnum(preg->stress):"null")
                  <<",\"preg_last_update_minute\":"<<(preg?preg->lastUpdateMinute:-1)
                  <<",\"preg_conception_minute\":"<<(preg?preg->conceptionMinute:-1)
                  <<",\"preg_due_minute\":"<<(preg?preg->dueMinute:-1)
                  <<",\"births\":"<<sim.births().all().size()
                  <<",\"alive\":"<<alive
                  <<",\"chars\":"<<sim.world().characters.size()
                  <<",\"postpartum_phase\":\""<<postpartumName(pp.phase)<<"\""
                  <<",\"postpartum_blocks\":"<<(pp.blocksConception()?1:0)
                  <<",\"postpartum_elapsed\":"<<pp.elapsedMinutes
                  <<",\"postpartum_urgent_hunger\":"<<(pp.urgentHunger?1:0)
                  <<",\"postpartum_urgent_thirst\":"<<(pp.urgentThirst?1:0)
                  <<",\"postpartum_urgent_sleep\":"<<(pp.urgentSleep?1:0)
                  <<",\"postpartum_acute_health\":"<<(pp.acuteHealth?1:0);
            const auto sdck=sim.observeSleepRuntimeDiagnostic(4);
            ckjson<<",\"sleep_recovery_minutes_bucket\":["<<sdck.counters.recoveryMinutes[0]<<","<<sdck.counters.recoveryMinutes[1]<<","<<sdck.counters.recoveryMinutes[2]<<"]"
                  <<",\"sleep_session_starts\":"<<sdck.counters.sessionStarts
                  <<",\"sleep_session_closed\":"<<sdck.counters.sessionClosed
                  <<",\"sleep_gross_recovery_sum\":"<<jnum(sdck.counters.grossRecoverySum)
                  <<",\"sleep_end_Rested\":"<<sdck.counters.sessionEnds[0]
                  <<",\"sleep_end_UrgentNeed\":"<<sdck.counters.sessionEnds[1]
                  <<",\"sleep_end_Budget\":"<<sdck.counters.sessionEnds[2]
                  <<",\"sleep_end_Replan\":"<<sdck.counters.sessionEnds[3]
                  <<",\"sleep_end_Failure\":"<<sdck.counters.sessionEnds[4]
                  <<",\"sleep_end_Death\":"<<sdck.counters.sessionEnds[5]
                  <<",\"failed_plans_total\":";
            long long fp=0; for(int q=0;q<6;++q) fp+=sdck.counters.failedPlansByGoal[q];
            ckjson<<fp
                  <<",\"failed_plans_Eat\":"<<sdck.counters.failedPlansByGoal[0]
                  <<",\"failed_plans_Drink\":"<<sdck.counters.failedPlansByGoal[1]
                  <<",\"failed_plans_Sleep\":"<<sdck.counters.failedPlansByGoal[2]
                  <<",\"failed_plans_UseToilet\":"<<sdck.counters.failedPlansByGoal[3]
                  <<",\"failed_plans_Wash\":"<<sdck.counters.failedPlansByGoal[4]
                  <<",\"failed_plans_Idle\":"<<sdck.counters.failedPlansByGoal[5];
            const Character* child=nullptr;
            if(pp.sourceChildId!=0) child=findObservedCharacter(sim.world(),pp.sourceChildId);
            if(child){
                ckjson<<",\"source_child_id\":"<<child->id
                      <<",\"child_alive\":"<<(child->alive?1:0)
                      <<",\"child_life_stage\":"<<(int)child->lifeStage
                      <<",\"child_hunger\":"<<jnum(child->needs.hunger)
                      <<",\"child_thirst\":"<<jnum(child->needs.thirst)
                      <<",\"child_sleep\":"<<jnum(child->needs.sleep)
                      <<",\"child_health_stage\":\""<<healthStageName(healthStage(child->health))<<"\"";
            }
            ckjson<<"}";
        }
        return h;
    };

    // checkpoints are offsets from start (inclusive of start minute).
    std::size_t nextCk=0;
    // If offset 0 requested (start), capture now.
    for(std::size_t i=0;i<ckSet.size();++i){
        if(ckSet[i]==0){ captureCheckpoint(0); nextCk=i+1; }
    }
    // next-minute-after-checkpoint outputs for restore comparison
    std::map<int,std::vector<std::uint8_t>> pendingNext;
    std::map<int,std::string> pendingNextSha;

    for(int i=1;i<=cfg.minutes;++i){
        stepEvents.clear();
        evMeal=evDrink=evWake=evBirth=evDeath=0;
        evCareMother=evCareRejectMother=evFeedMother=0;
        evCareAny=evFeedAny=evRejectAny=0;
        sim.step();
        int minute=sim.world().minute;
        int recNow[3]={0,0,0};
        long long failNow=0;
        double grossNow=0;
        if(cfg.on){
            // unordered_map operator[] via const observe returns diagnostic.
            auto sd=sim.observeSleepRuntimeDiagnostic(4);
            for(int k=0;k<3;++k) recNow[k]=(int)sd.counters.recoveryMinutes[k];
            for(int k=0;k<5;++k) failNow+=(long long)sd.counters.failedPlansByGoal[k];
            failNow+=(long long)sd.counters.failedPlansByGoal[5];
            grossNow=sd.counters.grossRecoverySum;
        }
        for(int k=0;k<3;++k){ recDelta[k]=recNow[k]-prevRec[k]; prevRec[k]=recNow[k]; }
        failDelta=failNow-prevFailed; prevFailed=failNow;
        double grossDelta=grossNow-prevGross; prevGross=grossNow;

        totalMeals+=evMeal; totalDrinks+=evDrink; totalWake+=evWake;
        totalBirth+=evBirth; totalDeath+=evDeath;
        totalSleepMin+=recDelta[0]+recDelta[1]+recDelta[2];
        totalSleepProtected+=recDelta[0]; totalSleepOutdoor+=recDelta[1]; totalSleepExposed+=recDelta[2];
        totalCareEv+=evCareMother; totalFeedEv+=evFeedMother; totalCareRejectEv+=evCareRejectMother;
        totalCareAny+=evCareAny; totalFeedAny+=evFeedAny; totalRejectAny+=evRejectAny;
        totalFailedPlans+=failDelta;
        if(cfg.on) emitRow(minute,evMeal,evDrink,evWake,evCareMother,evFeedMother,evCareRejectMother,evBirth,evDeath,recDelta,failDelta,grossDelta);
        for(std::size_t j=0;j<ckSet.size();++j){
            if(i==ckSet[j]) captureCheckpoint(ckSet[j]);
            if(i==ckSet[j]+1){
                auto b=encodeSim(sim);
                char buf[64]; std::snprintf(buf,sizeof(buf),"next1_%d.bin",ckSet[j]);
                if(cfg.on) writeBytes(cfg.outDir+"/"+buf,b);
                pendingNextSha[ckSet[j]]=sha::hash(b);
                ckmeta<<"next1_"<<ckSet[j]<<" minute="<<minute<<" sha256="<<sha::hash(b)<<" bytes="<<b.size()<<"\n";
            }
        }
        if(i%10080==0 && cfg.on){
            // progress marker to stderr (small)
            if(cfg.minutes>=400000){ std::cerr<<"["<<seed<<"/"<<cfg.group<<"] minute="<<minute<<" day="<<minute/1440<<"\n"; }
        }
    }
    ckjson<<"}";

    // End-of-run facts.
    int alive=0; for(const auto& x:sim.world().characters) if(x.alive) ++alive;
    const auto* cEnd=mom(sim);
    auto sdEnd=sim.observeSleepRuntimeDiagnostic(4);
    std::string endSha=sha::hash(encodeSim(sim));
    std::ostringstream js;
    js<<"{\n\"seed\":"<<seed<<",\n\"group\":\""<<cfg.group<<"\",\n\"mode\":\""<<(cfg.on?"ON":"OFF")<<"\",\n"
      <<"\"start_minute\":"<<startMinute<<",\n\"end_minute\":"<<sim.world().minute<<",\n"
      <<"\"minutes\":"<<cfg.minutes<<",\n\"start_sha256\":\""<<startSha<<"\",\n"
      <<"\"end_snapshot_sha256\":\""<<endSha<<"\",\n"
      <<"\"mother_alive\":"<<(cEnd&&cEnd->alive?1:0)<<",\n"
      <<"\"mother_health_stage\":\""<<(cEnd?healthStageName(healthStage(cEnd->health)):"dead")<<"\",\n"
      <<"\"alive\":"<<alive<<",\n\"chars\":"<<sim.world().characters.size()<<",\n"
      <<"\"births\":"<<sim.births().all().size()<<",\n"
      <<"\"events\":{\"meals\":"<<totalMeals<<",\"drinks\":"<<totalDrinks<<",\"sleep_wake\":"<<totalWake
      <<",\"births\":"<<totalBirth<<",\"death_events\":"<<totalDeath<<"},\n"
      <<"\"lanes\":{\"eat_goal_min\":"<<totalEatGoal<<",\"drink_goal_min\":"<<totalDrinkGoal
      <<",\"sleep_goal_min\":"<<totalSleepGoal<<",\"toilet_min\":"<<totalToilet<<",\"wash_min\":"<<totalWash
      <<",\"work_interacting_min\":"<<totalWorkInteract<<",\"work_moving_min\":"<<totalWorkMoving
      <<",\"care_min\":"<<totalCareMin
      <<",\"care_mother_events\":"<<totalCareEv
      <<",\"feed_mother_events\":"<<totalFeedEv<<",\"care_reject_mother_events\":"<<totalCareRejectEv
      <<",\"teaching_min\":"<<totalTeach<<",\"social_min\":"<<totalSocial<<",\"trade_min\":"<<totalTrade
      <<",\"idle_min\":"<<totalIdle<<"},\n"
      <<"\"all_caregivers\":{\"care_events\":"<<totalCareAny<<",\"feed_events\":"<<totalFeedAny<<",\"reject_events\":"<<totalRejectAny<<"},\n"
      <<"\"sleep_diag\":{\"recovery_minutes\":["<<sdEnd.counters.recoveryMinutes[0]<<","<<sdEnd.counters.recoveryMinutes[1]<<","<<sdEnd.counters.recoveryMinutes[2]<<"]"
      <<",\"session_starts\":"<<sdEnd.counters.sessionStarts<<",\"session_closed\":"<<sdEnd.counters.sessionClosed
      <<",\"gross_recovery_sum\":"<<std::setprecision(12)<<sdEnd.counters.grossRecoverySum
      <<",\"session_ends\":{\"Rested\":"<<sdEnd.counters.sessionEnds[0]<<",\"UrgentNeed\":"<<sdEnd.counters.sessionEnds[1]
      <<",\"Budget\":"<<sdEnd.counters.sessionEnds[2]<<",\"Replan\":"<<sdEnd.counters.sessionEnds[3]
      <<",\"Failure\":"<<sdEnd.counters.sessionEnds[4]<<",\"Death\":"<<sdEnd.counters.sessionEnds[5]<<"}"
      <<",\"failed_plans_by_goal\":{\"Eat\":"<<sdEnd.counters.failedPlansByGoal[0]<<",\"Drink\":"<<sdEnd.counters.failedPlansByGoal[1]
      <<",\"Sleep\":"<<sdEnd.counters.failedPlansByGoal[2]<<",\"UseToilet\":"<<sdEnd.counters.failedPlansByGoal[3]
      <<",\"Wash\":"<<sdEnd.counters.failedPlansByGoal[4]<<",\"Idle\":"<<sdEnd.counters.failedPlansByGoal[5]<<"}"
      <<",\"replans\":"<<sdEnd.counters.replans<<",\"backoff_rest_starts\":"<<sdEnd.counters.backoffRestStarts<<"},\n"
      <<"\"birth_records\":[";
    for(std::size_t bi=0;bi<sim.births().all().size();++bi){
        const auto& br=sim.births().all()[bi];
        if(bi) js<<",";
        js<<"{\"child_id\":"<<br.childId<<",\"parentA\":"<<br.parentA<<",\"parentB\":"<<br.parentB
          <<",\"birth_minute\":"<<br.birthMinute<<",\"household_id\":"<<br.householdId<<"}";
    }
    js<<"],\n"
      <<"\"end_mother\":{\"alive\":"<<(cEnd&&cEnd->alive?1:0)
      <<",\"health_stage\":\""<<(cEnd?healthStageName(healthStage(cEnd->health)):"dead")<<"\""
      <<",\"hunger\":"<<(cEnd?jnum(cEnd->needs.hunger):"null")
      <<",\"thirst\":"<<(cEnd?jnum(cEnd->needs.thirst):"null")
      <<",\"sleep\":"<<(cEnd?jnum(cEnd->needs.sleep):"null")
      <<",\"food_cnt\":"<<(cEnd?foodCount(*cEnd):-1)
      <<",\"water_cnt\":"<<(cEnd?waterCount(*cEnd):-1)
      <<",\"illness_severity\":"<<(cEnd?jnum(cEnd->health.illnessSeverity):"null")
      <<",\"injury_severity\":"<<(cEnd?jnum(cEnd->health.injurySeverity):"null")
      <<",\"pathogen_load\":"<<(cEnd?jnum(cEnd->health.pathogenLoad):"null")<<"},\n"
      <<"\"unobservable\":{\"body_weight_g\":\"unknown\",\"food_mass_g\":\"unknown\",\"water_ml\":\"unknown\","
      <<"\"energy_intake_kJ\":\"unknown\",\"energy_expenditure_kJ\":\"unknown\",\"nutrient_composition\":\"unknown\","
      <<"\"milk_volume_mL\":\"unknown\",\"fetal_state\":\"unknown\"},\n"
      <<"\"checkpoints\":"<<ckjson.str()<<"\n}\n";
    std::ofstream sum(cfg.outDir+"/summary.json"); sum<<js.str();
    std::ofstream endf(cfg.outDir+"/end_snapshot_sha256.txt"); endf<<endSha<<"\n";
    if(cfg.on){
        csv.close(); outcomes.close(); evfile.close();
    }
    ckmeta.close();
    std::cout<<"END seed="<<seed<<" group="<<cfg.group<<" mode="<<(cfg.on?"ON":"OFF")
             <<" start_minute="<<startMinute<<" end_minute="<<sim.world().minute
             <<" end_sha="<<endSha<<" mother_alive="<<(cEnd&&cEnd->alive?1:0)
             <<" meals="<<totalMeals<<" drinks="<<totalDrinks<<" sleepMin="<<totalSleepMin
             <<" births="<<sim.births().all().size()<<"\n";
    return 0;
}

static int cmdVerify(const std::string& inFile,int steps,const std::string& outBin){
    auto bytes=readBytes(inFile);
    Simulation sim=restoreSim(bytes);
    for(int i=0;i<steps;++i) sim.step();
    auto out=encodeSim(sim);
    if(!outBin.empty()) writeBytes(outBin,out);
    std::cout<<sha::hash(out)<<"\n";
    return 0;
}

static int cmdDigest(const std::string& inFile){
    auto bytes=readBytes(inFile);
    SimulationStateSnapshot snap; std::string err;
    if(!decodeSimulationSnapshot(bytes,snap,&err)){ std::cerr<<"decode failed: "<<err<<"\n"; return 4; }
    std::vector<std::uint8_t> re;
    if(!encodeSimulationSnapshot(snap,re,&err)){ std::cerr<<"encode failed: "<<err<<"\n"; return 3; }
    std::cout<<"input_sha256="<<sha::hash(bytes)<<" resave_sha256="<<sha::hash(re)<<" byte_identical="<<(re==bytes?1:0)<<" bytes="<<bytes.size()<<"\n";
    return re==bytes?0:11;
}

static std::vector<int> parseCk(const std::string& s){
    std::vector<int> out; std::stringstream ss(s); std::string tok;
    while(std::getline(ss,tok,',')) if(!tok.empty()) out.push_back(std::atoi(tok.c_str()));
    return out;
}

int main(int argc,char**argv){
    if(argc<2){ std::cerr<<"usage: ...\n"; return 1; }
    std::string cmd=argv[1];
    if(cmd=="fixture" && argc>=4) return cmdFixture(argv[2],argv[3]);
    if(cmd=="group-start" && argc>=5) return cmdGroupStart(argv[2],argv[3],argv[4]);
    if(cmd=="run" && argc>=8){
        RunConfig c;
        c.startFile=argv[2]; c.group=argv[3]; c.on=std::string(argv[4])=="ON";
        c.outDir=argv[5]; c.minutes=std::atoi(argv[6]); c.checkpoints=parseCk(argv[7]);
        return cmdRun(c);
    }
    if(cmd=="verify" && argc>=4){
        int steps=argc>=4?std::atoi(argv[3]):1;
        std::string out=argc>=5?argv[4]:"";
        return cmdVerify(argv[2],steps,out);
    }
    if(cmd=="digest" && argc>=3) return cmdDigest(argv[2]);
    std::cerr<<"bad args\n"; return 1;
}
