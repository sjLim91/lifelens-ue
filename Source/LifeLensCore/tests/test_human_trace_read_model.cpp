#include <cassert>
#include <string>
#include "lifelens/CivilizationSnapshotCodec.h"
#include "lifelens/CivilizationSpatial.h"
#include "lifelens/HumanTraceReadModel.h"

using namespace lifelens;


// Present the fields encoded by civilization v1 to the real node reader.
struct PositionlessResourceRecord {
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

static void verifyLegacyResourceTrace()
{
    constexpr ChunkCoord site{26,27};
    constexpr ResourceNodeId id=5948139944854581451ULL;
    World world(77,0,4);
    world.materializeNaturalChunk(site);
    auto it=std::find_if(world.resourceNodes.begin(),world.resourceNodes.end(),
        [](const ResourceNode& node){return node.id==id;});
    assert(it!=world.resourceNodes.end() && it->material==MaterialKind::Stone);
    assert(it->pos.x==852 && it->pos.y==873 && it->quantity==92);
    const auto trace=[&]{
        const auto window=buildHumanTraceWindowObservation(world,site,0);
        for(const auto& entry:window.entries) if(entry.id=="resource:"+std::to_string(id)) return entry;
        return HumanTraceObservation{};
    };
    assert(trace().id.empty());
    Inventory collected;
    assert(it->harvest(11,collected)==11 && it->quantity==81);
    const auto modern=trace();
    assert(!modern.id.empty() && modern.quantity==81 && modern.baselineQuantity==92);
    const auto beforeRestore=*it;
    PositionlessResourceRecord fields{beforeRestore};
    ResourceNode decoded;
    assert(readCivilizationResourceNode(fields,decoded,CivilizationSnapshotExtensionLegacyVersion));
    *it=decoded;
    GridPos canonical{};
    assert(resolveCivilizationResourceGridPosition(world,id,canonical) && canonical.x==852 && canonical.y==873);
    const auto legacy=trace();
    assert(legacy.id==modern.id && legacy.pos.x==modern.pos.x && legacy.pos.y==modern.pos.y);
    assert(legacy.quantity==modern.quantity && legacy.baselineQuantity==modern.baselineQuantity);
    assert(buildHumanTraceWindowObservation(world,{0,0},0).entries.empty());
    assert(it->pos.x==0 && it->pos.y==0 && it->quantity==81);
    it->pos={851,873}; // A non-legacy coordinate disagreement is not trusted.
    assert(trace().id.empty());
    // A real coordinate of (0,0) on a compatibility resource with no
    // generated match does not move or fabricate a generated use trace.
    world.resourceNodes.push_back({617,MaterialKind::Stone,2,10,false,0,{0,0}});
    assert(resolveCivilizationResourceGridPosition(world,617,canonical));
    assert(canonical.x==0 && canonical.y==0);
    assert(buildHumanTraceWindowObservation(world,{0,0},0).entries.empty());
    assert(world.resourceNodes.back().quantity==2);
}


int main()
{
    verifyLegacyResourceTrace();
    World world(42);
    world.resourceNodes.clear();
    world.generatedNaturalChunks.clear();
    world.facilities.clear();
    world.environmentalResidues.clear();
    assert(buildHumanTraceWindowObservation(world, {0,0}, 1).entries.empty());

    // Fresh natural baselines and compatibility fixtures do not imply use.
    GeneratedNaturalChunk natural;
    natural.coord = {-1,-1};
    natural.resourcePatches.push_back({9007199254740993ULL, MaterialKind::Wood, {-1,-2}, 10, 10, true, 2});
    world.generatedNaturalChunks.push_back(natural);
    world.resourceNodes.push_back({9007199254740993ULL, MaterialKind::Wood, 10, 10, true, 2, {-1,-2}});
    world.resourceNodes.push_back({55, MaterialKind::Stone, 2, 10, false, 0, {-1,-2}});
    assert(buildHumanTraceWindowObservation(world, {-1,-1}, 0).entries.empty());

    Inventory collected;
    world.resourceNodes.front().harvest(4, collected);
    const auto used = buildHumanTraceWindowObservation(world, {-1,-1}, 0);
    assert(used.total == 1 && used.entries.size() == 1);
    assert(used.entries.front().id == "resource:9007199254740993");
    assert(used.entries.front().quantity == 6 && used.entries.front().baselineQuantity == 10);
    assert(used.entries.front().pos.x == -1 && used.entries.front().pos.y == -2);
    assert(buildHumanTraceWindowObservation(world, {0,0}, 0).entries.empty());
    assert(world.resourceNodes.front().quantity == 6); // observing cannot consume resources
    world.resourceNodes.front().regenerateDay();
    world.resourceNodes.front().regenerateDay();
    assert(buildHumanTraceWindowObservation(world, {-1,-1}, 0).entries.empty());

    world.environmentalResidues.deposit(EnvironmentalResidueKind::HumanWaste, {-2,-2}, 7, 480);
    auto residues = buildHumanTraceWindowObservation(world, {-1,-1}, 0);
    assert(residues.total == 1);
    assert(residues.entries.front().kind == HumanTraceKind::Residue);
    assert(residues.entries.front().sourceCharacter == 7);
    world.environmentalResidues.advanceToMinute(20000);
    assert(buildHumanTraceWindowObservation(world, {-1,-1}, 0).entries.empty());

    auto facility = makeFacilityConstructionSite(1, FacilityKind::PrimitiveStorage, {-3,-3}, 7, 480);
    world.facilities.push_back(facility);
    assert(buildHumanTraceWindowObservation(world, {-1,-1}, 0).entries.empty());
    world.facilities.front().requirements.front().delivered = 1;
    const auto materials = buildHumanTraceWindowObservation(world, {-1,-1}, 0);
    assert(materials.total == 1);
    assert(materials.entries.front().deliveredMaterialUnits == 1);
    assert(!materials.entries.front().active && !materials.entries.front().lit);
    world.facilities.front().constructionWork = 4;
    world.facilities.front().state = FacilityState::UnderConstruction;
    const auto building = buildHumanTraceWindowObservation(world, {-1,-1}, 0);
    assert(building.entries.front().progress01 == 0.5);

    world.facilities.clear();
    for (int i = 0; i < 80; ++i) {
        world.environmentalResidues.deposit(EnvironmentalResidueKind::HumanWaste, {1000+i,1000}, 1, 480);
        world.environmentalResidues.deposit(EnvironmentalResidueKind::HumanWaste, {i%16,i/16}, 2, 480);
    }
    const auto bounded = buildHumanTraceWindowObservation(world, {0,0}, 0);
    assert(bounded.total == 80 && bounded.entries.size() == 64);
    for (const auto& trace : bounded.entries) {
        assert(trace.sourceCharacter == 2);
        assert(trace.pos.x >= 0 && trace.pos.x < 32);
    }
    const auto repeat = buildHumanTraceWindowObservation(world, {0,0}, 0);
    for (std::size_t i = 0; i < bounded.entries.size(); ++i)
        assert(bounded.entries[i].id == repeat.entries[i].id);
    return 0;
}
