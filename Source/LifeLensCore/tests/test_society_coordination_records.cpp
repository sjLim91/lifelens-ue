#include <cassert>
#include <iostream>
#include <limits>

#include "lifelens/CivilizationSnapshotCodec.h"
#include "lifelens/SocialUtility.h"
#include "lifelens/SocietyEconomy.h"
#include "lifelens/Simulation.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

static Character makeAdult(CharacterId id)
{
    Character c;
    c.id=id;
    c.name="Resident"+std::to_string(id);
    c.alive=true;
    c.lifeStage=LifeStage::Adult;
    c.civilization.character=id;
    c.personality.curiosity=0.7;
    c.personality.openness=0.7;
    c.personality.patience=0.7;
    c.personality.conscientiousness=0.7;
    c.personality.orderliness=0.7;
    c.personality.adaptability=0.7;
    c.civilization.gatheringSkill=0.5;
    c.civilization.craftingSkill=0.5;
    c.civilization.learningSkill=0.5;
    return c;
}

static std::vector<std::uint8_t> encodeRecordTest(
    const SimulationStateSnapshot& snapshot)
{
    std::vector<std::uint8_t> bytes;
    std::string error;
    assert(encodeSimulationSnapshot(snapshot,bytes,&error));
    return bytes;
}

static void transmit(
    SocialKnowledgeBook& book,Character& from,Character& to,
    SocialFactId factId,int minute,WorldSeed seed)
{
    const auto statement=book.makeStatement(factId,from.id,minute,seed);
    assert(statement.has_value());
    const auto result=book.receiveStatement(
        *statement,to.id,1.0,to.memory,to.beliefs,minute,seed);
    assert(result.result==StatementReceptionResult::Accepted);
}

static SocialFactId createPaidDiscovery(
    WorldSeed seed,Character& maker,SocialKnowledgeBook& book,int minute)
{
    ExperimentContext trial;
    trial.worldSeed=seed;
    trial.actor=maker.id;
    trial.kind=ExperimentKind::StrikeStone;
    trial.material=MaterialKind::Stone;
    trial.learningSkill=maker.civilization.learningSkill;
    trial.curiosity=maker.personality.curiosity;
    trial.patience=maker.personality.patience;
    const double chance=clampCivilization01(
        experimentBaseChance(trial.kind,trial.material)
        +trial.learningSkill*0.22+trial.curiosity*0.12+trial.patience*0.08);
    // Controlled, reproducible successful paid input, not a natural-rate claim.
    while(civilizationRoll(trial)>=chance) ++trial.attemptIndex;
    maker.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Stone,2,0.5,1.0});
    const auto result=attemptExperiment(
        trial,maker.civilization.inventory,maker.civilization.knowledge);
    assert(result.success &&result.output.kind==ItemKind::SharpFlake
        &&result.output.material==MaterialKind::Stone);
    assert(maker.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Stone)==0);
    const auto* receipt=registerTechniqueOrigin(
        book,maker,result.discovered,minute,result.event.type,seed);
    assert(receipt);
    return receipt->factId;
}

static SocialFactId createPaidCraft(
    WorldSeed seed,Character& maker,SocialKnowledgeBook& book,int minute)
{
    maker.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Flint,2,0.5,1.0});
    const auto result=reproduceTechnique(
        maker.id,TechniqueId::SharpFlake,maker.civilization.inventory,
        maker.civilization.knowledge,maker.civilization.craftingSkill);
    assert(result.success &&result.output.kind==ItemKind::SharpFlake
        &&result.event.type==CivilizationEventType::Crafted);
    assert(maker.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Flint)==0);
    const auto* receipt=registerTechniqueOrigin(
        book,maker,result.event.technique,minute,result.event.type,seed);
    assert(receipt);
    return receipt->factId;
}

