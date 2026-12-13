import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
const result = await build({ entryPoints:['src/render/legacy-canvas-world-renderer.ts'],
  bundle:true, write:false, format:'cjs', platform:'node', packages:'external' });
const module = { exports:{} };
new Function('require','module','exports',result.outputFiles[0].text)(require,module,module.exports);
const { LegacyCanvasWorldRenderer } = module.exports;

const measurements = [], draws = [], placementBatches = [];
let bounds;
const context = new Proxy({
  measureText(value) {
    measurements.push(value);
    return { width: Array.from(value).reduce((width,c)=>width+(/[가-힣]/.test(c)?14:8),0) };
  },
  roundRect(x,y,width,height) { bounds={x,y,width,height}; },
  fillText(value,x,y,maxWidth) { draws.push({value,x,y,maxWidth,bounds}); },
  createLinearGradient() {return {addColorStop(){}};},
}, { get(target,key){return key in target?target[key]:()=>{};} });
const canvas = { width:780,height:1568,getContext:()=>context,getBoundingClientRect:()=>({width:390,height:784,left:0,top:0}) };
const overlay = { ready:false,setResidents(positions){placementBatches.push(positions);} };
const continuity = { positionFor(r){return {x:r.gridX,y:r.gridY};} };
globalThis.window = { devicePixelRatio:2 };
const renderer = new LegacyCanvasWorldRenderer(canvas,overlay,continuity);

const [gx,gy]=[1136,560];
const centerX=Math.floor(gx/32),centerY=Math.floor(gy/32);
const terrain={available:true,worldSeed:'874213954',chunks:[]};
for(let dx=-1;dx<=1;dx++) for(let dy=-1;dy<=1;dy++) terrain.chunks.push({
  x:centerX+dx,y:centerY+dy,elevation01:.55,biome:'Grassland',waterKind:'None',
});
// Real seed 874213954/population seed 5901341880753099292 at m480; only
// terrain and Canvas measurement plumbing are controlled in this small regression.
const actual=[['1','Seojun','Male',1135,559],['2','Minseok','Male',1137,559],
 ['3','Jia','Female',1135,561],['4','Eunji','Female',1137,561]]
 .map(([id,name,sex,gridX,gridY])=>({id,name,sex,gridX,gridY,activityLabel:'Idle'}));
const options={terrain,residents:actual,centerX,centerY,zoom:1.25,angle:-.68};
renderer.draw(options);
const names=['서준','민석','지아','은지'];
assert.deepEqual(measurements,names);
assert.deepEqual(draws.map(row=>row.value),names);
assert.deepEqual(placementBatches[0].map(row=>[row.id,row.name]),actual.map(row=>[row.id,row.name]));
const actualPlacement=placementBatches[0].map(({id,x,y})=>({id,x,y}));
for (const draw of draws) {
  assert.equal(draw.x,draw.bounds.x+draw.bounds.width/2);
  assert.equal(draw.y,draw.bounds.y+draw.bounds.height/2);
  assert(draw.bounds.width>classWidth(draw.value));
}
function classWidth(s){return Array.from(s).reduce((n,c)=>n+(/[가-힣]/.test(c)?14:8),0);}
measurements.length=draws.length=0;
renderer.draw({...options,residents:[{...actual[0],name:'Alex'},{...actual[1],name:'민석'}]});
assert.deepEqual(measurements,['미등록 이름(Alex)','민석']);
assert.deepEqual(draws.map(row=>row.value),measurements);
assert.deepEqual(placementBatches[1].map(({id,x,y})=>({id,x,y})),actualPlacement.slice(0,2));
assert.equal(placementBatches[1][0].name,'Alex');
console.log('PASS D17 legacy Canvas measures and paints exactly the same localized display string without changing resident overlay identity or position');
