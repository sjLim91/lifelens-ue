// External L03 Tier B WASM/Chromium probe. Not part of product source.
// Restores a preloaded real fixture, runs OFF vs ON completion-receipt
// observation in the actual Emscripten build, verifies OFF/ON bytes,
// restore+1 snapshot and non-persistent receipt suffix equality, and records
// elapsed cost. No product state or save policy changes.
#include <cmath>
#include <cstdio>
#include <cstring>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>

#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#ifdef __EMSCRIPTEN__
#include <emscripten/emscripten.h>
#endif

using namespace lifelens;

static double nowMs(){
#ifdef __EMSCRIPTEN__
    return emscripten_get_now();
#else
    return 0.0;
#endif
}

static std::vector<std::uint8_t> readBytes(const std::string& path){
    std::ifstream f(path, std::ios::binary);
    if(!f) return {};
    return std::vector<std::uint8_t>((std::istreambuf_iterator<char>(f)), {});
}

static bool encodeSim(const Simulation& sim, std::vector<std::uint8_t>& out){
    std::string err;
    out.clear();
    return encodeSimulationSnapshot(sim.captureSnapshot(), out, &err);
}

static std::string logsString(const Simulation& sim){
    std::string logs;
    for(const auto& line : sim.logs()){ logs += line; logs.push_back('\n'); }
    return logs;
}

static std::string rngString(const Simulation& sim){
    std::ostringstream rng; rng << sim.world().rng;
    return rng.str();
}

static bool sameNeeds(const Needs& a, const Needs& b){
    return a.hunger == b.hunger && a.thirst == b.thirst && a.sleep == b.sleep
        && a.bladder == b.bladder && a.hygiene == b.hygiene;
}

static bool sameReceiptIgnoringSequence(const CompletionReceipt& a,
    const CompletionReceipt& b){
    return a.minute == b.minute && a.kind == b.kind && a.outcome == b.outcome
        && a.stage == b.stage && a.reason == b.reason
        && a.actor == b.actor && a.recipient == b.recipient
        && a.targetCharacter == b.targetCharacter && a.targetObject == b.targetObject
        && a.targetFacility == b.targetFacility && a.targetKind == b.targetKind
        && a.targetPos.x == b.targetPos.x && a.targetPos.y == b.targetPos.y
        && a.goal == b.goal && a.actionType == b.actionType
        && a.actionRemainingBefore == b.actionRemainingBefore
        && a.actionRemainingAfter == b.actionRemainingAfter
        && a.actionDurationTicks == b.actionDurationTicks
        && a.routeFailure == b.routeFailure
        && a.pendingToken == b.pendingToken && a.issuedMinute == b.issuedMinute
        && a.elapsedMinutes == b.elapsedMinutes
        && a.hasSpatialTarget == b.hasSpatialTarget
        && a.nursing == b.nursing && a.consumedFood == b.consumedFood
        && a.consumedWater == b.consumedWater
        && a.consumedNaturalWater == b.consumedNaturalWater
        && a.additionalRecipientUnitConsumed == b.additionalRecipientUnitConsumed
        && a.recipientReceivedCare == b.recipientReceivedCare && a.paid == b.paid
        && a.nominalCaregiverHungerCost == b.nominalCaregiverHungerCost
        && a.nominalCaregiverThirstCost == b.nominalCaregiverThirstCost
        && a.caregiverHungerDelta == b.caregiverHungerDelta
        && a.caregiverThirstDelta == b.caregiverThirstDelta
        && a.recipientHungerDelta == b.recipientHungerDelta
        && a.recipientThirstDelta == b.recipientThirstDelta
        && sameNeeds(a.actorNeedsBefore, b.actorNeedsBefore)
        && sameNeeds(a.actorNeedsAfter, b.actorNeedsAfter)
        && sameNeeds(a.recipientNeedsBefore, b.recipientNeedsBefore)
        && sameNeeds(a.recipientNeedsAfter, b.recipientNeedsAfter)
        && a.actorFoodUnitsBefore == b.actorFoodUnitsBefore
        && a.actorFoodUnitsAfter == b.actorFoodUnitsAfter
        && a.actorWaterUnitsBefore == b.actorWaterUnitsBefore
        && a.actorWaterUnitsAfter == b.actorWaterUnitsAfter
        && a.sleepRecoveryGross == b.sleepRecoveryGross
        && a.sleepRecoveryApplied == b.sleepRecoveryApplied
        && a.protectedSleep == b.protectedSleep
        && a.exposedEmergencyOnly == b.exposedEmergencyOnly
        && a.physicalQuantitiesUnknown == b.physicalQuantitiesUnknown;
}

