#include <cassert>
#include <cmath>
#include <limits>
#include <string>
#include <vector>

#include "lifelens/PrimitiveFireProgression.h"
#include "lifelens/CivilizationDecision.h"
#include "lifelens/SimulationSnapshotCodec.h"

using namespace lifelens;

namespace {

Character makeFireKeeper(CharacterId id)
{
    Character resident;
    resident.id=id;
    resident.civilization.character=id;
    resident.civilization.knowledge.learn(
        TechniqueId::FireMaking,KnowledgeLevel::Reproducible,0.8);
    return resident;
}

// Standalone reproduction of the actual seed2041 pre-existing terrain
// boundary. The ordinary Core selector/settlement, not a new terrain model,
// must own whether a NEW fire pit occupies terrestrial ground.
SimulationStateSnapshot firePitGroundFixture(
    WorldSeed seed,WorldGenerationVersion generation,ChunkCoord chunk,
    GridPos actorPosition,bool materialize=true)
{
    SimulationStateSnapshot state;
    state.world=World(seed,0,generation);
    World& world=state.world;
    world.minute=7635;
    world.resourceNodes.clear();
    world.storageSites.clear();
    world.facilities.clear();
    if(materialize)world.materializeNaturalChunk(chunk);
    auto keeper=makeFireKeeper(3);
    keeper.name="FireKeeper";
    keeper.hasBirthMinute=true;
    keeper.birthMinute=world.minute-25*LifeMinutesPerYear;
    keeper.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Stone,5,.5,1.0});
    keeper.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Wood,5,.5,1.0});
    world.characters.push_back(keeper);
    state.runtime[keeper.id].pos=actorPosition;
    return state;
}

std::vector<std::uint8_t> firePitFixtureBytes(const SimulationStateSnapshot& state)
{
    std::vector<std::uint8_t> bytes;
    std::string error;
    assert(encodeSimulationSnapshot(state,bytes,&error));
    assert(error.empty());
    return bytes;
}

SimulationStateSnapshot replayFirePitFixture(const SimulationStateSnapshot& state)
{
    const auto bytes=firePitFixtureBytes(state);
    SimulationStateSnapshot decoded;
    std::string error;
    assert(decodeSimulationSnapshot(bytes,decoded,&error));
    assert(firePitFixtureBytes(decoded)==bytes);
    return decoded;
}

CivilizationUtilityDecision firePitPlanAt(GridPos target)
{
    // Previous physical Plan requests may still arrive from older saves.
    // Their real original target, not the nearest replacement, is settled.
    CivilizationUtilityDecision request;
    request.intent=CivilizationIntent::Craft;
    request.technique=TechniqueId::FireMaking;
    request.facilityKind=FacilityKind::FirePit;
    request.facilityAction=FacilityBuildAction::Plan;
    request.item=ItemKind::RawMaterial;
    request.hasFacilityTarget=true;
    request.facilityTargetPos=target;
    request.utility=.6;
    return request;
}

