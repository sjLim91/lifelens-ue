#include <array>
#include <cassert>
#include <cmath>
#include <iostream>
#include <random>
#include <string>

#include "lifelens/InitialPopulation.h"
#include "lifelens/NaturalEcologyLifecycle.h"
#include "lifelens/WebClientBridge.h"

using namespace lifelens;

namespace {

struct PublishedPopulation {
    WorldSeed world;
    PopulationSeed population;
    unsigned draws;
    double firstHunger;
    std::array<const char*,4> names;
    std::array<int,4> birthMinutes;
};

// Original Web v4 (d8afd748), empty population seed, minute 480.
constexpr PublishedPopulation cases[]={
    {42,17597271409816581024ULL,216,0.19227066835688206,{"Joon","Jiho","Yuna","Hayun"},
        {-17560213,-15211361,-16230042,-14867921}},
    {77,13435776804567751572ULL,196,0.23573065676342622,{"Seojun","Minseok","Soyeon","Eunji"},
        {-17485520,-17242798,-14081079,-14187715}},
    {874213954,5901341880753099292ULL,216,0.1702333143742992,{"Seojun","Minseok","Jia","Eunji"},
        {-14866995,-17340776,-18047958,-17160020}}
};

void checkPopulation(const PublishedPopulation& expected)
{
    Simulation sim(expected.world,0,4);
    sim.setupNewGame();
    const auto& world=sim.world();
    assert(world.populationSeed==expected.population);
    assert(world.rng==std::mt19937_64(expected.world));
    assert(world.characters.size()==4 && sim.relationships().size()==12);
    assert(std::abs(world.characters.front().needs.hunger-expected.firstHunger)<1e-15);
    for(std::size_t i=0;i<4;++i){
        const auto& person=world.characters[i];
        assert(person.id==i+1 && person.name==expected.names[i]);
        assert(person.sex==(i<2?Sex::Male:Sex::Female));
        assert(person.birthMinute==expected.birthMinutes[i]);
    }

    // The first familiarity draws follow both shuffles and all four people.
    std::mt19937_64 cursor(expected.population);
    cursor.discard(expected.draws);
    for(const auto& relation:sim.relationships().all()){
        assert(relation.familiarity==0.04*FounderRandomV4::unit(cursor));
        assert(relation.commitment==0.0 && relation.romanticInterest==0.0);
    }
}

void checkSeedIsolation()
{
    // Explicit populations follow their own seed, even in a different world.
    Simulation other(77,cases[0].population,4);
    other.setupNewGame();
    assert(other.world().rng==std::mt19937_64(77));
    assert(other.world().characters.size()==4);
    for(std::size_t i=0;i<4;++i){
        const auto& person=other.world().characters[i];
        assert(person.name==cases[0].names[i]);
        assert(person.birthMinute==cases[0].birthMinutes[i]);
    }

    // A v4 correction must not migrate older versions on NEW GAME.
    for(const auto version:{1u,2u,3u}){
        Simulation older(42,0,version);
        older.setupNewGame();
        std::mt19937_64 rng(cases[0].population);
        const auto original=generateInitialFounders(rng,older.world().minute);
        assert(older.world().characters.size()==original.size());
        for(std::size_t i=0;i<original.size();++i){
            const auto& person=older.world().characters[i];
            assert(person.name==original[i].name && person.birthMinute==original[i].birthMinute);
            assert(person.needs.hunger==original[i].needs.hunger);
        }
    }
}

void checkFirstSnowDivergence()
{
    // Exact Web v4 depth at the first differing ecology tick, before
    // either transient difference melts away. Start at minute 480.
    Simulation a(42,0,4),b(77,0,4);
    a.setupNewGame();
    b.setupNewGame();
    a.runMinutes(1150);
    b.runMinutes(1510);
    assert(snowDepthAt(a.world(),{-17,-33})==0x1.53a993bcaa02ap-16);
    assert(snowDepthAt(b.world(),{25,32})==0x1.b94f822d6c08cp-14);
}

void emitReplay(const std::string& start,bool longRun)
{
    WebClientBridge replay;
    assert(replay.restoreSnapshotBase64(start));
    int elapsed=0;
    // Bracket the first snowpack differences, the day-1440 belief display
    // ties and the reported 874213954 belief display window. Never reload
    // between samples.
    std::cout<<",\"replay\":[";
    for(int minute:{1149,1150,1509,1510,2186,2187,2430,2431,3160,3161,4025,4026,8261,8262,10080,43200,144000,525600}){
        if(!longRun && minute>10080) break;
        replay.runMinutes(minute-elapsed);
        const auto snapshot=replay.saveSnapshotBase64();
        assert(!snapshot.empty());
        if(elapsed) std::cout<<',';
        std::cout<<"{\"elapsed\":"<<minute<<",\"save\":\""<<snapshot<<"\"";
        if(minute==3160 || minute==3161 || minute==4025 || minute==4026)
            std::cout<<",\"residents\":"<<replay.residentsJson();
        std::cout<<"}";
        elapsed=minute;
    }
    std::cout<<']';
}

void checkReplay(const PublishedPopulation& expected,bool emit,bool longRun)
{
    const auto seed=std::to_string(expected.world);
    WebClientBridge fresh,restored;
    assert(fresh.newGame(seed,"",4));
    const auto start=fresh.saveSnapshotBase64();
    const auto people=fresh.residentsJson();
    assert(restored.newGame(seed,std::to_string(expected.population),4));
    assert(restored.saveSnapshotBase64()==start);
    assert(restored.restoreSnapshotBase64(start));
    assert(restored.residentsJson()==people);
    fresh.runMinutes(1440);
    restored.runMinutes(1440);
    const auto day=restored.saveSnapshotBase64();
    assert(!day.empty() && day==fresh.saveSnapshotBase64());

    if(emit){
        std::cout<<"{\"seed\":\""<<seed<<"\",\"start\":\""<<start<<"\",\"people\":"<<people
                 <<",\"day\":\""<<day<<"\",\"overview\":"<<restored.worldOverviewJson()
                 <<",\"after\":"<<restored.residentsJson();
        emitReplay(start,longRun);
        std::cout<<"}\n";
    }
}

} // namespace

int main(int argc,char** argv)
{
    checkSeedIsolation();
    checkFirstSnowDivergence();
    const bool longRun=argc==2 && std::string(argv[1])=="--long-jsonl";
    const bool emit=longRun || (argc==2 && std::string(argv[1])=="--jsonl");
    for(const auto& expected:cases){
        checkPopulation(expected);
        checkReplay(expected,emit,longRun);
    }
}
