// Source-only extraction of the compound setup in approved focus/exact.cpp.
// It emits only the m480 input; never runs / writes a repair receipt.
#include <cstdint>
#include <fstream>
#include <iostream>
#include <stdexcept>
#include <string>
#include <vector>
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/ResidentCivilizationOutcomeLearning.h"
using namespace lifelens;
static constexpr CharacterId Worker=2;
static void require(bool ok,const char* msg){if(!ok)throw std::runtime_error(msg);}
static Character& worker(World& world){return world.characters.at(Worker-1);}
int main(int argc,char**argv)try{
 require(argc==2,"supply exact synthetic m480 output path");
 constexpr WorldSeed seed=1; // first selected successful seed in the approved trace
 Simulation s(seed);s.setupNewGame();auto& c=worker(s.world());
 require(s.world().minute==480 && c.id==Worker,"exact control seed minute/worker");
 ArtifactDesign d{{{MaterialKind::Flint,ArtifactShape::Edge,ArtifactJoint::Integral,1},
    {MaterialKind::Stone,ArtifactShape::Rod,ArtifactJoint::Inserted,3}}};
 const auto type=artifactDesignId(d);require(validArtifactDesign(d),"legal closed artifact design");
 c.needs={.02,.02,.02,.02,.02};c.personality.curiosity=.20;
 c.civilization.craftingSkill=.95;c.civilization.inventory=Inventory{};
 c.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Flint,1,.6,1});
 c.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Stone,3,.6,1});
 auto* authored=rememberArtifactDesign(c,d,s.world().minute,c.id,1,ArtifactKnowledgeSource::Demonstration);
 require(authored!=nullptr,"controlled existing blueprint");
 authored->demonstrations=2;authored->confidence=.9;
 const auto proposed=proposeArtifact(c);
 require(proposed&&artifactDesignId(proposed->design)==type,"existing selector proposes exactly this compound");
 const auto produced=executeArtifactTrial(s.world(),c,type);
 require(produced.attempted&&produced.success&&c.civilization.inventory.artifacts.size()==1,
  "actual paid compound succeeds from the same first seed; fail closed");
 for(auto material:{MaterialKind::Flint,MaterialKind::Stone})
  require(c.civilization.inventory.count(ItemKind::RawMaterial,material)==0,"real production consumed each input");
 auto base=s.captureSnapshot();
 for(auto& a:base.world.characters){
   auto& r=base.runtime.at(a.id);
   r.plan.clear();r.actionIndex=0;r.goal=Goal::Idle;r.pendingContext.clear();
   r.navigationRoute.clear();r.navigationRouteIndex=0;r.navigationHasTarget=false;
   a.needs={.03,.03,.03,.03,.03};
   if(a.id!=Worker)r.plan={{ActionType::Idle,0,100}};
 }
 auto& actor=worker(base.world);auto& physical=actor.civilization.inventory.artifacts.front();
 require(physical.id==16209946516319129142ULL,"historical actual artifact ID");
 physical.durability=.20; // existing documented controlled wear, not simulation outcome
 actor.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Flint,1,.6,1});
 actor.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Stone,1,.6,1});
 auto& rr=base.runtime.at(Worker);
 const auto choice=bestExperimentDecisionAtPosition(base.world,actor,rr.pos);
 require(choice.intent==CivilizationIntent::Experiment&&choice.experiment==ExperimentKind::RepairArtifact
  &&choice.resourceNode==physical.id&&choice.material==MaterialKind::Flint
  &&physical.design.parts.back().material==MaterialKind::Stone,"actual repair selection and separate stone part");
 auto& p=rr.pendingContext;p.kind=ContextActionKind::Civilization;
 p.token=base.nextContextActionToken++;p.issuedMinute=base.world.minute;p.civilization=choice;
 require(p.token==1,"historical action token");
 const auto physicalId=physical.id;const auto token=p.token;
 Simulation a(1);std::string err;
 if(!a.restoreSnapshot(base,&err))throw std::runtime_error(err);
 std::vector<uint8_t> b;
 if(!encodeSimulationSnapshot(a.captureSnapshot(),b,&err))throw std::runtime_error(err);
 std::ofstream file(argv[1],std::ios::binary|std::ios::trunc);
 file.write(reinterpret_cast<const char*>(b.data()),b.size());file.close();require(bool(file),"write fixture");
 std::cout<<"seed="<<seed<<" minute="<<base.world.minute<<" worker="<<Worker<<" artifact="<<physicalId
  <<" token="<<token<<" inputFlint=1 inputStone=1 freshParts=1+3 bytes="<<b.size()<<"\n";
}catch(const std::exception&e){std::cerr<<"fixture generation rejected: "<<e.what()<<"\n";return 1;}