static void testDurableRecordKnowledgeAuthority()
{
    // Prepare one supported controlled historical state, including the paid
    // actions and actual receipts required by the existing recordkeeping gate.
    constexpr WorldSeed seed=919292;
    Simulation init(seed);
    init.setupNewGame();
    auto raw=init.captureSnapshot();
    assert(raw.world.characters.size()==4);
    auto& maker=raw.world.characters[0];
    auto& intermediary=raw.world.characters[1];
    auto& other=raw.world.characters[2];
    auto& recorder=raw.world.characters[3];
    auto& book=raw.socialKnowledge;
    raw.world.minute=719;
    raw.world.facilities.clear();
    raw.world.storageSites.clear();

    const auto pos=raw.runtime.at(recorder.id).pos;
    StorageSite storage;
    storage.id=501;
    storage.pos=pos;
    storage.inventory.add({ItemKind::RawMaterial,MaterialKind::Stone,1,0.5,1.0});
    raw.world.storageSites.push_back(storage);
    auto facility=makeFacilityConstructionSite(
        501,FacilityKind::PrimitiveStorage,pos,recorder.id,600);
    for(auto& requirement:facility.requirements){
        requirement.delivered=requirement.required;
    }
    facility.constructionWork=facility.requiredWork;
    assert(activateConstructedFacility(facility,storage.id,600));
    raw.world.facilities.push_back(facility);

    for(auto& peer:raw.world.characters){
        peer.civilization.inventory=Inventory{};
        peer.needs={0.02,0.02,0.02,0.02,0.02};
        auto& runtime=raw.runtime.at(peer.id);
        runtime.goal=Goal::Idle;
        runtime.plan={{ActionType::Idle,0,120}};
        runtime.actionIndex=0;
        runtime.pendingContext.clear();
        runtime.navigationRoute.clear();
        runtime.navigationRouteIndex=0;
        runtime.navigationHasTarget=false;
        runtime.navigationArrived=false;
        runtime.navigationRouteFailed=false;
        runtime.socialActive=false;
        runtime.penaltyUntilMinute=10000;
    }

    const auto target=createPaidDiscovery(seed,maker,book,490);
    std::vector<SocialFactId> otherFacts;
    for(int i=0;i<5;++i){
        otherFacts.push_back(createPaidCraft(seed,maker,book,500+i*10));
    }
    // Actual material debit and existing bilateral exchange receipts.
    intermediary.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Fiber,5,0.6,1.0});
    other.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Flint,5,0.7,1.0});
    const SocietyExchangePlan exchange{
        intermediary.id,other.id,MaterialKind::Fiber,MaterialKind::Flint,1,0.9};
    for(int i=0;i<2;++i){
        assert(executeMutualExchange(intermediary,other,exchange));
        assert(registerSocietyExchangeFact(
            book,intermediary,other,exchange,560+i*10,seed));
    }
    // The same accepted provenance path as the existing rumor/association tests.
    for(int i=0;i<2;++i){
        transmit(book,maker,intermediary,otherFacts[i],590+i*10,seed);
        transmit(book,intermediary,other,otherFacts[i],610+i*10,seed);
        const auto* receipt=book.findReceipt(other.id,otherFacts[i]);
        assert(receipt &&receipt->hopCount()==2);
    }
    const auto* membership=registerSocietyInstitutionMembership(
        book,recorder,SocietyInstitutionKind::StorageCommons,630,seed);
    assert(membership);
    const auto membershipId=membership->id;
    recorder.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Clay,5,0.81,0.93});
    assert(observeCollectiveRecordStage(raw.world,book)
        ==CollectiveRecordStage::ProtoRecordkeeping);

    // Unrecorded target rank remains global, but only among facts actually
    // available to an eligible writer. A known lower-priority fact remains
    // writable, and an unaware higher-ranked writer cannot take precedence.
    struct Scenario {
        bool targetKnown;
        bool material;
        bool priorMembershipRecord;
        bool knownLower;
        bool competing;
        bool competitorKnows;
        bool tie;
        bool noNewMembership;
    };
    const std::array<Scenario,10> cases={{
        {false,false,false,false,false,false,false,false},
        {true,false,false,false,false,false,false,false},
        {false,true,false,false,false,false,false,false},
        {true,true,false,false,false,false,false,false},
        {false,true,true,false,false,false,false,false},
        {false,true,true,false,false,false,false,true},
        {false,true,false,true,false,false,false,false},
        {true,true,false,false,true,false,false,false},
        {true,true,false,false,true,true,false,false},
        {true,true,false,false,true,true,true,false}
    }};
    int scenarioIndex=0;
    for(const Scenario& scenario:cases){
        auto state=raw;
        auto& writer=state.world.characters[3];
        auto& competitor=state.world.characters[2];
        auto& receipts=state.socialKnowledge;
        if(scenario.targetKnown)transmit(receipts,state.world.characters[0],writer,target,650,seed);
        if(scenario.knownLower)transmit(receipts,state.world.characters[0],writer,otherFacts[0],651,seed);
        if(!scenario.material)assert(writer.civilization.inventory.remove(ItemKind::RawMaterial,MaterialKind::Clay,5));
        if(scenario.priorMembershipRecord){
            // Already-paid historical record of the known membership. A
            // newly joined institution can later supply a legitimate receipt.
            const auto* known=receipts.findFact(membershipId);
            assert(known && receipts.findReceipt(writer.id,membershipId));
            writer.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Clay,1,.81,.93});
            assert(writer.civilization.inventory.remove(ItemKind::RawMaterial,MaterialKind::Clay,1));
            writer.civilization.inventory.add({ItemKind::RecordTablet,MaterialKind::Clay,1,.72,.92});
            assert(registerSocietyDurableRecordFact(
                receipts,writer,*known,MaterialKind::Clay,660,seed));
        }
        if(scenario.noNewMembership){
            // Still a historical member, but not eligible to gain a new
            // institution receipt in this particular scheduling pass.
            writer.civilization.gatheringSkill=0.0;
            writer.civilization.craftingSkill=0.0;
            writer.civilization.learningSkill=0.0;
            writer.personality.curiosity=0.0;
            writer.personality.patience=0.0;
            writer.personality.adaptability=0.0;
            writer.personality.conscientiousness=0.0;
            writer.personality.orderliness=0.0;
            writer.personality.empathy=0.0;
            writer.personality.agreeableness=0.0;
            writer.personality.sociability=0.0;
            writer.health.careKnowledge01=0.0;
            assert(observeResidentSocietyStatus(writer).role==SocietyRole::Generalist);
        }
        if(scenario.competing){
            assert(registerSocietyInstitutionMembership(receipts,competitor,SocietyInstitutionKind::StorageCommons,632,seed));
            competitor.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Clay,5,.81,.93});
            if(scenario.competitorKnows)transmit(receipts,state.world.characters[0],competitor,target,652,seed);
            if(scenario.tie){
                competitor.personality=writer.personality;
                competitor.civilization.gatheringSkill=writer.civilization.gatheringSkill;
                competitor.civilization.craftingSkill=writer.civilization.craftingSkill;
                competitor.civilization.learningSkill=writer.civilization.learningSkill;
                competitor.health.careKnowledge01=writer.health.careKnowledge01;
                assert(observeResidentSocietyStatus(competitor).role==observeResidentSocietyStatus(writer).role);
            }else{
                competitor.civilization.learningSkill=1.0;
                competitor.personality.conscientiousness=1.0;
                competitor.personality.orderliness=1.0;
                writer.civilization.learningSkill=0.1;
                writer.personality.conscientiousness=0.1;
                writer.personality.orderliness=0.1;
            }
        }
        const auto start=encodeRecordTest(state);
        SimulationStateSnapshot parsed;std::string error;
        assert(decodeSimulationSnapshot(start,parsed,&error));
        Simulation control(seed),replay(seed);
        assert(control.restoreSnapshot(parsed,&error));
        assert(replay.restoreSnapshot(parsed,&error));
        const auto before=control.captureSnapshot();
        assert(encodeRecordTest(before)==start);
        assert(before.socialKnowledge.hasReceipt(writer.id,target)==scenario.targetKnown);

        SocialFactId expectedTarget=0;
        CharacterId expectedAuthor=0;
        if(scenario.material){
            if(scenario.targetKnown){
                expectedTarget=target;
                expectedAuthor=scenario.competing &&scenario.competitorKnows
                    ?competitor.id:writer.id;
            }else if(scenario.knownLower){
                expectedTarget=otherFacts[0];expectedAuthor=writer.id;
            }else if(!scenario.priorMembershipRecord){
                expectedTarget=membershipId;expectedAuthor=writer.id;
            }
        }
        control.step();replay.step();
        const auto after=control.captureSnapshot();
        assert(encodeRecordTest(after)==encodeRecordTest(replay.captureSnapshot()));
        assert(after.world.minute==720);
        const bool newlyJoined=scenario.priorMembershipRecord
            &&!scenario.noNewMembership;
        if(newlyJoined){
            // Institution formation occurs earlier in the same minute.
            // A genuine new membership receipt is an accessible lower fact.
            for(const auto& fact:after.socialKnowledge.facts()){
                if(fact.subject==writer.id &&fact.eventMinute==720
                   &&fact.proposition==societyInstitutionMembershipProposition(
                        SocietyInstitutionKind::ProductionNetwork)){
                    assert(expectedTarget==0);
                    expectedTarget=fact.id;
                    expectedAuthor=writer.id;
                }
            }
            assert(expectedTarget!=0
                &&!before.socialKnowledge.findReceipt(writer.id,expectedTarget));
        }
        assert(after.socialKnowledge.hasReceipt(writer.id,target)==scenario.targetKnown);
        assert(societyFactAlreadyDurablyRecorded(after.socialKnowledge,target)
               ==(expectedTarget==target));
        int newRecords=0;
        for(const auto& record:after.socialKnowledge.facts()){
            if(!isSocietyDurableRecordFact(record)||record.eventMinute!=720)continue;
            ++newRecords;
            if(expectedTarget==0 || record.subject!=expectedAuthor
               || record.proposition!="durable-record:"+std::to_string(expectedTarget)){
                std::cerr<<"record scenario "<<scenarioIndex<<" expected target "
                    <<expectedTarget<<" author "<<expectedAuthor<<" got "
                    <<record.proposition<<" author "<<record.subject<<'\n';
            }
            assert(expectedTarget!=0 &&record.subject==expectedAuthor);
            assert(record.proposition=="durable-record:"+std::to_string(expectedTarget));
            const auto* actualReceipt=after.socialKnowledge.findReceipt(
                record.subject,expectedTarget);
            assert(actualReceipt &&actualReceipt->learnedMinute<=record.eventMinute);
            if(!newlyJoined){
                assert(before.socialKnowledge.findReceipt(record.subject,expectedTarget));
            }else{
                assert(actualReceipt->learnedMinute==720
                    &&actualReceipt->source==MemorySource::DirectWitness);
            }
        }
        assert(newRecords==(expectedTarget!=0?1:0));
        for(std::size_t i=0;i<before.world.characters.size();++i){
            const auto& old=before.world.characters[i];
            const auto& now=after.world.characters[i];
            const auto& a=old.civilization.inventory;
            const auto& b=now.civilization.inventory;
            const int payment=old.id==expectedAuthor?1:0;
            assert(b.count(ItemKind::RawMaterial,MaterialKind::Clay)==
                   a.count(ItemKind::RawMaterial,MaterialKind::Clay)-payment);
            assert(b.count(ItemKind::RecordTablet,MaterialKind::Clay)==
                   a.count(ItemKind::RecordTablet,MaterialKind::Clay)+payment);
        }
        ++scenarioIndex;
    }
}

