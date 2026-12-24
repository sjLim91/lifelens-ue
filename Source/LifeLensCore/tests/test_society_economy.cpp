#include "lifelens/CivilizationSnapshotCodec.h"
#include <limits>
#include <cassert>
#include <iostream>

#include "lifelens/CivilizationDecision.h"
#include "lifelens/SocietyEconomy.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

static Character makeResident(CharacterId id)
{
    Character c;
    c.id=id;
    c.name="Resident"+std::to_string(id);
    c.alive=true;
    c.civilization.character=id;
    c.civilization.gatheringSkill=0.10;
    c.civilization.craftingSkill=0.10;
    c.civilization.learningSkill=0.10;
    c.personality.curiosity=0.10;
    c.personality.patience=0.10;
    c.personality.adaptability=0.10;
    c.personality.conscientiousness=0.10;
    c.personality.empathy=0.10;
    c.personality.sociability=0.10;
    c.personality.agreeableness=0.10;
    c.personality.orderliness=0.10;
    return c;
}

static void verifyExchangeReceiverHeadroom()
{
    constexpr int MaxUnits=std::numeric_limits<int>::max();
    constexpr auto Kind=ItemKind::RawMaterial;
    constexpr auto Given=MaterialKind::Wood;
    constexpr auto Received=MaterialKind::Stone;
    const auto identicalStacks=[](const Inventory& a,const Inventory& b) {
        if(a.stacks().size()!=b.stacks().size()) return false;
        for(std::size_t i=0;i<a.stacks().size();++i){
            const auto& from=a.stacks()[i];
            const auto& to=b.stacks()[i];
            if(from.kind!=to.kind || from.material!=to.material || from.quantity!=to.quantity
               || from.quality!=to.quality || from.durability!=to.durability) return false;
        }
        return true;
    };
    // All starting stacks satisfy the exact persisted stock contract.
    // Cover overflow in either receiver and across two valid qualities.
    for(int lane=0;lane<4;++lane){
        Character first,second;
        first.id=1; second.id=2;
        auto& a=first.civilization.inventory;
        auto& b=second.civilization.inventory;
        a.add({Kind,Given,10,.8,1});
        b.add({Kind,Received,10,.8,1});
        if(lane==0) b.add({Kind,Given,MaxUnits,.8,1});
        if(lane==1) a.add({Kind,Received,MaxUnits,.8,1});
        if(lane==2){
            b.add({Kind,Given,MaxUnits-7,.8,1});
            b.add({Kind,Given,7,.65,1});
        }
        if(lane==3) b.add({Kind,Given,MaxUnits-1,.8,1});
        const auto beforeA=a,beforeB=b;
        assert(validateInventoryState(a) && validateInventoryState(b));
        const SocietyExchangePlan plan{first.id,second.id,Given,Received,1,.8};
        const auto executed=executeMutualExchange(first,second,plan);
        assert(executed==(lane==3));
        assert(validateInventoryState(a) && validateInventoryState(b));
        if(!executed){
            assert(identicalStacks(a,beforeA) && identicalStacks(b,beforeB));
        }else{
            assert(a.count(Kind,Given)==9 && a.count(Kind,Received)==1);
            assert(b.count(Kind,Given)==MaxUnits && b.count(Kind,Received)==9);
            assert(b.stacks().size()==beforeB.stacks().size());
            assert(b.stacks()[1].quality==.8 && b.stacks()[1].durability==1);
        }
    }
}

