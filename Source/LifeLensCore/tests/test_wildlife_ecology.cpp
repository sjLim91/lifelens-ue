#include "lifelens/WildlifeEcology.h"
#include <cassert>
#include <cstdint>
#include <limits>

using namespace lifelens;

static void samePopulation(
    const WildlifePopulation& a,const WildlifePopulation& b)
{
    assert(a.worldSeed==b.worldSeed);
    assert(a.generationVersion==b.generationVersion);
    assert(a.dayIndex==b.dayIndex);
    assert(a.nextSerial==b.nextSerial);
    assert(a.animals.size()==b.animals.size());
    for(std::size_t i=0;i<a.animals.size();++i){
        const auto& l=a.animals[i];
        const auto& r=b.animals[i];
        assert(l.id==r.id && l.species==r.species);
        assert(l.sex==r.sex && l.position.x==r.position.x
            && l.position.y==r.position.y);
        assert(l.ageDays==r.ageDays && l.hunger01==r.hunger01);
        assert(l.alive==r.alive);
    }
}


static int gridDistance(GridPos a,GridPos b)
{
    return std::abs(a.x-b.x)+std::abs(a.y-b.y);
}

static void verifyMixedPreyOnRealStreamBanks()
{
    const auto id=makeWorldGenesisIdentity(77,0,4);
    auto habitat=deriveWildlifeHabitat(id,{25,32});
    const auto state=startWildlifePopulation(id,habitat);
    const auto land=wildlifeLandAdmission(state);
    const GridPos origin{815,1039},blockedPrey{817,1039},dryPrey{815,1036};
    assert(land.allows(origin)&&land.allows(blockedPrey)
        &&!land.allows({816,1039})&&land.allows(dryPrey));
    assert(!wildlifeWithinTwoDrySteps(land,origin,blockedPrey));
    assert(gridDistance(origin,blockedPrey)==2 &&gridDistance(origin,dryPrey)==3);
    for(const auto species:{WildlifeSpecies::Wolf,WildlifeSpecies::Tiger}){
        auto seeded=state;
        const double chance=species==WildlifeSpecies::Wolf?.40:.54;
        WildlifeAnimal predator;
        for(int i=0;i<64;++i){
            predator=wildlifeCreateAnimal(seeded,species,true);
            if(wildlifeRoll(seeded,predator.id,1,0x50524544415445ULL)<chance)break;
        }
        assert(wildlifeRoll(seeded,predator.id,1,0x50524544415445ULL)<chance);
        auto close=wildlifeCreateAnimal(seeded,WildlifeSpecies::Hare,true);
        auto reachable=wildlifeCreateAnimal(seeded,WildlifeSpecies::Hare,true);
        auto tie=wildlifeCreateAnimal(seeded,WildlifeSpecies::Hare,true);
        close.position=blockedPrey;reachable.position=dryPrey;tie.position=dryPrey;
        if(tie.id<reachable.id)std::swap(tie,reachable);
        predator.position=origin;
        const auto runCase=[&](bool useBlocked,bool useDry,bool reverseTie,double hunger){
            auto trial=seeded;
            predator.hunger01=hunger;trial.animals={predator};
            if(useBlocked)trial.animals.push_back(close);
            if(useDry){
                if(reverseTie)trial.animals.push_back(tie);
                trial.animals.push_back(reachable);
            }
            auto repeated=trial;
            const auto result=stepWildlifeDay(trial,1);
            const auto sameResult=stepWildlifeDay(repeated,1);
            samePopulation(trial,repeated);
            assert(result.predationDeaths==sameResult.predationDeaths);
            const auto exists=[&](const WildlifeAnimal& needle){
                return std::any_of(trial.animals.begin(),trial.animals.end(),
                    [&](const auto& a){return a.id==needle.id;});
            };
            assert(!useBlocked||exists(close));
            assert(!reverseTie||exists(tie));
            assert(result.predationDeaths==static_cast<int>(useDry));
            if(useDry){
                assert(exists(predator)&&!exists(reachable));
                assert(gridDistance(trial.animals.front().position,origin)==1);
                assert(gridDistance(trial.animals.front().position,dryPrey)==2);
                assert(trial.animals.front().hunger01<hunger);
            }else{
                assert(exists(predator));
                assert(gridDistance(trial.animals.front().position,origin)==0);
                assert(trial.animals.front().hunger01>hunger);
            }
        };
        runCase(true,false,false,.50);
        runCase(false,true,false,.50);
        runCase(true,true,false,.50);
        runCase(true,true,true,.88);
    }
}