void checkFirePitDryGroundAdmission()
{
    constexpr GridPos anchor{478,-901};
    constexpr GridPos ocean{480,-896};
    auto macro=firePitGroundFixture(2041,4,{14,-29},anchor);
    assert(coreGroundTraversable(macro.world,anchor));
    assert(GroundWaterAdmission(macro.world.genesisIdentity(),
        chunkCoordForGrid(ocean)).ocean);
    assert(!coreGroundTraversable(macro.world,ocean));
    std::vector<GridPos> route;
    assert(buildCoreGroundRoute(macro.world,anchor,ocean,1,route));
    assert(route.size()==6 && sameGridPos(route.back(),{480,-897}));
    for(const auto cell:route)assert(coreGroundTraversable(macro.world,cell));

    const auto rejectAtDryArrival=[](SimulationStateSnapshot source,GridPos wet,
                                     GridPos reached){
        assert(coreGroundTraversable(source.world,reached));
        assert(!coreGroundTraversable(source.world,wet));
        assert(civilizationExecutionNearTarget(reached,wet));
        source.runtime.at(3).pos=reached;
        auto continuous=replayFirePitFixture(source);
        auto replay=replayFirePitFixture(source);
        const auto before=firePitFixtureBytes(continuous);
        const auto rejected=executeCivilizationDecisionAtPosition(
            continuous.world,continuous.world.characters.front(),firePitPlanAt(wet),reached);
        const auto again=executeCivilizationDecisionAtPosition(
            replay.world,replay.world.characters.front(),firePitPlanAt(wet),reached);
        // Old direct settlement builds a planned fire pit at this actual
        // water cell using only the adjacent terrestrial arrival.
        assert(!rejected.executed && !rejected.success);
        assert(!again.executed && !again.success);
        assert(continuous.world.facilities.empty()&&replay.world.facilities.empty());
        assert(firePitFixtureBytes(continuous)==before && firePitFixtureBytes(replay)==before);
    };

    rejectAtDryArrival(macro,ocean,route.back());
    assert(primitiveFirePitSiteBlocked(macro.world,ocean));

    // Actual generated stream cell (not a displayed biome); adjacent dry
    // cell does not make the wet building centre a valid land foundation.
    constexpr GridPos wet{815,1049},dryBank{814,1049};
    auto micro=firePitGroundFixture(77,4,{25,32},dryBank);
    assert(!GroundWaterAdmission(micro.world.genesisIdentity(),
        chunkCoordForGrid(wet)).ocean);
    assert(surfaceWaterGroundContainsGrid(
        deriveHydrologyFacts(micro.world.genesisIdentity(),chunkCoordForGrid(wet)),wet));
    rejectAtDryArrival(micro,wet,dryBank);
    assert(primitiveFirePitSiteBlocked(micro.world,wet));

    // The ordinary same seed/planner selects the next existing eligible dry
    // site without moving prior facilities or changing the material bill.
    auto valid=replayFirePitFixture(macro);
    auto& keeper=valid.world.characters.front();
    const auto chosen=bestPrimitiveFirePitDecision(valid.world,keeper,anchor);
    assert(chosen.intent==CivilizationIntent::Craft
           && chosen.facilityAction==FacilityBuildAction::Plan
           && chosen.facilityKind==FacilityKind::FirePit);
    const auto target=chosen.facilityTargetPos;
    assert(!sameGridPos(target,ocean)&&coreGroundTraversable(valid.world,target));
    assert(!primitiveFirePitSiteBlocked(valid.world,target));
    assert(buildCoreGroundRoute(valid.world,anchor,target,1,route));
    const auto reached=route.empty()?anchor:route.back();
    assert(coreGroundTraversable(valid.world,reached));
    valid.runtime.at(keeper.id).pos=reached;

    // Existing actual site conflict rules still reject this dry cell.
    auto occupied=valid.world;
    occupied.facilities.push_back(makeFacilityConstructionSite(
        1,FacilityKind::Shelter,target,keeper.id,occupied.minute));
    assert(primitiveFirePitSiteBlocked(occupied,target));
    assert(establishPrimitiveFirePitProject(occupied,keeper,target)==nullptr);
    auto sanitary=valid.world;
    PrimitiveSanitationSite site;
    site.id=1;site.kind=PrimitiveSanitationSiteKind::DesignatedArea;
    site.pos=target;site.active=true;site.establishedBy=keeper.id;
    site.establishedMinute=sanitary.minute;
    sanitary.primitiveSanitationSites.push_back(site);
    assert(primitiveFirePitSiteBlocked(sanitary,target));
    assert(establishPrimitiveFirePitProject(sanitary,keeper,target)==nullptr);

    auto second=replayFirePitFixture(valid);
    const auto good=executeCivilizationDecisionAtPosition(valid.world,keeper,chosen,reached);
    assert(good.executed && good.success && valid.world.facilities.size()==1);
    const auto goodReplay=executeCivilizationDecisionAtPosition(second.world,
        second.world.characters.front(),chosen,reached);
    assert(goodReplay.executed&&goodReplay.success);
    auto& built=valid.world.facilities.front();
    assert(sameGridPos(built.pos,target)&&built.kind==FacilityKind::FirePit
           &&built.state==FacilityState::Planned&&!built.active);
    assert(keeper.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Stone)==5);
    assert(keeper.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Wood)==5);
    assert(firePitFixtureBytes(valid)==firePitFixtureBytes(second));
    // Actual required construction goods are paid only on later delivery.
    assert(deliverFacilityMaterial(built,keeper.civilization.inventory,MaterialKind::Stone,5)==5);
    assert(deliverFacilityMaterial(built,keeper.civilization.inventory,MaterialKind::Wood,2)==2);
    assert(keeper.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Stone)==0);
    assert(keeper.civilization.inventory.count(ItemKind::RawMaterial,MaterialKind::Wood)==3);
    assert(facilityMaterialsComplete(built));
    (void)replayFirePitFixture(valid);

    // Previously persisted non-dry facilities remain loadable and unchanged:
    // this is a NEW-site admission invariant, not migration or deletion.
    auto historical=macro;
    historical.world.facilities.push_back(makeFacilityConstructionSite(
        1,FacilityKind::FirePit,ocean,3,historical.world.minute));
    const auto oldBytes=firePitFixtureBytes(historical);
    auto old=replayFirePitFixture(historical);
    assert(old.world.facilities.size()==1
           && sameGridPos(old.world.facilities.front().pos,ocean));
    assert(firePitFixtureBytes(old)==oldBytes);

    // Legacy v1 used pre-hydrology placement semantics. Its existing
    // ordinary site's identity and material/lifecycle authority stay intact.
    constexpr GridPos oldAnchor{0,0},oldTarget{0,16};
    auto legacy=firePitGroundFixture(77,1,{0,0},oldAnchor,false);
    auto& legacyKeeper=legacy.world.characters.front();
    const auto v1Choice=bestPrimitiveFirePitDecision(legacy.world,legacyKeeper,oldAnchor);
    assert(v1Choice.facilityAction==FacilityBuildAction::Plan
           &&sameGridPos(v1Choice.facilityTargetPos,oldTarget));
    assert(buildCoreGroundRoute(legacy.world,oldAnchor,oldTarget,1,route));
    const auto legacyArrival=route.empty()?oldAnchor:route.back();
    legacy.runtime.at(3).pos=legacyArrival;
    legacy=replayFirePitFixture(legacy);
    const auto oldSuccess=executeCivilizationDecisionAtPosition(legacy.world,
        legacy.world.characters.front(),v1Choice,legacyArrival);
    assert(oldSuccess.success&&legacy.world.facilities.size()==1&&
           sameGridPos(legacy.world.facilities.front().pos,oldTarget));
    (void)replayFirePitFixture(legacy);
}

