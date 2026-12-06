import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
const code=readFileSync(new URL('../../src/render/field-projection.ts',import.meta.url),'utf8').replace(/^import .*\n/,'');
const contract=readFileSync(new URL('../../src/runtime/generated-core-contract.ts',import.meta.url),'utf8');
const span=+contract.match(/CORE_WORLD_CHUNK_SPAN_GRID_CELLS\s*=\s*(\d+)/)?.[1];
assert(span>0);
const {createFieldProjection,fieldZoomPanDelta}=new Function('WORLD_GRID_CONTRACT',
 stripTypeScriptTypes(code).replace(/^export /gm,'')+'\nreturn {createFieldProjection,fieldZoomPanDelta};')
 ({worldUnitsPerChunk:span,gridCellsPerChunk:span});
let n=0,max=0;
for(const [width,height] of [[720,1600],[824,1830],[1830,824],[1440,900]]){
 for(const z of [.6,.88,1.62,2.3,3.6])for(const next of [.6,.88,1.62,2.3,3.6]){
  const view={width,height,zoom:z,centerChunkX:-35,centerChunkY:-31,panX:2.93,panZ:-3.97};
  const old=createFieldProjection(view);
  assert.equal(fieldZoomPanDelta(view,8,height/2,next,2.93,-3.97),null);
  assert.equal(fieldZoomPanDelta(view,width/2,height/2,next,NaN,-3.97),null);
  if(z===next){assert.equal(fieldZoomPanDelta(view,width/2,height/2,next,2.93,-3.97),null);continue;}
  for(const u of [.12,.4,.55,.79,.88])for(const v of [.15,.33,.51,.68,.85])for(const elevation of [.06,.25,.57,.74,.99]){
   const px=width*u,py=height*v,rawX=2.9,rawZ=-4.0;
   const delta=fieldZoomPanDelta(view,px,py,next,rawX,rawZ);
   assert(delta);
   const a=old.inverse(px,py,elevation);
   const candidate=createFieldProjection({...view,zoom:next,panX:rawX+delta.x,panZ:rawZ+delta.z});
   const b=candidate.project(a.x/span,a.z/span,elevation);
   const err=Math.max(Math.abs(b.x-px),Math.abs(b.y-py));
   assert(err<1e-9);
   n++;max=Math.max(max,err);
  }
 }
}
console.log('같은 높이의 확대 기준점 '+n+'건, 가장 큰 픽셀 오차 '+max);
