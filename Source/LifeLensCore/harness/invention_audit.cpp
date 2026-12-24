#include <algorithm>
#include <chrono>
#include <map>
#include <set>
#include <tuple>
#include <charconv>
#include <cstring>
#include <iostream>
#include <string>
#include "lifelens/ArtifactObservation.h"
#include "lifelens/ArtifactInvention.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
using namespace lifelens;

namespace {
// The ledger is bounded in Core. We retain only teaching receipts actually
// observed by the audit, deduplicate overlapping hourly reads, and never infer
// an unobserved meeting from parallel possession of the same design.
class TransmissionAudit {
    using Receipt = std::tuple<int,CharacterId,CharacterId,std::uint64_t,std::uint64_t>;
    std::set<Receipt> receipts;
    std::set<Receipt> directParentReceipts;
    std::set<Receipt> foundAtFirstRead;
    bool readOnce=false;
    int overflowSuspected=0;

public:
    // Unique residents ever observed at each stage, sampled hourly. Proximity
    // does not imply trust, an available design or a completed lesson.
    std::set<CharacterId> births,schoolOrWork,readyNearParent,workAge;
    void observe(const Simulation& sim,int start) {
        const auto& world=sim.world();
        for(const auto& learner:world.characters){
            if(learner.hasBirthMinute && learner.birthMinute>start){
                births.insert(learner.id);
                const auto stage=lifeStageProfile(learner.lifeStage);
                if(learner.alive && stage.canWork)workAge.insert(learner.id);
                if(learner.alive && (stage.canAttendSchool || stage.canWork))schoolOrWork.insert(learner.id);
                GridPos pos{};
                if(!readyNearParent.count(learner.id) && artifactSafeToLearn(learner)
                   && sim.runtimePosition(learner.id,pos)){
                    for(auto id:learner.parentIds){
                        GridPos other{};
                        if(!sim.runtimePosition(id,other) || manhattan(pos,other)>2)continue;
                        for(const auto& parent:world.characters)
                            if(parent.id==id && artifactSafeToWork(parent))readyNearParent.insert(learner.id);
                    }
                }
            }
            bool overlaps=false;
            const auto& ledger=learner.civilization.invention.ledger;
            if(!ledger.empty()){
                const auto& first=ledger.front();
                overlaps=first.minute<=world.minute-60;
                if(readOnce && ledger.size()==128 && !overlaps) ++overflowSuspected;
            }
            for(const auto& event:ledger){
                if(event.kind!=ArtifactEventKind::Taught) continue;
                const Receipt receipt{event.minute,event.other,learner.id,event.design,event.artifact};
                if(!receipts.insert(receipt).second) continue;
                if(!readOnce) foundAtFirstRead.insert(receipt);
                if(event.artifact!=0 && std::find(learner.parentIds.begin(),learner.parentIds.end(),event.other)
                    !=learner.parentIds.end()) directParentReceipts.insert(receipt);
            }
        }
        readOnce=true;
    }