void checkFirePitProtectsLegacyResourceFootprints()
{
    World world(77,0,4);
    world.resourceNodes.clear();
    world.facilities.clear();
    world.materializeNaturalChunk({27,32});
    constexpr ResourceNodeId patchId=7175177136387194008ULL;
    const GridPos patchPos{866,1049};
    const auto it=std::find_if(world.resourceNodes.begin(),world.resourceNodes.end(),
        [](const ResourceNode& resource){return resource.id==patchId;});
    assert(it!=world.resourceNodes.end() && it->quantity==90);
    const ResourceNode modern=*it;
    world.resourceNodes={modern};
    auto& node=world.resourceNodes.front();
    Character resident=makeFireKeeper(7);
    node.quantity=0;
    const auto first=choosePrimitiveFirePitSite(world,resident.id,{});
    assert(first.available);
    const GridPos anchor{patchPos.x-first.pos.x,patchPos.y-first.pos.y};
    const auto emptySite=choosePrimitiveFirePitSite(world,resident.id,anchor);
    assert(emptySite.available && emptySite.pos.x==patchPos.x
           && emptySite.pos.y==patchPos.y);
    node=modern;
    const auto modernSite=choosePrimitiveFirePitSite(world,resident.id,anchor);
    assert(modernSite.available && (modernSite.pos.x!=patchPos.x
                                    || modernSite.pos.y!=patchPos.y));
    assert(establishPrimitiveFirePitProject(world,resident,patchPos)==nullptr);
    node.pos={}; // Civilization v1's decoded coordinate.
    const auto legacySite=choosePrimitiveFirePitSite(world,resident.id,anchor);
    assert(legacySite.available && legacySite.pos.x==modernSite.pos.x
           && legacySite.pos.y==modernSite.pos.y);
    assert(establishPrimitiveFirePitProject(world,resident,patchPos)==nullptr);
    assert(world.facilities.empty() && node.quantity==90
           && node.pos.x==0 && node.pos.y==0);
    node.pos={866+32,1049};
    assert(!primitiveFirePitSiteBlocked(world,patchPos));
    assert(primitiveFirePitSiteBlocked(world,node.pos));
    node.id=999999;
    node.pos={}; // Explicit origin with no generated identity.
    assert(establishPrimitiveFirePitProject(world,resident,{})==nullptr);
    node=modern;
    node.pos={};
    node.quantity=0;
    assert(establishPrimitiveFirePitProject(world,resident,patchPos)!=nullptr);
    assert(establishPrimitiveFirePitProject(world,resident,patchPos)==nullptr);
    assert(node.quantity==0);
}

} // namespace

