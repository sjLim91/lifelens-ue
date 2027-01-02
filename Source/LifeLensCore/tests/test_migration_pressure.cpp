#include <iostream>
#include <limits>

#include "lifelens/CivilizationDecision.h"
#include "lifelens/CivilizationSnapshotCodec.h"
#include "lifelens/ContextAction.h"
#include "lifelens/MigrationPressure.h"

using namespace lifelens;

#define CHECK(expr) do { \
    if(!(expr)) { \
        std::cerr << "CHECK failed: " #expr << " at line " << __LINE__ << '\n'; \
        return 1; \
    } \
} while(false)

static Character makeResident(CharacterId id)
{
    Character resident;
    resident.id=id;
    resident.name="Migrant";
    resident.alive=true;
    resident.lifeStage=LifeStage::Adult;
    resident.civilization.character=id;
    resident.personality.curiosity=0.82;
    resident.personality.adaptability=0.78;
    resident.needs.hunger=0.24;
    resident.needs.thirst=0.94;
    resident.needs.sleep=0.20;
    resident.needs.bladder=0.20;
    resident.needs.hygiene=0.20;
    return resident;
}

static void addResource(
    World& world,
    ResourceNodeId id,
    MaterialKind material,
    int quantity,
    GridPos pos)
{
    ResourceNode node;
    node.id=id;
    node.material=material;
    node.quantity=quantity;
    node.maxQuantity=quantity;
    node.renewable=false;
    node.regenerationPerDay=0;
    node.pos=pos;
    world.resourceNodes.push_back(node);
}

struct LegacyResourceFields {
    const ResourceNode& node;
    int index=0;
    bool u64(std::uint64_t& out){ out=node.id; return true; }
    bool enumeration(MaterialKind& out){ out=node.material; return true; }
    bool boolean(bool& out){ out=node.renewable; return true; }
    bool i32(int& out){
        const int fields[]={node.quantity,node.maxQuantity,node.regenerationPerDay};
        if(index>=3) return false;
        out=fields[index++];
        return true;
    }
};

static int verifyLegacyUnresolvedStock()
{
    constexpr ResourceNodeId id=5948139944854581451ULL;
    constexpr GridPos source{852,873};
    constexpr GridPos origin{0,0};
    const auto index=static_cast<std::size_t>(migrationFoundationalMaterialIndex(MaterialKind::Stone));
    World world(77,0,4);
    world.resourceNodes.clear();
    world.materializeNaturalChunk({26,27});
    auto it=std::find_if(world.resourceNodes.begin(),world.resourceNodes.end(),
        [](const ResourceNode& node){return node.id==id;});
    CHECK(it!=world.resourceNodes.end());
    CHECK(it->material==MaterialKind::Stone && it->quantity==92 && it->pos.x==source.x && it->pos.y==source.y);
    for(auto& node:world.resourceNodes) if(node.id!=id && node.material==MaterialKind::Stone) node.quantity=0;
    const auto original=*it;
    LegacyResourceFields fields{original};
    ResourceNode decoded;
    CHECK(readCivilizationResourceNode(fields,decoded,CivilizationSnapshotExtensionLegacyVersion));
    CHECK(decoded.pos.x==0 && decoded.pos.y==0);
    *it=decoded;
    GridPos access{};
    CHECK(resolveCivilizationResourceAccessGridPosition(world,id,access));
    CHECK(scanMigrationResources(world,source).nearestKnownDistance[index]>=0);

    // Controlled obstruction at every candidate interaction point (not a
    // claim that the world naturally built these sites). Keep stock/patch.
    FacilityId facilityId=1;
    for(int x=-10;x<=10;++x){
        for(int y=-10;y<=10;++y){
            world.facilities.push_back(makeFacilityConstructionSite(facilityId++,
                FacilityKind::PrimitiveStorage,{source.x+x,source.y+y},1,0));
        }
    }
    CHECK(!resolveCivilizationResourceAccessGridPosition(world,id,access));
    GridPos actual{};
    CHECK(resolveCivilizationResourceGridPosition(world,id,actual));
    CHECK(actual.x==source.x && actual.y==source.y);
    const auto legacyLocal=scanMigrationResources(world,source);
    const auto legacyOrigin=scanMigrationResources(world,origin);
    CHECK(legacyLocal.nearestKnownDistance[index]==-1 && legacyOrigin.nearestKnownDistance[index]==-1);
    const int legacyLocalUnits=migrationLocalResourceUnits(world,MaterialKind::Stone,source);
    const int legacyOriginUnits=migrationLocalResourceUnits(world,MaterialKind::Stone,origin);
    CHECK(migrationNearestKnownResourceDistanceGrid(world,MaterialKind::Stone,source)==-1);
    *it=original;
    CHECK(!resolveCivilizationResourceAccessGridPosition(world,id,access));
    CHECK(scanMigrationResources(world,source).localUnits[index]==92);
    CHECK(scanMigrationResources(world,origin).localUnits[index]==0);
    std::cout<<"legacy blocked stone local="<<legacyLocal.localUnits[index]
        <<" origin="<<legacyOrigin.localUnits[index]<<std::endl;
    CHECK(legacyLocal.localUnits[index]==92 && legacyOrigin.localUnits[index]==0);
    CHECK(legacyLocalUnits==92 && legacyOriginUnits==0);
    *it=decoded;
    addResource(world,617,MaterialKind::Stone,7,origin);
    CHECK(scanMigrationResources(world,origin).localUnits[index]==7);
    CHECK(migrationLocalResourceUnits(world,MaterialKind::Stone,origin)==7);
    return 0;
}