static void verifyHourlyMixedPreyOnRealStreamBanks()
{
    const auto world=makeWorldGenesisIdentity(77,0,4);
    const auto state=startWildlifePopulation(world,deriveWildlifeHabitat(world,{25,32}));
    const GridPos origin{815,1039},across{817,1039},dry{815,1036};
    const auto land=wildlifeLandAdmission(state);
    assert(land.allows(origin) && land.allows(across) && !land.allows({816,1039}));
    assert(wildlifeLandStepAllowed(land,origin,{815,1038}));
    for(const auto species:{WildlifeSpecies::Wolf,WildlifeSpecies::Tiger}){
        auto seeded=state;
        auto predator=wildlifeCreateAnimal(seeded,species,true);
        predator.position=origin;predator.hunger01=.6;
        auto blocked=wildlifeCreateAnimal(seeded,WildlifeSpecies::Hare,true);
        auto reachable=wildlifeCreateAnimal(seeded,WildlifeSpecies::Deer,true);
        blocked.position=across;
        const auto oneHour=[&](bool includeBlocked,GridPos alternate,bool includeAlternate){
            auto pop=seeded;
            pop.animals={predator};
            if(includeBlocked)pop.animals.push_back(blocked);
            if(includeAlternate){reachable.position=alternate;pop.animals.push_back(reachable);}
            auto replay=pop;
            auto count=pop.animals.size();
            stepWildlifeHour(pop,1);stepWildlifeHour(replay,1);
            samePopulation(pop,replay);
            assert(pop.animals.size()==count);
            assert(pop.animals.front().ageDays==predator.ageDays);
            assert(pop.animals.front().hunger01==predator.hunger01);
            return pop.animals.front().position;
        };
        assert(gridDistance(oneHour(true,dry,false),origin)==0);
        assert(gridDistance(oneHour(false,dry,true),{815,1038})==0);
        assert(gridDistance(oneHour(true,dry,true),{815,1038})==0);
        assert(gridDistance(oneHour(true,{815,1024},true),origin)==0);
        assert(gridDistance(oneHour(true,origin,true),origin)==0);
    }
}

static void verifyMixedHerbivoreForageOnRealStreamBanks()
{
    const auto id=makeWorldGenesisIdentity(77,0,4);
    const auto state=startWildlifePopulation(id,deriveWildlifeHabitat(id,{25,32}));
    const auto land=wildlifeLandAdmission(state);
    const GridPos origin{815,1039},near{818,1039},far{815,1035};
    const GridPos first{815,1038},second{815,1037};
    assert(land.allows(origin)&&land.allows(near)&&!land.allows({816,1039}));
    assert(wildlifeLandStepAllowed(land,origin,first));
    assert(wildlifeLandStepAllowed(land,first,second));
    assert(wildlifeWithinTwoDrySteps(land,second,far));
    for(const auto species:{WildlifeSpecies::Hare,WildlifeSpecies::Deer}){
        auto fixture=state;
        auto herbivore=wildlifeCreateAnimal(fixture,species,true);
        herbivore.position=origin;
        herbivore.hunger01=.85;
        fixture.animals={herbivore};
        const ResourceNode nearNode{801,MaterialKind::PlantFood,12,12,true,1,near,{},0,0.0,0.0};
        const ResourceNode farNode{802,MaterialKind::PlantFood,12,12,true,1,far,{},0,0.0,0.0};
        const std::vector<ResourceNode> nearOnly{nearNode},farOnly{farNode};
        std::vector<ResourceNode> both{nearNode,farNode};
        GridPos originalTarget;
        assert(wildlifeNearestPlant(fixture,herbivore,both,60,
            2*WildlifeCellsPerChunk,land,nullptr,&originalTarget)->id==nearNode.id);
        assert(gridDistance(originalTarget,near)==0);
        auto trial=herbivore;
        assert(!wildlifeApproachPlants(fixture,trial,nearOnly,60,{},land));
        assert(gridDistance(trial.position,origin)==0);
        assert(wildlifeApproachPlants(fixture,trial,farOnly,60,{},land));
        assert(gridDistance(trial.position,first)==0);
        trial=herbivore;
        const int avoidance=wildlifeHumanAvoidanceRadius(species);
        const std::vector<GridPos> stepThreat{{first.x,first.y-avoidance}};
        assert(!wildlifeApproachPlants(fixture,trial,both,60,stepThreat,land));
        assert(gridDistance(trial.position,origin)==0);

        auto forward=fixture,reverse=fixture;
        auto reordered=both;
        std::reverse(reordered.begin(),reordered.end());
        assert(stepWildlifeHour(forward,1,{},&both)==1);
        assert(stepWildlifeHour(reverse,1,{},&reordered)==1);
        samePopulation(forward,reverse);
        assert(gridDistance(forward.animals.front().position,first)==0);
        assert(forward.animals.front().hunger01==herbivore.hunger01);
        assert(both[0].quantity==12&&both[1].quantity==12);

        assert(stepWildlifeHour(forward,2,{},&both)==1);
        assert(gridDistance(forward.animals.front().position,second)==0);
        assert(stepWildlifeHour(forward,3,{},&both)==0);
        assert(both[0].quantity==12&&both[1].quantity==12);

        const auto consumed=stepWildlifeDay(forward,1,{},&both);
        assert(consumed.advanced&&consumed.foraged==1);
        const auto expected=species==WildlifeSpecies::Hare?1:3;
        assert(both[0].quantity==12&&both[1].quantity==12-expected);
        assert(forward.animals.size()==1&&forward.animals[0].id==herbivore.id);
        assert(forward.animals.front().hunger01<herbivore.hunger01);
        assert(land.allows(forward.animals.front().position));
    }
}

