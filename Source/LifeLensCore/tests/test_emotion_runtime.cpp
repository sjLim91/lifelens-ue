#include <cassert>
#include <cmath>

#include "lifelens/EmotionRuntime.h"
#include "lifelens/Simulation.h"

using namespace lifelens;

int main()
{
    Character neutral;
    neutral.needs={0.20,0.20,0.20,0.20,0.20};
    advanceEmotionOneMinute(neutral);
    assert(neutral.emotion.intensity()==0.0);

    Character pressured;
    pressured.personality.emotionalStability=0.30;
    pressured.needs={0.92,0.20,0.20,0.20,0.20};
    for(int i=0;i<180;++i) advanceEmotionOneMinute(pressured);
    assert(pressured.emotion.anxiety>0.04);
    assert(pressured.emotion.fear>0.0);

    const EmotionState beforeRelief=pressured.emotion;
    const Needs beforeNeeds=pressured.needs;
    pressured.needs.hunger=0.25;
    applyNeedResolutionEmotion(pressured,beforeNeeds,Goal::Eat);
    assert(pressured.emotion.relief>beforeRelief.relief);
    assert(pressured.emotion.anxiety<beforeRelief.anxiety);

    Character failing;
    failing.personality.impulsiveness=0.80;
    applyActionFailureEmotion(failing,1);
    const double firstAnger=failing.emotion.anger;
    applyActionFailureEmotion(failing,3);
    assert(failing.emotion.anger>firstAnger);
    assert(failing.emotion.anxiety>0.0);

    Character crafter;
    crafter.personality.ambition=0.90;
    applyCivilizationOutcomeEmotion(crafter,true,true);
    assert(crafter.emotion.pride>0.0);
    assert(crafter.emotion.joy>0.0);

    Character biased;
    biased.needs.hunger=0.70;
    biased.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::PlantFood,1,0.5,1.0});
    World world(7);
    world.objects.push_back({1,ObjectKind::Fridge,{0,0},std::nullopt,{-0.1,0,0,0,0},5});
    const double baseline=scoreGoal(world,biased,Goal::Eat);
    biased.emotion.anxiety=1.0;
    biased.emotion.fear=1.0;
    biased.emotion.refreshSummary();
    const double distressed=scoreGoal(world,biased,Goal::Eat);
    assert(distressed>baseline);
    assert(distressed<=baseline*1.08+1e-12);

    Simulation simulation(991);
    simulation.setupDemo();
    simulation.world().objects.clear();
    simulation.world().resourceNodes.clear();
    simulation.world().storageSites.clear();
    Character& resident=simulation.world().characters.front();
    resident.needs.hunger=0.95;
    resident.civilization.inventory=Inventory{};
    simulation.runMinutes(90);
    assert(resident.emotion.anxiety>0.0);

    const SimulationStateSnapshot snapshot=simulation.captureSnapshot();
    Simulation restored(1);
    assert(restored.restoreSnapshot(snapshot));
    assert(restored.world().characters.front().emotion.anxiety==resident.emotion.anxiety);

    simulation.runMinutes(30);
    restored.runMinutes(30);
    assert(restored.world().characters.front().emotion.anxiety==
           simulation.world().characters.front().emotion.anxiety);

    // Snapshot restore enforces finiteness, not trait range, so a restored
    // resident can carry a finite out-of-range impulsiveness value. A single
    // runaway temperament must not invert the emotional sign of a real failure
    // outcome: failure always adds anger and anxiety and never adds relief.
    Character outlier;
    outlier.personality.impulsiveness=-2.0;
    outlier.emotion.anger=0.40;
    outlier.emotion.anxiety=0.10;
    outlier.emotion.relief=0.10;
    outlier.emotion.refreshSummary();
    const double outlierAngerBefore=outlier.emotion.anger;
    const double outlierAnxietyBefore=outlier.emotion.anxiety;
    const double outlierReliefBefore=outlier.emotion.relief;
    applyActionFailureEmotion(outlier,1);
    assert(outlier.emotion.anger>outlierAngerBefore);
    assert(outlier.emotion.anxiety>outlierAnxietyBefore);
    assert(outlier.emotion.relief<outlierReliefBefore);

    Simulation outlierSource(992);
    outlierSource.setupDemo();
    Character& outlierResident=outlierSource.world().characters.front();
    outlierResident.personality.impulsiveness=-2.0;
    outlierResident.emotion.anger=0.40;
    outlierResident.emotion.anxiety=0.10;
    outlierResident.emotion.relief=0.10;
    outlierResident.emotion.refreshSummary();
    const SimulationStateSnapshot outlierSnapshot=outlierSource.captureSnapshot();
    Simulation outlierRestored(3);
    assert(outlierRestored.restoreSnapshot(outlierSnapshot));
    Character& restoredOutlier=outlierRestored.world().characters.front();
    const double restoredOutlierAnger=restoredOutlier.emotion.anger;
    const double restoredOutlierRelief=restoredOutlier.emotion.relief;
    applyActionFailureEmotion(restoredOutlier,1);
    assert(restoredOutlier.emotion.anger>restoredOutlierAnger);
    assert(restoredOutlier.emotion.relief<restoredOutlierRelief);

    return 0;
}