namespace {

// S19 heat/fuel runtime counters are persisted and validated as non-negative
// ints only. Every admitted boundary value must survive one more real fueling,
// burn or smelt without wrapping into a negative counter that the save
// validator then rejects on the next load.
bool reloadHeatCounters(
    World& source,CharacterId keeper,const GridPos& keeperPos,FacilityId id,int& fuel,int& charcoal)
{
    SimulationStateSnapshot state;
    state.world=source;
    state.runtime[keeper].pos=keeperPos;
    std::vector<std::uint8_t> bytes;
    std::string error;
    if(!encodeSimulationSnapshot(state,bytes,&error)) return false;
    SimulationStateSnapshot decoded;
    if(!decodeSimulationSnapshot(bytes,decoded,&error)) return false;
    for(const auto& facility:decoded.world.facilities){
        if(facility.id!=id) continue;
        fuel=facility.fuelUnits;
        charcoal=facility.charcoalUnits;
        return true;
    }
    return false;
}

void checkHeatRuntimeCounterCeiling()
{
    const int ceiling=std::numeric_limits<int>::max();
    World world(9917);
    world.facilities.clear();
    world.storageSites.clear();
    Character fireKeeper=makeFireKeeper(7);
    fireKeeper.name="FireKeeper";
    fireKeeper.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Stone,5,0.5,1.0});
    fireKeeper.civilization.inventory.add(
        {ItemKind::RawMaterial,MaterialKind::Wood,9,0.5,1.0});
    world.characters.push_back(fireKeeper);
    Character& keeper=world.characters.front();
    const GridPos anchor=world.hasInitialStartRegionSelection
        ? world.initialStartRegionCenterGrid()
        : GridPos{};
    const PrimitiveFirePitSiteOpportunity site=
        choosePrimitiveFirePitSite(world,keeper.id,anchor);
    assert(site.available);
    ConstructedFacility* project=establishPrimitiveFirePitProject(world,keeper,site.pos);
    assert(project!=nullptr);
    const FacilityId id=project->id;
    assert(deliverFacilityMaterial(
        *project,keeper.civilization.inventory,MaterialKind::Stone,5)==5);
    assert(deliverFacilityMaterial(
        *project,keeper.civilization.inventory,MaterialKind::Wood,2)==2);
    PrimitiveFirePitWorkResult work;
    for(int i=0;i<8 && !work.completed;++i){
        work=workOnPrimitiveFirePit(world,keeper,1.25);
        assert(work.worked);
    }
    assert(work.completed);
    project=primitiveFirePitProject(world);
    assert(project!=nullptr && project->state==FacilityState::Operational);

    // A persisted fire pit may legitimately hold INT_MAX-1 cords: the durable
    // file validator admits it, so loading it must be unaffected.
    project->fuelUnits=ceiling-1;
    project->charcoalUnits=0;
    assert(validConstructedFacility(*project));
    int fuel=-1,charcoal=-1;
    assert(reloadHeatCounters(world,keeper.id,site.pos,id,fuel,charcoal));
    assert(fuel==ceiling-1 && charcoal==0);

    // Feeding two real wood units is ordinary gameplay and must saturate.
    assert(fuelPrimitiveFirePit(world,keeper,id,2)==2);
    project=primitiveFirePitProject(world);
    assert(project->fuelUnits==ceiling);
    assert(validConstructedFacility(*project));
    assert(reloadHeatCounters(world,keeper.id,site.pos,id,fuel,charcoal));
    assert(fuel==ceiling);

    // Burning a full cord at the charcoal ceiling keeps the counter readable
    // and the reloaded snapshot valid instead of producing a negative count.
    project->fuelUnits=2;
    project->charcoalUnits=ceiling;
    assert(validConstructedFacility(*project));
    assert(reloadHeatCounters(world,keeper.id,site.pos,id,fuel,charcoal));
    assert(charcoal==ceiling);
    assert(ignitePrimitiveFirePit(world,keeper,id));
    for(int i=0;i<PrimitiveFireBurnMinutesPerWoodUnit*2;++i){
        advancePrimitiveFireOneMinute(world);
        ++world.minute;
    }
    project=primitiveFirePitProject(world);
    assert(project->charcoalUnits==ceiling);
    assert(project->fuelUnits==0);
    assert(validConstructedFacility(*project));
    assert(reloadHeatCounters(world,keeper.id,site.pos,id,fuel,charcoal));
    assert(fuel==0 && charcoal==ceiling);
}

