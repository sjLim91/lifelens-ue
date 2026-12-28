#include <array>
#include <cassert>
#include <iostream>
#include <string>
#include <utility>

#include "lifelens/ArtifactInvention.h"
#include "lifelens/Simulation.h"
#include "fixtures/native_2041_v4.h"
#include "fixtures/cognitive_causal_export.h"

using namespace lifelens;

static std::string encode(const SimulationStateSnapshot& snapshot)
{
    std::vector<std::uint8_t> bytes;
    std::string error;
    assert(encodeSimulationSnapshot(snapshot,bytes,&error) &&error.empty());
    return causalFixtureBase64(bytes);
}

static PendingContextAction prepareExperiment(
    SimulationStateSnapshot& snapshot,CharacterId actor,ExperimentKind kind)
{
    auto& runtime=snapshot.runtime.at(actor);
    runtime.plan.clear();
    runtime.actionIndex=0;
    runtime.goal=Goal::Idle;

    PendingContextAction pending;
    pending.token=snapshot.nextContextActionToken++;
    pending.kind=ContextActionKind::Civilization;
    pending.issuedMinute=snapshot.world.minute;
    pending.civilization.intent=CivilizationIntent::Experiment;
    pending.civilization.experiment=kind;
    runtime.pendingContext=pending;
    return pending;
}

static bool hasSubtype(const std::string& json)
{
    return json.find("\"civilizationExperiment\":")!=std::string::npos;
}

