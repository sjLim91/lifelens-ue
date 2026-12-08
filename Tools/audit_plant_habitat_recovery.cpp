#include "lifelens/NaturalEcologyLifecycle.h"
#include "lifelens/CivilizationDecision.h"
#include "lifelens/CoreNavigation.h"
#include "lifelens/WildlifeEcology.h"
#include <array>
#include <cmath>
#include <iostream>
#include <stdexcept>
using namespace lifelens;
#define CHECK(expr) do { if (!(expr)) throw std::runtime_error(#expr); } while(false)
struct Sample { WorldSeed seed=0; ResourceNode node; };
static void ledger(const ResourceNode& node) {
    CHECK(0 <= node.quantity && node.quantity <= node.maxQuantity);
    if (node.material != MaterialKind::Wood) return;
    int stock=0, capacity=0;
    CHECK(node.trees.size()==8);
    for (const auto& tree:node.trees) {
        CHECK(0<=tree.remainingWood && tree.remainingWood<=tree.capacity);
        stock+=tree.remainingWood; capacity+=tree.capacity;
    }
    CHECK(stock==node.quantity && capacity==node.maxQuantity);
}
static int pressure(World& world, WildlifeSpecies species) {
    const auto& node=world.resourceNodes.front();
    WildlifePopulation population;
    population.worldSeed=world.seed;
    population.generationVersion=world.generationVersion;
    population.habitat.coord=chunkCoordForGrid(node.pos);
    WildlifeAnimal grazer;
    grazer.species=species; grazer.position=node.pos;
    return wildlifeConsumePlants(population,grazer,world.resourceNodes,world.minute);
}
static int recover(const Sample& sample) {
    const auto kind=sample.node.material;
    const bool wood=kind==MaterialKind::Wood;
    World calm{sample.seed,0,4}, pressured{sample.seed,0,4};
    // Treatment edits stock only via the existing Core actions.
    calm.resourceNodes={sample.node}; pressured.resourceNodes={sample.node};
    auto& c=calm.resourceNodes.front(); auto& p=pressured.resourceNodes.front();
    const int start=sample.node.quantity;
    CHECK(start==sample.node.maxQuantity && sample.node.regenerationPerDay>3);
    constexpr int day=SimulationMinutesPerDay;
    calm.minute=pressured.minute=219*day;
    advanceNaturalEcology(calm); advanceNaturalEcology(pressured);
    const double fullFruit=c.fruit01;
    ledger(c); ledger(p);
    IndividualCivilizationState resident; resident.character=1; resident.gatheringSkill=.5;
    const int grazing0=pressure(pressured,wood?WildlifeSpecies::Deer:WildlifeSpecies::Hare);
    CHECK(grazing0==(wood?0:1));
    CHECK(p.quantity==start-grazing0);
    const auto debit=gatherResource(resident,p,start+100);
    CHECK(debit.quantity+grazing0==start && p.quantity==0);
    CHECK(resident.inventory.count(ItemKind::RawMaterial,kind)==debit.quantity);
    ledger(p);
    advanceNaturalEcology(pressured);
    CHECK(p.quantity==0 && p.fruit01==0 && p.flower01==0);
    if (wood) for (const auto& tree:p.trees) {
        CHECK(tree.remainingWood==0 && tree.felledMinute==219*day);
    }
    int consumed=grazing0, grown=0, recoveringDays=0;
    for (int i=1; i<=64; ++i) {
        calm.minute=pressured.minute=(219+i)*day;
        advanceNaturalEcology(calm); advanceNaturalEcology(pressured);
        const int before=p.quantity;
        regenerateCivilizationEnvironment(calm);
        regenerateCivilizationEnvironment(pressured);
        const int delta=p.quantity-before;
        CHECK(delta==std::min(p.regenerationPerDay,p.maxQuantity-before));
        CHECK(c.quantity==start);
        grown+=delta;
        if (i==1 && wood) {
            CHECK(p.trees.front().generation==1 && p.trees.front().bornMinute==pressured.minute);
            const int bite=pressure(pressured,WildlifeSpecies::Deer);
            CHECK(bite==3); consumed+=bite;
        }
        CHECK(start+grown==p.quantity+debit.quantity+consumed);
        CHECK(resident.inventory.count(ItemKind::RawMaterial,kind)==debit.quantity);
        ledger(p);
        if(p.quantity==p.maxQuantity){recoveringDays=i;break;}
    }
    CHECK(recoveringDays>0 && grown==debit.quantity+consumed);
    const auto chunk=chunkCoordForGrid(sample.node.pos);
    const double temperature=deriveDynamicEnvironment(calm.genesisIdentity(),chunk,219*day).airTemperatureC;
    std::cout << sample.seed << ',' << chunk.x << ',' << chunk.y << ',' << static_cast<int>(kind)
              << ',' << start << ',' << temperature << ',' << fullFruit << ',' << debit.quantity
              << ',' << consumed << ',' << grown << ',' << recoveringDays << '\n';
    return recoveringDays;
}
int main(){
    const std::array<MaterialKind,3> kinds={MaterialKind::PlantFood,MaterialKind::Fiber,MaterialKind::Wood};
    const std::array<WorldSeed,3> seeds={77ULL,874213955ULL,16616437913577436908ULL};
    std::array<Sample,3> low{}, high{};
    for(const auto seed:seeds){
        World habitat{seed,0,4}; habitat.resourceNodes.clear();
        const auto center=habitat.establishInitialStartRegion().region.coord;
        for(int y=-1;y<=1;++y) for(int x=-1;x<=1;++x)
            habitat.materializeNaturalChunk({center.x+x,center.y+y});
        for(const auto& node:habitat.resourceNodes){
            if(!coreGroundTraversable(habitat,node.pos)) continue;
            for(std::size_t i=0;i<kinds.size();++i) if(node.material==kinds[i]){
                if(!low[i].seed || node.quantity<low[i].node.quantity) low[i]={seed,node};
                if(!high[i].seed || node.quantity>high[i].node.quantity) high[i]={seed,node};
            }
        }
    }
    std::cout << "seed,chunk_x,chunk_y,material,capacity,fruit_day_temperature,fruit01,harvested,grazed,recovered,recovery_days\n";
    for(std::size_t i=0;i<kinds.size();++i){
        CHECK(low[i].seed && high[i].seed && low[i].node.quantity<high[i].node.quantity);
        CHECK(low[i].node.id!=high[i].node.id && low[i].node.regenerationPerDay==high[i].node.regenerationPerDay);
        const int small=recover(low[i]), large=recover(high[i]);
        CHECK(small<=large);
    }
}