static void verifyBlockedPredatorRetreatOnStreamBank()
{
    const auto id=makeWorldGenesisIdentity(77,0,4);
    const auto initial=startWildlifePopulation(id,deriveWildlifeHabitat(id,{25,32}));
    const auto land=wildlifeLandAdmission(initial);
    const GridPos bank{815,1039},inland{814,1039},water{816,1039};
    assert(land.allows(bank)&&land.allows(inland)&&!land.allows(water));
    for(const auto grazer:{WildlifeSpecies::Hare,WildlifeSpecies::Deer}){
        for(const auto hunter:{WildlifeSpecies::Wolf,WildlifeSpecies::Tiger}){
            for(bool firstStepBlocked:{true,false}){
                auto pop=initial;
                auto prey=wildlifeCreateAnimal(pop,grazer,true);
                auto enemy=wildlifeCreateAnimal(pop,hunter,true);
                prey.position=firstStepBlocked ? bank : inland;
                enemy.position={prey.position.x-1,prey.position.y};
                assert(land.allows(enemy.position));
                pop.animals={prey,enemy};
                assert(wildlifeBehavior(pop,pop.animals.front())==WildlifeBehavior::Flee);
                const std::vector<GridPos> threats{enemy.position};
                auto expected=bank;
                if(firstStepBlocked){
                    expected=prey.position;
                    for(int i=0;i<2;++i){
                        const auto next=wildlifeRetreatStep(land,expected,threats);
                        if(next.x==expected.x &&next.y==expected.y)break;
                        assert(wildlifeLandStepAllowed(land,expected,next));
                        assert(wildlifeNearestResidentDistance(next,threats)
                               >wildlifeNearestResidentDistance(expected,threats));
                        expected=next;
                    }
                    assert(expected.x!=prey.position.x ||expected.y!=prey.position.y);
                }
                auto repeat=pop;
                stepWildlifeHour(pop,1);stepWildlifeHour(repeat,1);
                samePopulation(pop,repeat);
                const auto& after=pop.animals.front();
                assert(after.position.x==expected.x &&after.position.y==expected.y);
                assert(after.alive &&after.id==prey.id &&after.hunger01==prey.hunger01
                       &&after.ageDays==prey.ageDays);
            }
        }
    }
}

