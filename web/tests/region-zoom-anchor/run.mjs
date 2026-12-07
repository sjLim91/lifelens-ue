import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import ts from 'typescript';
import { createRequire } from 'node:module';
const external = createRequire(import.meta.url);

const modules = new Map();
function load(file) {
  if (modules.has(file)) return modules.get(file).exports;
  const module = { exports: {} };
  modules.set(file, module);
  const code = ts.transpileModule(readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  new Function('require','module','exports',code)(
    id => id.startsWith('.') ? load(resolve(dirname(file), id + '.ts')) : external(id),module,module.exports,
  );
  return module.exports;
}

const src = resolve(import.meta.dirname, '../../src');
const { IsometricCanvasWorldRenderer } = load(resolve(src, 'render/isometric-canvas-world-renderer.ts'));
const { createIsometricProjection } = load(resolve(src, 'render/isometric-projection.ts'));
const { WORLD_GRID_CONTRACT } = load(resolve(src, 'runtime/lifelens-contract.ts'));
const chunk = WORLD_GRID_CONTRACT.worldUnitsPerChunk;
let matched = 0, capped = 0, crossed = 0;
for (const [width,height,dpr] of [[824,1710,2],[1830,704,2],[840,736,1]]) {
  const rect = {left:15,top:65,width:width/dpr,height:height/dpr};
  const canvas = {width,height,getBoundingClientRect:()=>rect};
  const renderer = new IsometricCanvasWorldRenderer({...canvas,getContext:()=>({})},{});
  for (const extent of [3,5,9])
  for (const zoom of [.55,1.25,2.3,6.4])
  for (const nextZoom of [.05,.55,1,4.2,6.4,10])
  for (const center of [-101,0,105])
  for (const elevation of [0,.15,.5,.84,1])
  for (const [x,z] of [[-1.9,-.43],[-.1,.4],[1.64,1.06]]) {
    const view={width,height,extent,zoom,centerChunkX:center,centerChunkY:1-center,panX:1.6,panZ:-3.7};
    // Supply the last displayed view without substituting a terrain result.
    // The zoom path must not consult sampling or picking at all.
    renderer.last={view,sample(){throw Error('zoom re-read terrain');}};
    const before=createIsometricProjection(view);
    const point=before.project(x,z,elevation);
    if(point.x<0||point.y<0||point.x>=width||point.y>=height)continue;
    const pan=renderer.zoomPanFromDisplayedMap(
      rect.left+point.x/dpr,rect.top+point.y/dpr,center,1-center,zoom,nextZoom,view.panX,view.panZ);
    assert(pan);
    const px=view.panX+pan.x,pz=view.panZ+pan.z;
    const cx=Math.trunc(px/chunk),cz=Math.trunc(pz/chunk);
    const afterProjection=createIsometricProjection({...view,zoom:nextZoom,centerChunkX:center+cx,
      centerChunkY:1-center+cz,panX:px-cx*chunk,panZ:pz-cz*chunk});
    const after=afterProjection.project(x-cx,z-cz,elevation);
    assert(Math.hypot(after.x-point.x,after.y-point.y)<1e-8,'same projected point survives zoom and recenter');
    if (before.tile===afterProjection.tile) {
      assert.deepEqual(pan,{x:0,z:0});
      capped++;
    }
    if(cx||cz)crossed++;
    matched++;
  }
  const view={width,height,extent:5,zoom:1.25,centerChunkX:20,centerChunkY:30,panX:2,panZ:-3};
  renderer.last={view};
  const x=rect.left+rect.width/2,y=rect.top+rect.height/2;
  const zoom=(...a)=>renderer.zoomPanFromDisplayedMap(...a);
  assert.equal(zoom(rect.left-1,y,20,30,1.25,2,2,-3),null,'outside viewport');
  assert.equal(zoom(x,y,21,30,1.25,2,2,-3),null,'stale chunk');
  assert.equal(zoom(x,y,20,30,1.20,2,2,-3),null,'stale zoom');
  assert.equal(zoom(x,y,20,30,1.25,2,3,-3),null,'stale pan');
  assert.equal(zoom(x,y,20,30,1.25,NaN,2,-3),null,'invalid input');
  renderer.last={view:{...view,width:width-10}};
  assert.equal(zoom(x,y,20,30,1.25,2,2,-3),null,'unpainted resize');
  renderer.last=null;
  assert.equal(zoom(x,y,20,30,1.25,2,2,-3),null,'no previously painted region');
}
assert(matched>6000&&capped>900&&crossed>4000,JSON.stringify({matched,capped,crossed}));
console.log(`PASS region zoom: ${matched} anchored, ${crossed} cross chunk, ${capped} clamped unchanged; stale/offscreen fallback`);
