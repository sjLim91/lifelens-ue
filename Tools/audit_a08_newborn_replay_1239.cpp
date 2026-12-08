// Standalone read-only A-08 audit. Compile against each pinned Release Core archive.
#include "lifelens/FamilyProgression.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include <fstream>
#include <iterator>
#include <algorithm>
#include <iomanip>
#include <iostream>
#include <map>
#include <stdexcept>
#include <string>
#include <vector>
using namespace lifelens;

struct Obs {
    double hunger=0,thirst=0;
    int water=0,food=0,empty=0,node=-1,storage=-1;
    PendingContextActionObservation p;
};
struct Child {
    int birth=-1,life=-1,cause=-1,feeds=0,waterFeeds=0,foodFeeds=0,otherCare=0,rejected=0;
    int samples=0,severeThirst=0,severeHunger=0;
};
static const Character* person(const World& w,CharacterId id){
    for(const auto& c:w.characters)if(c.id==id)return &c;
    return nullptr;
}
static int sourceQty(const World& w,ResourceNodeId id){for(const auto& n:w.resourceNodes)if(n.id==id)return n.quantity;return -1;}
static int storageQty(const World& w,StorageId id,MaterialKind m){
    for(const auto& n:w.storageSites)if(n.id==id)return m==MaterialKind::Water?portableWaterCount(n.inventory)
        :n.inventory.count(ItemKind::RawMaterial,m);
    return -1;
}
static bool provision(MaterialKind m){return m==MaterialKind::Water||m==MaterialKind::PlantFood;}
static std::uint64_t tag(const std::string& s,const std::string& k){
    const auto a=s.find(k);if(a==std::string::npos)return 0;
    const auto b=a+k.size();
    return b<s.size()&&s[b]>='0'&&s[b]<='9'?std::stoull(s.substr(b)):0;
}
static Obs observe(const Simulation& sim,const Character& c){
    Obs o;
    o.hunger=c.needs.hunger;o.thirst=c.needs.thirst;
    o.water=portableWaterCount(c.civilization.inventory);
    o.food=c.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::PlantFood);
    o.empty=emptySimpleContainerCount(c.civilization.inventory);
    o.p=sim.observePendingContextAction(c.id);
    if(o.p.active&&o.p.kind==ContextActionKind::Civilization&&provision(o.p.material)){
        if(o.p.civilizationIntent==CivilizationIntent::Gather)o.node=sourceQty(sim.world(),o.p.resourceNode);
        if(o.p.civilizationIntent==CivilizationIntent::Retrieve)o.storage=storageQty(sim.world(),o.p.storage,o.p.material);
    }
    return o;
}
int main(int argc,char** argv) try{
    if(argc!=5)throw std::runtime_error("usage: audit SEED PREBIRTH_LIMIT_DAYS WATCH_AFTER_FIRST_BIRTH_DAYS CHECKPOINT");
    const WorldSeed seed=std::stoull(argv[1]);const int maxBefore=std::stoi(argv[2]),watch=std::stoi(argv[3]);
    if(!seed||maxBefore<1||maxBefore>3000||watch<1||watch>150)throw std::runtime_error("bounded args");
    Simulation sim{seed,0,4};
    std::ifstream in(argv[4],std::ios::binary);
    if(!in)throw std::runtime_error("missing natural checkpoint");
    const std::vector<std::uint8_t> raw((std::istreambuf_iterator<char>(in)),std::istreambuf_iterator<char>());
    SimulationStateSnapshot saved;std::string error;
    if(!decodeSimulationSnapshot(raw,saved,&error)||!sim.restoreSnapshot(saved,&error))throw std::runtime_error(error);
    std::vector<std::uint8_t> restored;
    if(!encodeSimulationSnapshot(sim.captureSnapshot(),restored,&error)||restored!=raw)
        throw std::runtime_error("old checkpoint did not roundtrip exactly");
    if(sim.world().seed!=seed||sim.births().all().size()!=1)throw std::runtime_error("wrong natural checkpoint");
    const auto start=sim.world().minute;const auto preLimit=start+maxBefore*FamilyProgressionDayMinutes;
    const auto& initial=sim.world();
    std::cout<<std::setprecision(10)<<"start,"<<seed<<','<<initial.populationSeed<<','<<initial.generationVersion<<','<<start
        <<','<<preLimit<<','<<watch<<"\n";
    std::size_t cursor=0,printed=0,omitted=0;
    std::map<CharacterId,Child> children;
    std::vector<CoreContextOutcomeEvent> receipts;
    std::vector<std::string> messages;
    sim.onCoreContextOutcome([&](const auto& e){
        if(e.kind==ContextActionKind::Parenting)receipts.push_back(e);
    });
    sim.onEvent([&](const std::string& msg){
        if(children.empty())return;
        if(msg.find(" cared for ")!=std::string::npos||msg.find("AL1_CORE_GATHER_RESULT")!=std::string::npos
           ||msg.find(" -> Civilization Retrieve ")!=std::string::npos)messages.push_back(msg);
    });
    const auto row=[&](){if(printed<12000){++printed;return true;}++omitted;return false;};
    const int firstBirth=sim.births().all().front().birthMinute;
    if(firstBirth!=start)throw std::runtime_error("checkpoint must be first observed birth tick");
    for(const auto& b:sim.births().all()){
        children[b.childId].birth=b.birthMinute;
        std::cout<<"birth,"<<b.birthMinute<<','<<b.childId<<','<<b.parentA<<','<<b.parentB<<','<<b.householdId<<'\n';
        ++cursor;
    }
    while(sim.world().minute<(firstBirth<0?preLimit:firstBirth+watch*FamilyProgressionDayMinutes)){
        const bool measuring=!children.empty();
        std::map<CharacterId,Obs> before;
        if(measuring)for(const auto& c:sim.world().characters)if(c.alive)before.emplace(c.id,observe(sim,c));
        receipts.clear();messages.clear();sim.step();
        const auto& w=sim.world();
        const auto now=w.minute;
        const auto& bs=sim.births().all();
        while(cursor<bs.size()){
            const auto& b=bs[cursor++];
            children[b.childId].birth=b.birthMinute;
            std::cout<<"birth,"<<b.birthMinute<<','<<b.childId<<','<<b.parentA<<','<<b.parentB<<','<<b.householdId<<'\n';
        }
        if(children.empty())continue;
        std::map<CharacterId,Obs> after;
        for(const auto& c:w.characters)if(c.alive||before.count(c.id))after.emplace(c.id,observe(sim,c));
        for(auto& [id,k]:children){
            const auto* c=person(w,id);
            if(!c)throw std::runtime_error("birth record missing resident");
            if(c->alive){
                ++k.samples;k.severeThirst+=c->needs.thirst>.97;k.severeHunger+=c->needs.hunger>.985;
                if((now-k.birth)%60==0&&row())
                    std::cout<<"needs,"<<now<<','<<id<<','<<c->needs.hunger<<','<<c->needs.thirst<<','<<c->development.health<<'\n';
            }else if(k.life<0){
                auto dead=std::find_if(c->lifeHistory.rbegin(),c->lifeHistory.rend(),[](const auto& e){return e.type==LifeEventType::Death;});
                if(dead==c->lifeHistory.rend())throw std::runtime_error("death record missing");
                k.life=dead->minute-k.birth;k.cause=dead->value;
                const auto pre=before.find(id);
                std::cout<<"death,"<<dead->minute<<','<<id<<','<<k.life<<','<<k.cause<<','
                    <<(pre==before.end()?-1:pre->second.hunger)<<','<<(pre==before.end()?-1:pre->second.thirst)<<','
                    <<c->needs.hunger<<','<<c->needs.thirst<<'\n';
            }
        }
        for(const auto& e:receipts){
            auto target=children.find(e.target);if(target==children.end())continue;
            auto& k=target->second;
            const auto* actor=person(w,e.actor);const auto* child=person(w,e.target);
            if(!actor||!child)continue;
            const auto old=before.find(e.target),oldActor=before.find(e.actor),postActor=after.find(e.actor);
            std::string label="unclassified";
            if(e.code==CoreContextOutcomeCode::ParentingRejected){++k.rejected;label="rejected";}
            if(e.code==CoreContextOutcomeCode::ParentingPerformed){
                const auto prefix=actor->name+" cared for "+child->name+" -> ";
                for(const auto& log:messages)if(const auto i=log.find(prefix);i!=std::string::npos){label=log.substr(i+prefix.size());break;}
                if(label=="Feed"||label=="Feed nursing"){
                    ++k.feeds;
                    if(old!=before.end()){
                        k.waterFeeds+=child->needs.thirst<old->second.thirst-.2;
                        k.foodFeeds+=child->needs.hunger<old->second.hunger-.2;
                    }
                }else ++k.otherCare;
            }
            if(row())std::cout<<"receipt,"<<e.minute<<','<<e.target<<','<<e.actor<<','<<e.token<<','<<label<<','
                <<(old==before.end()?-1:old->second.hunger)<<','<<child->needs.hunger<<','
                <<(old==before.end()?-1:old->second.thirst)<<','<<child->needs.thirst<<','
                <<(oldActor==before.end()?-1:oldActor->second.food)<<','<<(postActor==after.end()?-1:postActor->second.food)<<','
                <<(oldActor==before.end()?-1:oldActor->second.water)<<','<<(postActor==after.end()?-1:postActor->second.water)<<'\n';
        }
        for(const auto& [actor,post]:after){
            const auto pre=before.find(actor);
            if(pre==before.end())continue;
            const auto& p=post.p;const auto& q=pre->second.p;
            if(p.active&&p.kind==ContextActionKind::Civilization&&provision(p.material)&&p.token!=q.token
               &&(p.civilizationIntent==CivilizationIntent::Gather||p.civilizationIntent==CivilizationIntent::Retrieve)&&row())
                std::cout<<"route,"<<now<<','<<actor<<','<<p.token<<','<<int(p.civilizationIntent)<<','<<int(p.material)
                    <<','<<p.resourceNode<<','<<p.storage<<','<<post.node<<','<<post.storage<<','<<post.empty<<'\n';
            if(!q.active||q.kind!=ContextActionKind::Civilization||!provision(q.material)||p.token==q.token)continue;
            // Attribute only an existing matching true Core result to the previous action. A target child
            // is NOT assigned here: a Civilization Gather/Retrieve token contains no parenting recipient.
            for(const auto& log:messages){
                const bool gather=q.civilizationIntent==CivilizationIntent::Gather
                    &&tag(log," pending_token=")==q.token&&tag(log," source=")==q.resourceNode&&tag(log," actual_quantity=")>0;
                const bool retrieve=q.civilizationIntent==CivilizationIntent::Retrieve
                    &&log.find(" -> Civilization Retrieve ")!=std::string::npos&&tag(log," core_step_token=")==q.token;
                if(!(gather||retrieve))continue;
                if(row())std::cout<<"receipt_provision,"<<now<<','<<actor<<','<<q.token<<','<<int(q.material)<<','
                    <<q.resourceNode<<','<<q.storage<<','<<tag(log," actual_quantity=")<<','
                    <<pre->second.node<<','<<(gather?sourceQty(w,q.resourceNode):-1)<<','
                    <<pre->second.storage<<','<<(retrieve?storageQty(w,q.storage,q.material):-1)<<','
                    <<pre->second.food<<','<<post.food<<','<<pre->second.water<<','<<post.water<<'\n';
                break;
            }
        }
    }
    for(const auto& [id,k]:children)
        std::cout<<"summary,"<<id<<','<<k.birth<<','<<k.life<<','<<k.cause<<','<<k.samples<<','<<k.severeThirst<<','
            <<k.severeHunger<<','<<k.feeds<<','<<k.waterFeeds<<','<<k.foodFeeds<<','<<k.otherCare<<','<<k.rejected<<'\n';
    std::cout<<"stop,"<<sim.world().minute<<','<<firstBirth<<','<<children.size()<<','<<printed<<','<<omitted<<'\n';
} catch(const std::exception& e){std::cerr<<e.what()<<'\n';return 2;}