// K05 A-3: collecting charcoal must never push the destination inventory past
// the representable signed int stock selection (merging into a same-quality
// stack at INT_MAX previously wrapped to INT_MIN). Only what fits is
// collected; the rest stays in the fire pit.
void checkCharcoalCollectionStockBoundary()
{
    const int ceiling=std::numeric_limits<int>::max();
    ConstructedFacility pit;
    pit.id=41;
    pit.kind=FacilityKind::FirePit;
    pit.state=FacilityState::Operational;
    pit.active=true;
    pit.charcoalUnits=5;

    // Destination same-quality stack is already at INT_MAX: refuse, keep both.
    Inventory full;
    full.add({ItemKind::RawMaterial,MaterialKind::Charcoal,ceiling,0.55,1.0});
    assert(collectFirePitCharcoal(pit,full,5)==0);
    assert(pit.charcoalUnits==5);
    assert(full.stacks().size()==1 && full.stacks().front().quantity==ceiling);

    // Destination selection has two units of headroom: collect exactly two,
    // leave three in the pit, and keep the merged stack representable.
    Inventory nearlyFull;
    nearlyFull.add({ItemKind::RawMaterial,MaterialKind::Charcoal,ceiling-2,0.55,1.0});
    assert(collectFirePitCharcoal(pit,nearlyFull,5)==2);
    assert(pit.charcoalUnits==3);
    assert(nearlyFull.stacks().front().quantity==ceiling);
    assert(nearlyFull.count(ItemKind::RawMaterial,MaterialKind::Charcoal)==ceiling);

    // Quality-split destination stacks share the same representable boundary.
    pit.charcoalUnits=5;
    Inventory split;
    split.add({ItemKind::RawMaterial,MaterialKind::Charcoal,1500000000,0.50,1.0});
    split.add({ItemKind::RawMaterial,MaterialKind::Charcoal,ceiling-1500000000-1,0.55,1.0});
    assert(split.count(ItemKind::RawMaterial,MaterialKind::Charcoal)==ceiling-1);
    assert(collectFirePitCharcoal(pit,split,5)==1);
    assert(pit.charcoalUnits==4);
    assert(split.stacks()[1].quantity==ceiling-1500000000);
    assert(split.count(ItemKind::RawMaterial,MaterialKind::Charcoal)==ceiling);
}

} // namespace

