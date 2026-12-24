// Input-only extraction of the existing approved controlled-production.cpp setup.
// This exact m719 state contains no new ProductionNetwork membership.
#include <cassert>
#include <fstream>
#include <iostream>
#include <string>
#include <vector>
#include "lifelens/Simulation.h"
#include "lifelens/SocietyEconomy.h"
#include "lifelens/SimulationSnapshotCodec.h"
using namespace lifelens;
int main(int argc,char** argv) {
  assert(argc==3);
  int count=std::stoi(argv[1]);assert(count==1||count==2);
  Simulation s(17);s.setupNewGame();assert(s.world().minute==480);s.runMinutes(239);
  auto state=s.captureSnapshot();assert(state.world.minute==719&&state.world.characters.size()==4);
  auto& a=state.world.characters;
  for(int i=0;i<4;++i){
    auto& r=a[i];assert(r.alive);
    const bool producing=i<3,adult=i<count||!producing;
    r.hasBirthMinute=true;r.birthMinute=adult ? state.world.minute-30*LifeMinutesPerYear : 0;
    r.lifeStage=adult?LifeStage::Adult:LifeStage::Baby;
    r.civilization.gatheringSkill=producing?.99:0;
    r.civilization.craftingSkill=0;r.civilization.learningSkill=0;
    r.personality.curiosity=producing?.8:0;r.personality.patience=producing?.8:0;
    r.personality.adaptability=producing?.8:0;r.personality.empathy=0;
    r.personality.agreeableness=0;r.personality.conscientiousness=0;r.personality.sociability=0;
    r.personality.orderliness=0;r.health.careKnowledge01=0;
    assert(observeResidentSocietyStatus(r).role==(producing?SocietyRole::Forager:SocietyRole::Generalist));
  }
  const auto proposition=societyInstitutionMembershipProposition(SocietyInstitutionKind::ProductionNetwork);
  for(const auto& f:state.socialKnowledge.facts())assert(f.proposition!=proposition);
  std::string err;assert(s.restoreSnapshot(state,&err));
  std::vector<std::uint8_t> b;assert(encodeSimulationSnapshot(s.captureSnapshot(),b,&err));assert(!b.empty());
  std::ofstream out(argv[2],std::ios::binary|std::ios::trunc);
  out.write(reinterpret_cast<const char*>(b.data()),b.size());out.close();assert(out.good());
  std::cout<<"controlled input only: seed=17 minute=719 working_producers="<<count
    <<" infant_role_candidates="<<3-count<<" fourth_adult_not_producer=yes membership=0 bytes="<<b.size()<<'\n';
}

