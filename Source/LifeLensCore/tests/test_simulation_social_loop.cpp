#include <cassert>
#include <string>

#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

static void setupWorkAgeControl(Simulation& sim,LifeStage stage,int years)
{
    sim.setupSocialDemo();
    auto& actor=sim.world().characters[0];
    auto& peer=sim.world().characters[1];
    actor.lifeStage=stage;
    actor.birthMinute=sim.world().minute-years*LifeMinutesPerYear;
    actor.civilization.character=actor.id;
    peer.civilization.character=peer.id;
    actor.needs={0.04,0.04,0.04,0.04,0.04};
    peer.needs={0.35,0.35,0.35,0.35,0.35};
    actor.personality.curiosity=0.98;
    actor.personality.openness=0.90;
    actor.personality.adaptability=0.95;
    actor.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::Fiber,12,0.6,1.0});
}

static void verifyOptionalWorkCannotShadowSocialContact()
{
    for(const auto& lane:{std::pair{LifeStage::Adult,30},
                          std::pair{LifeStage::Teen,16},
                          std::pair{LifeStage::Elderly,70}}){
        Simulation live(777);
        setupWorkAgeControl(live,lane.first,lane.second);
        const auto id=live.world().characters[0].id;
        const bool works=lane.first==LifeStage::Adult;
        assert(lifeStageProfile(lane.first).canWork==works);
        assert(lifeStageProfile(lane.first).autonomy>=0.35);
        const auto actorPosition=live.captureSnapshot().runtime.at(id).pos;
        const auto& actor=live.world().characters.front();
        const auto fallback=choosePhysicalSocialUtilityDecision(
            live.world(),actor,live.relationships());
        const auto optional=chooseDispositionAwareCivilizationDecisionAtPosition(
            live.world(),actor,actorPosition);
        assert(fallback.kind==UnifiedDecisionKind::Social
            && fallback.social.intent==SocialIntent::Approach);
        assert(optional.intent==CivilizationIntent::Gather
            && optional.utility>fallback.utility*1.08);

        std::string error;
        std::vector<std::uint8_t> initial,continued,restored;
        SimulationStateSnapshot source;
        assert(encodeSimulationSnapshot(live.captureSnapshot(),initial,&error));
        assert(decodeSimulationSnapshot(initial,source,&error));
        Simulation replay(1);
        assert(replay.restoreSnapshot(source,&error));
        const auto planningTick=live.world().minute;
        live.step();
        replay.step();
        const auto first=live.observePendingContextAction(id);
        assert(first.active &&first.issuedMinute==planningTick);
        assert(first.kind==(works?ContextActionKind::Civilization:
                                   ContextActionKind::Social));
        for(int i=0;i<6;++i){
            live.step();
            replay.step();
        }
        if(!works){
            int ownApproaches=0;
            for(const auto& log:live.logs()){
                assert(log.find("SocialA -> Civilization")==std::string::npos);
                if(log.find("SocialA -> Approach SocialB")!=std::string::npos)
                    ++ownApproaches;
            }
            assert(ownApproaches==1);
        }
        assert(encodeSimulationSnapshot(live.captureSnapshot(),continued,&error));
        assert(encodeSimulationSnapshot(replay.captureSnapshot(),restored,&error));
        assert(continued==restored);
    }
}

static void verifyElderlyEmergencyDrinkStillUsesRealWater()
{
    Simulation live(777);
    setupWorkAgeControl(live,LifeStage::Elderly,70);
    auto& actor=live.world().characters.front();
    live.world().objects.clear(); // exercise the existing in-place physical fallback
    actor.needs.thirst=0.95;
    auto& stock=actor.civilization.inventory;
    stock.add({ItemKind::SimpleContainer,MaterialKind::Clay,1,0.5,1.0});
    stock.add({ItemKind::RawMaterial,MaterialKind::Water,1,0.5,1.0});
    assert(portableWaterCount(stock)==1);
    live.runMinutes(5);
    assert(rawWaterUnitCount(stock)==0);
    assert(simpleContainerCount(stock)==1);
    assert(actor.needs.thirst<0.95);
}

int main()
{
    verifyOptionalWorkCannotShadowSocialContact();
    verifyElderlyEmergencyDrinkStillUsesRealWater();
    Simulation sim(777);
    sim.setupSocialDemo();

    assert(sim.world().characters.size() == 2);
    assert(sim.relationships().find(1, 2) != nullptr);
    assert(sim.relationships().find(2, 1) != nullptr);

    const std::size_t logsBefore = sim.logs().size();
    sim.runMinutes(6);

    assert(sim.logs().size() > logsBefore);

    bool sawSocialDecision = false;
    for (const auto& line : sim.logs()) {
        if (line.find("Approach") != std::string::npos ||
            line.find("Comfort") != std::string::npos ||
            line.find("Repair") != std::string::npos ||
            line.find("Avoid") != std::string::npos) {
            sawSocialDecision = true;
            break;
        }
    }
    assert(sawSocialDecision);

    const Character& a = sim.world().characters[0];
    const Character& b = sim.world().characters[1];
    assert(!a.memory.entries.empty() || !b.memory.entries.empty());

    const Relationship* aToB = sim.relationships().find(1, 2);
    const Relationship* bToA = sim.relationships().find(2, 1);
    assert(aToB != nullptr && bToA != nullptr);
    assert(aToB->familiarity >= 0.88 || bToA->familiarity >= 0.82);

    // Same seed/setup must remain deterministic.
    Simulation sim2(777);
    sim2.setupSocialDemo();
    sim2.runMinutes(6);
    assert(sim.logs() == sim2.logs());

    return 0;
}
