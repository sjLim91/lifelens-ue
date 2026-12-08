#include "lifelens/EnvironmentalConsequences.h"
#include "lifelens/NaturalEcologyLifecycle.h"
#include "lifelens/Planner.h"
#include "lifelens/PrimitiveFireProgression.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

#include <algorithm>
#include <array>
#include <cassert>
#include <cmath>
#include <cstdlib>
#include <iostream>
#include <utility>

using namespace lifelens;

namespace
{
bool near(double a,double b,double epsilon=1e-12)
{
    return std::abs(a-b)<=epsilon;
}
}

// Also exercised as a stand-alone target in pinned before/after proof.
// Source, climate and materialized resource facts come from real Core seeds.
static void checkTypedFreshwaterRecharge()
{
    constexpr std::array<std::pair<WorldSeed,ChunkCoord>,3> locations{{
        {42,{-18,-33}},{874213955,{-23,-5}},{2,{16,35}}
    }};
    for(const auto& location:locations){
        const auto seed=location.first;
        const auto coord=location.second;
        World base{seed,0,4};
        base.resourceNodes.clear();
        base.materializeNaturalChunk(coord);
        const auto source=std::find_if(base.resourceNodes.begin(),base.resourceNodes.end(),
            [](const ResourceNode& node){return node.material==MaterialKind::Water&&node.renewable;});
        if(source==base.resourceNodes.end())continue;
        const auto id=source->id;
        const int nominal=generatedBaselineRegenerationPerDay(base,id),capacity=source->maxQuantity;
        assert(nominal>0 &&capacity>1);
        assert(isFreshSurfaceWater(deriveHydrologyFacts(base.genesisIdentity(),coord)));
        assert(chunkCoordForGrid(source->pos)==coord);
        const auto charge=[&](const DynamicEnvironmentObservation& w,bool typed){
            const bool credit=!typed||w.precipitationType!=PrecipitationType::Snow;
            EnvironmentalConsequenceProfile onlyWater;
            onlyWater.waterReplenishmentMultiplier=std::clamp(
                0.55+1.15*(credit?w.precipitationIntensity01:0.0)+0.45*w.surfaceWetness01,0.35,2.0);
            return environmentalRegenerationUnits(MaterialKind::Water,nominal,onlyWater);
        };
        std::array<DynamicEnvironmentObservation,3> sample{};
        for(int day=1;day<=SimulationDaysPerYear;++day){
            const auto w=deriveDynamicEnvironment(base.genesisIdentity(),coord,day*SimulationMinutesPerDay);
            if(w.precipitationType==PrecipitationType::None &&w.precipitationIntensity01==0.0)
                sample[0]=w;
            if(w.precipitationType==PrecipitationType::Snow &&w.airTemperatureC<=0.0
               &&w.precipitationIntensity01>=.20 &&charge(w,false)>charge(w,true))
                sample[1]=w;
            if(w.precipitationType==PrecipitationType::Rain &&w.precipitationIntensity01>=.20)
                sample[2]=w;
            if(sample[0].simulationMinute>0&&sample[1].simulationMinute>0&&sample[2].simulationMinute>0)break;
        }
        if(sample[0].simulationMinute==0||sample[1].simulationMinute==0||sample[2].simulationMinute==0)continue;
        DynamicEnvironmentObservation trace{};
        for(int day=1;day<=SimulationDaysPerYear;++day){
            const auto w=deriveDynamicEnvironment(base.genesisIdentity(),coord,day*SimulationMinutesPerDay);
            if(w.precipitationType!=PrecipitationType::None||w.precipitationIntensity01<=0.0)continue;
            auto withoutDirect=w;
            withoutDirect.precipitationIntensity01=0.0; // isolate the integer input
            if(charge(w,true)>charge(withoutDirect,true)){trace=w;break;}
        }
        assert(trace.simulationMinute>0 &&trace.precipitationIntensity01<.05);
        const auto find=[&](World& w)->ResourceNode& {
            const auto it=std::find_if(w.resourceNodes.begin(),w.resourceNodes.end(),
                [&](const ResourceNode& node){return node.id==id;});
            assert(it!=w.resourceNodes.end());
            return *it;
        };
        const auto encode=[](const Simulation& sim){
            std::vector<std::uint8_t> bytes;std::string error;
            if(!encodeSimulationSnapshot(sim.captureSnapshot(),bytes,&error)){
                std::cerr << "water snapshot: " << error << std::endl;
                std::abort();
            }
            return bytes;
        };
        const std::array cases{sample[0],sample[1],sample[2],trace};
        for(std::size_t i=0;i<cases.size();++i)for(bool capped:{false,true}){
            const auto& w=cases[i];
            Simulation live{seed,0,4};
            live.world()=base;
            auto& world=live.world();
            const int before=capped?capacity-1:0;
            find(world).quantity=before;
            world.minute=static_cast<int>(w.simulationMinute)-1;
            Simulation resumed{seed,0,4};
            if(i==1&&!capped){
                const auto bytes=encode(live);
                SimulationStateSnapshot snapshot;std::string error;
                assert(decodeSimulationSnapshot(bytes,snapshot,&error));
                assert(resumed.restoreSnapshot(snapshot,&error));
                assert(encode(resumed)==bytes);
                resumed.step();
            }
            live.step();
            const auto& node=find(world);
            const int added=node.quantity-before;
            const int expected=std::min(capacity-before,charge(w,true));
            std::cout << "typed freshwater seed=" << seed << " chunk=" << coord.x << ',' << coord.y
                << " type=" << i << " cap=" << capped << " nominal=" << nominal
                << " minute=" << w.simulationMinute << " temperature=" << w.airTemperatureC
                << " intensity=" << w.precipitationIntensity01 << " new=" << added
                << " desired=" << expected << std::endl;
            if(added!=expected){
                std::cerr << "frozen precipitation wrongly received direct liquid credit" << std::endl;
                std::abort();
            }
            assert(world.minute==w.simulationMinute &&node.maxQuantity==capacity &&node.quantity<=capacity);
            assert(node.regenerationPerDay==charge(w,true));
            if(i==1&&!capped){
                assert(snowDepthAt(world,coord)>0.0);
                assert(encode(live)==encode(resumed));
            }
            if(i!=1)assert(charge(w,true)==charge(w,false));
        }
        return;
    }
    std::cerr << "missing generated source with snow, rain and no-precipitation controls" << std::endl;
    std::abort();
}

