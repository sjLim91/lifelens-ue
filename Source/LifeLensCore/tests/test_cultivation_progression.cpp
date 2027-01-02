#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <iostream>
#include <limits>
#include <string>
#include <vector>

#include "lifelens/CivilizationDecision.h"
#include "lifelens/CivilizationSnapshotCodec.h"
#include "lifelens/CultivationProgression.h"
#include "lifelens/Simulation.h"
#include "lifelens/SocialUtility.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

#define CHECK(expr) do { \
    if(!(expr)) { \
        std::cerr << "CHECK failed: " #expr << " at line " << __LINE__ << '\n'; \
        return 1; \
    } \
} while(false)

static int verifyEachCommittedPlotIsCounted()
{
    // Two real projects can serve the same neighbourhood. Finishing one
    // must not first make its already committed capacity visible.
    World w{26092841,0,3};
    const auto center=w.initialStartRegionCenterGrid();
    w.characters.resize(8);
    for(std::size_t i=0;i<w.characters.size();++i){
        w.characters[i].id=i+1;
        w.characters[i].alive=true;
    }
    auto& farmer=w.characters.front();
    farmer.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::PlantFood,32,0.8,1.0});
    CHECK(observeCultivationDemand(w,center).committedPlots==0);
    for(int i=0;i<2;++i){
        const auto site=chooseCultivatedPlotSite(w,farmer.id,center);
        CHECK(site.available && manhattan(site.pos,center)<=CultivationServiceRadiusGrid);
        CHECK(establishCultivatedPlotProject(w,farmer.id,site.pos)!=nullptr);
    }
    auto& second=w.facilities.back();
    const auto mat=second.requirements.front().material;
    farmer.civilization.inventory.add({ItemKind::RawMaterial,mat,1,0.8,1.0});
    CHECK(deliverFacilityMaterial(second,farmer.civilization.inventory,mat,1)==1);
    CHECK(w.facilities.front().state==FacilityState::Planned && second.state==FacilityState::UnderConstruction);
    const auto demand=observeCultivationDemand(w,center);
    CHECK(demand.desiredPlots==2 && demand.localFoodUnits==32 && demand.foodPressure==0.0);
    CHECK(demand.committedPlots==2 && demand.capacityPressure==0.0 && !demand.unmet());
    // Genuine payment and work convert one project to an active plot, not a third commitment.
    for(const auto& req:second.requirements){
        const int left=facilityMissingMaterial(second,req.material);
        if(left<=0) continue;
        farmer.civilization.inventory.add({ItemKind::RawMaterial,req.material,left,0.8,1.0});
        CHECK(deliverFacilityMaterial(second,farmer.civilization.inventory,req.material,left)==left);
    }
    CHECK(workOnCultivatedPlot(w,farmer,second.id,second.requiredWork).completed);
    CHECK(observeCultivationDemand(w,center).committedPlots==2);
    CHECK(farmer.civilization.inventory.remove(ItemKind::RawMaterial,MaterialKind::PlantFood,32));
    CHECK(observeCultivationDemand(w,center).foodPressure==1.0);
    second.active=false;
    CHECK(observeCultivationDemand(w,center).committedPlots==1);
    w.facilities.front().pos={center.x+CultivationServiceRadiusGrid+1,center.y};
    CHECK(observeCultivationDemand(w,center).committedPlots==0);
    w.facilities.front().pos=center;
    w.facilities.front().state=FacilityState::Ruined;
    CHECK(observeCultivationDemand(w,center).committedPlots==0);
    return 0;
}

static int verifyTypedCropRecharge()
{
    constexpr ChunkCoord region{-18,-33};
    constexpr GridPos site{-576,-1056};
    World world(42,0,4);
    world.materializeNaturalChunk(region);
    CHECK(!cultivatedPlotSiteBlocked(world,site));

    // Controlled existing, operational crop on real suitable terrain. Weather
    // is entirely from the normal world seed, not forced or mixed across days.
    enum Sample { Snow, Thaw, Rain, Trace, Count };
    std::array<int,Count> minutes{};
    for(int day=1;day<=SimulationDaysPerYear;++day){
        const int minute=day*SimulationMinutesPerDay;
        const auto weather=deriveDynamicEnvironment(world.genesisIdentity(),region,minute);
        if(!minutes[Snow] && weather.precipitationType==PrecipitationType::Snow
           && weather.airTemperatureC<=0 && weather.precipitationIntensity01>0.20)
            minutes[Snow]=minute;
        if(minutes[Snow] && !minutes[Thaw] && minute>minutes[Snow]
           && weather.airTemperatureC>2.0)
            minutes[Thaw]=minute;
        if(!minutes[Rain] && weather.precipitationType==PrecipitationType::Rain
           && weather.precipitationIntensity01>0.20)
            minutes[Rain]=minute;
        if(!minutes[Trace] && weather.precipitationType==PrecipitationType::None
           && weather.precipitationIntensity01>0.0)
            minutes[Trace]=minute;
    }
    auto plot=makeFacilityConstructionSite(1,FacilityKind::CultivatedPlot,site,1,0);
    plot.state=FacilityState::Operational;
    plot.active=true;
    plot.cropPlanted=true;
    plot.cropCare01=0.24;
    const auto ecology=deriveContinuousEcologySample(world.genesisIdentity(),site);
    for(const int minute:minutes) CHECK(minute>0);
    const auto advanceAndCheck=[&](ConstructedFacility& plot,int minute,bool print)->int {
        world.minute=minute;
        const auto weather=deriveDynamicEnvironment(world.genesisIdentity(),region,minute);
        const auto soil=observeCultivationEnvironment(world,site,minute);

        const double before=plot.cropMoisture01;
        const auto expected=[&](double direct){
            const double recharge=cultivationClamp01(
                0.62*direct+0.24*weather.surfaceWetness01+0.14*soil.naturalMoisture01);
            const double evaporation=cultivationClamp01(
                0.07+(weather.airTemperatureC>26.0
                    ? (weather.airTemperatureC-26.0)/65.0 : 0.0)
                +0.05*weather.windIntensity01);
            return cultivationClamp01(before*0.78+0.34*recharge
                +0.08*ecology.moisture01-evaporation);
        };
        const bool snow=weather.precipitationType==PrecipitationType::Snow;
        const double liquidExpected=expected(snow?0.0:weather.precipitationIntensity01);
        const double untyped=expected(weather.precipitationIntensity01);
        advanceCultivatedPlotOneDay(world,plot);
        if(print) std::cout<<"crop phase "<<static_cast<int>(weather.precipitationType)
            <<" minute "<<minute<<" temp "<<weather.airTemperatureC
            <<" moisture "<<plot.cropMoisture01<<" expected "<<liquidExpected
            <<" without typed guard "<<untyped<<std::endl;
        if(snow) CHECK(std::abs(liquidExpected-untyped)>0.01);
        CHECK(std::abs(plot.cropMoisture01-liquidExpected)<1e-12);
        return 0;
    };

    // Advance every intervening day so the thaw sample inherits actual
    // evaporation, ambient moisture and previous snow/rain updates.
    auto continuous=plot;
    continuous.cropMoisture01=0.24;
    for(int minute=minutes[Snow];minute<=minutes[Thaw];minute+=SimulationMinutesPerDay){
        const bool print=minute==minutes[Snow] || minute==minutes[Thaw];
        if(advanceAndCheck(continuous,minute,print)!=0) return 1;
    }
    for(const int minute:{minutes[Rain],minutes[Trace]}){
        auto control=plot;
        control.cropMoisture01=0.24;
        if(advanceAndCheck(control,minute,true)!=0) return 1;
    }
    return 0;
}

