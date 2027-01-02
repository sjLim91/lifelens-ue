#include <cassert>
#include <limits>
#include <string>

#include "lifelens/EnvironmentalConsequences.h"
#include "lifelens/EnvironmentalExposure.h"
#include "lifelens/PrimitiveFireProgression.h"
#include "lifelens/Simulation.h"

using namespace lifelens;

namespace {

bool hasTag(const MemoryRecord& memory,const std::string& tag)
{
    return std::find(memory.tags.begin(),memory.tags.end(),tag)!=memory.tags.end();
}

Simulation makeUrgentToiletSimulation(std::uint64_t seed)
{
    Simulation simulation(seed);
    simulation.setupNewGame();
    simulation.setExternalPhysicalExecution(true);
    simulation.world().minute=481;
    for(auto& resident:simulation.world().characters){
        resident.needs={0.01,0.01,0.01,0.01,0.01};
    }
    simulation.world().characters.front().needs.bladder=0.99;
    simulation.runMinutes(5);
    return simulation;
}

} // namespace

int main()
{
    // Direct exposure creates an immediate hygiene burden, emotional discomfort,
    // and a location-specific sanitation memory without spamming duplicates.
    Character exposed;
    exposed.id=77;
    exposed.name="ExposureResident";
    exposed.needs.hygiene=0.10;

    EnvironmentalResidueField field;
    field.deposit(EnvironmentalResidueKind::HumanWaste,{2,-1},77,100,2.0,0.80,3);

    const double hygieneBefore=exposed.needs.hygiene;
    const EnvironmentalExposureResult first=perceiveEnvironmentalContamination(
        exposed,field,{2,-1},100);
    assert(first.perceived);
    assert(first.exposure>=0.79);
    assert(first.hygieneBurden>0.0);
    assert(first.memoryRecorded);
    assert(!first.sanitationProblemRecognized);
    assert(exposed.needs.hygiene>hygieneBefore);
    assert(exposed.emotion.anxiety>0.0);
    assert(exposed.memory.entries.size()==1);
    assert(hasTag(exposed.memory.entries.front(),"contamination"));
    assert(hasTag(exposed.memory.entries.front(),"avoidance"));
    assert(exposed.memory.entries.front().where==environmentalGridLabel({2,-1}));

    const EnvironmentalExposureResult repeated=perceiveEnvironmentalContamination(
        exposed,field,{2,-1},120);
    assert(repeated.perceived);
    assert(!repeated.memoryRecorded);
    assert(!repeated.sanitationProblemRecognized);
    assert(exposed.memory.entries.size()==1);

    // A later direct experience at a different dirty location is independent
    // evidence. The real perception path now promotes recurring sanitation
    // experience into one durable problem Belief.
    field.deposit(EnvironmentalResidueKind::HumanWaste,{-3,2},77,300,2.0,0.80,3);
    const EnvironmentalExposureResult secondLocation=perceiveEnvironmentalContamination(
        exposed,field,{-3,2},300);
    assert(secondLocation.memoryRecorded);
    assert(secondLocation.sanitationProblemRecognized);
    assert(secondLocation.sanitationProblemNewlyRecognized);
    assert(secondLocation.sanitationProblemConfidence>=0.55);
    assert(exposed.memory.entries.size()==2);
    assert(hasRecognizedSanitationProblem(exposed));

    // Re-sampling the same state does not inflate the evidence again.
    const BeliefRecord* sanitationBelief=
        exposed.beliefs.find(0,sanitationProblemBeliefProposition());
    assert(sanitationBelief!=nullptr);
    const double recognitionWeight=sanitationBelief->supportWeight;
    const EnvironmentalExposureResult recognitionRepeat=perceiveEnvironmentalContamination(
        exposed,field,{-3,2},310);
    sanitationBelief=exposed.beliefs.find(0,sanitationProblemBeliefProposition());
    assert(recognitionRepeat.sanitationProblemRecognized);
    assert(!recognitionRepeat.sanitationProblemNewlyRecognized);
    assert(sanitationBelief!=nullptr);
    assert(sanitationBelief->supportWeight==recognitionWeight);

    // A resident's deterministic outdoor choice changes once the original site
    // becomes dirty and is remembered as unpleasant.
    Character chooser;
    chooser.id=91;
    chooser.name="Chooser";
    EnvironmentalResidueField choiceField;
    const GridPos original=chooseLowExposureOutdoorReliefPosition(
        424242,chooser,choiceField,200);
    choiceField.deposit(
        EnvironmentalResidueKind::HumanWaste,original,chooser.id,200,3.0,1.0,3);
    assert(perceiveEnvironmentalContamination(
        chooser,choiceField,original,200).memoryRecorded);
    const GridPos avoided=chooseLowExposureOutdoorReliefPosition(
        424242,chooser,choiceField,201);
    assert(avoided.x!=original.x || avoided.y!=original.y);
    assert(outdoorReliefAvoidanceScore(chooser,choiceField,avoided,201)
        < outdoorReliefAvoidanceScore(chooser,choiceField,original,201));

    // Integration: external world completion deposits residue at the real ACK
    // location, Core remembers it, and the next recommendation avoids it.
    Simulation simulation=makeUrgentToiletSimulation(9292);
    const CharacterId actorId=simulation.world().characters.front().id;
    GridPos firstRecommended{};
    assert(simulation.recommendedOutdoorReliefPosition(actorId,firstRecommended));
    assert(simulation.completeExternalPhysicalAction(actorId,true,firstRecommended));

    const Character& actor=simulation.world().characters.front();
    bool foundSanitationMemory=false;
    for(const auto& memory:actor.memory.entries){
        if(memory.where==environmentalGridLabel(firstRecommended)
           && hasTag(memory,"sanitation")){
            foundSanitationMemory=true;
            break;
        }
    }
    assert(foundSanitationMemory);

    GridPos nextRecommended{};
    assert(simulation.recommendedOutdoorReliefPosition(actorId,nextRecommended));
    assert(nextRecommended.x!=firstRecommended.x || nextRecommended.y!=firstRecommended.y);

    // Authoritative residue + memory + position already live in the Core snapshot,
    // so the same avoidance result must survive restore.
    const SimulationStateSnapshot saved=simulation.captureSnapshot();
    Simulation restored(1);
    std::string error;
    assert(restored.restoreSnapshot(saved,&error));
    assert(error.empty());
    GridPos restoredRecommendation{};
    assert(restored.recommendedOutdoorReliefPosition(actorId,restoredRecommendation));
    assert(restoredRecommendation.x==nextRecommended.x);
    assert(restoredRecommendation.y==nextRecommended.y);

    // Environmental wet/growing multipliers applied to a large valid resource
    // renewal rate must saturate at int max instead of wrapping negative.
    EnvironmentalConsequenceProfile generous;
    generous.waterReplenishmentMultiplier=2.0;
    generous.plantFoodRegenerationMultiplier=1.25;
    assert(environmentalRegenerationUnits(
               MaterialKind::Water,std::numeric_limits<int>::max(),generous)
           ==std::numeric_limits<int>::max());
    assert(environmentalRegenerationUnits(
               MaterialKind::PlantFood,std::numeric_limits<int>::max(),generous)
           ==std::numeric_limits<int>::max());
    // Ordinary natural rates keep their exact previous values.
    assert(environmentalRegenerationUnits(MaterialKind::Water,28,generous)==56);
    assert(environmentalRegenerationUnits(MaterialKind::PlantFood,9,generous)==11);

    // End-to-end: a saved generated water patch carries any valid non-negative
    // renewal rate; wet weather must not zero it through an int wrap.
    World world(42,0,4);
    world.resourceNodes.clear();
    world.storageSites.clear();
    world.facilities.clear();
    world.characters.clear();
    constexpr ChunkCoord chunkCoord{-18,-33};
    world.materializeNaturalChunk(chunkCoord);
    auto& chunk=world.materializeNaturalChunk(chunkCoord);
    auto patchIt=std::find_if(chunk.resourcePatches.begin(),chunk.resourcePatches.end(),
        [](const NaturalResourcePatch& patch){
            return patch.material==MaterialKind::Water && patch.renewable;
        });
    assert(patchIt!=chunk.resourcePatches.end());
    patchIt->regenerationPerDay=std::numeric_limits<int>::max();
    auto nodeIt=std::find_if(world.resourceNodes.begin(),world.resourceNodes.end(),
        [&](const ResourceNode& node){return node.id==patchIt->nodeId;});
    assert(nodeIt!=world.resourceNodes.end());
    int wetMidnight=-1;
    for(int day=1;day<=365 && wetMidnight<0;++day){
        const int minute=day*SimulationMinutesPerDay;
        const DynamicEnvironmentObservation weather=
            deriveDynamicEnvironment(world.genesisIdentity(),chunkCoord,minute);
        if(deriveEnvironmentalConsequences(weather).waterReplenishmentMultiplier>1.0)
            wetMidnight=minute;
    }
    assert(wetMidnight>0);
    world.minute=wetMidnight;
    prepareEnvironmentalResourceRegeneration(world);
    assert(nodeIt->regenerationPerDay==std::numeric_limits<int>::max());

    return 0;
}