int main()
{
    checkTypedFreshwaterRecharge();
    DynamicEnvironmentObservation mild;
    mild.airTemperatureC = 19.0;
    mild.precipitationIntensity01 = 0.0;
    mild.surfaceWetness01 = 0.10;
    mild.windIntensity01 = 0.10;
    mild.humidity01 = 0.45;
    mild.visibility01 = 1.0;
    const EnvironmentalConsequenceProfile mildProfile = deriveEnvironmentalConsequences(mild);
    assert(mildProfile.heatStress01 == 0.0);
    assert(mildProfile.coldStress01 == 0.0);
    assert(mildProfile.fireReliability01 > 0.80);

    DynamicEnvironmentObservation hot = mild;
    hot.airTemperatureC = 42.0;
    const EnvironmentalConsequenceProfile hotProfile = deriveEnvironmentalConsequences(hot);
    assert(hotProfile.heatStress01 > 0.80);
    assert(hotProfile.perMinuteNeedsDelta.thirst > mildProfile.perMinuteNeedsDelta.thirst);

    DynamicEnvironmentObservation coldWet = mild;
    coldWet.airTemperatureC = -10.0;
    coldWet.precipitationType = PrecipitationType::Snow;
    coldWet.precipitationIntensity01 = 0.90;
    coldWet.surfaceWetness01 = 0.95;
    coldWet.windIntensity01 = 0.80;
    coldWet.humidity01 = 0.95;
    coldWet.visibility01 = 0.25;
    const EnvironmentalConsequenceProfile coldWetProfile = deriveEnvironmentalConsequences(coldWet);
    assert(coldWetProfile.coldStress01 > 0.95);
    assert(coldWetProfile.travelFriction01 > mildProfile.travelFriction01);
    assert(coldWetProfile.outdoorWorkFriction01 > mildProfile.outdoorWorkFriction01);
    assert(coldWetProfile.fireReliability01 < mildProfile.fireReliability01);
    assert(coldWetProfile.perMinuteNeedsDelta.hunger > 0.0);
    assert(coldWetProfile.perMinuteNeedsDelta.sleep > 0.0);

    DynamicEnvironmentObservation rainy = mild;
    rainy.precipitationType = PrecipitationType::Rain;
    rainy.precipitationIntensity01 = 0.85;
    rainy.surfaceWetness01 = 0.90;
    rainy.humidity01 = 0.95;
    const EnvironmentalConsequenceProfile rainyProfile = deriveEnvironmentalConsequences(rainy);
    assert(rainyProfile.waterReplenishmentMultiplier > mildProfile.waterReplenishmentMultiplier);

    const int baselineWater = 20;
    const int rainyWater = environmentalRegenerationUnits(MaterialKind::Water, baselineWater, rainyProfile);
    const int dryWater = environmentalRegenerationUnits(MaterialKind::Water, baselineWater, mildProfile);
    assert(rainyWater > dryWater);

    const int plantFood = environmentalRegenerationUnits(MaterialKind::PlantFood, 10, mildProfile);
    assert(plantFood >= 0);

    Needs needs{};
    applyEnvironmentalNeedPressure(needs, hotProfile);
    assert(needs.thirst > 0.0);

    World world(20260917);
    world.resourceNodes.clear();
    world.storageSites.clear();
    world.clearGeneratedNaturalWorld();
    const InitialStartRegionSelection selected = world.establishInitialStartRegion();
    world.materializeNaturalChunk(selected.region.coord);
    world.minute = SimulationMinutesPerDay;

    prepareEnvironmentalResourceRegeneration(world);
    bool sawRenewable = false;
    for(const auto& node : world.resourceNodes){
        if(!node.renewable) continue;
        const int baseline = generatedBaselineRegenerationPerDay(world,node.id);
        assert(baseline >= 0);
        const EnvironmentalConsequenceProfile profile = environmentalConsequencesAt(world,node.pos);
        assert(node.regenerationPerDay == environmentalRegenerationUnits(node.material,baseline,profile));
        sawRenewable = true;
    }
    assert(sawRenewable);

    Character resident;
    resident.id = 77;
    resident.alive = true;
    resident.needs = {};
    world.characters = {resident};
    const EnvironmentalConsequenceProfile startProfile = deriveEnvironmentalConsequences(
        deriveDynamicEnvironment(world.genesisIdentity(),selected.region.coord,world.minute));
    applyResidentEnvironmentalNeedPressure(
        world,
        world.characters.front(),
        world.initialStartRegionCenterGrid());
    assert(near(world.characters.front().needs.hunger,startProfile.perMinuteNeedsDelta.hunger));
    assert(near(world.characters.front().needs.thirst,startProfile.perMinuteNeedsDelta.thirst));
    assert(near(world.characters.front().needs.sleep,startProfile.perMinuteNeedsDelta.sleep));
    assert(near(world.characters.front().needs.hygiene,startProfile.perMinuteNeedsDelta.hygiene));

    const GridPos from = world.initialStartRegionCenterGrid();
    const GridPos to{from.x+12,from.y};
    const int baseTravel = manhattan(from,to);
    const int adjustedTravel = environmentAdjustedTravelTicks(world,from,to);
    assert(adjustedTravel >= baseTravel);
    assert(adjustedTravel == environmentAdjustedTravelTicks(world,from,to));

    // Integration: residents in different authoritative chunks receive local
    // environmental Need pressure during Simulation::step().
    Simulation localPressure(20260918);
    localPressure.setupNewGame();
    SimulationStateSnapshot snapshot = localPressure.captureSnapshot();
    assert(snapshot.world.characters.size() >= 2);
    snapshot.world.minute = 123;

    Character& firstResident = snapshot.world.characters[0];
    Character& secondResident = snapshot.world.characters[1];
    firstResident.needs = {};
    secondResident.needs = {};
    firstResident.metabolism = 1.0;
    secondResident.metabolism = 1.0;
    firstResident.sleepTendency = 1.0;
    secondResident.sleepTendency = 1.0;
    snapshot.runtime[firstResident.id].plan.clear();
    snapshot.runtime[secondResident.id].plan.clear();

    const WorldGenesisIdentity identity = snapshot.world.genesisIdentity();
    ChunkCoord firstCoord = snapshot.world.initialStartRegionCoord;
    ChunkCoord secondCoord = firstCoord;
    EnvironmentalConsequenceProfile firstProfile{};
    EnvironmentalConsequenceProfile secondProfile{};
    bool foundDifferentClimate = false;

    for(int radius=4; radius<=48 && !foundDifferentClimate; radius+=4){
        const std::array<ChunkCoord,8> candidates = {{
            {firstCoord.x+radius,firstCoord.y},
            {firstCoord.x-radius,firstCoord.y},
            {firstCoord.x,firstCoord.y+radius},
            {firstCoord.x,firstCoord.y-radius},
            {firstCoord.x+radius,firstCoord.y+radius},
            {firstCoord.x-radius,firstCoord.y+radius},
            {firstCoord.x+radius,firstCoord.y-radius},
            {firstCoord.x-radius,firstCoord.y-radius}
        }};
        firstProfile = deriveEnvironmentalConsequences(
            deriveDynamicEnvironment(identity,firstCoord,snapshot.world.minute+1));
        for(const ChunkCoord candidate : candidates){
            const EnvironmentalConsequenceProfile candidateProfile =
                deriveEnvironmentalConsequences(
                    deriveDynamicEnvironment(identity,candidate,snapshot.world.minute+1));
            const double delta =
                std::abs(firstProfile.perMinuteNeedsDelta.hunger-candidateProfile.perMinuteNeedsDelta.hunger)
                + std::abs(firstProfile.perMinuteNeedsDelta.thirst-candidateProfile.perMinuteNeedsDelta.thirst)
                + std::abs(firstProfile.perMinuteNeedsDelta.sleep-candidateProfile.perMinuteNeedsDelta.sleep)
                + std::abs(firstProfile.perMinuteNeedsDelta.hygiene-candidateProfile.perMinuteNeedsDelta.hygiene);
            if(delta > 1e-8){
                secondCoord = candidate;
                secondProfile = candidateProfile;
                foundDifferentClimate = true;
                break;
            }
        }
    }
    assert(foundDifferentClimate);

    snapshot.runtime[firstResident.id].pos = chunkOriginGrid(firstCoord);
    snapshot.runtime[secondResident.id].pos = chunkOriginGrid(secondCoord);

    std::string restoreError;
    assert(localPressure.restoreSnapshot(snapshot,&restoreError));
    assert(restoreError.empty());
    localPressure.step();

    const Character& firstAfter = localPressure.world().characters[0];
    const Character& secondAfter = localPressure.world().characters[1];
    const double postDelta =
        std::abs(firstAfter.needs.hunger-secondAfter.needs.hunger)
        + std::abs(firstAfter.needs.thirst-secondAfter.needs.thirst)
        + std::abs(firstAfter.needs.sleep-secondAfter.needs.sleep)
        + std::abs(firstAfter.needs.hygiene-secondAfter.needs.hygiene);
    assert(postDelta > 1e-8);

    // AUDIT-0C: the resident-local climate path must survive snapshot restore
    // and continue deterministically from the same authoritative positions.
    const SimulationStateSnapshot localSaved = localPressure.captureSnapshot();
    Simulation localRestored(7);
    restoreError.clear();
    assert(localRestored.restoreSnapshot(localSaved,&restoreError));
    assert(restoreError.empty());

    localPressure.runMinutes(120);
    localRestored.runMinutes(120);

    const SimulationStateSnapshot continuedA = localPressure.captureSnapshot();
    const SimulationStateSnapshot continuedB = localRestored.captureSnapshot();
    assert(continuedA.world.minute == continuedB.world.minute);
    assert(continuedA.world.characters.size() == continuedB.world.characters.size());
    assert(continuedA.runtime.size() == continuedB.runtime.size());

    for(std::size_t i=0; i<2; ++i){
        const Character& a = continuedA.world.characters[i];
        const Character& b = continuedB.world.characters[i];
        assert(a.id == b.id);
        assert(a.needs.hunger == b.needs.hunger);
        assert(a.needs.thirst == b.needs.thirst);
        assert(a.needs.sleep == b.needs.sleep);
        assert(a.needs.bladder == b.needs.bladder);
        assert(a.needs.hygiene == b.needs.hygiene);

        const auto aRuntime = continuedA.runtime.find(a.id);
        const auto bRuntime = continuedB.runtime.find(b.id);
        assert(aRuntime != continuedA.runtime.end());
        assert(bRuntime != continuedB.runtime.end());
        assert(aRuntime->second.pos.x == bRuntime->second.pos.x);
        assert(aRuntime->second.pos.y == bRuntime->second.pos.y);
    }

    return 0;
}