static void verifyLocalBarterBonusesOnce()
{
    struct Case { double trust; bool partners,network,expected; };
    const std::array<Case,7> cases{{
        {0.20,false,false,false},
        {0.20,true,false,false}, // .536+.08=.616, not .696
        {0.40,false,true,false}, // .568+.05=.618, not .668
        {0.55,true,false,true},
        {0.80,false,true,true},
        {0.20,true,true,true},
        {1.00,false,false,true},
    }};
    constexpr auto kind=ItemKind::RawMaterial;
    constexpr auto wood=MaterialKind::Wood,stone=MaterialKind::Stone;

    for(const auto& lane:cases){
        Simulation sim(19991);
        sim.setupSocialDemo();
        sim.world().minute=419;
        auto& a=sim.world().characters[0];
        auto& b=sim.world().characters[1];
        const auto first=a.id,second=b.id;
        // Keep the pair co-located and neither travelling or physically
        // committed. Advance the real scheduler through its hourly exchange.
        a.needs=b.needs={0.01,0.01,0.01,0.01,0.01};
        sim.relationships().getOrCreate(first,second).trust=lane.trust;
        sim.relationships().getOrCreate(second,first).trust=lane.trust;
        auto& aStock=a.civilization.inventory;
        auto& bStock=b.civilization.inventory;
        aStock.add({kind,wood,10,0.7,1.0});
        bStock.add({kind,stone,10,0.7,1.0});

        const auto exchange=bestMutualExchangePlan(a,b,sim.relationships());
        assert(exchange.valid() && exchange.firstGives==wood
               && exchange.secondGives==stone);
        if(lane.partners){
            for(int minute:{390,391}){
                assert(executeMutualExchange(a,b,exchange));
                assert(registerSocietyExchangeFact(
                    sim.socialKnowledge(),a,b,exchange,minute,sim.world().seed));
                // Stage the same independent present-day stocks after the
                // historical receipts; all cases test the same reserves.
                assert(aStock.remove(kind,stone,1) && bStock.remove(kind,wood,1));
                aStock.add({kind,wood,1,0.7,1.0});
                bStock.add({kind,stone,1,0.7,1.0});
            }
            assert(registerSocietyTradePartnershipIfQualified(
                sim.socialKnowledge(),a,b,392,sim.world().seed));
        }
        if(lane.network){
            for(Character* member:{&a,&b})
                assert(registerSocietyInstitutionMembership(sim.socialKnowledge(),
                    *member,SocietyInstitutionKind::ExchangeNetwork,392,sim.world().seed));
        }
        const double adjusted=exchange.score
            +(lane.partners ? 0.08 : 0.0)+(lane.network ? 0.05 : 0.0);
        assert((adjusted>=0.66)==lane.expected);
        const int previous=societyExchangePairCount(
            sim.socialKnowledge(),first,second);

        std::string error;
        std::vector<std::uint8_t> before,actual,replayed;
        SimulationStateSnapshot checkpoint;
        assert(encodeSimulationSnapshot(sim.captureSnapshot(),before,&error));
        assert(decodeSimulationSnapshot(before,checkpoint,&error));
        Simulation replay(1);
        assert(replay.restoreSnapshot(checkpoint,&error));
        sim.step();
        replay.step();

        const int transferred=lane.expected?1:0;
        assert(societyExchangePairCount(sim.socialKnowledge(),first,second)
            ==previous+transferred);
        assert(aStock.count(kind,wood)==10-transferred
            && aStock.count(kind,stone)==transferred
            && bStock.count(kind,wood)==transferred
            && bStock.count(kind,stone)==10-transferred);
        assert(encodeSimulationSnapshot(sim.captureSnapshot(),actual,&error));
        assert(encodeSimulationSnapshot(replay.captureSnapshot(),replayed,&error));
        assert(actual==replayed);
    }
}