struct Result {
    bool decoded = false;
    bool restored = false;
    bool encoded = false;
    bool checkpointEncoded = false;
    bool nextEncoded = false;
    bool restoreEncoded = false;
    std::size_t receiptCount = 0;
    std::size_t bytes = 0;
    double elapsedMs = 0.0;
    int minute = -1;
    int alive = 0;
    int births = 0;
    std::vector<std::uint8_t> checkpointBytes;
    std::vector<std::uint8_t> nextBytes;
    std::vector<std::uint8_t> restoredNextBytes;
    std::string checkpointLogs;
    std::string checkpointRng;
    std::string nextLogs;
    std::string nextRng;
    std::string restoredNextLogs;
    std::string restoredNextRng;
    std::vector<CompletionReceipt> suffixReceipts;
    bool restoreSuffixReceiptsEqual = false;
    bool restoreNextEventsEqual = false;
    std::size_t restoreSuffixCount = 0;
    int restoreNextMinute = -1;
};

static Result runOne(const std::string& fixture, int minutes, int mode){
    Result res;
    auto bytes = readBytes(fixture);
    SimulationStateSnapshot snap;
    std::string err;
    res.decoded = decodeSimulationSnapshot(bytes, snap, &err);
    if(!res.decoded) return res;
    Simulation sim(snap.world.seed, snap.world.populationSeed,
                   snap.world.generationVersion, snap.ruleset);
    res.restored = sim.restoreSnapshot(snap, &err);
    if(!res.restored) return res;
    if(mode == 1) sim.enableCompletionReceiptObservation(true);
    const double t0 = nowMs();
    for(int i = 0; i < minutes; ++i) sim.step();
    const double t1 = nowMs();
    res.elapsedMs = t1 - t0;
    res.minute = sim.world().minute;
    for(const auto& c : sim.world().characters) if(c.alive) ++res.alive;
    res.births = static_cast<int>(sim.births().all().size());
    res.receiptCount = sim.observeCompletionReceipts().size();
    res.checkpointEncoded = encodeSim(sim, res.checkpointBytes);
    res.encoded = res.checkpointEncoded;
    res.bytes = res.checkpointBytes.size();
    res.checkpointLogs = logsString(sim);
    res.checkpointRng = rngString(sim);

    // Continuous +1 minute after checkpoint.
    std::vector<std::string> nextEvents;
    sim.onEvent([&](const std::string& line){ nextEvents.push_back(line); });
    sim.step();
    res.nextEncoded = encodeSim(sim, res.nextBytes);
    res.nextLogs = logsString(sim);
    res.nextRng = rngString(sim);

    // Restore checkpoint into a fresh Simulation, enable observation, +1.
    SimulationStateSnapshot snap2;
    std::string err2;
    if(!decodeSimulationSnapshot(res.checkpointBytes, snap2, &err2)) return res;
    Simulation restored(snap2.world.seed, snap2.world.populationSeed,
                        snap2.world.generationVersion, snap2.ruleset);
    if(!restored.restoreSnapshot(snap2, &err2)) return res;
    if(mode == 1) restored.enableCompletionReceiptObservation(true);
    const int checkpointMinute = restored.world().minute;
    std::vector<std::string> restoredEvents;
    restored.onEvent([&](const std::string& line){ restoredEvents.push_back(line); });
    restored.step();
    res.restoreNextMinute = restored.world().minute;
    res.restoreEncoded = encodeSim(restored, res.restoredNextBytes);
    res.restoredNextLogs = logsString(restored);
    res.restoredNextRng = rngString(restored);
    res.restoreNextEventsEqual = nextEvents == restoredEvents;
    if(mode == 1){
        for(const auto& r : restored.observeCompletionReceipts()){
            if(r.minute == checkpointMinute) res.suffixReceipts.push_back(r);
        }
        res.restoreSuffixCount = restored.observeCompletionReceipts().size();
        // Continuous suffix rows at the same minute (excluding sequence).
        std::vector<CompletionReceipt> continuous;
        for(const auto& r : sim.observeCompletionReceipts()){
            if(r.minute == checkpointMinute) continuous.push_back(r);
        }
        // Note: sim has advanced one more step; observation ledger still holds
        // all rows including those emitted during the +1 step at checkpointMinute.
        res.restoreSuffixReceiptsEqual = continuous.size() == res.suffixReceipts.size();
        if(res.restoreSuffixReceiptsEqual){
            for(std::size_t i = 0; i < continuous.size(); ++i){
                if(!sameReceiptIgnoringSequence(continuous[i], res.suffixReceipts[i])){
                    res.restoreSuffixReceiptsEqual = false;
                    break;
                }
            }
        }
    }
    return res;
}