int main()
{
    Simulation initial{874213954};
    initial.setupNewGame();
    for(auto& actor:initial.world().characters)
        actor.needs={0.03,0.03,0.03,0.03,0.03};
    const auto baseline=initial.captureSnapshot();
    const auto actor=baseline.world.characters.front().id;

    // Controlled decision fixtures exercise serialization, not natural
    // selection of every action. They still go through the real save and DTO.
    constexpr std::array<std::pair<ExperimentKind,const char*>,6> samples{{
        {ExperimentKind::StrikeStone,"StrikeStone"},
        {ExperimentKind::ComposeMaterials,"ComposeMaterials"},
        {ExperimentKind::RepairArtifact,"RepairArtifact"},
        {ExperimentKind::RecordArtifact,"RecordArtifact"},
        {ExperimentKind::ReadArtifactRecord,"ReadArtifactRecord"},
        {ExperimentKind::HeatWithArtifact,"HeatWithArtifact"},
    }};
    for(const auto& [kind,name]:samples){
        auto prepared=baseline;
        const auto pending=prepareExperiment(prepared,actor,kind);
        const auto encoded=encode(prepared);
        std::string error;
        Simulation native{1};
        assert(native.restoreSnapshot(prepared,&error));
        const auto observation=native.observeResidentPresentation(actor);
        assert(observation.active &&observation.kind==PresentationActionKind::Civilization
            &&observation.civilizationIntent==CivilizationIntent::Experiment
            &&observation.civilizationExperiment==kind
            &&observation.contextActionToken==pending.token);
        assert(encode(native.captureSnapshot())==encoded);

        WebClientBridge bridge;
        assert(bridge.restoreSnapshotBase64(encoded));
        const auto expected="\"civilizationExperiment\":\""+std::string(name)+"\"";
        const auto token="\"contextActionToken\":\""+std::to_string(pending.token)+"\"";
        for(const auto& json:{bridge.residentRuntimeJson(),bridge.residentsJson()}){
            assert(json.find(expected)!=std::string::npos);
            assert(json.find(token)!=std::string::npos);
        }
        assert(bridge.saveSnapshotBase64()==encoded);

        // A stale payload on an inactive/canceled or non-experiment token
        // must not leak its subtype through either read path.
        for(bool canceled:{false,true}){
            auto inactive=prepared;
            auto& action=inactive.runtime.at(actor).pendingContext;
            if(canceled)action.clear();else action.civilization.intent=CivilizationIntent::Craft;
            const auto next=encode(inactive);
            assert(bridge.restoreSnapshotBase64(next));
            assert(!hasSubtype(bridge.residentRuntimeJson())&&!hasSubtype(bridge.residentsJson()));
            assert(bridge.saveSnapshotBase64()==next);
        }
    }

    // A real successful Core repair exercises the separate coarse historical
    // event path. Even a recently executed action must not mint a live token.
    auto repair=baseline;
    auto& repairer=repair.world.characters.front();
    const ArtifactDesign design{{
        {MaterialKind::Flint,ArtifactShape::Edge,ArtifactJoint::Integral,1},
        {MaterialKind::Wood,ArtifactShape::Rod,ArtifactJoint::Bound,2},
        {MaterialKind::Fiber,ArtifactShape::Cord,ArtifactJoint::Bound,1}}};
    PhysicalArtifact tool;
    tool.id=123;
    tool.creator=actor;
    tool.createdMinute=repair.world.minute;
    tool.design=design;
    tool.durability=0.01;
    repairer.civilization.inventory.artifacts.push_back(tool);
    repairer.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Fiber,2,0.6,1});
    prepareExperiment(repair,actor,ExperimentKind::RepairArtifact);
    auto& decision=repair.runtime.at(actor).pendingContext.civilization;
    decision.resourceNode=tool.id;
    decision.material=MaterialKind::Flint;

    Simulation execution{1};
    std::string error;
    assert(execution.restoreSnapshot(repair,&error));
    WebClientBridge bridge;
    assert(bridge.restoreSnapshotBase64(encode(repair)));
    bool completed=false;
    for(int n=0;n<12;++n){
        execution.step();
        bridge.runMinutes(1);
        if(execution.world().characters.front().civilization.inventory.artifacts.front().repairs==0)
            continue;
        const auto observation=execution.observeResidentPresentation(actor);
        assert(observation.active &&observation.kind==PresentationActionKind::Civilization
            &&observation.civilizationIntent==CivilizationIntent::Craft
            &&observation.contextActionToken==0 &&!observation.civilizationExperiment);
        assert(!hasSubtype(bridge.residentRuntimeJson())&&!hasSubtype(bridge.residentsJson()));
        assert(bridge.saveSnapshotBase64()==encode(execution.captureSnapshot()));
        completed=true;
        break;
    }
    assert(completed);

    // The just-settled repair is observable above. Later steps cannot report
    // the previously settled work as current just because its read receipt
    // is still live. Pending/new actions at the same site remain eligible.
    const auto settledMinute=execution.observeResidentPresentation(actor).issuedMinute;
    Simulation reopened{1};
    assert(reopened.restoreSnapshot(execution.captureSnapshot(),&error));
    for(int n=0;n<3;++n){
        execution.step();
        reopened.step();
        const auto live=execution.observeResidentPresentation(actor);
        const auto resumed=reopened.observeResidentPresentation(actor);
        assert(!(live.active &&live.kind==PresentationActionKind::Civilization
            &&live.civilizationIntent==CivilizationIntent::Craft
            &&live.contextActionToken==0 &&live.issuedMinute==settledMinute));
        assert(live.active==resumed.active &&live.kind==resumed.kind
            &&live.contextActionToken==resumed.contextActionToken);
        assert(encode(execution.captureSnapshot())==encode(reopened.captureSnapshot()));
    }

    for(const bool matchingRecord : {true,false}){
        auto reading=baseline;
        const auto author=reading.world.characters.at(1).id;
        const auto id=artifactDesignId(design);
        reading.world.characters.front().civilization.inventory.artifactRecords.push_back(
            {design,author,reading.world.minute});
        const auto pending=prepareExperiment(reading,actor,ExperimentKind::ReadArtifactRecord);
        reading.runtime.at(actor).pendingContext.civilization.resourceNode=matchingRecord?id:(id^1ULL);
        assert(execution.restoreSnapshot(reading,&error));
        assert(bridge.restoreSnapshotBase64(encode(reading)));
        assert(execution.observeResidentPresentation(actor).contextActionToken==pending.token);
        bool settled=false;
        for(int n=0;n<12;++n){
            execution.step();
            bridge.runMinutes(1);
            const auto result=execution.observeResidentPresentation(actor);
            if(result.contextActionToken==pending.token)continue;
            auto& civilization=execution.world().characters.front().civilization;
            const auto* learned=civilization.invention.find(id);
            assert(civilization.inventory.artifacts.empty());
            assert(civilization.inventory.artifactRecords.size()==1);
            assert(static_cast<bool>(learned)==matchingRecord);
            if(matchingRecord){
                assert(learned->demonstrations==1 &&learned->provenance==ArtifactKnowledgeSource::Record);
                const auto& taught=civilization.invention.ledger.back();
                assert(taught.kind==ArtifactEventKind::Taught &&taught.design==id &&taught.other==author
                    &&taught.artifact==0 &&taught.rawUnits==0);
                assert(result.active &&result.kind==PresentationActionKind::Civilization
                    &&result.phase==PresentationActionPhase::Interacting
                    &&result.civilizationIntent==CivilizationIntent::Experiment
                    &&result.civilizationExperiment==ExperimentKind::ReadArtifactRecord
                    &&result.contextActionToken==0 &&!result.hasTargetGrid);
                assert(execution.observeResidentCivilizationActivity(actor).eventType==CivilizationEventType::Crafted);
                assert(hasSubtype(bridge.residentRuntimeJson())&&hasSubtype(bridge.residentsJson()));
            }else{
                assert(result.contextActionToken!=0
                    ||result.civilizationExperiment!=ExperimentKind::ReadArtifactRecord);
            }
            if(matchingRecord){
                // A read receipt has the coarse event type Crafted, but its
                // recently observed action is Experiment, not material crafting.
                execution.step();
                bridge.runMinutes(1);
                const auto read=execution.observeResidentPresentation(actor);
                assert(read.civilizationIntent==CivilizationIntent::Experiment
                    &&read.civilizationExperiment==ExperimentKind::ReadArtifactRecord);
                assert(hasSubtype(bridge.residentRuntimeJson())&&hasSubtype(bridge.residentsJson()));
            }
            const auto after=execution.captureSnapshot();
            const auto encodedAfter=encode(after);
            assert(bridge.saveSnapshotBase64()==encodedAfter);
            assert(execution.restoreSnapshot(after,&error));
            const auto reopened=execution.observeResidentPresentation(actor);
            assert(reopened.contextActionToken!=0
                ||reopened.civilizationExperiment!=ExperimentKind::ReadArtifactRecord);
            assert(encode(execution.captureSnapshot())==encodedAfter);
            settled=true;
            break;
        }
        assert(settled);
    }
    // The first material alone must never spawn a clay workpiece.
    Simulation pottery(2041,0,4);
    restoreNative2041(pottery);
    pottery.runMinutes(3892-pottery.world().minute);
    auto mid=pottery.captureSnapshot();
    const auto hasClay=[](const SimulationStateSnapshot& state){
        WebClientBridge bridge;
        const auto before=encode(state);
        assert(bridge.restoreSnapshotBase64(before));
        const auto json=bridge.residentsJson();
        assert(bridge.saveSnapshotBase64()==before);
        return json.find("\"formingClayBowl\":true")!=std::string::npos;
    };
    assert(hasClay(mid));
    auto& command=mid.runtime.at(2).pendingContext;
    ++command.civilization.resourceNode;
    assert(!hasClay(mid));
    pottery.runMinutes(8);
    assert(!hasClay(pottery.captureSnapshot()));
    std::cout<<"PASS exact pending experiment subtype; no inactive, unrelated or coarse event subtype; same snapshot bytes\n";
}