struct PositionlessCropResourceRecord {
    const ResourceNode& source;
    int index=0;
    bool u64(std::uint64_t& value){ value=source.id; return true; }
    bool enumeration(MaterialKind& value){ value=source.material; return true; }
    bool boolean(bool& value){ value=source.renewable; return true; }
    bool i32(int& value){
        const int fields[]={source.quantity,source.maxQuantity,source.regenerationPerDay};
        if(index>=3) return false;
        value=fields[index++];
        return true;
    }
};

static int verifyLegacyCultivationResourceFootprint()
{
    World modern{77,0,4};
    modern.resourceNodes.clear();
    modern.materializeNaturalChunk({27,32});
    constexpr ResourceNodeId id=7175177136387194008ULL;
    const GridPos pos{866,1049};
    const auto target=[&](World& world){
        return std::find_if(world.resourceNodes.begin(),world.resourceNodes.end(),
            [&](const ResourceNode& node){return node.id==id;});
    };
    const auto source=target(modern);
    CHECK(source!=modern.resourceNodes.end() && source->quantity==90);
    CHECK(source->pos.x==pos.x && source->pos.y==pos.y);
    CHECK(cultivationTerrainSuitable(modern,pos));
    World legacy=modern;
    PositionlessCropResourceRecord fields{*source};
    ResourceNode decoded;
    CHECK(readCivilizationResourceNode(fields,decoded,CivilizationSnapshotExtensionLegacyVersion));
    CHECK(decoded.pos.x==0 && decoded.pos.y==0 && decoded.quantity==90);
    *target(legacy)=decoded;
    CHECK(cultivatedPlotSiteBlocked(modern,pos));
    CHECK(cultivatedPlotSiteBlocked(legacy,pos));
    CHECK(establishCultivatedPlotProject(modern,1,pos)==nullptr);
    CHECK(establishCultivatedPlotProject(legacy,1,pos)==nullptr);
    CHECK(legacy.facilities.empty() && target(legacy)->quantity==90);

    // The planner and actual admission resolve the same legacy footprint.
    const GridPos livedAnchor{pos.x-9,pos.y};
    const auto expected=chooseCultivatedPlotSite(modern,1,livedAnchor);
    const auto got=chooseCultivatedPlotSite(legacy,1,livedAnchor);
    CHECK(expected.available && got.available);
    CHECK(expected.pos.x==got.pos.x && expected.pos.y==got.pos.y && expected.score==got.score);
    World displaced=modern;
    target(displaced)->pos={pos.x+32,pos.y+32};
    CHECK(!cultivatedPlotSiteBlocked(displaced,pos));
    target(legacy)->quantity=0;
    CHECK(!cultivatedPlotSiteBlocked(legacy,pos));
    CHECK(establishCultivatedPlotProject(legacy,1,pos)!=nullptr);
    CHECK(cultivatedPlotSiteBlocked(legacy,pos));
    CHECK(establishCultivatedPlotProject(legacy,1,pos)==nullptr);


    // Actual origin stock with no generated match must not be relocated or ignored.
    bool testedTrueOrigin=false;
    for(WorldSeed seed=1;seed<=64 && !testedTrueOrigin;++seed){
        World origin{seed,0,4};
        origin.resourceNodes.clear();
        if(!cultivationTerrainSuitable(origin,{0,0}))continue;
        ResourceNode stock{};
        stock.id=617; stock.material=MaterialKind::PlantFood; stock.quantity=2; stock.maxQuantity=4;
        origin.resourceNodes.push_back(stock);
        CHECK(cultivatedPlotSiteBlocked(origin,{0,0}));
        CHECK(establishCultivatedPlotProject(origin,1,{0,0})==nullptr);
        origin.resourceNodes.front().quantity=0;
        CHECK(!cultivatedPlotSiteBlocked(origin,{0,0}));
        testedTrueOrigin=true;
    }
    CHECK(testedTrueOrigin);
    return 0;
}

// A controlled planner position in the actual seed-77 world. The previous
// highest-scoring site was fertile but at the center of a freshwater tile.
static int verifyTerrestrialPlotAdmission()
{
    World world{77,0,4};
    const auto start=world.initialStartRegion().region.coord;
    for(int cy=-4;cy<=4;++cy) for(int cx=-4;cx<=4;++cx)
        world.materializeNaturalChunk({start.x+cx,start.y+cy});
    constexpr GridPos anchor{829,912}, river{838,912};
    const auto hydrology=deriveHydrologyFacts(world.genesisIdentity(),chunkCoordForGrid(river));
    CHECK(isFreshSurfaceWater(hydrology));
    CHECK(surfaceWaterGroundContainsGrid(hydrology,river));
    CHECK(!coreGroundTraversable(world,river) && coreGroundTraversable(world,anchor));
    CHECK(observeCultivationEnvironment(world,river,world.minute).fertility01>=0.24);
    CHECK(!cultivationTerrainSuitable(world,river));
    CHECK(establishCultivatedPlotProject(world,1,river)==nullptr);
    CHECK(world.facilities.empty());

    const auto choice=chooseCultivatedPlotSite(world,1,anchor);
    CHECK(choice.available && coreGroundTraversable(world,choice.pos));
    auto* plot=establishCultivatedPlotProject(world,1,choice.pos);
    CHECK(plot && plot->state==FacilityState::Planned && !plot->active && !plot->cropPlanted);
    Character worker{}; worker.id=1;
    CHECK(!workOnCultivatedPlot(world,worker,plot->id,plot->requiredWork).completed);
    CHECK(plot->constructionWork==0 && !plot->cropPlanted);
    for(const auto& bill:plot->requirements){
        const int n=facilityMissingMaterial(*plot,bill.material);
        worker.civilization.inventory.add({ItemKind::RawMaterial,bill.material,n,0.75,1.0});
        CHECK(deliverFacilityMaterial(*plot,worker.civilization.inventory,bill.material,n)==n);
        CHECK(worker.civilization.inventory.count(ItemKind::RawMaterial,bill.material)==0);
    }
    CHECK(!workOnCultivatedPlot(world,worker,plot->id,plot->requiredWork*0.5).completed);
    CHECK(workOnCultivatedPlot(world,worker,plot->id,plot->requiredWork).completed);
    CHECK(plot->active && !plot->cropPlanted && plot->cropHarvestUnits==0);
    std::cout<<"actual seed77 river=("<<river.x<<','<<river.y<<") rejected, dry alternative=("
             <<choice.pos.x<<','<<choice.pos.y<<") complete only after materials and work"<<std::endl;
    return 0;
}

