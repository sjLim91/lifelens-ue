#include "lifelens/NaturalEcologyValidation.h"
#include "lifelens/NaturalEcologyLifecycle.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"
#include <algorithm>
#include <cassert>
#include <cmath>
#include <cstdlib>
#include <iostream>
#include <numeric>
using namespace lifelens;
int main()
{
    // Real generated patch seen in the seed-77 day-72 public WASM run.
    // Match the stock pressure on a bounded native midnight fixture.
    {
        constexpr ChunkCoord region{26,27};
        constexpr ResourceNodeId plantId=8830580813408763938ULL;
        constexpr int midnight=72*SimulationMinutesPerDay;
        Simulation continuous{77,0,4};
        auto& world=continuous.world();
        world.minute=midnight-1;
        world.materializeNaturalChunk(region);
        const auto findPlant=[](World& target){
            const auto it=std::find_if(target.resourceNodes.begin(),target.resourceNodes.end(),
                [](const ResourceNode& n){return n.id==plantId;});
            assert(it!=target.resourceNodes.end());
            return &*it;
        };
        auto* plant=findPlant(world);
        assert(plant->material==MaterialKind::PlantFood && plant->maxQuantity==91);
        assert(plant->pos.x==846 && plant->pos.y==870);
        plant->quantity=84;
        const auto count=world.resourceNodes.size();

        const auto encode=[](const Simulation& sim){
            std::vector<std::uint8_t> out;std::string error;
            if(!encodeSimulationSnapshot(sim.captureSnapshot(),out,&error)){
                std::cerr << "plant ecology save: " << error << '\n';
                std::abort();
            }
            return out;
        };
        const auto before=encode(continuous);
        SimulationStateSnapshot decoded;std::string error;
        assert(decodeSimulationSnapshot(before,decoded,&error));
        Simulation resumed{77,0,4};
        assert(resumed.restoreSnapshot(decoded,&error));
        assert(encode(resumed)==before);
        continuous.step();resumed.step();
        assert(world.minute==midnight && world.resourceNodes.size()==count);
        plant=findPlant(world);
        assert(plant->regenerationPerDay==7 && plant->quantity==91);
        const auto weather=deriveDynamicEnvironment(world.genesisIdentity(),region,midnight);
        const double phase=deriveSimulationCalendar(midnight).annualPhase;
        const double expected=climateClamp01((weather.airTemperatureC-3.0)/12.0)
            *climateClamp01(1.0-std::abs(phase-0.30)*9.0);
        assert(expected>.07 &&std::abs(expected-expected*84.0/91.0)>.005);
        assert(std::abs(plant->flower01-expected)<1e-12 && plant->fruit01==0);
        assert(encode(continuous)==encode(resumed));

        // Controlled wildlife graze on a copy; source plant and weather are
        // real, but positioning a deer on the patch is not a natural outcome.
        {
            WildlifePopulation grazers;
            grazers.worldSeed=77;
            grazers.generationVersion=4;
            grazers.habitat.coord=region;
            auto land=wildlifeLandAdmission(grazers);
            WildlifeAnimal deer;
            deer.species=WildlifeSpecies::Deer;
            auto copy=*plant;
            const auto origin=chunkOriginGrid(region);
            GridPos dry{};
            bool foundDry=false;
            for(int y=0;y<WildlifeCellsPerChunk&&!foundDry;++y)
                for(int x=0;x<WildlifeCellsPerChunk&&!foundDry;++x){
                    const GridPos cell{origin.x+x,origin.y+y};
                    if(land.allows(cell)){dry=cell;foundDry=true;}
                }
            assert(foundDry);
            deer.position=copy.pos=dry;
            std::vector<ResourceNode> browsed{copy};
            assert(wildlifeConsumePlants(grazers,deer,browsed,midnight,land)==3);
            assert(browsed[0].quantity==88 && plant->quantity==91);
            assert(std::abs(browsed[0].flower01-expected*(88.0/91.0))<1e-12);
        }

        // Harvest at this same simulation minute, preserving the effective
        // climate factor. No clock advance or regeneration is permitted.
        const auto observeHarvest=[&](Simulation& sim){
            auto* patch=findPlant(sim.world());
            Inventory gathered;
            assert(patch->harvest(11,gathered)==11 && patch->quantity==80);
            assert(std::abs(patch->flower01-expected*(80.0/91.0))<1e-12);
            assert(patch->harvest(20,gathered)==20 && patch->quantity==60);
            assert(std::abs(patch->flower01-expected*(60.0/91.0))<1e-12);
            assert(patch->harvest(1000,gathered)==60 && patch->quantity==0);
            assert(patch->harvest(1,gathered)==0);
            assert(patch->flower01==0.0 && patch->fruit01==0.0);
            assert(gathered.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==91);
            assert(sim.world().minute==midnight && patch->regenerationPerDay==7);
        };
        observeHarvest(continuous);
        observeHarvest(resumed);
        const auto depleted=encode(continuous);
        assert(depleted==encode(resumed));
        assert(decodeSimulationSnapshot(depleted,decoded,&error));
        assert(findPlant(decoded.world)->flower01==0.0);
        assert(findPlant(decoded.world)->quantity==0);
    }
    World rewound{77}; rewound.materializeNaturalChunk({0,0}); rewound.minute=5;
    advanceNaturalEcology(rewound); assert(validNaturalEcology(rewound));
    World w{77}; w.minute=10000;
    auto& node=w.resourceNodes[2]; node.ecologyMinute=w.minute; node.ensureTrees();
    assert(node.trees[0].bornMinute!=node.trees[1].bornMinute);
    auto delayed=node; delayed.trees.clear(); delayed.ecologyMinute+=5000; delayed.ensureTrees();
    assert(delayed.trees[0].bornMinute==node.trees[0].bornMinute);
    auto rng=w.rng; Inventory inventory;
    const auto id=node.id;
    const int before=node.quantity;
    assert(node.harvest(25,inventory)==25);
    assert(node.quantity==before-25 && node.id==id);
    assert(node.trees[0].remainingWood==0 && node.trees[0].felledMinute==w.minute);
    assert(node.harvest(0,inventory)==0);
    assert(w.rng==rng);
    node.regenerateDay();
    assert(node.trees[0].generation==1 && node.trees[0].bornMinute==w.minute);
    int remaining=0; for(const auto& t:node.trees) remaining+=t.remainingWood;
    assert(remaining==node.quantity);
    SnowpackState snow{{0,0},0.0,0}; DynamicEnvironmentObservation weather;
    weather.simulationMinute=60; weather.airTemperatureC=-5;
    weather.precipitationType=PrecipitationType::Snow; weather.precipitationIntensity01=1;
    advanceSnowpack(snow,weather); const double depth=snow.depthMeters; assert(depth>0);
    advanceSnowpack(snow,weather); assert(snow.depthMeters==depth);
    weather.simulationMinute=120; weather.precipitationType=PrecipitationType::None;
    advanceSnowpack(snow,weather); assert(snow.depthMeters==depth);
    weather.simulationMinute=180; weather.airTemperatureC=10;
    advanceSnowpack(snow,weather); assert(snow.depthMeters<depth);
    Simulation a{77}; a.runMinutes(10);
    auto snapshot=a.captureSnapshot(); snapshot.world.materializeNaturalChunk({0,0});
    snapshot.world.snowpacks.push_back({{0,0},0.17,snapshot.world.minute});
    auto& wood=snapshot.world.resourceNodes[2]; wood.ecologyMinute=snapshot.world.minute; wood.ensureTrees();
    wood.harvest(24,inventory);
    std::vector<std::uint8_t> bytes; std::string error;
    assert(encodeSimulationSnapshot(snapshot,bytes,&error));
    SimulationStateSnapshot decoded; assert(decodeSimulationSnapshot(bytes,decoded,&error));
    assert(decoded.world.snowpacks[0].depthMeters==0.17);
    assert(decoded.world.resourceNodes[2].trees[0].felledMinute==wood.trees[0].felledMinute);
    Simulation b{77},c{77}; assert(b.restoreSnapshot(decoded,&error)); assert(c.restoreSnapshot(decoded,&error));
    b.runMinutes(60); c.runMinutes(60);
    std::vector<std::uint8_t> x,y;
    assert(encodeSimulationSnapshot(b.captureSnapshot(),x,&error));
    assert(encodeSimulationSnapshot(c.captureSnapshot(),y,&error)); assert(x==y);
    const char marker[]={'L','L','E','C','O','L','0','1'};
    const auto found=std::search(bytes.begin(),bytes.end(),marker,marker+8);
    std::vector<std::uint8_t> legacy(bytes.begin(),found);
    assert(decodeSimulationSnapshot(legacy,decoded,&error));
    assert(decoded.world.snowpacks.empty());
    assert(c.restoreSnapshot(decoded,&error)); c.runMinutes(2);
    bytes.pop_back(); assert(!decodeSimulationSnapshot(bytes,decoded,&error));
    Simulation v4{77,0,4}; v4.setupNewGame();
    assert(v4.world().characters.size()==4 && v4.world().facilities.empty());
    const auto residentId=v4.world().characters.front().id;
    v4.runMinutes(40);
    assert(encodeSimulationSnapshot(v4.captureSnapshot(),bytes,&error));
    assert(decodeSimulationSnapshot(bytes,decoded,&error));
    Simulation v4Copy{77,0,4}; assert(v4Copy.restoreSnapshot(decoded,&error));
    assert(v4Copy.world().characters.front().id==residentId);
    v4.runMinutes(10); v4Copy.runMinutes(10);
    assert(encodeSimulationSnapshot(v4.captureSnapshot(),x,&error));
    assert(encodeSimulationSnapshot(v4Copy.captureSnapshot(),y,&error)); assert(x==y);
}