static void verifySameCellPredatorEscape()
{
    const auto id=makeWorldGenesisIdentity(77,0,4);
    const auto initial=startWildlifePopulation(id,deriveWildlifeHabitat(id,{25,32}));
    const auto land=wildlifeLandAdmission(initial);
    const GridPos open{802,1026};
    const auto same=[](GridPos a,GridPos b){return a.x==b.x && a.y==b.y;};
    for(const auto grazer:{WildlifeSpecies::Hare,WildlifeSpecies::Deer}){
        for(const auto hunter:{WildlifeSpecies::Wolf,WildlifeSpecies::Tiger}){
            auto setup=initial;
            auto prey=wildlifeCreateAnimal(setup,grazer,true);
            auto predator=wildlifeCreateAnimal(setup,hunter,true);
            prey.position=open; predator.position=open;
            auto trial=[&](bool blocked,bool distinct){
                auto pop=setup;
                auto enemy=predator;
                if(distinct) --enemy.position.x;
                pop.animals={prey,enemy}; // inspect the first animal's real hourly turn
                if(blocked) for(int dx=-1;dx<=1;++dx) for(int dy=-1;dy<=1;++dy){
                    const GridPos exit{open.x+dx,open.y+dy};
                    if(!wildlifeLandStepAllowed(land,open,exit)) continue;
                    auto sentry=wildlifeCreateAnimal(pop,hunter,true);
                    sentry.position=exit; pop.animals.push_back(sentry);
                }
                assert(wildlifeBehavior(pop,pop.animals.front())==WildlifeBehavior::Flee);
                auto repeat=pop;
                stepWildlifeHour(pop,1); stepWildlifeHour(repeat,1);
                samePopulation(pop,repeat);
                const auto& after=pop.animals.front();
                assert(after.id==prey.id && after.alive && after.hunger01==prey.hunger01);
                assert(after.ageDays==prey.ageDays && land.allows(after.position));
                if(blocked){assert(same(after.position,open));return;}
                if(distinct){
                    assert(same(after.position,{open.x+2,open.y})); // previous ordinary escape
                    return;
                }
                assert(!same(after.position,open));
                bool reachable=wildlifeLandStepAllowed(land,open,after.position);
                for(int dx=-1;dx<=1;++dx) for(int dy=-1;dy<=1;++dy){
                    const GridPos mid{open.x+dx,open.y+dy};
                    reachable=reachable || (wildlifeLandStepAllowed(land,open,mid)
                        && wildlifeLandStepAllowed(land,mid,after.position));
                }
                assert(reachable);
            };
            trial(false,false); trial(false,true); trial(true,false);
        }
    }
}

// Legacy position lookup is only for a real browsing species. Keep the
// independently tested plant stock, finite debit, and same-hour position.
static void verifyPredatorSkipsInediblePlantSearch()
{
    WorldGenesisIdentity id=makeWorldGenesisIdentity(77,0,4);
    const ChunkCoord habitat{26,27};
    auto population=startWildlifePopulation(id,deriveWildlifeHabitat(id,habitat),0);
    const auto land=wildlifeLandAdmission(population);
    const GridPos patch{846,870};
    assert(land.allows(patch));
    std::vector<ResourceNode> stock{{109,MaterialKind::PlantFood,5,5,true,1,{0,0},{},0,0.0,0.0}};
    unsigned probes=0;
    const WildlifePlantPosition actual=[&](const ResourceNode& node){
        assert(node.id==109);++probes;return patch;
    };
    for(const auto species:{WildlifeSpecies::Wolf,WildlifeSpecies::Tiger,WildlifeSpecies::FreshwaterFish}){
        auto animal=wildlifeCreateAnimal(population,species,true);
        animal.position=patch;animal.hunger01=0.5;
        assert(!wildlifeApproachPlants(population,animal,stock,60,{},land,&actual));
        assert(wildlifeConsumePlants(population,animal,stock,1440,land,&actual)==0);
        assert(animal.position.x==patch.x && animal.position.y==patch.y);
        assert(probes==0 && stock.front().quantity==5);
    }
    auto deer=wildlifeCreateAnimal(population,WildlifeSpecies::Deer,true);
    deer.position=patch;
    assert(wildlifeConsumePlants(population,deer,stock,1440,land,&actual)==3);
    assert(wildlifeConsumePlants(population,deer,stock,1440,land,&actual)==2);
    assert(wildlifeConsumePlants(population,deer,stock,1440,land,&actual)==0);
    assert(probes>0 && stock.front().quantity==0);
}

