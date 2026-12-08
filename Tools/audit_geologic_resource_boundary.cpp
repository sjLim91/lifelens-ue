#include "lifelens/ContinuousEcology.h"
#include "lifelens/CoreNavigation.h"
#include "lifelens/CivilizationDecision.h"
#include "lifelens/PrimitiveFireProgression.h"
#include <array>
#include <cmath>
#include <iostream>
#include <stdexcept>
#include <unordered_set>
using namespace lifelens;
#define CHECK(x) do { if(!(x)) throw std::runtime_error(#x); } while(false)
static constexpr auto Ore=MaterialKind::CopperOre;
static constexpr int Span=WorldChunkSpanGridCells;
static int countMaterial(const GeneratedNaturalChunk& c,MaterialKind m){
    int n=0; for(const auto& p:c.resourcePatches) n+=p.material==m; return n;
}
static int unitsMaterial(const GeneratedNaturalChunk& c,MaterialKind m){
    int n=0; for(const auto& p:c.resourcePatches) if(p.material==m)n+=p.baselineQuantity; return n;
}
static bool audit(WorldSeed seed){
    World world{seed,111,4}, reverse{seed,999,4};
    world.resourceNodes.clear(); reverse.resourceNodes.clear();
    const auto identity=world.genesisIdentity();
    const auto home=world.establishInitialStartRegion().region.coord;
    for(int y=-12;y<=12;++y) for(int x=-12;x<12;++x){
        const ChunkCoord left{home.x+x,home.y+y}, right{left.x+1,left.y};
        if(deriveMacroSurfaceFacts(identity,left).surfaceClass!=MacroSurfaceClass::Land ||
           deriveMacroSurfaceFacts(identity,right).surfaceClass!=MacroSurfaceClass::Land) continue;
        const auto lm=deriveMacroRegionFacts(identity,left), rm=deriveMacroRegionFacts(identity,right);
        const double lp=naturalPotentialForMaterial(lm,Ore), rp=naturalPotentialForMaterial(rm,Ore);
        if((lp>.12)==(rp>.12)) continue;
        const bool richIsLeft=lp>.12;
        const ChunkCoord rich=richIsLeft?left:right, poor=richIsLeft?right:left;
        const auto richer=deriveGeneratedNaturalChunk(identity,rich,world.minute);
        const auto poorer=deriveGeneratedNaturalChunk(identity,poor,world.minute);
        CHECK(validGeneratedNaturalChunk(richer) && validGeneratedNaturalChunk(poorer));
        CHECK(countMaterial(richer,Ore)==naturalPatchCount(richIsLeft?lp:rp,2));
        CHECK(countMaterial(richer,Ore)>0 && countMaterial(poorer,Ore)==0);
        const auto* patch=&*std::find_if(richer.resourcePatches.begin(),richer.resourcePatches.end(),
            [](const auto& p){return p.material==Ore;});
        CHECK(chunkCoordForGrid(patch->pos)==rich && !patch->renewable && patch->regenerationPerDay==0);
        World fixture=world, mirrored=reverse;
        fixture.materializeNaturalChunk(left); fixture.materializeNaturalChunk(right);
        mirrored.materializeNaturalChunk(right); mirrored.materializeNaturalChunk(left);
        std::unordered_set<ResourceNodeId> ids;
        for(const auto& n:fixture.resourceNodes){CHECK(ids.insert(n.id).second);}
        for(const auto c:{left,right}){
            const auto* a=fixture.findGeneratedNaturalChunk(c); const auto* b=mirrored.findGeneratedNaturalChunk(c);
            CHECK(a && b && sameGeneratedNaturalChunkBaseline(*a,*b));
            for(const auto& p:a->resourcePatches){
                const auto* n=findCivilizationResourceNodeSpatial(fixture,p.nodeId);
                CHECK(n && n->material==p.material && n->quantity==p.baselineQuantity && sameGridPos(n->pos,p.pos));
            }
        }
        const int bx=chunkOriginGrid(right).x, by=chunkOriginGrid(right).y;
        GridPos bank{},start{}; std::vector<GridPos> route;
        if(!resolveCivilizationResourceAccessGridPosition(fixture,patch->nodeId,bank)) continue;
        CHECK(coreGroundTraversable(fixture,bank));
        for(int row=4;row<Span-4;++row){
            const GridPos l{bx-1,by+row}, r{bx,by+row};
            if(!coreGroundTraversable(fixture,l)||!coreGroundTraversable(fixture,r)) continue;
            start=richIsLeft?r:l;
            if(!civilizationExecutionNearTarget(start,bank) &&
               buildCoreGroundRoute(fixture,start,bank,0,route) && !route.empty()) break;
            route.clear();
        }
        if(route.empty()) continue;
        CHECK(sameGridPos(route.back(),bank));
        const auto le=deriveContinuousEcologySample(identity,{bx-1,start.y});
        const auto re=deriveContinuousEcologySample(identity,{bx,start.y});
        CHECK(le.chunk==left && re.chunk==right);
        CHECK(validContinuousEcologySample(le) && validContinuousEcologySample(re));
        CHECK(std::abs(le.elevation01-re.elevation01)<.25 && std::abs(le.moisture01-re.moisture01)<.25);
        double pathCost=0; GridPos prev=start;
        for(const auto& p:route){
            CHECK(coreGroundTraversable(fixture,p) && manhattan(prev,p)==1);
            pathCost+=coreGroundTraversalCost(fixture,prev,p); prev=p;
        }
        const int before=patch->baselineQuantity;
        CHECK(before>=naturalResourceBaseMinimum(Ore) && before<=naturalResourceBaseMaximum(Ore));
        Character worker; worker.id=71; worker.civilization.character=worker.id;
        worker.civilization.gatheringSkill=.5;
        CivilizationUtilityDecision d{};
        d.intent=CivilizationIntent::Gather; d.material=Ore; d.quantity=before+100;
        d.resourceNode=deriveNaturalResourceNodeId(poorer.chunkSeed,Ore,0);
        CHECK(!findCivilizationResourceNodeSpatial(fixture,d.resourceNode));
        CHECK(!executeCivilizationDecisionAtPosition(fixture,worker,d,start).success);
        d.resourceNode=patch->nodeId;
        CHECK(!executeCivilizationDecisionAtPosition(fixture,worker,d,start).success);
        CHECK(worker.civilization.inventory.count(ItemKind::RawMaterial,Ore)==0);
        CHECK(findCivilizationResourceNodeSpatial(fixture,patch->nodeId)->quantity==before);
        const auto mined=executeCivilizationDecisionAtPosition(fixture,worker,d,bank);
        CHECK(mined.executed && mined.success && mined.event.quantity==before);
        CHECK(worker.civilization.inventory.count(ItemKind::RawMaterial,Ore)==before);
        CHECK(findCivilizationResourceNodeSpatial(fixture,patch->nodeId)->quantity==0);
        CHECK(!executeCivilizationDecisionAtPosition(fixture,worker,d,bank).success);
        const auto nodeCount=fixture.resourceNodes.size();
        for(int day=1;day<=3;++day){
            fixture.minute=day*SimulationMinutesPerDay;
            // Existing regeneration entry points, not autonomous mining.
            advancePrimitiveFireOneMinute(fixture);
            regenerateCivilizationEnvironment(fixture);
            fixture.materializeNaturalChunk(rich);
            CHECK(fixture.resourceNodes.size()==nodeCount);
            CHECK(findCivilizationResourceNodeSpatial(fixture,patch->nodeId)->quantity==0);
        }
        std::cout<<seed<<','<<left.x<<','<<left.y<<','<<right.x<<','<<right.y<<','<<lp<<','<<rp
            <<','<<lm.fertilityPotential<<','<<rm.fertilityPotential<<','<<le.elevation01<<','<<re.elevation01
            <<','<<le.moisture01<<','<<re.moisture01<<','<<le.rockCoverage01<<','<<re.rockCoverage01
            <<','<<unitsMaterial(richer,MaterialKind::Clay)<<','<<unitsMaterial(poorer,MaterialKind::Clay)
            <<','<<patch->nodeId<<','<<route.size()<<','<<pathCost<<','<<before<<','<<mined.event.quantity<<",0\n";
        return true;
    }
    return false;
}
int main(){
    const std::array<WorldSeed,4> seeds={77ULL,874213955ULL,16616437913577436908ULL,20260917ULL};
    int tested=0;
    std::cout<<"seed,left_x,left_y,right_x,right_y,left_ore_potential,right_ore_potential,left_fertility,right_fertility,"
        "left_seam_elevation,right_seam_elevation,left_seam_moisture,right_seam_moisture,left_rock,right_rock,"
        "rich_clay,poor_clay,ore_id,route_steps,route_cost,initial_ore,mined_ore,post_day3_ore\n";
    for(const auto seed:seeds){if(audit(seed) && ++tested==2) break;}
    CHECK(tested==2);
}
