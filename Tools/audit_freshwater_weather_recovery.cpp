#include "lifelens/Simulation.h"
#include "lifelens/CoreNavigation.h"
#include "lifelens/CivilizationSpatial.h"
#include "lifelens/PrimitiveFireProgression.h"
#include <array>
#include <cmath>
#include <iostream>
#include <stdexcept>
using namespace lifelens;
#define CHECK(e) do { if(!(e)) throw std::runtime_error(#e); } while(false)
struct Weather { int minute=0; DynamicEnvironmentObservation raw{}; EnvironmentalConsequenceProfile effect{}; };
static std::array<Weather,2> mornings(const World& world,ChunkCoord c){
    std::vector<Weather> dry,wet;
    for(int day=1;day<=SimulationDaysPerYear;++day){
        const int minute=day*SimulationMinutesPerDay;
        const auto raw=deriveDynamicEnvironment(world.genesisIdentity(),c,minute);
        const Weather sample{minute,raw,deriveEnvironmentalConsequences(raw)};
        if(raw.precipitationType==PrecipitationType::None) dry.push_back(sample);
        if(raw.precipitationType==PrecipitationType::Rain && raw.precipitationIntensity01>=.20) wet.push_back(sample);
    }
    std::array<Weather,2> pair{}; double score=0;
    for(const auto& d:dry) for(const auto& w:wet){
        if(std::abs(d.raw.airTemperatureC-w.raw.airTemperatureC)>6.0 ||
           w.effect.travelFriction01 <= d.effect.travelFriction01+.03) continue;
        const double diff=w.effect.waterReplenishmentMultiplier-d.effect.waterReplenishmentMultiplier;
        if(diff>score){score=diff;pair={d,w};}
    }
    if(score<.10) return {};
    return pair;
}
static ResourceNode& source(World& world,ResourceNodeId id){
    for(auto& node:world.resourceNodes) if(node.id==id) return node;
    throw std::runtime_error("water ID missing");
}
static int recovery(const World& base,ResourceNodeId id, const Weather& sample, bool nearlyFull){
    Simulation sim{base.seed,0,4}; sim.world()=base;
    auto& w=sim.world(); auto& n=source(w,id);
    CHECK(n.material==MaterialKind::Water && n.renewable && n.maxQuantity>4);
    CHECK(w.characters.empty());
    const int cap=n.maxQuantity, nominal=generatedBaselineRegenerationPerDay(w,id);
    CHECK(nominal>0);
    if(nearlyFull) n.quantity=cap-1;
    else{
        n.quantity=2; // matched depleted fixture, not autonomous behavior
        IndividualCivilizationState collector; collector.character=71; collector.gatheringSkill=.5;
        collector.inventory.add({ItemKind::SimpleContainer,MaterialKind::Unknown,3,.5,1.0});
        CHECK(gatherResource(collector,n,9).quantity==2);
        CHECK(n.quantity==0 && portableWaterCount(collector.inventory)==2);
        CHECK(gatherResource(collector,n,1).quantity==0);
    }
    const int before=n.quantity;
    const int predicted=environmentalRegenerationUnits(MaterialKind::Water,nominal,sample.effect);
    w.minute=sample.minute-1;
    sim.step(); // actual prepare-by-natural-baseline and midnight stock commit
    CHECK(w.minute==sample.minute);
    CHECK(w.characters.empty());
    const auto& after=source(w,id);
    CHECK(after.regenerationPerDay==predicted);
    CHECK(after.quantity-before==std::min(cap-before,predicted));
    CHECK(0<=after.quantity && after.quantity<=cap);
    return after.quantity-before;
}
static int routeCadenceMinutes(World world,GridPos from,
                               const std::vector<GridPos>& route,int minute){
    world.minute=minute;
    for(const auto& p:route){
        CHECK(coreGroundTraversable(world,p));
        // Same Core clock and weather interval, zero health penalty; fixed
        // prebuilt route. Not a measured autonomous resident journey.
        while(world.minute%coreGroundStepIntervalMinutes(world,from)!=0) ++world.minute;
        from=p; ++world.minute;
    }
    return world.minute-minute;
}
int main(){
    const std::array<WorldSeed,4> seeds={77ULL,874213955ULL,16616437913577436908ULL,20260917ULL};
    const std::array<GridPos,4> directions={GridPos{1,0},GridPos{-1,0},GridPos{0,1},GridPos{0,-1}};
    int tested=0;
    std::cout<<"seed,chunk_x,chunk_y,water_id,hydrology_id,drainage_id,surface_availability,capacity,"
        "steps,geometric_cost,dry_minute,wet_minute,dry_precip,wet_precip,dry_temperature,wet_temperature,"
        "dry_friction,wet_friction,dry_cadence_minutes,wet_cadence_minutes,dry_added,wet_added,cap_dry,cap_wet\n";
    for(const auto seed:seeds){
        World base{seed,0,4}; base.resourceNodes.clear();
        const auto center=base.establishInitialStartRegion().region.coord;
        for(int dy=-2;dy<=2;++dy)for(int dx=-2;dx<=2;++dx)
            base.materializeNaturalChunk({center.x+dx,center.y+dy});
        bool finished=false;
        for(const auto& node:base.resourceNodes){
            if(node.material!=MaterialKind::Water || !node.renewable) continue;
            const auto c=chunkCoordForGrid(node.pos);
            const auto hydro=deriveHydrologyFacts(base.genesisIdentity(),c);
            CHECK(isFreshSurfaceWater(hydro));
            GridPos bank{};
            if(!resolveCivilizationResourceAccessGridPosition(base,node.id,bank) ||
               !coreGroundTraversable(base,bank) || surfaceWaterGroundContainsGrid(hydro,bank)) continue;
            std::vector<GridPos> route;
            GridPos from{};
            for(const auto& d:directions){
                const GridPos start{bank.x+d.x*8,bank.y+d.y*8};
                if(!(chunkCoordForGrid(start)==c) || !coreGroundTraversable(base,start)) continue;
                if(!buildCoreGroundRoute(base,start,bank,0,route) || route.empty()) continue;
                bool owns=true;
                for(const auto& p:route) if(!(chunkCoordForGrid(p)==c)) owns=false;
                if(!owns){route.clear();continue;}
                from=start; break;
            }
            if(route.empty()) continue;
            CHECK(sameGridPos(route.back(),bank));
            const auto pair=mornings(base,c);
            if(!pair[0].minute || !pair[1].minute) continue;
            const int dry=recovery(base,node.id,pair[0],false), wet=recovery(base,node.id,pair[1],false);
            const int clampedDry=recovery(base,node.id,pair[0],true), clampedWet=recovery(base,node.id,pair[1],true);
            CHECK(wet>dry && dry>0 && clampedDry==1 && clampedWet==1);
            double geometric=0; GridPos previous=from;
            for(const auto& p:route){geometric+=coreGroundTraversalCost(base,previous,p);previous=p;}
            std::cout<<seed<<','<<c.x<<','<<c.y<<','<<node.id<<','<<hydro.surfaceWaterId<<','<<hydro.drainageSystemId
                <<','<<hydro.surfaceAvailability<<','<<node.maxQuantity<<','<<route.size()<<','<<geometric
                <<','<<pair[0].minute<<','<<pair[1].minute<<','<<pair[0].raw.precipitationIntensity01<<','<<pair[1].raw.precipitationIntensity01
                <<','<<pair[0].raw.airTemperatureC<<','<<pair[1].raw.airTemperatureC<<','<<pair[0].effect.travelFriction01<<','<<pair[1].effect.travelFriction01
                <<','<<routeCadenceMinutes(base,from,route,pair[0].minute)<<','<<routeCadenceMinutes(base,from,route,pair[1].minute)
                <<','<<dry<<','<<wet<<','<<clampedDry<<','<<clampedWet<<'\n';
            ++tested;finished=true;break;
        }
        if(finished && tested>=2) break;
    }
    CHECK(tested>=2);
}
