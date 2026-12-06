import assert from 'node:assert/strict';
import fs from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

// Invoke the shipped geometric check together with the real field projector.
// These two functions only have one runtime dependency on a grid constant.
const read = path => fs.readFileSync(new URL('../../src/render/'+path,import.meta.url),'utf8');
const preview = read('field-g02-preview.ts');
const start = preview.indexOf('type Point=');
const end = preview.indexOf('type PixelFace=',start);
const geom = preview.slice(start,end);
const project = read('field-projection.ts').replace(/^import .*\n/,'');
const source = stripTypeScriptTypes(geom+'\n'+project).replace(/^export /gm,'');
const contract = fs.readFileSync(new URL('../../src/runtime/generated-core-contract.ts',import.meta.url),'utf8');
const span = Number(contract.match(/CORE_WORLD_CHUNK_SPAN_GRID_CELLS\s*=\s*(\d+)/)?.[1]);
assert(span > 0);
const {cull,projection} = new Function('WORLD_GRID_CONTRACT',
  source+'\nreturn {cull:fieldMeshOutsideViewport,projection:createFieldProjection};')({worldUnitsPerChunk:span,gridCellsPerChunk:span});
const viewport = [0,0,100,100];
const id = (x,y) => ({x,y});
const flat = [0,0,0,1,1,1];
assert.equal(cull(flat,-1,0,100,100,id),false,'viewport-edge overlap must keep the original path');
assert.equal(cull(flat,-2,0,100,100,id),true);
assert.equal(cull(flat,0,0,100,100,()=>({x:NaN,y:Infinity})),false);
assert.equal(cull([1,0,0,0,1,1],0,0,100,100,id),false);
assert.equal(cull(flat,0,0,0,100,id),false);
let state=214784;
const random = () => ((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
let cases=0,removals=0;
for(const [width,height] of [[720,1600],[824,1830],[1830,824],[1440,900]]){
 for(const zoom of [.6,.88,1.6,2.3,3.6]){
  for(let i=0;i<500;i++){
   const x=Math.floor(random()*25)-12,y=Math.floor(random()*25)-12;
   const h0=random()*.5,h1=h0+random()*.5;
   const p=projection({width,height,zoom,centerChunkX:0,centerChunkY:0,panX:(random()-.5)*88,panZ:(random()-.5)*88});
   const out=cull([0,0,h0,1,1,h1],x,y,width,height,p.project);
   cases++;
   if(!out)continue;
   removals++;
   // Sample both actual affine endpoints and the interior of the projected
   // box. Every discarded chunk must be wholly on one outside side.
   const samples=[];
   for(const t of [0,.1,.25,.5,.75,.9,1])for(const u of [0,.1,.5,.9,1])for(const v of [0,.1,.5,.9,1]){
    samples.push(p.project(x+u-.5,y+v-.5,h0+(h1-h0)*t));
   }
   assert(samples.every(q=>q.x<viewport[0]-.5)||samples.every(q=>q.x>width+.5)||
      samples.every(q=>q.y<viewport[1]-.5)||samples.every(q=>q.y>height+.5));
  }
 }
}
assert(removals>3000&&cases-removals>100);
console.log('현장 투영 '+cases+'건, 화면 밖 '+removals+'건, 잘못 제외된 지형 0건');
