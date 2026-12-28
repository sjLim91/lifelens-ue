#include "lifelens/CivilizationSpatial.h"
#include <chrono>
#include <ctime>
#include <iomanip>
#include <cstdlib>
#include <iostream>
using namespace lifelens;
static ResourceNode* legacy(World&w,GridPos a){
    ResourceNode*best=nullptr;
    for(auto&n:w.resourceNodes){
        if(!n.id||n.material!=MaterialKind::Water||n.quantity<=0)continue;
        GridPos p{};
        if(resolveCivilizationResourceAccessGridPosition(w,n.id,p)
           && p.x==a.x && p.y==a.y && (!best||n.id<best->id))best=&n;
    }return best;
}
int main(int argc,char**argv){
    int side=std::atoi(argv[1]),phase=std::atoi(argv[2]);unsigned seed=std::atoi(argv[3]);
    World w(seed,0,4);w.resourceNodes.clear(); w.storageSites.clear(); w.clearGeneratedNaturalWorld();w.wildlifeEnabled=true;w.minute=480; auto center=w.establishInitialStartRegion().region.coord;
    if(side==2){w.materializeNaturalChunk(center); ChunkCoord fresh{}; if(findNearestFreshSurfaceWaterChunk(w.genesisIdentity(),center,fresh,FreshSurfaceNeighbourRadiusChunks))w.materializeNaturalChunk(fresh);}
    else for(int x=-side/2;x<=side/2;++x)for(int y=-side/2;y<=side/2;++y)
        w.materializeNaturalChunk({center.x+x,center.y+y});
    std::vector<GridPos> qs;int waters=0;
    for(auto&n:w.resourceNodes)if(n.material==MaterialKind::Water && n.quantity>0){
        GridPos p;if(resolveCivilizationResourceAccessGridPosition(w,n.id,p)){
            if(!waters || (waters%std::max(1,side/2)==0 && qs.size()<64)) {qs.push_back(p);qs.push_back({p.x+2,p.y+1});}
            ++waters;
        }
    }
    qs.push_back({-12345,-54321});
    for(auto p:qs)if(legacy(w,p)!=naturalWaterNodeAtAccess(w,p)){std::cerr<<"bank divergence";return 2;}
    int passes=std::max(6,1200/(side+1));uint64_t sum1=0,sum2=0;
    auto run=[&](bool old,uint64_t&sum){
        auto start=std::clock();
        for(int i=0;i<passes;++i)for(auto p:qs){
            auto r=old?legacy(w,p):naturalWaterNodeAtAccess(w,p);sum+=(r?r->id:0);
        }
        return (double(std::clock()-start)*1e6/CLOCKS_PER_SEC)/(passes*qs.size());
    };
    double a,b;if(phase%2==0){a=run(true,sum1);b=run(false,sum2);}else{b=run(false,sum2);a=run(true,sum1);}
    if(sum1!=sum2)return 3;
    std::cout<<seed<<","<<side<<","<<phase<<","<<w.generatedNaturalChunks.size()<<","<<w.resourceNodes.size()<<","<<waters<<","<<qs.size()<<","<<passes<<","<<sum1<<","<<std::fixed<<std::setprecision(3)<<a<<","<<b<<std::endl;
}