static int verifyLargeReserveStockSummation()
{
    // A resident reserve can already fill the int stock range. Adding nearby
    // node stock on top of it must saturate instead of wrapping negative into
    // a false scarcity that nominates a well-supplied area for migration.
    const GridPos anchor{0,0};
    World supplied(606003);
    supplied.characters.clear();
    supplied.resourceNodes.clear();
    supplied.storageSites.clear();
    supplied.facilities.clear();
    supplied.generatedNaturalChunks.clear();
    supplied.characters.push_back(makeResident(1));

    addResource(supplied,1,MaterialKind::Water,32,{2,0});
    addResource(supplied,2,MaterialKind::PlantFood,32,{3,0});
    addResource(supplied,3,MaterialKind::Wood,24,{4,0});
    addResource(supplied,4,MaterialKind::Stone,20,{5,0});
    addResource(supplied,5,MaterialKind::Fiber,20,{6,0});
    addResource(supplied,6,MaterialKind::Clay,16,{7,0});

    Character& resident=supplied.characters.front();
    resident.civilization.inventory=Inventory{};
    resident.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Wood,
        std::numeric_limits<int>::max(),0.5,1.0});
    const std::size_t woodIndex=static_cast<std::size_t>(
        migrationFoundationalMaterialIndex(MaterialKind::Wood));
    CHECK(scanMigrationResources(supplied,anchor).localUnits[woodIndex]==24);
    CHECK(migrationLocalResourceUnits(supplied,MaterialKind::Wood,anchor)==24);
    CHECK(migrationLocalReserveUnits(supplied,resident,MaterialKind::Wood,anchor)
        ==std::numeric_limits<int>::max());

    SettlementPopulation population{{1,anchor}};
    const MigrationPressureObservation observation=
        observeMigrationPressure(supplied,resident,anchor,&population);
    CHECK(observation.bottleneckMaterial!=MaterialKind::Wood);
    CHECK(observation.resourceScarcity01<0.10);
    CHECK(observation.pressure01<MigrationCandidatePressureThreshold);
    CHECK(!observation.candidate);
    CHECK(!observation.hasFrontierTarget);

    // Two nearby nodes whose quantities alone exceed the int range saturate in
    // both the one-pass scan and the per-material stock reader.
    World nodes(606004);
    nodes.characters.clear();
    nodes.resourceNodes.clear();
    nodes.storageSites.clear();
    nodes.facilities.clear();
    nodes.generatedNaturalChunks.clear();
    nodes.characters.push_back(makeResident(1));
    addResource(nodes,11,MaterialKind::Stone,
        std::numeric_limits<int>::max()-1,{2,0});
    addResource(nodes,12,MaterialKind::Stone,7,{3,0});
    const std::size_t stoneIndex=static_cast<std::size_t>(
        migrationFoundationalMaterialIndex(MaterialKind::Stone));
    CHECK(scanMigrationResources(nodes,anchor).localUnits[stoneIndex]
        ==std::numeric_limits<int>::max());
    CHECK(migrationLocalResourceUnits(nodes,MaterialKind::Stone,anchor)
        ==std::numeric_limits<int>::max());
    return 0;
}

