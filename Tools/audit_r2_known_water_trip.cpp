#include <iostream>
#include <stdexcept>
#include "lifelens/ArtifactInvention.h"
#include "lifelens/ResidentKnownResourceMemory.h"
#include "lifelens/ResidentCivilizationOutcomeLearning.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include "lifelens/WaterSourceExperience.h"
using namespace lifelens;

static void check(bool value,const char* why){if(!value)throw std::runtime_error(why);}
static std::vector<std::uint8_t> save(const SimulationStateSnapshot& snapshot){
    std::vector<std::uint8_t> bytes;
    std::string error;
    if(!encodeSimulationSnapshot(snapshot,bytes,&error))throw std::runtime_error(error);
    return bytes;
}
static int waterStock(const World& world,ResourceNodeId id){
    for(const auto& n:world.resourceNodes)if(n.id==id)return n.quantity;
    return -1;
}

int main() try {
  const ArtifactDesign bowl{{{MaterialKind::Clay,ArtifactShape::Bowl,ArtifactJoint::Integral,2}}};
  const auto designId=artifactDesignId(bowl);
  auto rules=DefaultSimulationRuleset;
  rules.needs.hungerPerMinute=rules.needs.sleepPerMinute=0;
  rules.needs.bladderPerMinute=rules.needs.hygienePerMinute=0;
  rules.needs.thirstPerMinute=.004; // Two trips inside the observation window, no timed commands.
  unsigned runs=0;
  for(const auto seed:{874213954ULL,874213955ULL,874213956ULL,874213957ULL,77ULL,42ULL}){
    Simulation fresh(seed,0,CurrentWorldGenerationVersion,rules);
    fresh.setupNewGame();
    auto start=fresh.captureSnapshot();
    auto& actor=start.world.characters.front();
    auto& rt=start.runtime.at(actor.id);
    const auto actorId=actor.id;
    const auto original=rt.pos;
    std::vector<ExperiencedWaterAccess> sources;
    for(const auto& n:start.world.resourceNodes){
      GridPos access{};
      if(n.id && n.material==MaterialKind::Water && n.quantity>=3 &&
         resolveCivilizationResourceAccessGridPosition(start.world,n.id,access))
        sources.push_back({n.id,access});
    }
    GridPos site{}, access{}; ResourceNodeId water=0;
    for(int distance=3;!water && distance<=6;++distance)
      for(int dx=-distance;!water && dx<=distance;++dx)
        for(int dy=-distance;!water && dy<=distance;++dy){
          if(std::abs(dx)+std::abs(dy)!=distance)continue;
          for(const auto& source:sources){
            GridPos candidate{source.position.x+dx,source.position.y+dy};
            if(!start.world.findGeneratedNaturalChunk(chunkCoordForGrid(candidate))
               ||!coreGroundTraversable(start.world,candidate)) continue;
            GridPos chosen{};
            if(!chooseExperiencedWaterAccess(actor,candidate,start.world.minute,sources,chosen)
               ||chosen.x!=source.position.x||chosen.y!=source.position.y||
              std::any_of(sources.begin(),sources.end(),[&](const auto& row){
                  return row.resource<source.resource && row.position.x==chosen.x && row.position.y==chosen.y;
              }))continue;
            const auto visible=observeLocalResourceProximity(start.world,actorId,candidate,6,4);
            if(std::none_of(visible.nearbyResources.begin(),visible.nearbyResources.end(),[&](const auto& row){
              return row.nodeId==source.resource;
            }))continue;
            site=candidate;access=chosen;water=source.resource;break;
          }
        }
    if(!water){std::cout<<"seed="<<seed<<" eligible=0\n";continue;}
    for(auto& c:start.world.characters)c.needs={.03,.03,.03,.03,.03};
    actor.needs.thirst=.76;
    actor.personality.curiosity=.45;actor.civilization.craftingSkill=.9;
    actor.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Clay,12,.6,1});
    rt.pos=site;rt.plan.clear();rt.actionIndex=0;rt.goal=Goal::Idle;rt.pendingContext.clear();
    rememberResidentKnownLocalResources(start.world,actor,site);
    const auto remembered=residentKnownResources(actor,start.world.minute);
    check(std::any_of(remembered.begin(),remembered.end(),[&](const auto& row){return row.nodeId==water;}),
          "fixture did not obtain the selected source through Core observation");
    const int startWater=waterStock(start.world,water);
    for(const bool knows:{false,true}){
      auto arm=start;auto& resident=arm.world.characters.front();
      if(knows){
        auto* record=rememberArtifactDesign(resident,bowl,arm.world.minute,actorId,actorId,ArtifactKnowledgeSource::Experiment);
        check(record!=nullptr,"fixture could not add prior design");
        record->trials=record->successes=1;record->confidence=.75;
      }
      Simulation sim(seed,0,CurrentWorldGenerationVersion,rules), replay(seed,0,CurrentWorldGenerationVersion,rules);
      SimulationStateSnapshot decoded;std::string error;
      check(decodeSimulationSnapshot(save(arm),decoded,&error),"decode failed");
      if(!sim.restoreSnapshot(arm,&error)||!replay.restoreSnapshot(decoded,&error))throw std::runtime_error(error);
      int firstDirect=-1, firstRoute=-1, movementToFirst=0, provisionTrips=0;
      int created=0, composeTokens=0, waterGatherTokens=0, carryRecorded=0;
      int previousWater=startWater;double previousThirst=.76;
      GridPos previousPos=site;
      std::uint64_t previousToken=0;
      CivilizationUtilityDecision gather;gather.intent=CivilizationIntent::Gather;gather.material=MaterialKind::Water;
      const auto key=civilizationActionExperienceKey(gather);
      for(int tick=1;tick<=240;++tick){
        sim.step();replay.step();
        const auto state=sim.captureSnapshot();const auto& current=state.world.characters.front();
        const auto& live=state.runtime.at(actorId);const auto& pending=live.pendingContext;
        if(firstDirect<0 && live.goal==Goal::Drink)movementToFirst+=manhattan(previousPos,live.pos);
        if(firstRoute<0 && live.goal==Goal::Drink && live.navigationHasTarget)firstRoute=tick;
        const int newWater=waterStock(state.world,water);
        if(live.goal==Goal::Drink && newWater==previousWater-1 && current.needs.thirst<previousThirst-.1
           && live.pos.x==access.x && live.pos.y==access.y && portableWaterCount(current.civilization.inventory)==0){
          ++provisionTrips;
          if(firstDirect<0)firstDirect=tick;
        }
        previousThirst=current.needs.thirst;previousWater=newWater;previousPos=live.pos;
        if(pending.active() && pending.token!=previousToken && pending.kind==ContextActionKind::Civilization){
          if(pending.civilization.intent==CivilizationIntent::Gather&&pending.civilization.material==MaterialKind::Water)++waterGatherTokens;
          if(pending.civilization.intent==CivilizationIntent::Experiment&&pending.civilization.experiment==ExperimentKind::ComposeMaterials
             &&pending.civilization.resourceNode==designId)++composeTokens;
          previousToken=pending.token;
        }
        if(buildResidentResourceOutcomeIndex(current,state.world.minute).find(water,key).hasEvidence)++carryRecorded;
      }
      const auto final=sim.captureSnapshot();const auto& c=final.world.characters.front();
      for(const auto& event:c.civilization.invention.ledger)
        if(event.design==designId && event.kind==ArtifactEventKind::Created)++created;
      int genericDrinks=0, siteBoundDrink=0;
      for(const auto& m:c.memory.entries){
        if(m.source!=MemorySource::DirectWitness || !m.witnessed || m.who!=actorId ||
           m.sourceCharacter!=actorId ||m.tags.size()!=3 ||m.tags[0]!="action_experience"
           ||m.tags[1]!="Drink" ||m.tags[2]!="success")continue;
        ++genericDrinks;
        if(m.where=="resource-node:"+std::to_string(water))++siteBoundDrink;
      }
      check(save(final)==save(replay.captureSnapshot()),"same input replay diverged");
      std::cout<<"seed="<<seed<<" eligible=1 known="<<knows<<" water="<<water
               <<" spawn_offset="<<manhattan(original,site)<<" access_distance="<<manhattan(site,access)
               <<" first_drink_route="<<firstRoute<<" first_direct_debit="<<firstDirect
               <<" movement_to_first="<<movementToFirst<<" direct_debits="<<provisionTrips<<" water_stock="<<startWater<<"->"<<previousWater
               <<" water_gather_tokens="<<waterGatherTokens<<" carry_evidence_ticks="<<carryRecorded
               <<" generic_drink_memories="<<genericDrinks<<" source_bound_drink_memories="<<siteBoundDrink
               <<" compose_tokens="<<composeTokens<<" exact_creations="<<created<<" replay=equal\n";
      ++runs;
    }
  }
  check(runs>0,"no eligible natural fixture");
} catch(const std::exception& e){std::cerr<<"R2 trip probe: "<<e.what()<<'\n';return 1;}