static void runFixture(const char* label, const char* path, int minutes){
    const Result off = runOne(path, minutes, 0);
    const Result on = runOne(path, minutes, 1);
    const bool offOnBytes = off.checkpointBytes == on.checkpointBytes;
    const bool offOnLogs = off.checkpointLogs == on.checkpointLogs;
    const bool offOnRng = off.checkpointRng == on.checkpointRng;
    const bool offOnNext = off.nextBytes == on.nextBytes;
    const bool restoredNextMatchesOnContinuous = on.nextBytes == on.restoredNextBytes;
    const bool restoredLogsMatch = on.restoreNextEventsEqual;
    const bool restoredRngMatch = on.nextRng == on.restoredNextRng;
    const bool restoredSameAsOffNext = on.restoredNextBytes == off.nextBytes;
    std::printf(
        "PROBE_RESULT {\"fixture\":\"%s\",\"minutes\":%d,"
        "\"off_decoded\":%s,\"off_restored\":%s,\"on_decoded\":%s,\"on_restored\":%s,"
        "\"off_encoded\":%s,\"on_encoded\":%s,"
        "\"off_on_snapshot_bytes_equal\":%s,\"off_on_logs_equal\":%s,\"off_on_rng_equal\":%s,"
        "\"off_on_next1_bytes_equal\":%s,"
        "\"restore_plus1_matches_continuous_on\":%s,\"restore_plus1_logs_equal\":%s,"
        "\"restore_plus1_rng_equal\":%s,\"restore_plus1_matches_off_next1\":%s,"
        "\"on_restore_suffix_receipts_equal_ignoring_sequence\":%s,"
        "\"on_restore_suffix_receipt_count\":%zu,"
        "\"on_minute\":%d,\"on_alive\":%d,\"on_births\":%d,"
        "\"off_receipt_count\":%zu,\"on_receipt_count\":%zu,"
        "\"off_bytes\":%zu,\"on_bytes\":%zu,"
        "\"off_elapsed_ms\":%.3f,\"on_elapsed_ms\":%.3f}\n",
        label, minutes,
        off.decoded ? "true" : "false", off.restored ? "true" : "false",
        on.decoded ? "true" : "false", on.restored ? "true" : "false",
        off.encoded ? "true" : "false", on.encoded ? "true" : "false",
        offOnBytes ? "true" : "false", offOnLogs ? "true" : "false",
        offOnRng ? "true" : "false", offOnNext ? "true" : "false",
        restoredNextMatchesOnContinuous ? "true" : "false",
        restoredLogsMatch ? "true" : "false", restoredRngMatch ? "true" : "false",
        restoredSameAsOffNext ? "true" : "false",
        on.restoreSuffixReceiptsEqual ? "true" : "false",
        on.suffixReceipts.size(),
        on.minute, on.alive, on.births,
        off.receiptCount, on.receiptCount, off.bytes, on.bytes,
        off.elapsedMs, on.elapsedMs);
}

int main(int argc, char** argv){
    int minutes = 1440;
    if(argc >= 2) minutes = std::atoi(argv[1]);
    const char* fixture = argc >= 3 ? argv[2] : "/fixtures/start_EAT.bin";
    const char* label = argc >= 4 ? argv[3] : "EAT";
    runFixture(label, fixture, minutes);
    return 0;
}
