#include "lifelens/WebClientBridge.h"
#include "lifelens/SimulationSnapshotCodec.h"

#include <cassert>
#include <cstdint>
#include <string>
#include <vector>

using namespace lifelens;

// Independent streaming bit-group reference for the public Base64 transport.
static std::string referenceBase64(const std::vector<std::uint8_t>& bytes)
{
    static constexpr char alphabet[]=
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    std::string result;
    std::uint32_t window=0;
    unsigned bits=0;
    for(const auto byte:bytes){
        window=(window<<8)|byte;
        bits+=8;
        while(bits>=6){
            bits-=6;
            result+=alphabet[(window>>bits)&63u];
        }
    }
    if(bits) result+=alphabet[(window<<(6-bits))&63u];
    while(result.size()%4!=0) result+='=';
    return result;
}

int main()
{
    WebClientBridge bridge;
    assert(!bridge.hasSimulation());
    assert(bridge.saveSnapshotBase64().empty());
    assert(bridge.worldOverviewJson().find("\"available\":false")
        != std::string::npos);

    assert(bridge.newGame("1234567890123456789", "", CurrentWorldGenerationVersion));
    assert(bridge.hasSimulation());

    const std::string overview = bridge.worldOverviewJson();
    assert(overview.find("\"available\":true") != std::string::npos);
    assert(overview.find("\"worldSeed\":\"1234567890123456789\"")
        != std::string::npos);
    assert(overview.find("\"totalResidents\":4") != std::string::npos);
    assert(overview.find("\"lifeStages\":{") != std::string::npos);
    assert(overview.find("\"datingCouples\":") != std::string::npos);
    assert(overview.find("\"engagedCouples\":") != std::string::npos);
    assert(overview.find("\"marriedCouples\":") != std::string::npos);
    assert(overview.find("\"separatedCouples\":") != std::string::npos);

    const std::string residents = bridge.residentsJson();
    assert(residents.find("\"residents\":[") != std::string::npos);
    assert(residents.find("\"sex\":\"Male\"") != std::string::npos);
    assert(residents.find("\"sex\":\"Female\"") != std::string::npos);
    assert(residents.find("\"needs\":{") != std::string::npos);
    assert(residents.find("\"bladder\":") != std::string::npos);
    assert(residents.find("\"emotion\":{") != std::string::npos);
    assert(residents.find("\"personality\":{") != std::string::npos);
    assert(residents.find("\"genetics\":{") != std::string::npos);
    assert(residents.find("\"heightPotential\":") != std::string::npos);
    assert(residents.find("\"lifeCondition\":{") != std::string::npos);
    assert(residents.find("\"physicalHealth\":") != std::string::npos);
    assert(residents.find("\"development\":{") != std::string::npos);
    assert(residents.find("\"emotionalSecurity\":") != std::string::npos);
    assert(residents.find("\"traits\":{") != std::string::npos);
    assert(residents.find("\"preferences\":{") != std::string::npos);
    assert(residents.find("\"relationships\":[") != std::string::npos);
    assert(residents.find("\"family\":{") != std::string::npos);
    assert(residents.find("\"hasRomanceHistory\":") != std::string::npos);
    assert(residents.find("\"isGestationalParent\":") != std::string::npos);
    assert(residents.find("\"household\":") != std::string::npos);
    assert(residents.find("\"pregnancy\":") != std::string::npos);
    assert(residents.find("\"memories\":[") != std::string::npos);
    assert(residents.find("\"beliefs\":[") != std::string::npos);
    assert(residents.find("\"lifeStage\":") != std::string::npos);
    assert(residents.find("\"activityTargetName\":") != std::string::npos);
    assert(residents.find("\"presentation\":{") != std::string::npos);
    assert(residents.find("\"phase\":") != std::string::npos);
    assert(residents.find("\"civilizationMaterial\":") != std::string::npos);
    assert(residents.find("\"facilityAction\":") != std::string::npos);
    assert(residents.find("\"civilizationItem\":") != std::string::npos);
    assert(residents.find("\"civilizationTechnique\":") != std::string::npos);
    assert(residents.find("\"civilizationQuantity\":") != std::string::npos);
    assert(residents.find("\"civilizationResourceNode\":") != std::string::npos);
    assert(residents.find("\"civilizationStorage\":") != std::string::npos);
    assert(residents.find("\"facilityId\":") != std::string::npos);
    assert(residents.find("\"facilityKind\":") != std::string::npos);
    assert(residents.find("\"knowledgeTeachingTechnique\":") != std::string::npos);
    assert(residents.find("\"issuedMinute\":") != std::string::npos);
    assert(residents.find("\"civilization\":{") != std::string::npos);
    assert(residents.find("\"inventory\":[") != std::string::npos);
    assert(residents.find("\"techniques\":[") != std::string::npos);
    assert(residents.find("\"lifeHistory\":[") != std::string::npos);
    assert(residents.find("\"hasTargetGrid\":") != std::string::npos);
    assert(residents.find("\"hasObjectTarget\":") != std::string::npos);
    assert(residents.find("\"emergencyFallback\":") != std::string::npos);
    assert(residents.find("\"directNaturalWaterSource\":") != std::string::npos);
    assert(residents.find("\"contextActionToken\":") != std::string::npos);
    assert(residents.find("\"hasPosition\":true") != std::string::npos);

    const std::string runtimeResidents = bridge.residentRuntimeJson();
    assert(runtimeResidents.find("\"available\":true") != std::string::npos);
    assert(runtimeResidents.find("\"needs\":{") != std::string::npos);
    assert(runtimeResidents.find("\"emotion\":{") != std::string::npos);
    assert(runtimeResidents.find("\"presentation\":{") != std::string::npos);
    assert(runtimeResidents.find("\"hasPosition\":true") != std::string::npos);
    assert(runtimeResidents.find("\"relationships\":[") == std::string::npos);
    assert(runtimeResidents.find("\"memories\":[") == std::string::npos);
    assert(runtimeResidents.find("\"beliefs\":[") == std::string::npos);
    assert(runtimeResidents.size() < residents.size());

    const std::string environment = bridge.dynamicEnvironmentJson(0, 0);
    assert(environment.find("\"available\":true") != std::string::npos);
    assert(environment.find("\"baselineTemperature01\":") != std::string::npos);
    assert(environment.find("\"baselineMoisture01\":") != std::string::npos);
    assert(environment.find("\"airTemperatureC\":") != std::string::npos);
    assert(environment.find("\"seasonalTemperatureModifierC\":") != std::string::npos);
    assert(environment.find("\"dailyTemperatureModifierC\":") != std::string::npos);
    assert(environment.find("\"precipitationIntensity01\":") != std::string::npos);
    assert(environment.find("\"cloudCover01\":") != std::string::npos);
    assert(environment.find("\"windIntensity01\":") != std::string::npos);
    assert(environment.find("\"visibility01\":") != std::string::npos);
    assert(environment.find("\"summary\":") != std::string::npos);
    assert(environment.find("\"calendar\":{") != std::string::npos);
    assert(environment.find("\"season\":") != std::string::npos);
    assert(environment.find("\"daylight01\":") != std::string::npos);

    const std::string terrain = bridge.terrainWindowJson(0, 0, 1);
    assert(terrain.find("\"available\":true") != std::string::npos);
    assert(terrain.find("\"radiusChunks\":1") != std::string::npos);
    assert(terrain.find("\"elevation01\":") != std::string::npos);
    assert(terrain.find("\"gradientX\":") != std::string::npos);
    assert(terrain.find("\"gradientY\":") != std::string::npos);
    assert(terrain.find("\"salinity\":") != std::string::npos);
    assert(terrain.find("\"waterKind\":") != std::string::npos);
    assert(terrain.find("\"waterAvailability\":") != std::string::npos);
    assert(terrain.find("\"flowPotential\":") != std::string::npos);
    assert(terrain.find("\"drainageAccumulationPotential\":") != std::string::npos);
    assert(terrain.find("\"hasDownstream\":") != std::string::npos);
    assert(terrain.find("\"downstreamChunkX\":") != std::string::npos);
    assert(terrain.find("\"downstreamChunkY\":") != std::string::npos);
    assert(terrain.find("\"worldSeed\":") != std::string::npos);
    assert(terrain.find("\"biome\":") != std::string::npos);
    assert(terrain.find("\"forestCoverage01\":") != std::string::npos);
    assert(terrain.find("\"grassCoverage01\":") != std::string::npos);
    assert(terrain.find("\"shrubCoverage01\":") != std::string::npos);
    assert(terrain.find("\"rockCoverage01\":") != std::string::npos);
    assert(terrain.find("\"wetlandCoverage01\":") != std::string::npos);
    assert(terrain.find("\"humanTraces\":{\"total\":0,\"entries\":[]}") != std::string::npos);

    const std::string humanTraces = bridge.humanTracesWindowJson(0, 0, 1);
    assert(humanTraces.find("\"available\":true") != std::string::npos);
    assert(humanTraces.find("\"humanTraces\":{") != std::string::npos);
    assert(humanTraces.find("\"chunks\":[") == std::string::npos);

    const std::string social = bridge.recentSocialEventsJson(16);
    assert(social.find("\"available\":true") != std::string::npos);
    assert(social.find("\"events\":[") != std::string::npos);

    const std::string civilization = bridge.civilizationWorldJson(16);
    assert(civilization.find("\"available\":true") != std::string::npos);
    assert(civilization.find("\"resources\":[") != std::string::npos);
    assert(civilization.find("\"gridX\":") != std::string::npos);
    assert(civilization.find("\"hasAccessGrid\":") != std::string::npos);
    assert(civilization.find("\"accessGridX\":") != std::string::npos);
    assert(civilization.find("\"accessGridY\":") != std::string::npos);
    assert(civilization.find("\"storages\":[") != std::string::npos);
    assert(civilization.find("\"facilities\":[") != std::string::npos);
    assert(civilization.find("\"recentDiscoveries\":[") != std::string::npos);

    const std::string windowedCivilization =
        bridge.civilizationWorldWindowJson(16,0,0,1);
    assert(windowedCivilization.find("\"available\":true") != std::string::npos);
    assert(windowedCivilization.find("\"resourceNodeCount\":") != std::string::npos);
    assert(windowedCivilization.find("\"totalResourceUnits\":") != std::string::npos);
    assert(windowedCivilization.find("\"resources\":[") != std::string::npos);
    assert(windowedCivilization.find("\"storages\":[") != std::string::npos);
    assert(windowedCivilization.find("\"facilities\":[") != std::string::npos);

    const std::string worldObjects = bridge.worldObjectsJson();
    assert(worldObjects.find("\"available\":true") != std::string::npos);
    assert(worldObjects.find("\"smartObjects\":[") != std::string::npos);
    assert(worldObjects.find("\"sanitationSites\":[") != std::string::npos);

    const std::string before = bridge.worldOverviewJson();
    bridge.runMinutes(5);
    const std::string after = bridge.worldOverviewJson();
    assert(before != after);

    const std::string saved=bridge.saveSnapshotBase64();
    assert(saved.size()>64);
    WebClientBridge recovered;
    assert(recovered.restoreSnapshotBase64(saved));
    assert(recovered.worldOverviewJson()==bridge.worldOverviewJson());
    assert(recovered.saveSnapshotBase64()==saved);
    // A bad save fails without destroying an already active simulation.
    assert(!recovered.restoreSnapshotBase64("not-a-snapshot"));
    assert(!recovered.restoreSnapshotBase64(saved.substr(1)));
    assert(recovered.saveSnapshotBase64()==saved);
    bridge.runMinutes(250);
    recovered.runMinutes(250);
    assert(bridge.saveSnapshotBase64()==recovered.saveSnapshotBase64());

    // Genuine world identity must be replaced on restore, not merely
    // recomputed as a fresh world with the same seed.
    WebClientBridge other;
    assert(other.newGame("78901234","",CurrentWorldGenerationVersion));
    assert(other.restoreSnapshotBase64(saved));
    assert(other.saveSnapshotBase64()==saved);
    assert(other.worldOverviewJson()==after);
    // Vary only the length of a real encoded log; 3 adjacent input lengths
    // cover no padding, one '=', and two '=' without exposing a test-only API.
    Simulation native(77,77,CurrentWorldGenerationVersion);
    native.setupNewGame();
    const auto anchor=native.captureSnapshot();
    bool seen[3]={false,false,false};
    for(std::size_t size=1;size<=3;++size){
        auto withLog=anchor;
        withLog.logs.push_back(std::string(size,'x'));
        std::vector<std::uint8_t> binary;
        assert(encodeSimulationSnapshot(withLog,binary));
        const auto expected=referenceBase64(binary);
        const std::size_t remainder=binary.size()%3;
        const std::size_t padding=remainder==0 ? 0 : 3-remainder;
        seen[padding]=true;
        assert(expected.size()==4*(binary.size()/3+(remainder!=0)));
        assert(expected.substr(expected.size()-padding)==std::string(padding,'='));
        assert(expected[expected.size()-padding-1]!='=');
        assert(other.restoreSnapshotBase64(expected));
        assert(other.saveSnapshotBase64()==expected);
        auto bad=expected;
        bad[bad.size()-padding-1]='!';
        assert(!other.restoreSnapshotBase64(bad));
        assert(other.saveSnapshotBase64()==expected);
        // The public bridge must reject interior padding and high bytes, not
        // just a truncated length. Failed restores retain the current world.
        for(const char invalid : {'=', static_cast<char>(0xff)}){
            auto middle=expected;
            middle[(middle.size()/2)&~std::size_t(3)]=invalid;
            assert(!other.restoreSnapshotBase64(middle));
            assert(other.saveSnapshotBase64()==expected);
        }
        if(padding!=0){
            static const std::string alphabet=
                "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
            auto alias=expected;
            auto& finalDigit=alias[alias.size()-padding-1];
            const auto index=alphabet.find(finalDigit);
            assert(index!=std::string::npos && (index&1)==0);
            finalDigit=alphabet[index|1]; // identical decoded bytes, noncanonical suffix
            assert(!other.restoreSnapshotBase64(alias));
            assert(other.saveSnapshotBase64()==expected);
        }
    }
    assert(seen[0] && seen[1] && seen[2]);

    // Displayed beliefs must use a deterministic total order. Equal
    // confidences must not depend on the standard library's unstable sort
    // permutation, which differs between Native libstdc++ and WASM libc++.
    // Twenty-five tied records exceed both small-range insertion sorts, and
    // the shared-minute records also exercise the subject/proposition ties.
    {
        Simulation ranked(88,88,CurrentWorldGenerationVersion);
        ranked.setupNewGame();
        Character& person=ranked.world().characters.front();
        person.beliefs.beliefs.clear();
        for(int index=0;index<22;++index){
            BeliefRecord& record=person.beliefs.getOrCreate(
                0,std::string("tied-confidence-")+(index<10 ? "0" : "")
                    +std::to_string(index));
            record.applyEvidence(true,1.0,500+index);
        }
        person.beliefs.getOrCreate(0,"rank-shared-b").applyEvidence(true,1.0,900);
        person.beliefs.getOrCreate(1,"rank-shared-c").applyEvidence(true,1.0,900);
        person.beliefs.getOrCreate(0,"rank-shared-a").applyEvidence(true,1.0,900);
        std::vector<std::uint8_t> rankedBytes;
        assert(encodeSimulationSnapshot(ranked.captureSnapshot(),rankedBytes));
        WebClientBridge tied;
        assert(tied.restoreSnapshotBase64(referenceBase64(rankedBytes)));
        const std::string tiedResidents=tied.residentsJson();
        const std::string marker="\"proposition\":\"";
        const std::size_t arrayBegin=tiedResidents.find("\"beliefs\":[");
        assert(arrayBegin!=std::string::npos);
        std::vector<std::string> displayed;
        std::size_t cursor=arrayBegin+std::string("\"beliefs\":[").size();
        while(true){
            const std::size_t arrayEnd=tiedResidents.find(']',cursor);
            assert(arrayEnd!=std::string::npos);
            const std::size_t valueBegin=tiedResidents.find(marker,cursor);
            if(valueBegin==std::string::npos || valueBegin>arrayEnd) break;
            const std::size_t textBegin=valueBegin+marker.size();
            const std::size_t textEnd=tiedResidents.find('"',textBegin);
            assert(textEnd!=std::string::npos && textEnd<arrayEnd);
            displayed.push_back(tiedResidents.substr(textBegin,textEnd-textBegin));
            cursor=textEnd+1;
        }
        const std::vector<std::string> expected={
            "rank-shared-a","rank-shared-b","rank-shared-c",
            "tied-confidence-21","tied-confidence-20","tied-confidence-19",
            "tied-confidence-18","tied-confidence-17"};
        assert(displayed==expected);
    }
    return 0;
}
