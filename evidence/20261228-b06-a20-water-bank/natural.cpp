#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include <cassert>
#include <fstream>
#include <iostream>
#include <set>
using namespace lifelens;
int main(int argc,char**av){
  const std::string dir=av[1];
  for(auto seed:{42,77,874213954}){
    Simulation core(seed,0,4);core.setupNewGame();
    int total=0,offers=0,paid=0,saved=0;std::set<std::pair<uint64_t,int>> seen;
    for(int i=0;i<10080;++i){
      struct O{CharacterId id;Goal goal;ResourceNodeId source;int before;GridPos bank;double need;};
      std::vector<O> observations;std::vector<uint8_t> bytes;
      for(const auto& c:core.world().characters)if(c.alive){
        ++total;
        const auto p=core.observeResidentPresentation(c.id);GridPos at;
        if(!p.active||!p.directNaturalWaterSource||!p.hasTargetGrid||!core.runtimePosition(c.id,at))continue;
        ++offers;if(manhattan(at,p.targetGrid)>1)continue;
        ResourceNode* pick=nullptr;
        for(auto& n:core.world().resourceNodes){
          if(n.id==0||n.material!=MaterialKind::Water||n.quantity<=0)continue;
          GridPos cell;
          if(resolveCivilizationResourceAccessGridPosition(core.world(),n.id,cell)&&sameGridPos(cell,p.targetGrid)&&(!pick||n.id<pick->id))pick=&n;
        }
        if(pick)observations.push_back({c.id,p.physicalGoal,pick->id,pick->quantity,p.targetGrid,p.physicalGoal==Goal::Drink?c.needs.thirst:c.needs.hygiene});
      }
      bool need=false;for(auto q:observations)if(!seen.count({q.id,int(q.goal)}) && saved<6)need=true;
      if(need){std::string e;assert(encodeSimulationSnapshot(core.captureSnapshot(),bytes,&e));}
      const int t=core.world().minute;core.step();
      if(observations.size()!=1)continue;
      auto ev=observations.front();
      const auto* n=findCivilizationResourceNodeSpatial(core.world(),ev.source);
      if(!n || n->quantity>=ev.before)continue;
      // Require the same actor to retain physical water-use evidence and to
      // be at the bank; a contemporaneous depletion alone is not attributed.
      GridPos at{};const auto p=core.observeResidentPresentation(ev.id);
      const auto actor=std::find_if(core.world().characters.begin(),core.world().characters.end(),[&](const auto& c){return c.id==ev.id;});assert(actor!=core.world().characters.end());const double after=ev.goal==Goal::Drink?actor->needs.thirst:actor->needs.hygiene;
      if(!core.runtimePosition(ev.id,at)||!sameGridPos(at,ev.bank)||(!(p.active&&p.physicalGoal==ev.goal&&p.phase==PresentationActionPhase::Interacting)&&!(after<ev.need)))continue;
      ++paid;
      if(!need||seen.count({ev.id,int(ev.goal)}))continue;
      seen.insert({ev.id,int(ev.goal)});++saved;
      std::string f="natural-"+std::to_string(seed)+"-"+std::to_string(t);
      std::ofstream(dir+"/"+f+".bin",std::ios::binary).write(reinterpret_cast<const char*>(bytes.data()),bytes.size());
      std::cout<<"case,"<<f<<","<<seed<<","<<t<<","<<ev.id<<","<<(ev.goal==Goal::Drink?"Drink":"Wash")<<","<<ev.source<<","<<ev.before<<","<<n->quantity<<","<<ev.bank.x<<","<<ev.bank.y<<","<<ev.need<<","<<after<<std::endl;
    }
    std::cout<<"summary,"<<seed<<","<<total<<","<<offers<<","<<paid<<","<<saved<<std::endl;
  }
}
