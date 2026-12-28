#include <lifelens/CoreNavigation.h>
#include <lifelens/CultivationProgression.h>
#include <iostream>
using namespace lifelens;
int main(){World w(77,0,4);GridPos origin{887,962};for(GridPos p:{GridPos{896,959},GridPos{887,950}}){auto chunk=chunkCoordForGrid(p);GroundWaterAdmission ground(w.genesisIdentity(),chunk);auto env=deriveContinuousEcologySample(w.genesisIdentity(),p);std::vector<GridPos> steps;bool routed=buildCoreGroundRoute(w,origin,p,1,steps);std::cout<<p.x<<","<<p.y<<",chunk="<<chunk.x<<":"<<chunk.y<<",macro-ocean="<<ground.ocean<<",surfaceFootprint="<<surfaceWaterGroundContainsGrid(ground.hydrology,p)<<",core-ground="<<ground.allows(p)<<",route="<<routed<<",steps="<<steps.size()<<",biome="<<static_cast<int>(env.biome)<<"\n";}}