static int verifyExtremeCoordinateDistance()
{
    // Valid signed 32-bit grid coordinates include opposite i32 extremes.
    // A raw int axis difference or abs(INT_MIN) wraps to a negative/zero
    // "distance", which would count an unreachable far node as local stock
    // and suppress the resident's real water scarcity. Measure the same
    // Chebyshev distance without overflow and saturate at INT_MAX.
    struct Case { GridPos anchor; GridPos node; };
    const Case cases[]={
        {{0,0},{std::numeric_limits<int>::min(),0}},
        {{0,0},{0,std::numeric_limits<int>::min()}},
        {{std::numeric_limits<int>::max(),0},{-1,0}},
        {{std::numeric_limits<int>::max(),std::numeric_limits<int>::max()},{0,0}}
    };
    for(const auto& c:cases){
        World world(606005);
        world.characters.clear();
        world.resourceNodes.clear();
        world.storageSites.clear();
        world.facilities.clear();
        world.generatedNaturalChunks.clear();
        Character resident=makeResident(1);
        world.characters.push_back(resident);
        addResource(world,901,MaterialKind::Water,7,c.node);

        const std::size_t waterIndex=static_cast<std::size_t>(
            migrationFoundationalMaterialIndex(MaterialKind::Water));
        const MigrationResourceScan scan=
            scanMigrationResources(world,c.anchor);
        CHECK(scan.localUnits[waterIndex]==0);
        CHECK(scan.nearestKnownDistance[waterIndex]
            ==std::numeric_limits<int>::max());
        CHECK(migrationLocalResourceUnits(world,MaterialKind::Water,c.anchor)==0);
        CHECK(migrationNearestKnownResourceDistanceGrid(
                world,MaterialKind::Water,c.anchor)
            ==std::numeric_limits<int>::max());

        const MigrationPressureObservation pressure=
            observeMigrationPressure(
                world,world.characters.front(),c.anchor,nullptr);
        CHECK(pressure.bottleneckMaterial==MaterialKind::Water);
        CHECK(pressure.localResourceUnits==0);
        CHECK(pressure.nearestKnownResourceDistanceGrid
            ==std::numeric_limits<int>::max());
        CHECK(pressure.travelBurden01>=0.99);
        CHECK(pressure.candidate);
    }
    return 0;
}