int main()
{
    verifyPredatorSkipsInediblePlantSearch();
    verifySameCellPredatorEscape();
    verifyBlockedPredatorRetreatOnStreamBank();
    verifyMixedHerbivoreForageOnRealStreamBanks();
    verifyMixedPreyOnRealStreamBanks();
    verifyHourlyMixedPreyOnRealStreamBanks();
    const auto identity=makeWorldGenesisIdentity(1,0,3);
    const auto alternativePopulationSeed=makeWorldGenesisIdentity(
        1,999999,3);
    const auto habitat=deriveWildlifeHabitat(identity,{0,0});
    const auto again=deriveWildlifeHabitat(identity,{0,0});
    assert(habitat.available && again.available);
    assert(!habitat.geographicallyConditioned);
    assert(!habitat.regionalWeatherApplied);
    assert(habitat.freshwaterAvailable==again.freshwaterAvailable);
    assert(habitat.carryingCapacity==again.carryingCapacity);
    assert(habitat.forage01==again.forage01);
    assert(habitat.shelter01==again.shelter01);
    assert(deriveWildlifeHabitat(
        alternativePopulationSeed,{0,0}).carryingCapacity
        ==habitat.carryingCapacity);

    // An ocean is not automatically a fresh-water fish habitat.
    bool foundOcean=false;
    for(int x=-12;x<=12 && !foundOcean;++x){
        for(int y=-12;y<=12 && !foundOcean;++y){
            const ChunkCoord c{x,y};
            if(deriveMacroSurfaceFacts(identity,c).surfaceClass
                !=MacroSurfaceClass::Ocean) continue;
            const auto ocean=deriveWildlifeHabitat(identity,c);
            assert(ocean.available);
            for(int capacity:ocean.carryingCapacity) assert(capacity==0);
            foundOcean=true;
        }
    }
    assert(foundOcean);

    // This explicit *procedural* fixture represents potential local wildlife.
    // It is not a real geographic animal sighting, resident hunt, or inventory.
    WildlifeHabitat eco{};
    eco.available=true;
    eco.coord={0,0};
    eco.freshwaterAvailable=true;
    eco.forage01=0.93;
    eco.shelter01=0.83;
    eco.moisture01=0.81;
    eco.carryingCapacity={{22,10,3,22,2}};

    // v4+ uses sparse Core-founded predator territories instead of a
    // guaranteed tiger breeding pair in every favorable materialized chunk.
    // Even artificial positive capacities cannot place land founders in ocean.
    // This applies symmetrically across negative world coordinates and never
    // depends on founder/camera position or the independent population seed.
    {
        const auto v4=makeWorldGenesisIdentity(4242001,0,4);
        const auto v4Alternate=makeWorldGenesisIdentity(4242001,999999,4);
        for(const auto species:{WildlifeSpecies::Tiger,WildlifeSpecies::Wolf}){
            const int width=species==WildlifeSpecies::Tiger?4:2;
            for(int tileX=-2;tileX<=1;++tileX)
                for(int tileY=-2;tileY<=1;++tileY){
                    int occupied=0,expected=0;
                    for(int localX=0;localX<width;++localX)
                        for(int localY=0;localY<width;++localY){
                            auto patch=eco;
                            patch.coord={tileX*width+localX,
                                         tileY*width+localY};
                            const auto observed=startWildlifePopulation(v4,patch);
                            const auto repeated=startWildlifePopulation(v4,patch);
                            const auto otherPopulation=startWildlifePopulation(
                                v4Alternate,patch);
                            samePopulation(observed,repeated);
                            samePopulation(observed,otherPopulation);
                            const bool ocean=deriveMacroSurfaceFacts(v4,patch.coord)
                                .surfaceClass==MacroSurfaceClass::Ocean;
                            if(!ocean &&wildlifePredatorFoundingTerritory(
                                   v4.worldSeed,patch.coord,species))++expected;
                            const int count=wildlifeAliveCount(observed,species);
                            assert(!ocean ||count==0);
                            assert(count==0 || count==2);
                            if(count>0) ++occupied;
                        }
                    assert(expected<=1 &&occupied==expected);
                }
        }
        assert(wildlifePredatorFoundingTerritory(
            v4.worldSeed,{0,0},WildlifeSpecies::Deer));
    }

    // Spatial truth: a predator at the other end of the chunk may not
    // magically kill prey without chasing into range.
    {
        auto distant=startWildlifePopulation(identity,eco);
        distant.animals.erase(std::remove_if(
            distant.animals.begin(),distant.animals.end(),
            [](const WildlifeAnimal& a){
                return a.species!=WildlifeSpecies::Hare
                    &&a.species!=WildlifeSpecies::Wolf;
            }),distant.animals.end());
        // Keep exactly one prey and one predator for this independent check.
        int seenHare=0,seenWolf=0;
        distant.animals.erase(std::remove_if(
            distant.animals.begin(),distant.animals.end(),
            [&](const WildlifeAnimal& animal){
                if(animal.species==WildlifeSpecies::Hare) return ++seenHare>1;
                return ++seenWolf>1;
            }),distant.animals.end());
        assert(distant.animals.size()==2);
        distant.animals[0].position={0,0};
        distant.animals[1].position={31,31};
        const auto preyId=distant.animals[0].id;
        const auto result=stepWildlifeDay(distant,1);
        assert(result.predationDeaths==0);
        assert(std::any_of(distant.animals.begin(),distant.animals.end(),
            [&](const WildlifeAnimal& animal){return animal.id==preyId;}));
    }

    auto tigerFounders=startWildlifePopulation(identity,eco);
    assert(wildlifeAliveCount(tigerFounders,WildlifeSpecies::Tiger)==2);
    auto hourlyA=tigerFounders,hourlyB=tigerFounders;
    int motion=0;
    for(int h=1;h<24;++h){
        const int changed=stepWildlifeHour(hourlyA,h);
        assert(changed==stepWildlifeHour(hourlyB,h));
        motion+=changed; samePopulation(hourlyA,hourlyB);
    }
    assert(motion>0);
    auto a=startWildlifePopulation(identity,eco);
    auto b=startWildlifePopulation(identity,eco);
    auto otherPopulationSeed=startWildlifePopulation(alternativePopulationSeed,eco);
    samePopulation(a,b);
    samePopulation(a,otherPopulationSeed);
    assert(!a.animals.empty());
    assert(a.animals.front().alive);
    assert(a.animals.front().id!=a.animals.back().id);
    const auto before=a;
    assert(!stepWildlifeDay(a,0).advanced);
    assert(!stepWildlifeDay(a,2).advanced);
    samePopulation(a,b);
    const auto first=stepWildlifeDay(a,1);
    const auto firstCopy=stepWildlifeDay(b,1);
    assert(first.advanced && firstCopy.advanced);
    samePopulation(a,b);
    assert(!stepWildlifeDay(a,1).advanced); // no duplicate tick
    samePopulation(a,b);

    std::int64_t births=first.births;
    std::int64_t deaths=first.naturalDeaths+first.predationDeaths;
    for(int day=2;day<=1000;++day){
        auto ra=stepWildlifeDay(a,day);
        auto rb=stepWildlifeDay(b,day);
        assert(ra.advanced && rb.advanced);
        assert(ra.births==rb.births);
        assert(ra.naturalDeaths==rb.naturalDeaths);
        assert(ra.predationDeaths==rb.predationDeaths);
        births+=ra.births;
        deaths+=ra.naturalDeaths+ra.predationDeaths;
        samePopulation(a,b);
        for(std::size_t s=0;s<WildlifeSpeciesCount;++s){
            assert(wildlifeAliveCount(a,static_cast<WildlifeSpecies>(s))
                <=eco.carryingCapacity[s]);
        }
        for(const auto& animal:a.animals){
            assert(animal.alive && animal.hunger01>=0 && animal.hunger01<1);
            assert(animal.position.x>=0 && animal.position.x<WildlifeCellsPerChunk);
            assert(animal.position.y>=0 && animal.position.y<WildlifeCellsPerChunk);
            if(animal.species==WildlifeSpecies::FreshwaterFish){
                assert(animal.position.x==WildlifeCellsPerChunk/2);
                assert(animal.position.y==WildlifeCellsPerChunk/2);
            }
        }
        assert(a.animals.size()<=static_cast<std::size_t>(22+10+3+22+2));
    }
    assert(births>0);
    assert(deaths>0);
    assert(a.animals.size()<=before.animals.size()+static_cast<std::size_t>(births));
    // Explicit in-memory snapshot clone continues with identical identity.
    auto resumed=a;
    auto replay=a;
    for(int day=1001;day<=1100;++day){
        stepWildlifeDay(resumed,day);
        stepWildlifeDay(replay,day);
    }
    samePopulation(resumed,replay);

    WildlifeHabitat unavailable{};
    auto noWorld=startWildlifePopulation(identity,unavailable);
    assert(noWorld.animals.empty());
    assert(!stepWildlifeDay(noWorld,1).advanced);

    // The standalone ECO-A1 model must never create meat without a verified
    // hunt/carcass/inventory pipeline in the future ECO-B phase.
    static_assert(WildlifeSpeciesCount==5);
    return 0;
}