// Queued care jobs must not pay a success receipt after other residents have
// already filled the plot's care. A final partial improvement still counts.
static int verifyQueuedTendingSettlement()
{
    World world{42,0,4};
    constexpr GridPos pos{0,0};
    auto plot=makeFacilityConstructionSite(1,FacilityKind::CultivatedPlot,pos,1,world.minute);
    plot.state=FacilityState::Operational;
    plot.active=true;
    plot.cropPlanted=true;
    plot.cropCare01=0.24;
    plot.cropMoisture01=1.0;
    world.facilities.push_back(plot);
    std::array<CivilizationUtilityDecision,4> queued;
    for(std::size_t i=0;i<queued.size();++i){
        Character worker{};
        worker.id=i+1;
        worker.alive=true;
        worker.civilization.character=worker.id;
        worker.civilization.knowledge.learn(
            TechniqueId::Cultivation,KnowledgeLevel::Reproducible,0.80);
        worker.civilization.inventory.add({
            ItemKind::DiggingStick,MaterialKind::Wood,1,0.8,1.0});
        world.characters.push_back(worker);
    }
    for(std::size_t i=0;i<queued.size();++i){
        queued[i]=bestCultivationDecision(world,world.characters[i],pos);
        CHECK(queued[i].facilityAction==FacilityBuildAction::Tend && queued[i].facility==1);
    }
    auto& target=world.facilities.front();
    for(std::size_t i=0;i+1<queued.size();++i){
        ++world.minute;
        const double before=target.cropCare01;
        const auto worked=executeCivilizationDecisionAtPosition(
            world,world.characters[i],queued[i],pos);
        CHECK(worked.executed && worked.success && target.cropCare01>before);
    }
    CHECK(target.cropCare01==1.0);
    const auto lastWorker=target.lastWorkedBy;
    const auto lastMinute=target.lastCultivationMinute;
    auto& late=world.characters.back();
    const double confidence=late.civilization.knowledge.confidence(TechniqueId::Cultivation);
    ++world.minute;
    const auto stale=executeCivilizationDecisionAtPosition(world,late,queued.back(),pos);
    std::cout<<"saturated_tend executed="<<stale.executed<<" success="<<stale.success
        <<" care="<<target.cropCare01<<" worker="<<target.lastWorkedBy
        <<" lastMinute="<<target.lastCultivationMinute
        <<" confidence="<<late.civilization.knowledge.confidence(TechniqueId::Cultivation)<<'\n';
    CHECK(!stale.executed && !stale.success && !stale.craft.success);
    CHECK(target.cropCare01==1.0 && target.lastWorkedBy==lastWorker
        && target.lastCultivationMinute==lastMinute);
    CHECK(late.civilization.knowledge.confidence(TechniqueId::Cultivation)==confidence);
    for(const auto& record:late.civilization.knowledge.all())
        if(record.technique==TechniqueId::Cultivation) CHECK(record.successfulUses==0);
    return 0;
}

static int verifyFirstDayCropExposure()
{
    // Real existing sow operation and seed cost in controlled established
    // plots. The weather sampled at the first boundary is the same; soil
    // moisture at sowing may legitimately differ with the sowing minute.
    constexpr int end=100*SimulationMinutesPerDay;
    for(const int age:{0,1,SimulationMinutesPerDay-1,SimulationMinutesPerDay,
                       2*SimulationMinutesPerDay}){
        World w{42,0,4};
        const GridPos site{-576,-1056};
        w.minute=end-age;
        w.materializeNaturalChunk(chunkCoordForGrid(site));
        w.characters.resize(1);
        auto& farmer=w.characters[0];
        farmer.id=1;
        farmer.civilization.knowledge.learn(
            TechniqueId::Cultivation,KnowledgeLevel::Reproducible,.95);
        auto& bag=farmer.civilization.inventory;
        bag.add({ItemKind::DiggingStick,MaterialKind::Wood,1,.8,1.0});
        bag.add({ItemKind::RawMaterial,MaterialKind::PlantFood,1,.5,1.0});
        auto plot=makeFacilityConstructionSite(1,FacilityKind::CultivatedPlot,site,1,w.minute);
        plot.state=FacilityState::Operational;plot.active=true;
        w.facilities.push_back(plot);
        auto& live=w.facilities[0];
        CHECK(plantCultivatedPlot(w,farmer,live));
        CHECK(bag.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==0);
        w.minute=end;
        const auto before=live;
        auto full=before;
        advanceCultivatedPlotOneDay(w,full);
        advanceCultivationOneDay(w);
        CHECK(live.cropPlantedMinute==before.cropPlantedMinute &&live.cropHarvestUnits==0);
        CHECK(full.cropGrowth01>0.0 &&live.cropMoisture01<=before.cropMoisture01);
        const double part=std::min(age,SimulationMinutesPerDay)/double(SimulationMinutesPerDay);
        CHECK(std::abs(live.cropCare01-(before.cropCare01-.055*part))<1e-12);
        CHECK(std::abs(live.cropMoisture01-(before.cropMoisture01
            +(full.cropMoisture01-before.cropMoisture01)*part))<1e-12);
        if(age==0) CHECK(live.cropGrowth01==0.0);
        if(age==1) CHECK(live.cropGrowth01>0.0 &&live.cropGrowth01<full.cropGrowth01/100);
        if(age==SimulationMinutesPerDay-1) CHECK(live.cropGrowth01>full.cropGrowth01*.99
            &&live.cropGrowth01<full.cropGrowth01*1.01);
        if(age>=SimulationMinutesPerDay) CHECK(live.cropGrowth01==full.cropGrowth01
            &&live.cropMoisture01==full.cropMoisture01 &&live.cropCare01==full.cropCare01);
        // Existing elapsed-day advances after the first one remain unchanged.
        w.minute+=SimulationMinutesPerDay;
        full=live;advanceCultivatedPlotOneDay(w,full);advanceCultivationOneDay(w);
        CHECK(live.cropGrowth01==full.cropGrowth01 &&live.cropMoisture01==full.cropMoisture01
            &&live.cropCare01==full.cropCare01 &&live.cropHarvestUnits==full.cropHarvestUnits);
    }
    return 0;
}