    void append(std::ostream& out,const World& world,int start) const {
        // Same-design learning followed by a later observed physical
        // demonstration of it, not two unrelated creators in the same world.
        using ActorDesign = std::pair<CharacterId,std::uint64_t>;
        std::map<ActorDesign,int> firstDemoAsLearner;
        std::set<ActorDesign> forwarded;
        int physical=0,record=0,parent=0,bornReproducible=0,bornUse=0,knownLoss=0;
        for(const auto& receipt:receipts){
            const auto [minute,source,learner,design,artifact]=receipt;
            if(foundAtFirstRead.count(receipt)) continue;
            if(!artifact){++record;continue;}
            ++physical;
            const auto upstream=firstDemoAsLearner.find({source,design});
            if(upstream!=firstDemoAsLearner.end() && upstream->second<minute) forwarded.emplace(source,design);
            firstDemoAsLearner.emplace(ActorDesign{learner,design},minute);
            parent+=directParentReceipts.count(receipt)!=0;
        }
        for(const auto& c:world.characters){
            if(!c.hasBirthMinute || c.birthMinute<=start) continue;
            for(const auto& t:c.civilization.invention.techniques){
                if(t.provenance==ArtifactKnowledgeSource::Experiment || !t.reproducible()) continue;
                ++bornReproducible;
                if(t.uses>0) ++bornUse;
            }
        }
        for(const auto& culture:observeArtifactCultures(world)){
            if(culture.historicalKnowers>0 && culture.livingKnowers==0) ++knownLoss;
        }
        out<<"{\"sampleMinutes\":60,\"possibleLedgerOverflowSamples\":"<<overflowSuspected
            <<",\"bornAfterStartResidents\":"<<births.size()
            <<",\"bornAfterStartSeenAtLearningAge\":"<<schoolOrWork.size()
            <<",\"bornAfterStartSeenReadyNearReadyParent\":"<<readyNearParent.size()
            <<",\"bornAfterStartSeenAtWorkAge\":"<<workAge.size()
            <<",\"observedPhysicalDemonstrations\":"<<physical
            <<",\"observedRecordReadReceipts\":"<<record
            <<",\"observedParentToChildPhysicalDemonstrations\":"<<parent
            <<",\"observedRelayActorDesignPairs\":"<<forwarded.size()
            <<",\"bornAfterStartReproducibleTransferredActorDesignPairs\":"<<bornReproducible
            <<",\"bornAfterStartReproducibleTransferredPairsWithUse\":"<<bornUse
            <<",\"historicallyReproducibleDesignsWithoutLivingKnowers\":"<<knownLoss
            <<",\"earliestObservedReceipts\":[";
        int shown=0;
        for(const auto& receipt:receipts){
            if(foundAtFirstRead.count(receipt)) continue;
            if(shown==12) break;
            if(shown++) out<<",";
            const auto [minute,source,learner,design,artifact]=receipt;
            out<<"{\"minute\":"<<minute<<",\"sourceId\":\""<<source
                <<"\",\"learnerId\":\""<<learner<<"\",\"designId\":\""<<design
                <<"\",\"physicalArtifactId\":\""<<artifact
                <<"\",\"directParent\":"<<(directParentReceipts.count(receipt)?"true":"false")<<"}";
        }
        out<<"]}";

    }
};

template<class Int> bool parseNumber(const char* argument,Int& result) {
    const char* end=argument+std::strlen(argument);
    const auto parsed=std::from_chars(argument,end,result);
    return parsed.ec==std::errc{} && parsed.ptr==end;
}
}
int main(int argc,char** argv){
    WorldSeed seed=874213954;
    int days=1000;
    WorldGenerationVersion version=CurrentWorldGenerationVersion;
    if(argc>4 ||(argc>1&&!parseNumber(argv[1],seed)) ||(argc>2&&!parseNumber(argv[2],days))
       ||(argc>3&&!parseNumber(argv[3],version)) ||!seed ||days<1||days>3000||version<1||version>4){
        std::cerr<<"Usage: ll_invention_audit [seed>0] [days:1..3000] [generation:1..4]\n";
        return 2;
    }
    Simulation simulation(seed,0,version);simulation.setupNewGame();
    TransmissionAudit transmission;
    const int start=simulation.world().minute;
    transmission.observe(simulation,start);
    const auto began=std::chrono::steady_clock::now();
    // Unmodified production New Game: no supplied inventory, thoughts, needs,
    // technique, geometry, injury, competing agent or environmental mutations.
    for(int day=1;day<=days;++day){
        for(int hour=0;hour<24;++hour){
            simulation.runMinutes(60);
            transmission.observe(simulation,start);
        }
        if(day!=100&&day!=365&&day!=days)continue;
        const auto& world=simulation.world();
        int living=0,trials=0,successes=0,uses=0,demonstrations=0,repairs=0,objects=0;
        for(const auto& c:world.characters){
            living+=c.alive;
            for(const auto& t:c.civilization.invention.techniques){trials+=t.trials;successes+=t.successes;
                uses+=t.uses;demonstrations+=t.demonstrations;}
            for(const auto& a:c.civilization.inventory.artifacts){++objects;repairs+=a.repairs;}
        }
        std::vector<std::uint8_t> bytes;std::string error;
        if(!encodeSimulationSnapshot(simulation.captureSnapshot(),bytes,&error)){
            std::cerr<<error<<'\n';return 3;
        }
        SimulationStateSnapshot decoded;
        if(!decodeSimulationSnapshot(bytes,decoded,&error)){std::cerr<<error<<'\n';return 4;}
        Simulation replay(1);if(!replay.restoreSnapshot(decoded,&error)){std::cerr<<error<<'\n';return 5;}
        std::vector<std::uint8_t> again;
        if(!encodeSimulationSnapshot(replay.captureSnapshot(),again,&error)||bytes!=again)return 6;
        std::cout<<"{\"profile\":\"unmodified-new-game\",\"seed\":\""<<seed<<"\",\"day\":"<<day
            <<",\"generationVersion\":"<<world.generationVersion
            <<",\"minute\":"<<world.minute<<",\"elapsedMinutes\":"<<world.minute-start
            <<",\"living\":"<<living<<",\"residents\":"<<world.characters.size()
            <<",\"trials\":"<<trials<<",\"successes\":"<<successes<<",\"uses\":"<<uses
            <<",\"demonstrations\":"<<demonstrations<<",\"repairs\":"<<repairs<<",\"artifacts\":"<<objects
            <<",\"facilities\":"<<world.facilities.size()<<",\"snapshotBytes\":"<<bytes.size()
            <<",\"binaryRoundtrip\":true,\"wallSeconds\":"
            <<std::chrono::duration<double>(std::chrono::steady_clock::now()-began).count()
            <<",\"cultures\":";appendArtifactCulturesJson(std::cout,world);
        std::cout<<",\"transmission\":";transmission.append(std::cout,world,start);
        std::cout<<"}\n"<<std::flush;
    }
}