int main()
{
    if(verifyLegacyUnresolvedStock()!=0) return 1;
    if(verifyLargeReserveStockSummation()!=0) return 1;
    if(verifyExtremeCoordinateDistance()!=0) return 1;
    const GridPos anchor{0,0};

    // A locally supplied camp has no reason to become a migration candidate.
    World supplied(606001);
    supplied.characters.clear();
    supplied.resourceNodes.clear();
    supplied.storageSites.clear();
    supplied.facilities.clear();
    supplied.generatedNaturalChunks.clear();
    supplied.characters.push_back(makeResident(1));

    addResource(supplied,1,MaterialKind::Water,32,{2,0});
    addResource(supplied,2,MaterialKind::PlantFood,32,{3,0});
    addResource(supplied,3,MaterialKind::Wood,24,{4,0});
    addResource(supplied,4,MaterialKind::Stone,20,{5,0});
    addResource(supplied,5,MaterialKind::Fiber,20,{6,0});
    addResource(supplied,6,MaterialKind::Clay,16,{7,0});

    const MigrationResourceScan suppliedScan=
        scanMigrationResources(supplied,anchor);
    for(std::size_t index=0;
        index<MigrationFoundationalMaterials.size();
        ++index){
        const MaterialKind material=MigrationFoundationalMaterials[index];
        CHECK(
            suppliedScan.localUnits[index]
            ==migrationLocalResourceUnits(supplied,material,anchor));
        CHECK(
            suppliedScan.nearestKnownDistance[index]
            ==migrationNearestKnownResourceDistanceGrid(
                supplied,material,anchor));
    }

    SettlementPopulation suppliedPopulation{{1,anchor}};
    const MigrationPressureObservation stable=
        observeMigrationPressure(
            supplied,supplied.characters.front(),anchor,&suppliedPopulation);
    CHECK(!stable.candidate);
    CHECK(stable.resourceScarcity01<0.10);
    CHECK(stable.pressure01<MigrationCandidatePressureThreshold);

    // C6-A: exhaust a fully explored six-chunk neighborhood. The Core must
    // distinguish "there may be resources somewhere" from "this lived area is
    // locally depleted", escalate to a farther frontier, and surface a
    // migration candidate rather than fabricating a new settlement.
    World scarce(606002);
    scarce.characters.clear();
    scarce.resourceNodes.clear();
    scarce.storageSites.clear();
    scarce.facilities.clear();
    scarce.generatedNaturalChunks.clear();
    scarce.characters.push_back(makeResident(1));

    const ChunkCoord center=chunkCoordForGrid(anchor);
    for(int dx=-ResourceExplorationMaxRadiusChunks;
        dx<=ResourceExplorationMaxRadiusChunks;++dx){
        for(int dy=-ResourceExplorationMaxRadiusChunks;
            dy<=ResourceExplorationMaxRadiusChunks;++dy){
            scarce.materializeNaturalChunk(
                {center.x+dx,center.y+dy});
        }
    }
    for(ResourceNode& node:scarce.resourceNodes){
        node.quantity=0;
    }

    const MigrationResourceScan scarceScan=
        scanMigrationResources(scarce,anchor);
    for(std::size_t index=0;
        index<MigrationFoundationalMaterials.size();
        ++index){
        const MaterialKind material=MigrationFoundationalMaterials[index];
        CHECK(
            scarceScan.localUnits[index]
            ==migrationLocalResourceUnits(scarce,material,anchor));
        CHECK(
            scarceScan.nearestKnownDistance[index]
            ==migrationNearestKnownResourceDistanceGrid(
                scarce,material,anchor));
    }

    // Compatibility fallback: local supply historically counts node.pos when
    // the generated access position cannot be resolved, while nearest-known
    // distance deliberately ignores that unresolved node. The one-pass scan
    // must preserve that asymmetry exactly.
    World unresolved=scarce;
    unresolved.resourceNodes.clear();
    unresolved.generatedNaturalChunks.clear();
    addResource(
        unresolved,9001,MaterialKind::Water,7,{anchor.x+2,anchor.y});
    const MigrationResourceScan unresolvedScan=
        scanMigrationResources(unresolved,anchor);
    const int waterIndex=
        migrationFoundationalMaterialIndex(MaterialKind::Water);
    CHECK(waterIndex>=0);
    CHECK(
        unresolvedScan.localUnits[
            static_cast<std::size_t>(waterIndex)]
        ==migrationLocalResourceUnits(
            unresolved,MaterialKind::Water,anchor));
    CHECK(
        unresolvedScan.nearestKnownDistance[
            static_cast<std::size_t>(waterIndex)]
        ==migrationNearestKnownResourceDistanceGrid(
            unresolved,MaterialKind::Water,anchor));

    SettlementPopulation scarcePopulation{{1,anchor}};
    const MigrationPressureObservation pressure=
        observeMigrationPressure(
            scarce,scarce.characters.front(),anchor,&scarcePopulation);

    CHECK(pressure.bottleneckMaterial==MaterialKind::Water);
    CHECK(pressure.resourceScarcity01>0.95);
    CHECK(pressure.travelBurden01>=0.69);
    CHECK(pressure.pressure01>=MigrationCandidatePressureThreshold);
    CHECK(pressure.candidate);
    CHECK(pressure.hasFrontierTarget);
    CHECK(pressure.frontierDistanceChunks>=7);

    const CivilizationUtilityDecision exploration=
        bestResourceExplorationDecisionAtPosition(
            scarce,scarce.characters.front(),anchor,&scarcePopulation);
    CHECK(exploration.intent==CivilizationIntent::Explore);
    CHECK(exploration.material==MaterialKind::Water);

    GridPos resolved{};
    SanitationSiteId sanitation=0;
    CHECK(resolveCivilizationContextTarget(
        scarce,
        scarce.characters.front(),
        exploration,
        anchor,
        resolved,
        sanitation,
        &scarcePopulation));
    CHECK(sanitation==0);
    const ChunkCoord resolvedChunk=chunkCoordForGrid(resolved);
    CHECK(std::max(
        std::abs(resolvedChunk.x-center.x),
        std::abs(resolvedChunk.y-center.y))>=7);
    CHECK(resolved.x==pressure.frontierTarget.x);
    CHECK(resolved.y==pressure.frontierTarget.y);

    // Reaching the frontier still only materializes the explored natural
    // chunk. C6-A must not teleport the resident or conjure a settlement.
    const std::size_t facilitiesBefore=scarce.facilities.size();
    const std::size_t storagesBefore=scarce.storageSites.size();
    CHECK(scarce.findGeneratedNaturalChunk(resolvedChunk)==nullptr);
    const CivilizationExecutionResult explored=
        executeCivilizationDecisionAtPosition(
            scarce,
            scarce.characters.front(),
            exploration,
            resolved,
            &scarcePopulation);
    CHECK(explored.executed && explored.success);
    CHECK(explored.event.type==CivilizationEventType::Explored);
    CHECK(scarce.findGeneratedNaturalChunk(resolvedChunk)!=nullptr);
    CHECK(scarce.facilities.size()==facilitiesBefore);
    CHECK(scarce.storageSites.size()==storagesBefore);

    // Existing infrastructure acts as real attachment/friction. It can reduce
    // migration pressure, but it does not erase the underlying scarcity fact.
    World attached=scarce;
    for(int index=0;index<4;++index){
        ConstructedFacility facility;
        facility.id=100+index;
        facility.kind=FacilityKind::Shelter;
        facility.state=FacilityState::Operational;
        facility.active=true;
        facility.durability=1.0;
        facility.pos={anchor.x+index,anchor.y+2};
        attached.facilities.push_back(facility);
    }
    const MigrationPressureObservation attachedPressure=
        observeMigrationPressure(
            attached,attached.characters.front(),anchor,&scarcePopulation);
    CHECK(attachedPressure.settlementAttachment01>0.90);
    CHECK(attachedPressure.pressure01<pressure.pressure01-0.12);
    CHECK(attachedPressure.resourceScarcity01>0.95);

    std::cout
        << "C6-A scarcity -> long-range exploration -> migration pressure passed\n";
    return 0;
}
