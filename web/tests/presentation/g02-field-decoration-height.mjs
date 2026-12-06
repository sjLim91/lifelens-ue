import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
const t=url=>readFileSync(new URL('../../src/render/'+url+'.ts',import.meta.url),'utf8');
const load=(code,parts,args=[])=>new Function(...args.map(([name])=>name),stripTypeScriptTypes(code.replace(/^import[^;]+;\n/gm,'')).replace(/^export /gm,'')+'\nreturn {'+parts.join(',')+'}')(...args.map(([,value])=>value));
const {fieldDecorationElevationWindow:range,fieldDecorationOutsideView:outside}=load(t('field-decoration-culling'),['fieldDecorationElevationWindow','fieldDecorationOutsideView']);
const {createFieldProjection}=load(t('field-projection'),['createFieldProjection'],[['WORLD_GRID_CONTRACT',{worldUnitsPerChunk:8,gridCellsPerChunk:8}]]);
assert.equal(range(undefined),null);
assert.equal(range(Array(288).fill(.5)),null);
assert.equal(range(Array(289).fill(NaN)),null);
assert.equal(range(Array(289).fill(Infinity)),null);
assert.equal(range(Array(289).fill(2.001)),null);
let sampled=0,clips=0;
for(const [width,height] of [[412,915],[915,412],[824,1830],[1830,824]])for(const zoom of [.6,.859375,1.25,2.3,3.6])for(const pan of [-7,0,3]){
 const projection=createFieldProjection({width,height,zoom,centerChunkX:-35,centerChunkY:-31,panX:1,panZ:pan});
 for(const [low,high] of [[0,1],[.51,.59],[.1,.17],[.82,.97],[-1.85,1.93],[.333,.333]])for(let row=-28;row<=31;row++){
  const elevations=Array.from({length:289},(_,i)=>low+(high-low)*(i%17)/16);
  const r=range(elevations);
  assert(r&&r===range(elevations)&&r[0]<=low&&r[1]>=high);
  for(const shadow of [15,53,146,390]){
   const lowY=projection.project(0,row-.5,r[1]).y,highY=projection.project(0,row+.5,r[0]).y;
   if(!outside(lowY,highY,height,shadow))continue;
   clips++;
   for(const v of [0,.04,.28,.5,.94,1])for(const z of [low,(low+high)/2,high,low-1e-9,high+1e-9]){
    sampled++;
    const y=projection.project(0,row+v-.5,z).y;
    assert(y+shadow<0||y-shadow>height,'경사지에서 보이는 그림 제외');
   }
  }
 }
}
assert(clips>7000&&sampled>200000);
console.log('실제 투영의 높이 범위 표본 '+sampled+'건, 보이는 장식 제외 0건');
