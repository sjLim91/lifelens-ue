// Build against the exact Release lifelens_core archive. This is a read-only native audit.
#include "lifelens/Simulation.h"
#include "lifelens/FamilyProgression.h"
#include <algorithm>
#include <iostream>
#include <map>
#include <set>
#include <stdexcept>
#include <tuple>
using namespace lifelens;
using Key=std::pair<CharacterId,CharacterId>;
static Key pairKey(CharacterId a,CharacterId b){return {std::min(a,b),std::max(a,b)};}
static void require(bool value,const char* message){if(!value)throw std::runtime_error(message);}
static const Character* person(const World& world,CharacterId id){
    for(const auto& c:world.characters)if(c.id==id)return &c;
    return nullptr;
}
// Mirror the private Simulation.cpp pastRelationshipPenalty for read-only probing.
static double auditPastPenalty(const RomanceBook& romances,CharacterId id){
    int ended=0;
    for(const auto& p:romances.all())if(p.contains(id)&&!p.active())++ended;
    return clampFamilyProgression(double(ended)*.12);
}
struct Counts {
    int pairDays=0, mutualReadyDays=0, clockSlots=0, sexAliveNonkin=0, activePregnancyBlocked=0;
    int evaluable=0, bio=0, ready=0, missingEdges=0;
};
struct Audit {
    const Simulation& sim;
    int start;
    WorldSeed seed;
    Counts sum;
    std::map<CharacterId,std::size_t> history;
    std::set<std::tuple<int,int,CharacterId,CharacterId>> pairEvents;
    std::set<CharacterId> founders,caregivers,childrenCared;
    std::map<LifeEventType,std::set<Key>> uniqueStagePairs;
    std::size_t pregnancyCursor=0,birthCursor=0;
    std::uint64_t care=0,rejectedCare=0;
    Audit(const Simulation& core):sim(core),start(core.world().minute),seed(core.world().seed){}
    void probe(int next){
        const auto& w=sim.world();
        if(next%FamilyProgressionDayMinutes!=FamilyProgressionDecisionMinuteOfDay)return;
        for(std::size_t i=0;i<w.characters.size();++i)for(std::size_t j=i+1;j<w.characters.size();++j){
            const auto& a=w.characters[i];const auto& b=w.characters[j];
            if(!a.alive||!b.alive||!sim.romances().isAvailable(a.id)||!sim.romances().isAvailable(b.id)
               ||isRomanceProhibitedKinship(sim.genealogy().relationBetween(a.id,b.id)))continue;
            ++sum.pairDays;
            const auto* ab=sim.relationships().find(a.id,b.id);const auto* ba=sim.relationships().find(b.id,a.id);
            if(!ab||!ba)continue;
            if(evaluateRomanceInterest(a,*ab,autonomousRomanceContext(a,b,*ab,auditPastPenalty(sim.romances(),a.id)),.60).ready
               &&evaluateRomanceInterest(b,*ba,autonomousRomanceContext(b,a,*ba,auditPastPenalty(sim.romances(),b.id)),.60).ready)
                ++sum.mutualReadyDays;
        }
        for(const auto& pair:sim.romances().all()){
            if(pair.stage!=RomanceStage::Married||pair.marriedMinute<0)continue;
            const int age=(next-pair.marriedMinute)/FamilyProgressionDayMinutes;
            const int minimum=FamilyMarriageToPregnancyMinutes/FamilyProgressionDayMinutes;
            if(age<minimum||(age-minimum)%FamilyPregnancyAttemptIntervalDays)continue;
            ++sum.clockSlots;
            const auto* a=person(w,pair.first);const auto* b=person(w,pair.second);
            if(!a||!b||!a->alive||!b->alive||a->sex==b->sex||
               isRomanceProhibitedKinship(sim.genealogy().relationBetween(a->id,b->id)))continue;
            ++sum.sexAliveNonkin;
            if(a->sex!=Sex::Female)std::swap(a,b);
            if(sim.pregnancies().activeFor(a->id)){++sum.activePregnancyBlocked;continue;}
            const auto* ab=sim.relationships().find(a->id,b->id);const auto* ba=sim.relationships().find(b->id,a->id);
            if(!ab||!ba){++sum.missingEdges;continue;}
            ++sum.evaluable;
            const auto eval=evaluatePregnancyAttempt(*a,*b,autonomousReproductiveProfile(*a,next),
                autonomousReproductiveProfile(*b,next),*ab,*ba,autonomousPregnancyContext(*a,*b,*ab,*ba));
            if(eval.biologicallyEligible)++sum.bio;
            if(eval.biologicallyEligible&&eval.ready)++sum.ready;
            std::cout<<"NOON_PROXY,"<<seed<<','<<next<<','<<a->id<<','<<b->id<<','
                <<eval.biologicallyEligible<<','<<eval.ready<<','<<eval.attemptReadiness<<','<<eval.conceptionProbability<<'\n';
        }
    }
    void consume(){
        const auto& world=sim.world();
        for(const auto& c:world.characters){
            auto& cursor=history[c.id];
            while(cursor<c.lifeHistory.size()){
                const auto& row=c.lifeHistory[cursor++];
                switch(row.type){
                    case LifeEventType::DatingStarted:case LifeEventType::CohabitationStarted:
                    case LifeEventType::Engaged:case LifeEventType::Married:
                    case LifeEventType::Separated:case LifeEventType::Divorced:{
                        if(row.relatedCharacters.empty())break;
                        const auto p=pairKey(c.id,row.relatedCharacters.front());
                        if(!pairEvents.emplace(int(row.type),row.minute,p.first,p.second).second)break;
                        uniqueStagePairs[row.type].insert(p);
                        std::cout<<"PAIR,"<<seed<<','<<lifeEventName(row.type)<<','<<row.minute<<','<<p.first<<','<<p.second<<'\n';
                        break;
                    }
                    case LifeEventType::Death:case LifeEventType::LifeStageChanged:
                        std::cout<<"PERSON,"<<seed<<','<<lifeEventName(row.type)<<','<<row.minute<<','<<c.id<<','<<row.value<<'\n';
                        break;
                    default:break;
                }
            }
        }
        const auto& ps=sim.pregnancies().all();
        while(pregnancyCursor<ps.size()){
            const auto& p=ps[pregnancyCursor++];
            std::cout<<"CONCEPTION,"<<seed<<','<<p.conceptionMinute<<','<<p.gestationalParent<<','<<p.geneticPartner<<','<<p.dueMinute<<'\n';
        }
        const auto& bs=sim.births().all();
        while(birthCursor<bs.size()){
            const auto& b=bs[birthCursor++];
            std::cout<<"BIRTH,"<<seed<<','<<b.birthMinute<<','<<b.childId<<','<<b.parentA<<','<<b.parentB<<','
                <<b.householdId<<','<<(sim.genealogy().find(b.childId)!=nullptr)<<'\n';
        }
    }
    void caregiving(const CoreContextOutcomeEvent& event){
        if(event.code==CoreContextOutcomeCode::ParentingRejected){++rejectedCare;return;}
        if(event.code!=CoreContextOutcomeCode::ParentingPerformed)return;
        ++care;caregivers.insert(event.actor);
        if(childrenCared.insert(event.target).second)
            std::cout<<"FIRST_CARE,"<<seed<<','<<event.minute<<','<<event.actor<<','<<event.target<<'\n';
    }
    void checkpoint(int day){
        int alive=0,active=0,school=0,work=0,fertileDescendant=0;
        for(const auto& c:sim.world().characters)if(c.alive){
            ++alive;
            if(!founders.count(c.id)){
                const auto profile=lifeStageProfile(c.lifeStage);
                school+=profile.canAttendSchool;work+=profile.canWork;
                fertileDescendant+=autonomousReproductiveProfile(c,sim.world().minute).fertility>0 &&
                    c.lifeCondition.reproductivePotential>.01 && profile.canParent;
            }
        }
        for(const auto& p:sim.pregnancies().all())active+=p.active();
        const auto& x=sum;
        std::cout<<"CHECKPOINT,"<<seed<<','<<day<<','<<sim.world().minute<<','<<alive<<','
            <<uniqueStagePairs[LifeEventType::DatingStarted].size()<<','
            <<uniqueStagePairs[LifeEventType::CohabitationStarted].size()<<','
            <<uniqueStagePairs[LifeEventType::Engaged].size()<<','
            <<uniqueStagePairs[LifeEventType::Married].size()<<','
            <<x.pairDays<<','<<x.mutualReadyDays<<','<<x.clockSlots<<','<<x.sexAliveNonkin<<','
            <<x.activePregnancyBlocked<<','<<x.missingEdges<<','<<x.evaluable<<','<<x.bio<<','<<x.ready<<','
            <<pregnancyCursor<<','<<active<<','<<birthCursor<<','<<care<<','<<rejectedCare<<','
            <<caregivers.size()<<','<<childrenCared.size()<<','<<school<<','<<work<<','<<fertileDescendant<<std::endl;
    }
};
int main(int argc,char** argv){
    if(argc!=3)return 2;
    const WorldSeed seed=std::stoull(argv[1]);
    const int days=std::stoi(argv[2]);
    require(seed>0&&days>=1&&days<=3000,"required: positive v4 seed and 1..3000 days");
    Simulation sim{seed,0,4};sim.setupNewGame();
    Audit a{sim};
    int female=0,male=0;
    for(const auto& c:sim.world().characters){
        require(c.alive&&c.parentIds.empty(),"natural founder identity");
        female+=c.sex==Sex::Female;male+=c.sex==Sex::Male;a.founders.insert(c.id);
    }
    require(female==2&&male==2&&a.founders.size()==4&&sim.romances().all().empty()
        &&sim.pregnancies().all().empty()&&sim.births().all().empty(),"2+2 unpaired natural v4 genesis");
    for(const auto& r:sim.relationships().all())
        require(r.familiarity<=.04&&r.affection==0&&r.commitment==0,"unexpected initial pair bonding");
    std::cout<<"START,"<<seed<<','<<sim.world().populationSeed<<','<<sim.world().generationVersion<<','
        <<a.start<<','<<female<<','<<male<<','<<LifeDaysPerYear<<'\n';
    std::cout<<"CHECKPOINT_SCHEMA,seed,elapsed_day,minute,alive,dated_pairs,cohab_pairs,engaged_pairs,married_pairs,"
        <<"pre_noon_available_pair_days,pre_noon_mutual_ready_days,pre_noon_scheduled_married_pair_slots,"
        <<"pre_noon_opposite_sex_alive_nonkin,pre_noon_active_pregnancy_blocked,pre_noon_missing_edges,"
        <<"pre_noon_evaluable,pre_noon_bio_eligible,pre_noon_ready,actual_conceptions,active_pregnancies,actual_births,"
        <<"care_performed,care_rejected,caregivers,children_with_care,school_eligible_descendants,work_eligible_descendants,"
        <<"fertile_parent_stage_descendants\n";
    sim.onCoreContextOutcome([&](const auto& e){a.caregiving(e);});
    a.checkpoint(0);
    for(int day=1;day<=days;++day){
        const int stop=a.start+day*FamilyProgressionDayMinutes;
        while(sim.world().minute<stop){
            const int next=sim.world().minute+1;
            a.probe(next);
            sim.step();
            if(next%FamilyProgressionDayMinutes==FamilyProgressionDecisionMinuteOfDay)a.consume();
        }
        if(day==7||day==30||day==100||day==365||day==1000||day==days){a.consume();a.checkpoint(day);}
    }
}