int main()
{
    verifyLocalBarterBonusesOnce();
    verifyExchangeReceiverHeadroom();
    Character farmer=makeResident(1);
    farmer.personality.conscientiousness=0.95;
    farmer.personality.patience=0.95;
    farmer.civilization.knowledge.learn(
        TechniqueId::Cultivation,KnowledgeLevel::Mastered,0.98);
    for(int i=0;i<8;++i){
        farmer.civilization.knowledge.recordSuccessfulUse(
            TechniqueId::Cultivation);
    }
    const ResidentSocietyStatus farmerStatus=
        observeResidentSocietyStatus(farmer);
    assert(farmerStatus.role==SocietyRole::Farmer);
    assert(farmerStatus.roleStrength01>=0.50);

    World demandWorld(7001);
    demandWorld.characters.clear();
    demandWorld.storageSites.clear();
    demandWorld.facilities.clear();
    for(CharacterId id=10;id<14;++id){
        demandWorld.characters.push_back(makeResident(id));
    }
    const SocietyDemandSignal hungryFood=
        observeSocietyMaterialDemand(
            demandWorld,MaterialKind::PlantFood);
    assert(hungryFood.desiredUnits==24);
    assert(hungryFood.availableUnits==0);
    assert(hungryFood.demand01>0.99);

    demandWorld.characters[0].civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::PlantFood,24,0.8,1.0});
    const SocietyDemandSignal stockedFood=
        observeSocietyMaterialDemand(
            demandWorld,MaterialKind::PlantFood);
    assert(stockedFood.deficitUnits==0);
    assert(stockedFood.demand01==0.0);

    Character crafter=makeResident(20);
    crafter.civilization.craftingSkill=1.0;
    crafter.personality.conscientiousness=1.0;
    crafter.personality.patience=0.9;
    crafter.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::PlantFood,6,0.8,1.0});

    Character hungry=makeResident(21);
    hungry.needs.hunger=0.95;
    hungry.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Wood,6,0.6,1.0});

    RelationshipBook relationships;
    relationships.getOrCreate(crafter.id,hungry.id).trust=0.75;
    relationships.getOrCreate(hungry.id,crafter.id).trust=0.75;

    const SocietyExchangePlan plan=
        bestMutualExchangePlan(crafter,hungry,relationships);
    assert(plan.valid());
    assert(plan.firstGives==MaterialKind::PlantFood);
    assert(plan.secondGives==MaterialKind::Wood);

    // A trip may outlast the assumptions used to choose its barter. Here
    // rising hunger reserves the last three units before the saved plan runs.
    Character traveler=crafter;
    Character tradePartner=hungry;
    auto& travelerStock=traveler.civilization.inventory;
    auto& partnerStock=tradePartner.civilization.inventory;
    traveler.needs.hunger=0.1;
    assert(travelerStock.remove(ItemKind::RawMaterial,MaterialKind::PlantFood,3));
    const auto savedPlan=bestMutualExchangePlan(traveler,tradePartner,relationships);
    assert(savedPlan.valid());
    assert(savedPlan.firstGives==MaterialKind::PlantFood);
    assert(savedPlan.secondGives==MaterialKind::Wood);
    assert(savedPlan.quantityEach==1);
    assert(residentExchangeReserve(traveler,MaterialKind::PlantFood)==2);

    traveler.needs.hunger=0.8;
    assert(residentExchangeReserve(traveler,MaterialKind::PlantFood)==3);
    assert(!executeMutualExchange(traveler,tradePartner,savedPlan));
    const SocietyExchangePlan reversedSavedPlan{
        savedPlan.second,savedPlan.first,savedPlan.secondGives,savedPlan.firstGives,
        savedPlan.quantityEach,savedPlan.score};
    assert(!executeMutualExchange(tradePartner,traveler,reversedSavedPlan));
    assert(travelerStock.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==3);
    assert(travelerStock.count(ItemKind::RawMaterial,MaterialKind::Wood)==0);
    assert(partnerStock.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==0);
    assert(partnerStock.count(ItemKind::RawMaterial,MaterialKind::Wood)==6);

    // If stock again covers the personal reserve, the same agreement can
    // execute normally, without inventing units or changing the given terms.
    travelerStock.add({ItemKind::RawMaterial,MaterialKind::PlantFood,1,0.8,1.0});
    assert(executeMutualExchange(traveler,tradePartner,savedPlan));
    assert(travelerStock.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==3);
    assert(travelerStock.count(ItemKind::RawMaterial,MaterialKind::Wood)==1);
    assert(partnerStock.count(ItemKind::RawMaterial,MaterialKind::PlantFood)==1);
    assert(partnerStock.count(ItemKind::RawMaterial,MaterialKind::Wood)==5);

    const int crafterFoodBefore=crafter.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood);
    const int crafterWoodBefore=crafter.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Wood);
    assert(executeMutualExchange(crafter,hungry,plan));
    assert(crafter.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::PlantFood)
        ==crafterFoodBefore-1);
    assert(crafter.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Wood)
        ==crafterWoodBefore+1);

    SocialKnowledgeBook history;
    assert(registerSocietyExchangeFact(
        history,crafter,hungry,plan,600,7001)!=nullptr);
    assert(societyExchangeFactCount(history)==1);
    assert(history.receipts().size()==2);

    SocietyExchangePlan secondPlan=plan;
    assert(registerSocietyExchangeFact(
        history,crafter,hungry,secondPlan,660,7001)!=nullptr);
    assert(societyExchangeFactCount(history)==2);

    World societyWorld(7002);
    societyWorld.characters.clear();
    societyWorld.storageSites.clear();
    societyWorld.facilities.clear();
    societyWorld.characters.push_back(crafter);
    societyWorld.characters.push_back(hungry);
    StorageSite storage;
    storage.id=1;
    storage.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::PlantFood,5,0.8,1.0});
    societyWorld.storageSites.push_back(storage);

    const SocietyWorldObservation observation=
        buildSocietyWorldObservation(societyWorld,history);
    assert(observation.exchangeFactCount==2);
    bool exchangeNetwork=false;
    bool storageCommons=false;
    for(const auto& institution:observation.institutions){
        if(institution.kind==SocietyInstitutionKind::ExchangeNetwork){
            exchangeNetwork=institution.active;
        }
        if(institution.kind==SocietyInstitutionKind::StorageCommons){
            storageCommons=institution.active;
        }
    }
    assert(exchangeNetwork);
    assert(storageCommons);

    Character forager=makeResident(30);
    forager.civilization.gatheringSkill=1.0;
    forager.personality.curiosity=0.9;
    forager.personality.patience=0.9;
    CivilizationUtilityDecision gather;
    gather.intent=CivilizationIntent::Gather;
    gather.material=MaterialKind::Wood;
    gather.utility=0.40;
    const CivilizationUtilityDecision boosted=
        applySocietyRoleAndDemandUtility(
            demandWorld,forager,gather);
    assert(boosted.utility>gather.utility);

    std::cout<<"society economy foundation passed\n";
    return 0;
}