static int verifyReachablePlotCandidate()
{
    constexpr GridPos origin{-864,-224};
    constexpr GridPos island{-873,-227};
    constexpr GridPos alternate{-846,-218};
    World world(874213955,0,4);
    const auto local=chunkCoordForGrid(origin);
    for(int y=-2;y<=2;++y) for(int x=-2;x<=2;++x)
        world.materializeNaturalChunk({local.x+x,local.y+y});
    std::vector<GridPos> path;
    CHECK(coreGroundTraversable(world,origin) && coreGroundTraversable(world,island));
    CHECK(!cultivatedPlotSiteBlocked(world,island));
    CHECK(!buildCoreGroundRoute(world,origin,island,1,path));
    const auto site=chooseCultivatedPlotSite(world,1,origin);
    CHECK(site.available && sameGridPos(site.pos,alternate));
    CHECK(buildCoreGroundRoute(world,origin,site.pos,1,path) && path.size()==23);
    CHECK(world.facilities.empty()); // Planning cannot pay, build or move the farmer.
    return 0;
}

int main()
{
    CHECK(verifyTerrestrialPlotAdmission()==0);
    CHECK(verifyFirstDayCropExposure()==0);
    CHECK(verifyQueuedTendingSettlement()==0);
    CHECK(verifyLegacyCultivationResourceFootprint()==0);
    if(verifyTypedCropRecharge()!=0) return 1;
    Simulation simulation(26092841,0,3);
    simulation.setupNewGame();
    World& world=simulation.world();
    CHECK(world.characters.size()==4);

    Character& actor=world.characters.front();
    actor.civilization.knowledge.learn(
        TechniqueId::DiggingStick,KnowledgeLevel::Reproducible,0.95);
    actor.civilization.knowledge.learn(
        TechniqueId::Cultivation,KnowledgeLevel::Reproducible,0.92);
    actor.civilization.inventory.add({
        ItemKind::DiggingStick,MaterialKind::Wood,1,0.8,1.0});

    const GridPos activity=world.initialStartRegionCenterGrid();
    const CultivatedPlotSiteOpportunity site=
        chooseCultivatedPlotSite(world,actor.id,activity);
    CHECK(site.available);
    CHECK(cultivationTerrainSuitable(world,site.pos));
    CHECK(site.environment.fertility01>=0.24);

    ConstructedFacility* plot=
        establishCultivatedPlotProject(world,actor.id,site.pos);
    CHECK(plot!=nullptr);
    CHECK(plot->kind==FacilityKind::CultivatedPlot);
    CHECK(plot->state==FacilityState::Planned);

    // Physical construction is not free.
    for(const auto& requirement:plot->requirements){
        const int missing=facilityMissingMaterial(*plot,requirement.material);
        CHECK(missing>0);
        actor.civilization.inventory.add({
            ItemKind::RawMaterial,requirement.material,missing,0.6,1.0});
        CHECK(deliverFacilityMaterial(
            *plot,actor.civilization.inventory,requirement.material,missing)==missing);
    }
    for(int i=0;i<16 && plot->state!=FacilityState::Operational;++i){
        const CultivatedPlotWorkResult work=
            workOnCultivatedPlot(world,actor,plot->id,2.0);
        CHECK(work.worked);
        plot=&world.facilities.front();
    }
    CHECK(plot->state==FacilityState::Operational);
    CHECK(plot->active);

    // The real planner and executor must agree on tool usability, even
    // if a previously valid work order is executed after tool damage.
    {
        for(double durability:{1.0,0.10,0.001,0.0,-1.0}){
            World controlled=world;
            auto& resident=controlled.characters.front();
            auto& target=controlled.facilities.front();
            CHECK(resident.civilization.inventory.remove(
                ItemKind::DiggingStick,MaterialKind::Wood,1));
            if(durability>=0.0)
                resident.civilization.inventory.add({
                    ItemKind::DiggingStick,MaterialKind::Wood,1,0.8,durability});
            resident.civilization.inventory.add({
                ItemKind::RawMaterial,MaterialKind::PlantFood,2,0.7,1.0});
            const bool usable=durability>0.001;
            const auto offered=bestCultivationDecision(controlled,resident,target.pos);
            CHECK((offered.facilityAction==FacilityBuildAction::Plant)==usable);
            // A fresh healthy resident issues the exact same plot action.
            auto healthy=resident;
            if(durability>=0.0)
                CHECK(healthy.civilization.inventory.remove(
                    ItemKind::DiggingStick,MaterialKind::Wood,1));
            healthy.civilization.inventory.add({
                ItemKind::DiggingStick,MaterialKind::Wood,1,0.8,1.0});
            const auto queued=bestCultivationDecision(controlled,healthy,target.pos);
            CHECK(queued.facilityAction==FacilityBuildAction::Plant);
            const auto plant=executeCivilizationDecisionAtPosition(
                controlled,resident,queued,target.pos);
            CHECK(plant.executed==usable && plant.success==usable);
            CHECK(target.cropPlanted==usable);
            CHECK(resident.civilization.inventory.count(
                ItemKind::RawMaterial,MaterialKind::PlantFood)==(usable?1:2));

            // Establish a genuinely planted crop for the other tool arms too.
            if(!usable)
                CHECK(plantCultivatedPlot(controlled,healthy,target));
            const double care=target.cropCare01;
            const auto tend=bestCultivationDecision(controlled,healthy,target.pos);
            CHECK(tend.facilityAction==FacilityBuildAction::Tend);
            CHECK((bestCultivationDecision(controlled,resident,target.pos)
                .facilityAction==FacilityBuildAction::Tend)==usable);
            const auto beforeWork=target.lastWorkedBy;
            const auto beforeMinute=target.lastCultivationMinute;
            const auto update=executeCivilizationDecisionAtPosition(
                controlled,resident,tend,target.pos);
            CHECK(update.executed==usable && update.success==usable);
            if(usable) CHECK(target.cropCare01>care);
            else CHECK(target.cropCare01==care && target.lastWorkedBy==beforeWork
                && target.lastCultivationMinute==beforeMinute);
        }
    }

    // Planting consumes a real PlantFood unit as seed.
    CHECK(!plantCultivatedPlot(world,actor,*plot));
    actor.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::PlantFood,2,0.7,1.0});
    const int seedBefore=actor.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood);
    CHECK(plantCultivatedPlot(world,actor,*plot));
    CHECK(plot->cropPlanted);
    CHECK(actor.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood)==seedBefore-1);

    // Three real decisions observe the same dry plot before execution; a
    // later arrival must revalidate irrigation after earlier work filled it.
    {
        World race=world;
        auto& target=race.facilities.front();
        CHECK(target.cropPlanted &&target.cropMoisture01<.46);
        std::array<CivilizationUtilityDecision,3> queued;
        for(std::size_t i=0;i<queued.size();++i){
            auto& irrigator=race.characters[i];
            irrigator.civilization.inventory=Inventory{};
            irrigator.civilization.knowledge.learn(
                TechniqueId::Cultivation,KnowledgeLevel::Reproducible,.95);
            irrigator.civilization.inventory.add({ItemKind::SimpleContainer,MaterialKind::Clay,1,.7,1.0});
            irrigator.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Water,1,.8,1.0});
            CHECK(portableWaterCount(irrigator.civilization.inventory)==1);
            queued[i]=bestCultivationDecision(race,irrigator,target.pos);
            CHECK(queued[i].facilityAction==FacilityBuildAction::Water &&queued[i].facility==target.id);
        }
        for(std::size_t i=0;i<2;++i){
            const double before=target.cropMoisture01;
            auto& irrigator=race.characters[i];
            const auto result=executeCivilizationDecisionAtPosition(race,irrigator,queued[i],target.pos);
            CHECK(result.executed&&result.success&&result.event.quantity==1);
            CHECK(portableWaterCount(irrigator.civilization.inventory)==0);
            CHECK(target.cropMoisture01>before);
        }
        CHECK(target.cropMoisture01==1.0);
        const auto last=target.lastWorkedBy;
        const auto minute=target.lastCultivationMinute;
        const auto growth=target.cropGrowth01;
        const auto stock=target.cropHarvestUnits;
        ++race.minute; // stale queued action executes later, without a crop tick
        auto& stale=race.characters[2];
        const auto late=executeCivilizationDecisionAtPosition(race,stale,queued[2],target.pos);
        const int retained=portableWaterCount(stale.civilization.inventory);
        std::cout << "seed26092841 saturated-irrigation moisture=" << target.cropMoisture01
            << " staleExecuted=" << late.executed << " waterRetained=" << retained << '\n';
        if(late.executed||retained!=1){
            std::cerr << "saturated irrigation debits a finite portable unit without effect" << '\n';
            return 1;
        }
        CHECK(!late.success &&late.event.quantity==0);
        CHECK(target.cropMoisture01==1.0 &&target.cropGrowth01==growth &&target.cropHarvestUnits==stock);
        CHECK(target.lastWorkedBy==last &&target.lastCultivationMinute==minute);
        CHECK(emptySimpleContainerCount(stale.civilization.inventory)==0);
    }

    // Cultivation state is authoritative and survives the binary snapshot.
    actor.civilization.inventory.add({
        ItemKind::SimpleContainer,MaterialKind::Clay,2,0.7,1.0});
    actor.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::Water,2,0.8,1.0});
    CHECK(waterCultivatedPlot(world,actor,*plot));
    CHECK(tendCultivatedPlot(world,actor,*plot));
    advanceCultivatedPlotOneDay(world,*plot);
    CHECK(plot->cropGrowth01>0.0);
    CHECK(plot->cropGrowth01<1.0);

    std::string error;
    std::vector<std::uint8_t> bytes;
    CHECK(encodeSimulationSnapshot(
        simulation.captureSnapshot(),bytes,&error));
    CHECK(error.empty());

    SimulationStateSnapshot decoded;
    CHECK(decodeSimulationSnapshot(bytes,decoded,&error));
    CHECK(error.empty());
    CHECK(decoded.world.facilities.size()==world.facilities.size());
    const ConstructedFacility& decodedPlot=decoded.world.facilities.front();
    CHECK(decodedPlot.kind==FacilityKind::CultivatedPlot);
    CHECK(decodedPlot.cropPlanted);
    CHECK(decodedPlot.cropPlantedMinute==plot->cropPlantedMinute);
    CHECK(decodedPlot.cropGrowth01==plot->cropGrowth01);
    CHECK(decodedPlot.cropMoisture01==plot->cropMoisture01);
    CHECK(decodedPlot.cropCare01==plot->cropCare01);
    CHECK(decodedPlot.cropHarvestUnits==plot->cropHarvestUnits);

    // Sustained labor/water + suitable land eventually yields actual food.
    for(int day=0;day<365 && plot->cropHarvestUnits==0;++day){
        if(plot->cropMoisture01<0.46){
            actor.civilization.inventory.add({
                ItemKind::RawMaterial,MaterialKind::Water,1,0.8,1.0});
            CHECK(waterCultivatedPlot(world,actor,*plot));
        }
        if(plot->cropCare01<0.58){
            CHECK(tendCultivatedPlot(world,actor,*plot));
        }
        advanceCultivatedPlotOneDay(world,*plot);
    }
    CHECK(plot->cropGrowth01>=1.0);
    CHECK(plot->cropHarvestUnits>=2);


    // The real ready plot above is an existing control. Keep the already
    // issued physical harvest and change only supported food stock before
    // settlement. Destination credit must obey the same signed selection
    // contract as natural Gather, without deleting/capping the standing crop.
    {
        const auto ready=simulation.captureSnapshot();
        const int standing=plot->cropHarvestUnits;
        const auto pos=plot->pos;
        const auto farmerId=actor.id;
        const auto issued=bestCultivationDecision(world,actor,pos);
        CHECK(issued.intent==CivilizationIntent::Craft
            &&issued.facilityAction==FacilityBuildAction::Harvest
            &&issued.facility==plot->id &&issued.quantity==standing);
        const auto wideFood=[](const Inventory& inv){
            std::int64_t total=0;
            for(const auto& stack:inv.stacks()){
                if(stack.kind==ItemKind::RawMaterial&&stack.material==MaterialKind::PlantFood)
                    total+=stack.quantity;
            }
            return total;
        };
        const int max=std::numeric_limits<int>::max();
        double measuredHarvestQuality=-1.0;
        for(int arm=0;arm<5;++arm){
            auto controlled=ready;
            controlled.runtime.at(farmerId).pos=pos; // controlled actual contact
            auto& inv=controlled.world.characters.front().civilization.inventory;
            const int held=inv.count(ItemKind::RawMaterial,MaterialKind::PlantFood);
            CHECK(inv.remove(ItemKind::RawMaterial,MaterialKind::PlantFood,held));
            const int stock=arm==0?3:arm==1?max-standing:arm==3?max:max-standing+1;
            const int first=arm==3?stock/2:stock;
            CHECK(arm!=4||measuredHarvestQuality>0.1);
            inv.add({ItemKind::RawMaterial,MaterialKind::PlantFood,first,
                arm==4?measuredHarvestQuality:0.1,1.0});
            if(arm==3)inv.add({ItemKind::RawMaterial,MaterialKind::PlantFood,stock-first,0.2,1.0});
            CHECK(validateInventoryState(inv));
            CHECK(wideFood(inv)==stock);
            CHECK(canRepresentCivilizationStockSelection(inv,ItemKind::RawMaterial,
                MaterialKind::PlantFood,standing,false)==(arm<2));
            std::vector<std::uint8_t> before,after,replayed;
            std::string snapshotError;
            CHECK(encodeSimulationSnapshot(controlled,before,&snapshotError));
            SimulationStateSnapshot reopened;
            CHECK(decodeSimulationSnapshot(before,reopened,&snapshotError));
            CHECK(encodeSimulationSnapshot(reopened,replayed,&snapshotError));
            CHECK(replayed==before);
            // Same existing executor/contact, not a synthetic result or a
            // changed material model. Clone the pre-settlement save to compare
            // the deterministic result and all related ledger fields.
            auto run=[&](SimulationStateSnapshot& state){
                return executeCivilizationDecisionAtPosition(
                    state.world,state.world.characters.front(),issued,pos);
            };
            const auto outcome=run(controlled);
            const auto reopenedOutcome=run(reopened);
            const auto& output=controlled.world.characters.front().civilization.inventory;
            const auto& field=controlled.world.facilities.front();
            CHECK(encodeSimulationSnapshot(controlled,after,&snapshotError));
            CHECK(encodeSimulationSnapshot(reopened,replayed,&snapshotError));
            CHECK(after==replayed);
            CHECK(reopenedOutcome.executed==outcome.executed
                &&reopenedOutcome.success==outcome.success
                &&reopenedOutcome.event.quantity==outcome.event.quantity);
            if(arm<2){
                CHECK(outcome.executed&&outcome.success&&outcome.event.quantity==standing);
                CHECK(wideFood(output)==static_cast<std::int64_t>(stock)+standing);
                CHECK(canRepresentCivilizationStockSelection(output,ItemKind::RawMaterial,
                    MaterialKind::PlantFood,0,false));
                CHECK(!field.cropPlanted&&field.cropHarvestUnits==0);
                if(arm==0){
                    for(const auto& stack:output.stacks()){
                        if(stack.kind==ItemKind::RawMaterial
                           &&stack.material==MaterialKind::PlantFood
                           &&stack.quantity==standing &&stack.quality>0.1){
                            measuredHarvestQuality=stack.quality;
                            break;
                        }
                    }
                    CHECK(measuredHarvestQuality>0.1);
                }
                const auto repeat=run(controlled);
                CHECK(!repeat.executed&&!repeat.success&&repeat.event.quantity==0);
                CHECK(encodeSimulationSnapshot(controlled,replayed,&snapshotError));
                CHECK(replayed==after);
            }else{
                // Different-quality overflow arms run before the matching-stack
                // arm: old product fails the first guard without ever needing
                // to execute an overflowing in-stack signed addition.
                CHECK(!outcome.executed&&!outcome.success&&outcome.event.quantity==0);
                CHECK(field.cropPlanted&&field.cropHarvestUnits==standing);
                CHECK(wideFood(output)==stock);
                CHECK(after==before);
            }
        }
    }

    const int foodBeforeHarvest=actor.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood);
    const int harvested=harvestCultivatedPlot(world,actor,*plot);
    CHECK(harvested>=2);
    CHECK(actor.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood)==foodBeforeHarvest+harvested);
    CHECK(!plot->cropPlanted);
    CHECK(plot->cropGrowth01==0.0);
    CHECK(plot->cropHarvestUnits==0);

    // Local population pressure scales desired plot capacity rather than
    // treating one global plot as sufficient forever.
    SettlementPopulation population;
    for(std::size_t i=0;i<world.characters.size();++i){
        population.emplace(
            world.characters[i].id,
            GridPos{activity.x+static_cast<int>(i),activity.y});
    }
    CultivationDemandObservation demand=
        observeCultivationDemand(world,activity,&population);
    CHECK(demand.localResidents==4);
    CHECK(demand.desiredPlots==1);

    for(int i=0;i<5;++i){
        Character extra=world.characters.front();
        extra.id=9000+i;
        extra.alive=true;
        extra.civilization.character=extra.id;
        world.characters.push_back(extra);
        population.emplace(
            extra.id,
            GridPos{activity.x+i,activity.y+1});
    }
    demand=observeCultivationDemand(world,activity,&population);
    CHECK(demand.localResidents==9);
    CHECK(demand.desiredPlots==3);
    CHECK(demand.unmet());
    CHECK(verifyEachCommittedPlotIsCounted()==0);

    // Production civilization decisions must follow the resident's lived
    // position, not the NEW GAME entry coordinate. Put a thirsty crop and a
    // water stockpile well outside the original settlement service radius.
    Simulation movedSimulation(26092842,0,3);
    movedSimulation.setupNewGame();
    World& movedWorld=movedSimulation.world();
    Character& movedActor=movedWorld.characters.front();
    movedActor.needs={0.08,0.08,0.08,0.08,0.08};
    movedActor.civilization.inventory=Inventory{};
    movedActor.civilization.knowledge.learn(
        TechniqueId::DiggingStick,KnowledgeLevel::Reproducible,0.95);
    movedActor.civilization.knowledge.learn(
        TechniqueId::Cultivation,KnowledgeLevel::Reproducible,0.95);
    movedActor.civilization.inventory.add({
        ItemKind::DiggingStick,MaterialKind::Wood,1,0.8,1.0});

    const GridPos movedStart=movedWorld.initialStartRegionCenterGrid();
    const GridPos livedFarm{
        movedStart.x+CultivationServiceRadiusGrid+24,
        movedStart.y
    };

    ConstructedFacility livedPlot=makeFacilityConstructionSite(
        nextFacilityId(movedWorld.facilities),
        FacilityKind::CultivatedPlot,
        livedFarm,
        movedActor.id,
        movedWorld.minute);
    CHECK(livedPlot.id!=0);
    for(auto& requirement:livedPlot.requirements){
        requirement.delivered=requirement.required;
    }
    livedPlot.constructionWork=livedPlot.requiredWork;
    CHECK(activateConstructedFacility(livedPlot,0,movedWorld.minute));
    livedPlot.cropPlanted=true;
    livedPlot.cropPlantedMinute=movedWorld.minute;
    livedPlot.cropGrowth01=0.30;
    livedPlot.cropMoisture01=0.10;
    livedPlot.cropCare01=0.90;
    movedWorld.facilities.push_back(livedPlot);

    StorageSite livedStorage;
    livedStorage.id=1;
    livedStorage.pos={livedFarm.x+1,livedFarm.y};
    livedStorage.inventory.add({
        ItemKind::SimpleContainer,MaterialKind::Clay,1,0.8,1.0});
    livedStorage.inventory.add({
        ItemKind::RawMaterial,MaterialKind::Water,1,0.8,1.0});
    movedWorld.storageSites.push_back(livedStorage);

    CHECK(cultivationInputNeededNear(
        movedWorld,livedFarm,MaterialKind::Water));
    CHECK(!cultivationInputNeededNear(
        movedWorld,movedStart,MaterialKind::Water));

    const CivilizationUtilityDecision legacyOriginRetrieve=
        bestRetrieveDecision(movedWorld,movedActor);
    CHECK(legacyOriginRetrieve.intent==CivilizationIntent::None);

    const CivilizationUtilityDecision livedRetrieve=
        bestRetrieveDecisionAtPosition(
            movedWorld,movedActor,livedFarm);
    CHECK(livedRetrieve.intent==CivilizationIntent::Retrieve);
    CHECK(livedRetrieve.material==MaterialKind::Water);
    CHECK(livedRetrieve.storage==movedWorld.storageSites.front().id);

    const CivilizationUtilityDecision dispositionAware=
        chooseDispositionAwareCivilizationDecisionAtPosition(
            movedWorld,movedActor,livedFarm);
    CHECK(dispositionAware.intent==CivilizationIntent::Retrieve);
    CHECK(dispositionAware.material==MaterialKind::Water);
    CHECK(dispositionAware.storage==movedWorld.storageSites.front().id);

    // Same physical affordances must not collapse every resident into the same
    // development role. A patient, conscientious grower and an exploratory
    // forager both know cultivation and can use the same empty plot, but their
    // deterministic Utility competition should produce different choices.
    Simulation diversitySimulation(26092843,0,3);
    diversitySimulation.setupNewGame();
    World& diversityWorld=diversitySimulation.world();
    diversityWorld.facilities.clear();
    diversityWorld.storageSites.clear();
    diversityWorld.resourceNodes.clear();
    diversityWorld.characters.resize(2);

    GridPos diversityAnchor{};
    CHECK(diversitySimulation.runtimePosition(
        diversityWorld.characters.front().id,diversityAnchor));

    Character& grower=diversityWorld.characters[0];
    Character& forager=diversityWorld.characters[1];
    grower.needs={0.34,0.08,0.08,0.08,0.08};
    forager.needs=grower.needs;

    for(Character* resident:{&grower,&forager}){
        resident->civilization.character=resident->id;
        resident->civilization.inventory=Inventory{};
        resident->civilization.knowledge.learn(
            TechniqueId::DiggingStick,KnowledgeLevel::Reproducible,0.98);
        resident->civilization.knowledge.learn(
            TechniqueId::Cultivation,KnowledgeLevel::Reproducible,0.98);
        resident->civilization.inventory.add({
            ItemKind::DiggingStick,MaterialKind::Wood,1,0.9,1.0});
        resident->civilization.inventory.add({
            ItemKind::RawMaterial,MaterialKind::PlantFood,1,0.8,1.0});
    }

    grower.personality.patience=1.0;
    grower.personality.conscientiousness=1.0;
    grower.personality.impulsiveness=0.05;
    grower.personality.orderliness=0.9;
    grower.personality.adaptability=0.55;
    grower.personality.curiosity=0.08;
    grower.personality.openness=0.18;
    grower.personality.riskTolerance=0.08;
    grower.civilization.gatheringSkill=0.10;
    grower.civilization.craftingSkill=0.55;

    forager.personality.patience=0.05;
    forager.personality.conscientiousness=0.05;
    forager.personality.impulsiveness=1.0;
    forager.personality.orderliness=0.05;
    forager.personality.adaptability=1.0;
    forager.personality.curiosity=1.0;
    forager.personality.openness=0.90;
    forager.personality.riskTolerance=0.85;
    forager.civilization.gatheringSkill=1.0;
    forager.civilization.craftingSkill=0.20;

    ConstructedFacility diversityPlot=makeFacilityConstructionSite(
        990201,
        FacilityKind::CultivatedPlot,
        {diversityAnchor.x+1,diversityAnchor.y},
        grower.id,
        diversityWorld.minute);
    CHECK(diversityPlot.id!=0);
    for(auto& requirement:diversityPlot.requirements){
        requirement.delivered=requirement.required;
    }
    diversityPlot.constructionWork=diversityPlot.requiredWork;
    CHECK(activateConstructedFacility(
        diversityPlot,0,diversityWorld.minute));
    diversityWorld.facilities.push_back(diversityPlot);

    ResourceNode wildFood;
    wildFood.id=990301;
    wildFood.material=MaterialKind::PlantFood;
    wildFood.quantity=12;
    wildFood.maxQuantity=12;
    wildFood.pos={diversityAnchor.x+3,diversityAnchor.y};
    diversityWorld.resourceNodes.push_back(wildFood);

    SettlementPopulation diversityPopulation;
    diversityPopulation.emplace(grower.id,diversityAnchor);
    diversityPopulation.emplace(forager.id,diversityAnchor);

    const CivilizationUtilityDecision growerChoice=
        chooseDispositionAwareCivilizationDecisionAtPosition(
            diversityWorld,grower,diversityAnchor,&diversityPopulation);
    const CivilizationUtilityDecision foragerChoice=
        chooseDispositionAwareCivilizationDecisionAtPosition(
            diversityWorld,forager,diversityAnchor,&diversityPopulation);

    CHECK(growerChoice.intent==CivilizationIntent::Craft);
    CHECK(growerChoice.technique==TechniqueId::Cultivation);
    CHECK(growerChoice.facilityAction==FacilityBuildAction::Plant);
    CHECK(
        foragerChoice.intent==CivilizationIntent::Gather
        || foragerChoice.intent==CivilizationIntent::Explore);
    CHECK(!(
        foragerChoice.intent==CivilizationIntent::Craft
        && foragerChoice.technique==TechniqueId::Cultivation
        && foragerChoice.facilityAction==FacilityBuildAction::Plant));
    if(foragerChoice.intent==CivilizationIntent::Gather){
        CHECK(foragerChoice.resourceNode!=0);
        CHECK(foragerChoice.material!=MaterialKind::Unknown);
    }else{
        CHECK(validNaturalResourceMaterial(foragerChoice.material));
    }

    // The split is deterministic, not random refusal.
    const CivilizationUtilityDecision growerAgain=
        chooseDispositionAwareCivilizationDecisionAtPosition(
            diversityWorld,grower,diversityAnchor,&diversityPopulation);
    const CivilizationUtilityDecision foragerAgain=
        chooseDispositionAwareCivilizationDecisionAtPosition(
            diversityWorld,forager,diversityAnchor,&diversityPopulation);
    CHECK(growerAgain.intent==growerChoice.intent);
    CHECK(growerAgain.facilityAction==growerChoice.facilityAction);
    CHECK(foragerAgain.intent==foragerChoice.intent);
    CHECK(foragerAgain.resourceNode==foragerChoice.resourceNode);
    CHECK(foragerAgain.material==foragerChoice.material);

    // Shared-provision allocation: both residents now have the same moderate
    // Hunger, the same single fresh PlantFood unit, the same cultivation
    // knowledge/tool and the same empty plot. The future-oriented grower may
    // commit that final local provision as seed, while the impulsive forager
    // retains it for immediate eating. This is a resident Utility trade-off,
    // not a global "never plant the last food" rule.
    grower.needs.hunger=0.45;
    forager.needs.hunger=0.45;

    const CivilizationUtilityDecision growerSeedChoice=
        bestCultivationDecision(
            diversityWorld,grower,diversityAnchor,&diversityPopulation);
    const CivilizationUtilityDecision foragerSeedChoice=
        bestCultivationDecision(
            diversityWorld,forager,diversityAnchor,&diversityPopulation);

    CHECK(growerSeedChoice.intent==CivilizationIntent::Craft);
    CHECK(growerSeedChoice.technique==TechniqueId::Cultivation);
    CHECK(growerSeedChoice.facilityAction==FacilityBuildAction::Plant);
    CHECK(!(
        foragerSeedChoice.intent==CivilizationIntent::Craft
        && foragerSeedChoice.technique==TechniqueId::Cultivation
        && foragerSeedChoice.facilityAction==FacilityBuildAction::Plant));

    UtilityAIRuleset allocationRules=DefaultSimulationRuleset.utilityAI;
    allocationRules.secondChoiceProbability=0.0;
    CHECK(chooseGoal(diversityWorld,forager,allocationRules)==Goal::Eat);
    CHECK(chooseGoal(diversityWorld,grower,allocationRules)!=Goal::Eat);

    // A real nearby reserve removes the "final locally accessible food" cost.
    // The same impulsive resident can then consider planting again; the stock
    // is not fabricated, and it remains physically present in Storage.
    StorageSite allocationReserve;
    allocationReserve.id=990401;
    allocationReserve.pos={diversityAnchor.x+1,diversityAnchor.y+1};
    allocationReserve.inventory.add({
        ItemKind::RawMaterial,MaterialKind::PlantFood,2,0.9,1.0});
    diversityWorld.storageSites.push_back(allocationReserve);

    const CivilizationUtilityDecision foragerWithReserve=
        bestCultivationDecision(
            diversityWorld,forager,diversityAnchor,&diversityPopulation);
    CHECK(foragerWithReserve.intent==CivilizationIntent::Craft);
    CHECK(foragerWithReserve.technique==TechniqueId::Cultivation);
    CHECK(foragerWithReserve.facilityAction==FacilityBuildAction::Plant);

    // Organized storage remains the reversible third allocation path. It only
    // banks real surplus and therefore does not consume the final carried meal.
    Character storer=forager;
    storer.id=990501;
    storer.civilization.character=storer.id;
    storer.civilization.inventory=Inventory{};
    storer.civilization.knowledge=KnowledgeState{};
    storer.personality.orderliness=1.0;
    storer.personality.conscientiousness=1.0;
    storer.personality.patience=0.85;
    storer.personality.impulsiveness=0.10;
    storer.needs.hunger=0.30;
    storer.civilization.inventory.add({
        ItemKind::RawMaterial,MaterialKind::PlantFood,5,0.9,1.0});

    const CivilizationUtilityDecision storeChoice=
        bestStoreDecisionAtPosition(
            diversityWorld,storer,diversityAnchor);
    CHECK(storeChoice.intent==CivilizationIntent::Store);
    CHECK(storeChoice.material==MaterialKind::PlantFood);
    CHECK(storeChoice.storage==allocationReserve.id);
    CHECK(storeChoice.quantity>0);
    CHECK(storeChoice.quantity<5);

    // Performing the chosen cultivation action becomes lived experience and
    // strengthens future role specialization without creating a permanent job.
    const double experienceBefore=
        civilizationTechniqueExperience01(grower,TechniqueId::Cultivation);
    const CivilizationExecutionResult planted=
        executeCivilizationDecisionAtPosition(
            diversityWorld,
            grower,
            growerChoice,
            diversityWorld.facilities.front().pos,
            &diversityPopulation);
    CHECK(planted.executed && planted.success);
    CHECK(civilizationTechniqueExperience01(
        grower,TechniqueId::Cultivation)>experienceBefore);

    CHECK(verifyReachablePlotCandidate()==0);
    std::cout << "cultivation progression + lived-position economy + autonomous role diversity passed\n";
    return 0;
}