// K05 A-2 same-class stock sums: a valid stack, resident, storage or node
// may hold up to INT_MAX units. Aggregates across them must saturate instead
// of wrapping negative, and demand subtraction must not overflow when the
// saturated stock is combined with the uncovered demand.
static void testStockAggregateSaturation()
{
    const int ceiling=std::numeric_limits<int>::max();
    const GridPos anchor{64,64};

    Inventory splitFood;
    splitFood.add(
        {ItemKind::RawMaterial,MaterialKind::PlantFood,1500000000,0.50,1.0});
    splitFood.add(
        {ItemKind::RawMaterial,MaterialKind::PlantFood,1500000000,0.90,1.0});
    assert(inventoryUnitCount(splitFood)==ceiling);

    {
        World world(1);
        world.characters.clear();
        world.resourceNodes.clear();
        world.storageSites.clear();
        world.facilities.clear();
        StorageSite first; first.id=1; first.pos={anchor.x+1,anchor.y};
        first.inventory.add(
            {ItemKind::RawMaterial,MaterialKind::Wood,ceiling,0.60,1.0});
        StorageSite second; second.id=2; second.pos={anchor.x+2,anchor.y};
        second.inventory.add(
            {ItemKind::RawMaterial,MaterialKind::Wood,ceiling,0.60,1.0});
        world.storageSites={first,second};
        assert(storageCountForMaterial(world,MaterialKind::Wood)==ceiling);
        assert(storageCountForMaterialNear(
            world,MaterialKind::Wood,anchor)==ceiling);

        Character holder=makeAdult(3);
        holder.civilization.inventory.add(
            {ItemKind::RawMaterial,MaterialKind::Wood,ceiling,0.60,1.0});
        Character secondHolder=makeAdult(4);
        secondHolder.civilization.inventory.add(
            {ItemKind::RawMaterial,MaterialKind::Wood,ceiling,0.60,1.0});
        world.characters={holder,secondHolder};
        assert(worldItemCount(
            world,holder,ItemKind::RawMaterial,MaterialKind::Wood)==ceiling);
        assert(settlementCarriedMaterialCount(
            world,MaterialKind::Wood)==ceiling);
    }

    {
        World world(1);
        world.characters.clear();
        world.resourceNodes.clear();
        world.storageSites.clear();
        world.facilities.clear();
        Character self=makeAdult(5);
        self.civilization.inventory.add(
            {ItemKind::SimpleContainer,MaterialKind::Unknown,ceiling,0.5,1.0});
        StorageSite storage; storage.id=1; storage.pos={anchor.x+1,anchor.y};
        storage.inventory.add(
            {ItemKind::SimpleContainer,MaterialKind::Unknown,ceiling,0.5,1.0});
        world.storageSites={storage};
        assert(settlementContainerCapitalAtPosition(
            world,self,anchor)==ceiling);
    }

    {
        World world(1);
        world.characters.clear();
        world.resourceNodes.clear();
        world.storageSites.clear();
        world.facilities.clear();
        ResourceNode near; near.id=1; near.material=MaterialKind::Stone;
        near.quantity=ceiling; near.maxQuantity=ceiling; near.pos=anchor;
        ResourceNode farther; farther.id=2; farther.material=MaterialKind::Stone;
        farther.quantity=ceiling; farther.maxQuantity=ceiling;
        farther.pos={anchor.x+1,anchor.y};
        world.resourceNodes={near,farther};
        assert(knownNaturalResourceUnits(world,MaterialKind::Stone)==ceiling);
        assert(localNaturalResourceUnits(
            world,MaterialKind::Stone,anchor)==ceiling);
    }

    {
        World world(1);
        world.characters.clear();
        world.resourceNodes.clear();
        world.storageSites.clear();
        world.facilities.clear();
        ConstructedFacility shelter; shelter.id=1;
        shelter.kind=FacilityKind::SleepingPlace;
        shelter.state=FacilityState::UnderConstruction;
        shelter.pos={anchor.x+3,anchor.y};
        shelter.requirements.push_back({MaterialKind::Wood,5,0});
        world.facilities.push_back(shelter);
        Character self=makeAdult(6);
        self.civilization.inventory.add(
            {ItemKind::RawMaterial,MaterialKind::Wood,ceiling,0.60,1.0});
        StorageSite storage; storage.id=1; storage.pos={anchor.x+1,anchor.y};
        storage.inventory.add(
            {ItemKind::RawMaterial,MaterialKind::Wood,ceiling,0.60,1.0});
        world.storageSites.push_back(storage);
        world.characters.push_back(self);
        assert(settlementUncoveredMaterialDemand(
            world,MaterialKind::Wood)==0);
        assert(residentUncoveredCommittedMaterialDemandAtPosition(
            world,self,MaterialKind::Wood,anchor)==0);
        assert(residentUncoveredCommittedMaterialDemand(
            world,self,MaterialKind::Wood)==0);
    }

    {
        World world(1);
        world.characters.clear();
        world.resourceNodes.clear();
        world.storageSites.clear();
        world.facilities.clear();
        Character first=makeAdult(7);
        first.civilization.inventory.add(
            {ItemKind::RawMaterial,MaterialKind::Wood,ceiling,0.60,1.0});
        Character second=makeAdult(8);
        second.civilization.inventory.add(
            {ItemKind::RawMaterial,MaterialKind::Wood,ceiling,0.60,1.0});
        world.characters={first,second};
        assert(societyWorldMaterialUnits(world,MaterialKind::Wood)==ceiling);

        ConstructedFacility planned; planned.id=1;
        planned.kind=FacilityKind::PrimitiveStorage;
        planned.state=FacilityState::UnderConstruction;
        planned.requirements.push_back({MaterialKind::Wood,ceiling,0});
        ConstructedFacility secondPlanned=planned;
        secondPlanned.id=2;
        world.facilities={planned,secondPlanned};
        assert(societyFacilityMaterialNeed(world,MaterialKind::Wood)==ceiling);
        const SocietyDemandSignal demand=
            observeSocietyMaterialDemand(world,MaterialKind::Wood);
        assert(demand.desiredUnits==ceiling);
        assert(demand.availableUnits==ceiling);
        assert(demand.deficitUnits==0);
    }

    {
        World world(1);
        world.characters.clear();
        world.resourceNodes.clear();
        world.storageSites.clear();
        world.facilities.clear();
        Character holder=makeAdult(9);
        holder.civilization.inventory.add(
            {ItemKind::RecordTablet,MaterialKind::Clay,ceiling,0.7,1.0});
        StorageSite storage; storage.id=1; storage.pos={anchor.x+1,anchor.y};
        storage.inventory.add(
            {ItemKind::RecordTablet,MaterialKind::Clay,ceiling,0.7,1.0});
        world.characters={holder};
        world.storageSites={storage};
        assert(societyRecordTabletUnits(world)==ceiling);
    }
}