int main()
{
    checkHeatRuntimeCounterCeiling();
    checkCharcoalCollectionStockBoundary();
    checkFirePitProtectsLegacyResourceFootprints();
    checkFirePitDryGroundAdmission();
    const FacilityConstructionSpec spec=facilityConstructionSpec(FacilityKind::FirePit);
    assert(spec.kind==FacilityKind::FirePit);
    assert(std::fabs(spec.requiredWork-6.0)<1e-9);
    assert(spec.requirements.size()==2);

    World world(9917);
    world.facilities.clear();
    world.storageSites.clear();
    Character resident=makeFireKeeper(7);
    resident.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Stone,5,0.5,1.0});
    resident.civilization.inventory.add({ItemKind::RawMaterial,MaterialKind::Wood,5,0.5,1.0});

    assert(!hasOperationalFirePit(world));
    assert(primitiveFirePitProject(world)==nullptr);

    const GridPos activityAnchor=world.hasInitialStartRegionSelection
        ? world.initialStartRegionCenterGrid()
        : GridPos{};

    const PrimitiveFirePitSiteOpportunity site=
        choosePrimitiveFirePitSite(world,resident.id,activityAnchor);
    assert(site.available);
    ConstructedFacility* project=establishPrimitiveFirePitProject(world,resident,site.pos);
    assert(project!=nullptr);
    const FacilityId firePitId=project->id;
    assert(project->kind==FacilityKind::FirePit);
    assert(project->state==FacilityState::Planned);
    assert(!project->active);

    assert(deliverFacilityMaterial(
        *project,resident.civilization.inventory,MaterialKind::Stone,5)==5);
    assert(deliverFacilityMaterial(
        *project,resident.civilization.inventory,MaterialKind::Wood,2)==2);
    assert(facilityMaterialsComplete(*project));

    PrimitiveFirePitWorkResult work;
    for(int i=0;i<8 && !work.completed;++i){
        work=workOnPrimitiveFirePit(world,resident,1.25);
        assert(work.worked);
    }
    assert(work.completed);
    assert(hasOperationalFirePit(world));
    project=primitiveFirePitProject(world);
    assert(project!=nullptr);
    assert(project->id==firePitId);
    assert(project->active);
    assert(project->state==FacilityState::Operational);

    // Three wood remained after the physical ring was built. Fueling transfers
    // real inventory into the authoritative pit state.
    assert(resident.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Wood)==3);
    assert(fuelPrimitiveFirePit(world,resident,firePitId,2)==2);
    assert(project->fuelUnits==2);
    assert(resident.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Wood)==1);

    assert(ignitePrimitiveFirePit(world,resident,firePitId));
    assert(project->lit);
    assert(project->heatLevel>0.0);
    assert(project->burnMinutesRemaining==PrimitiveFireBurnMinutesPerWoodUnit);

    for(int i=0;i<PrimitiveFireBurnMinutesPerWoodUnit;++i){
        advancePrimitiveFireOneMinute(world);
        ++world.minute;
    }
    assert(project->lit);
    assert(project->fuelUnits==1);
    assert(project->charcoalUnits==1);

    for(int i=0;i<PrimitiveFireBurnMinutesPerWoodUnit;++i){
        advancePrimitiveFireOneMinute(world);
        ++world.minute;
    }
    assert(!project->lit);
    assert(project->fuelUnits==0);
    assert(project->charcoalUnits==2);
    assert(project->heatLevel>0.0);

    assert(collectPrimitiveFirePitCharcoal(world,resident,firePitId,8)==2);
    assert(project->charcoalUnits==0);
    assert(resident.civilization.inventory.count(
        ItemKind::RawMaterial,MaterialKind::Charcoal)==2);

    for(int i=0;i<8;++i){
        advancePrimitiveFireOneMinute(world);
        ++world.minute;
    }
    assert(project->heatLevel==0.0);
    assert(validConstructedFacility(*project));

    // Knowledge is a real prerequisite; a resident cannot create or operate a
    // fire pit just because the presentation or world knows its location.
    World ignorantWorld(17);
    ignorantWorld.facilities.clear();
    Character ignorant;
    ignorant.id=9;
    ignorant.civilization.character=9;
    const GridPos ignorantAnchor=ignorantWorld.hasInitialStartRegionSelection
        ? ignorantWorld.initialStartRegionCenterGrid()
        : GridPos{};
    const PrimitiveFirePitSiteOpportunity ignorantSite=
        choosePrimitiveFirePitSite(
            ignorantWorld,ignorant.id,ignorantAnchor);
    assert(ignorantSite.available);
    assert(establishPrimitiveFirePitProject(
        ignorantWorld,ignorant,ignorantSite.pos)==nullptr);

    return 0;
}
