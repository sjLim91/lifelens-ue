#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include <cassert>
#include <fstream>
#include <iostream>
#include <map>
#include <vector>
using namespace lifelens;
int main(int argc,char**argv){
 assert(argc==5);const std::string arm=argv[1],mode=argv[2];
 const WorldSeed seed=std::stoull(argv[3]);const int days=std::stoi(argv[4]);Simulation s(seed,0,2);s.setupNewGame();
 if(mode=="saved"){
  std::ifstream f("data/issued.bin",std::ios::binary);std::vector<uint8_t>b((std::istreambuf_iterator<char>(f)),{}),round;
  SimulationStateSnapshot state;std::string e;assert(decodeSimulationSnapshot(b,state,&e)&&s.restoreSnapshot(state,&e)&&encodeSimulationSnapshot(s.captureSnapshot(),round,&e)&&round==b);
 }
 auto& w=s.world();const int start=w.minute;std::map<SanitationSiteId,std::pair<int,int>> prev;
 for(int i=0;i<=days*1440;++i){
  for(auto& site:w.primitiveSanitationSites){
   const auto x=std::make_pair(int(site.kind),site.useCount);const auto last=prev.find(site.id);
   if(last==prev.end() || x.first!=last->second.first || (x.second>0 && last->second.second==0)){
    std::cout<<"SITE minute="<<w.minute<<" id="<<site.id<<" x="<<site.pos.x<<" y="<<site.pos.y<<" kind="<<int(site.kind)<<" uses="<<site.useCount<<" by="<<site.establishedBy<<" established="<<site.establishedMinute<<" improved="<<site.improvedMinute<<"\n";
   }prev[site.id]=x;
  }
  if(mode=="saved" && i==16){
   const auto p=s.observePendingContextAction(3);std::cout<<"TARGET minute="<<w.minute<<" nextToken="<<p.token<<" sites="<<w.primitiveSanitationSites.size()<<"\n";
   assert(w.minute==59927&&p.token!=1487);assert(w.primitiveSanitationSites.size()==(arm=="stock"?1u:2u));
   if(arm!="stock"){const auto& site=w.primitiveSanitationSites.back();assert(site.id==2&&site.establishedBy==3&&site.pos.x==1092&&site.pos.y==523);}
  }
  if(i<days*1440)s.step();
 }
 for(auto& site:w.primitiveSanitationSites)std::cout<<"ENDSITE id="<<site.id<<" use="<<site.useCount<<" active="<<site.active<<" kind="<<int(site.kind)<<"\n";
 std::vector<uint8_t>b,round;std::string e;SimulationStateSnapshot decoded;Simulation restored(3);assert(encodeSimulationSnapshot(s.captureSnapshot(),b,&e)&&decodeSimulationSnapshot(b,decoded,&e)&&restored.restoreSnapshot(decoded,&e)&&encodeSimulationSnapshot(restored.captureSnapshot(),round,&e)&&b==round);
 std::cout<<"DONE seed="<<seed<<" start="<<start<<" end="<<w.minute<<" bytes="<<b.size()<<"\n";
}