int main()
{
    constexpr std::uint64_t seed=919292;

    World world(seed);
    world.characters.clear();
    world.resourceNodes.clear();
    world.storageSites.clear();
    world.facilities.clear();

    Character forager=makeAdult(1);
    forager.civilization.gatheringSkill=1.0;
    forager.personality.curiosity=1.0;
    forager.personality.patience=1.0;
    forager.personality.adaptability=1.0;

    Character storekeeper=makeAdult(2);
    storekeeper.civilization.knowledge.learn(
        TechniqueId::PrimitiveStorage,KnowledgeLevel::Mastered,0.98);
    storekeeper.personality.orderliness=1.0;
    storekeeper.personality.conscientiousness=1.0;
    storekeeper.civilization.craftingSkill=0.8;

    world.characters={forager,storekeeper};

    StorageSite storage;
    storage.id=1;
    storage.pos={0,0};
    // Keep non-food settlement inputs sufficiently stocked so the test's
    // coordination pressure is specifically food, not water/material supply.
    constexpr std::array<MaterialKind,9> buffered={{
        MaterialKind::Water,MaterialKind::Wood,MaterialKind::Fiber,
        MaterialKind::Clay,MaterialKind::Stone,MaterialKind::Flint,
        MaterialKind::CopperOre,MaterialKind::TinOre,MaterialKind::Charcoal
    }};
    for(const MaterialKind material:buffered){
        storage.inventory.add(
            {ItemKind::RawMaterial,material,16,0.5,1.0});
    }
    world.storageSites.push_back(storage);

    SocialKnowledgeBook book;
    assert(registerSocietyInstitutionMembership(
        book,world.characters[0],
        SocietyInstitutionKind::ProductionNetwork,60,seed)!=nullptr);
    assert(registerSocietyInstitutionMembership(
        book,world.characters[1],
        SocietyInstitutionKind::StorageCommons,60,seed)!=nullptr);

    HouseholdBook households;
    assert(households.create(
        1,{world.characters[1].id,world.characters[0].id}));

    world.characters[1].civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::PlantFood,3,0.7,1.0});
    assert(observeSocietyResourceDisposition(
        world.characters[1],MaterialKind::PlantFood,
        book,&households)==SocietyResourceDisposition::HouseholdReserve);

    world.characters[1].civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::PlantFood,2,0.7,1.0});
    assert(observeSocietyResourceDisposition(
        world.characters[1],MaterialKind::PlantFood,
        book,&households)==SocietyResourceDisposition::SharedSurplus);

    const SocietyCoordinationDirective directive=
        observeSocietyCoordinationDirective(
            world,book,world.characters[0],&households);
    assert(directive.task==SocietyCoordinationTask::ProvisionFood);
    assert(directive.material==MaterialKind::PlantFood);
    assert(directive.institutionBacked);

    CivilizationUtilityDecision gather;
    gather.intent=CivilizationIntent::Gather;
    gather.material=MaterialKind::PlantFood;
    gather.utility=0.40;
    const CivilizationUtilityDecision coordinated=
        applySocietyCoordinationBias(
            world,world.characters[0],gather,&book,&households);
    assert(coordinated.utility>gather.utility);

    CivilizationUtilityDecision storeFood;
    storeFood.intent=CivilizationIntent::Store;
    storeFood.material=MaterialKind::PlantFood;
    storeFood.utility=0.40;
    const CivilizationUtilityDecision sharedStore=
        applySocietyCoordinationBias(
            world,world.characters[1],storeFood,&book,&households);
    assert(sharedStore.utility>storeFood.utility);

    Character protectedResident=world.characters[1];
    protectedResident.civilization.inventory=Inventory{};
    protectedResident.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::PlantFood,3,0.7,1.0});
    const CivilizationUtilityDecision protectedStore=
        applySocietyCoordinationBias(
            world,protectedResident,storeFood,&book,&households);
    assert(protectedStore.utility<storeFood.utility);

    assert(registerSocietySharedContributionFact(
        book,world.characters[1],MaterialKind::PlantFood,
        2,120,seed)!=nullptr);
    assert(societyFactCountWithPrefix(
        book,"shared-contribution:")==1);

    SocialFact target;
    target.id=777;
    target.subject=world.characters[0].id;
    target.proposition="tested-collective-knowledge";
    target.where="settlement";
    target.eventMinute=100;
    target.supports=true;
    target.importance=0.80;
    target.confidence=0.95;
    assert(book.registerFact(target));

    // A globally registered fact is not yet the resident's own knowledge.
    const std::vector<CharacterId> writers={world.characters[0].id};
    const SocialFact* absent=book.findFact(target.id);
    assert(absent &&!book.findReceipt(world.characters[0].id,target.id));
    assert(registerSocietyDurableRecordFact(
        book,world.characters[0],*absent,MaterialKind::Clay,179,seed)==nullptr);
    const SocialFact* fallback=bestSocietyDurableRecordCandidate(book,writers);
    assert(fallback &&fallback->id!=target.id);
    assert(!bestSocietyDurableRecordCandidate(book,{}));
    assert(book.recordDirectWitness(
        target.id,world.characters[0].id,world.characters[0].memory,
        world.characters[0].beliefs,179));
    const SocialFact* candidate=
        bestSocietyDurableRecordCandidate(book,writers);
    assert(candidate &&candidate->id==target.id);
    const SocialFactId candidateId=candidate->id;
    assert(registerSocietyDurableRecordFact(
        book,world.characters[0],*candidate,
        MaterialKind::Clay,180,seed)!=nullptr);
    assert(societyFactAlreadyDurablyRecorded(
        book,candidateId));

    const SocialFact* candidateAfter=book.findFact(candidateId);
    assert(candidateAfter!=nullptr);
    assert(registerSocietyDurableRecordFact(
        book,world.characters[0],*candidateAfter,
        MaterialKind::Clay,200,seed)==nullptr);

    world.characters[0].civilization.inventory.add(
        {ItemKind::RecordTablet,MaterialKind::Clay,1,0.72,0.92});
    assert(validateInventoryState(
        world.characters[0].civilization.inventory));
    assert(societyRecordTabletUnits(world)==1);

    const SocietyWorldObservation observation=
        buildSocietyWorldObservation(world,book,&households);
    assert(observation.sharedContributionFactCount==1);
    assert(observation.durableRecordFactCount==1);
    assert(observation.recordMediaUnits==1);
    assert(observation.coordinatedResidentCount>=1);
    assert(!observation.coordination.empty());

    testStockAggregateSaturation();
    testDurableRecordKnowledgeAuthority();
    std::cout<<"society coordination + ownership + durable records passed\n";
    return 0;
}
