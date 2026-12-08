#include "lifelens/Hydrology.h"
#include <cassert>
#include <cstring>
#include <iostream>
using namespace lifelens;
static void equalDirect(const WorldGenesisIdentity& genesis, ChunkCoord chunk){
 const double direct=deriveContinuousSurfaceElevation01(genesis,continuousHydrologyChunkCenterGrid(chunk));
 const double first=continuousHydrologyElevation01(genesis,chunk);
 const double again=continuousHydrologyElevation01(genesis,chunk);
 assert(std::memcmp(&direct,&first,sizeof(double))==0);
 assert(std::memcmp(&direct,&again,sizeof(double))==0);
}
int main(){
 const WorldGenesisIdentity identities[]={{16616437913577436908ULL,9,4},{77,9,4},{77,10,4},{77,9,3},{77,9,1}};
 const ChunkCoord anchor{-23,-5};
 std::size_t checked=0;
 for(int pass=0;pass<2;++pass){
  for(const auto& identity:identities){
   equalDirect(identity,anchor);++checked;
   for(int y=-36;y<36;++y)for(int x=-38;x<38;++x){
    if((x+y)%3)continue;
    equalDirect(identity,{x,y});++checked;
   }
  }
 }
 for(const auto& id:identities){equalDirect(id,anchor);++checked;}
 std::cout<<"exact scalar cache probe: tested "<<checked<<" signed chunk/genesis identities twice, replacing >256 slots and revisiting origin\n";
}
