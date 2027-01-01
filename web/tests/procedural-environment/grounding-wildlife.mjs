import assert from 'node:assert/strict';
import * as THREE from 'three';
import { source } from './compile.mjs';
const { ResidentGroundSurface } = await source('render/resident-grounding.ts');
const { ObserverFoliageClarity, injectFoliageClarity } =
  await source('render/observer-foliage-clarity.ts');
const { PlantWeatherMaterial } = await source('render/procedural-tree-layer.ts');
const { fieldInlandWaterClearance } = await source('render/field-terrain-compositor.ts');

// Use procedural observations tested in Core. Positive values are inside the
// same-owned physical footprint, independent of texture borders.
const stream = {x:-18,y:-33,waterFootprintRadiusCells:1.038288,waterFootprintLinear:true,
  hasDownstream:true,downstreamChunkX:-19,downstreamChunkY:-33};
const lake = {x:16,y:35,waterFootprintRadiusCells:6.275961,waterFootprintLinear:false};
assert(fieldInlandWaterClearance(stream,.25,.5)>1);
assert(fieldInlandWaterClearance(stream,.25,.5+1/32)>0);
assert(fieldInlandWaterClearance(stream,.25,.5+2/32)<0);
assert(fieldInlandWaterClearance(stream,.5+2/32,.5)<0,'do not invent an upstream extension');
assert.equal(fieldInlandWaterClearance(stream,-.001,.5),-Infinity,'left neighbor is a different owner');
assert.equal(fieldInlandWaterClearance(stream,.25,1),-Infinity,'bottom edge belongs to the next owner');
assert(fieldInlandWaterClearance(lake,.5+6/32,.5)>0);
assert(fieldInlandWaterClearance(lake,.5+7/32,.5)<0);
assert.equal(fieldInlandWaterClearance({...lake,waterFootprintRadiusCells:0},.5,.5),-Infinity);
console.log('PASS exact Field freshwater footprint preserves downstream, dry and owner boundaries');

// Actual Core seed-77 common-world spring (1,-2), flowing south toward the coast.
// Exercise the modern mesh draw path without requiring a browser GPU.
const {FieldTerrainCompositor,fieldPoolCell} = await source('render/field-terrain-compositor.ts');
{
  const savedDocument=globalThis.document,savedPath=globalThis.Path2D;
  class RecordedPath {
    points=[];
    moveTo(x,y){this.points.push([x,y]);}
    lineTo(x,y){this.points.push([x,y]);}
    closePath(){}
  }
  const spring={x:1,y:-2,elevation01:.482312,waterKind:'Spring',salinity:'Fresh',
    waterAvailability:.773418,waterFootprintRadiusCells:.653703,waterFootprintLinear:true,
    hasDownstream:true,downstreamChunkX:1,downstreamChunkY:-1};
  function render(chunk,pathEnabled=true){
    globalThis.Path2D=pathEnabled?RecordedPath:undefined;
    const fills=[],draws=[],no=()=>{};
    const context={canvas:{width:360,height:360},save:no,beginPath:no,moveTo:no,lineTo:no,
      closePath:no,clip:no,transform:no,restore:no,drawImage:()=>draws.push(1),
      createLinearGradient:()=>({addColorStop:no}),fill:path=>fills.push(path)};
    const comp=new FieldTerrainCompositor(true);
    const project=(x,y)=>({x:20+(x-chunk.x+.5)*320,y:20+(y-chunk.y+.5)*320});
    assert(comp.paint(context,'77',chunk,(x,y)=>x===chunk.x&&y===chunk.y?chunk:undefined,
      project,()=>chunk.elevation01));
    assert.equal(draws.length,32,'real mesh raster still draws on all 32 faces');
    comp.clear();
    return fills;
  }
  let terrainBytes;
  globalThis.document={createElement:()=>({getContext:()=>({
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData:image=>{terrainBytes=image.data.slice();}
  })})};
  try{
    const fills=render(spring);
    const modernTerrain=terrainBytes;
    render(spring,false);
    assert.deepEqual(modernTerrain,terrainBytes,'Spring Path2D must not recolor the ground raster');
    assert.equal(fills.length,1,'modern Spring paints one joined vector path');
    const points=fills[0].points.map(([x,y])=>[(x-20)/320,(y-20)/320]);
    assert(points.length>12);
    assert(points.some(([,v])=>v>.99),'Core-owned downstream half is painted to the boundary');
    for(const [u,v] of points){
      assert(u>=-1e-8&&u<=1+1e-8&&v>=-1e-8&&v<=1+1e-8,'never spill beyond source ownership');
      assert(fieldInlandWaterClearance(spring,Math.min(u,1-1e-12),Math.min(v,1-1e-12))>=-1e-7,
        'all vertices stay within the Core stroke');
    }
    assert.equal(render({...spring,waterKind:'Stream'}).length,1,'preserve existing vector stream');
    assert.equal(render({...spring,waterKind:'None'}).length,0,'no vector on dry terrain');
    assert.equal(render({...spring,waterFootprintRadiusCells:0}).length,0,'no vector without footprint');
    assert.equal(render(spring,false).length,0,'no-Path2D draws the existing raster fallback');
    console.log('PASS Spring owned vector footprint, stream/dry controls and raster fallback');
    globalThis.Path2D=RecordedPath;
    // The loaded artwork, sun reflections and yard exclusion share the
    // same projected mask. A paused clock must freeze the reflection.
    const comp=new FieldTerrainCompositor(true);
    const water={naturalWidth:900},yard={naturalWidth:640};
    comp.brook=water;
    comp.earth=yard;
    const clips=[],draws=[],dots=[];
    const no=()=>{};
    RecordedPath.prototype.rect=no;
    RecordedPath.prototype.addPath=function(path){this.channel=path;};
    const ctx={canvas:{width:360,height:360},save:no,restore:no,transform:no,
      beginPath:no,moveTo:no,lineTo:no,closePath:no,fill:no,
      translate:no,clip:(...args)=>clips.push(args),
      drawImage:art=>draws.push(art),ellipse:(...args)=>dots.push(args)};
    const project=(x,y)=>({x:180+(x-spring.x)*320,y:180+(y-spring.y)*320});
    comp.paint(ctx,'77',spring,()=>spring,project,()=>.5);
    assert.equal(draws.at(-1),water);
    const mask=clips.at(-1)[0];
    assert.deepEqual(mask.points,fills[0].points);
    comp.paintGlints(ctx,0,0);
    assert.equal(dots.length,0);
    comp.paintGlints(ctx,500,1);
    assert.equal(clips.at(-1)[0],mask);
    assert(dots.length>0);
    const first=dots.splice(0);
    comp.paintGlints(ctx,500,1);
    assert.deepEqual(dots.splice(0),first);
    comp.paintGlints(ctx,700,1);
    assert.notDeepEqual(dots,first);
    comp.paintYard(ctx,140,140,100,false);
    assert.equal(draws.at(-1),yard);
    assert.equal(clips.at(-1)[0].channel,mask);
    assert.equal(clips.at(-1)[1],'evenodd');
    comp.clear();
    dots.length=0;
    comp.paintGlints(ctx,500,1);
    assert.equal(dots.length,0);
    const ponds={naturalWidth:1024};
    for(const waterKind of ['Lake','Wetland','Spring','Stream','River']){
      const pool={...spring,...lake,waterKind,x:spring.x,y:spring.y,hasDownstream:false};
      const painter=new FieldTerrainCompositor(true);
      painter.ponds=ponds;
      const cell=fieldPoolCell(pool);
      assert(waterKind==='Lake'?cell===0||cell===1:cell===(waterKind==='Wetland'?2:3));
      painter.paint(ctx,'77',pool,()=>pool,project,()=>.5);
      assert.equal(draws.at(-1),ponds);
      const rim=clips.at(-1)[0];
      assert(rim.points.length>12);
      for(const [x,y] of rim.points)assert(Math.hypot(x-180,y-180)<=lake.waterFootprintRadiusCells*10+1e-5);
      painter.paintGlints(ctx,500,1);
      assert.equal(clips.at(-1)[0],rim);
      const snapshot=dots.splice(0);
      assert(snapshot.length>0);
      painter.paintGlints(ctx,500,1);
      assert.deepEqual(dots.splice(0),snapshot);
      painter.clear();
    }
    console.log('PASS lake, wetland and round flow variants share the physical clip and pause clock');
    console.log('PASS painted stream clip, clock, darkness, yard exclusion and disposal');
  }finally{
    globalThis.document=savedDocument;
    globalThis.Path2D=savedPath;
  }
}
const {FieldWildlifeMotion} = await source('render/field-wildlife-motion.ts');
const swim = new FieldWildlifeMotion();
const atCenter={id:'true-fish',species:'FreshwaterFish',behavior:'Swim',gridX:-560,gridY:-1040};
const next={...atCenter,gridX:-561};
assert.equal(swim.frame(atCenter,100).gridX,-560);
assert.equal(swim.frame(next,105).gridX,-560,'live observation interpolates the real step');
assert.equal(swim.frame(next,105,true).gridX,-561,'pause shows the actual current checkpoint');
assert.equal(swim.frame(next,125).gridX,-561,'resume does not rewind to the former cell');
console.log('PASS paused fish observations match the Core checkpoint and resume in place');

const pursuit = new FieldWildlifeMotion();
const predator = {id:'predator',species:'Wolf',behavior:'Hunt',gridX:0,gridY:0};
assert.equal(pursuit.frame(predator,100).clip,'idle','readiness is not a strike or walk in place');
assert.equal(pursuit.frame({...predator,gridX:3},110).clip,'hunt','adjacent observed movement uses a gait');
const skipped = pursuit.frame({...predator,gridX:-1},120);
assert.equal(skipped.gridX,-1,'a four-cell separation between authoritative observations must not follow a stale drawn position');
assert.equal(skipped.clip,'idle','a discontinuity is not a known pursuit path or attack');
assert.equal(pursuit.frame({...predator,gridX:-2},130).clip,'hunt','later observed local movement still animates');



{
  const clarity=new ObserverFoliageClarity();
  const camera=new THREE.PerspectiveCamera(42,1,.1,500);
  camera.position.set(0,6,11);
  camera.updateWorldMatrix(true,false);
  const target=new THREE.Vector3(0,.8,0);
  clarity.set(camera,target,false);
  assert(clarity.uniforms.llClarityStrength.value>0);
  assert.deepEqual(clarity.uniforms.llClarityFocus.value.toArray(),target.toArray());
  clarity.set(camera,target,true);
  assert.equal(clarity.uniforms.llClarityStrength.value,.92);
  clarity.set(camera,null,false);
  assert.equal(clarity.uniforms.llClarityStrength.value,0);
  camera.position.set(0,120,160);
  camera.updateWorldMatrix(true,false);
  clarity.set(camera,target,false);
  assert.equal(clarity.uniforms.llClarityStrength.value,0,
    'Zoomed-out globe must not contain transparent forest tunnels');
  const shader={uniforms:{},
    vertexShader:'#include <common>\n#include <begin_vertex>\n#include <project_vertex>',
    fragmentShader:'#include <common>\n#include <color_fragment>\n#include <dithering_fragment>'};
  const weather=new PlantWeatherMaterial(clarity);
  const material=new THREE.MeshLambertMaterial({vertexColors:true});
  weather.install(material);
  material.onBeforeCompile(shader,{});
  assert(shader.vertexShader.includes('llClarityVertex = instanceMatrix * llClarityVertex'));
  assert(shader.fragmentShader.includes('separation < llClarityRadius'));
  assert(shader.fragmentShader.includes('discard;'));
  assert(shader.fragmentShader.includes('llLeafDensity'));
  assert(shader.uniforms.llClarityFocus===clarity.uniforms.llClarityFocus);
  assert(shader.uniforms.llWind===weather.uniforms.llWind);
  material.dispose();
  console.log('PASS near-focus and selected-resident foliage clarity preserves wind, depth and global forest');
}

const { createTerrainGeometryBuilder } = await source('render/terrain-geometry.ts');
const { WildlifeLayer } = await source('render/wildlife-layer.ts');
const { createWildlifeGeometry } = await source('render/procedural-wildlife.ts');
const { LifeLensCoreBridge } = await source('runtime/core-bridge.ts');
const { WORLD_GRID_CONTRACT: grid } = await source('runtime/lifelens-contract.ts');
const samples = Array.from({length: 289}, (_, i) => {
  const x = i % 17, y = Math.floor(i / 17);
  return .3 + .07 * Math.sin(x * .8) * Math.sin(y * .65);
});
const chunk = {x: -2, y: 3, elevation01: .3, elevationSamples: samples,
  waterKind: 'None', waterAvailability: 0};
const terrain = {available: true, worldSeed: 'wildlife', centerChunkX: -2,
  centerChunkY: 3, chunks: [chunk]};
const ground = new ResidentGroundSurface();
const ray = new THREE.Raycaster();
const legacy = { available: true, centerChunkX: 0, centerChunkY: 0,
  radiusChunks: 1, chunks: [], humanTraces: { total: 1, entries: [] } };
const fallback = new LifeLensCoreBridge({ terrainWindowJson: () => JSON.stringify(legacy) });
assert.deepEqual(fallback.humanTracesWindow(0, 0, 1), {
  available: true, centerChunkX: 0, centerChunkY: 0, radiusChunks: 1,
  humanTraces: legacy.humanTraces,
});
const observedWildlife = { available: true, geographicallyConditioned: false,
  regionalWeatherApplied: false, animals: [] };
const current = new LifeLensCoreBridge({ terrainWindowJson: () => JSON.stringify({ ...legacy, wildlife: observedWildlife }) });
assert.deepEqual(current.humanTracesWindow(0, 0, 1).wildlife, observedWildlife);
const direct = new LifeLensCoreBridge({ humanTracesWindowJson: () => JSON.stringify({ ...legacy, wildlife: observedWildlife }) });
assert.deepEqual(direct.humanTracesWindow(0, 0, 1).wildlife, observedWildlife);
console.log('PASS legacy observer response shape and actual wildlife forwarding');
let assertions = 0;
for (const detailed of [false, true]) {
  const window = {...terrain, chunks: [{...chunk, elevationSamples: detailed ? samples : undefined}]};
  ground.setTerrain(window, -2, 3);
  const geometry = createTerrainGeometryBuilder(window)(window.chunks[0]);
  const material = new THREE.MeshBasicMaterial({side: THREE.DoubleSide});
  const mesh = new THREE.Mesh(geometry, material); mesh.updateMatrixWorld();
  // Peaks, valleys, both triangle halves, corners, and negative-world chunks.
  for (let x = -3.9; x < 4; x += .31) for (let z = -3.9; z < 4; z += .37) {
    ray.set(new THREE.Vector3(x, 100, z), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(mesh)[0]; assert(hit);
    assert(Math.abs(ground.height(x, z) - hit.point.y) < 2e-6); assertions++;
  }
  const before = ground.height(.7, -.9);
  ground.setTerrain(window, 5, -4);
  assert(Math.abs(ground.height(.7 - 7 * grid.worldUnitsPerChunk, -.9 + 7 * grid.worldUnitsPerChunk) - before) < 1e-8);
  assert.equal(ground.height(NaN, 0), null); assert.equal(ground.height(1e9, 1e9), null);
  geometry.dispose(); material.dispose();
}
console.log('PASS grounding matches', assertions, 'actual rendered triangle intersections, with rebasing');
for (const species of ['Hare', 'Deer', 'Wolf', 'FreshwaterFish', 'Tiger']) {
  const a = createWildlifeGeometry(species), b = createWildlifeGeometry(species);
  assert.deepEqual(a.getAttribute('position').array, b.getAttribute('position').array);
  assert([...a.getAttribute('position').array, ...a.getAttribute('normal').array].every(Number.isFinite));
  assert(a.boundingBox.min.y >= -1e-6); assert(a.getAttribute('color'));
  a.dispose(); b.dispose();
}
// Q1 authored seamless body: near/mid/far use genuinely reduced geometry
// density and preserve pose, grounded sole, deterministic identity/pigment.
for(const species of ['Hare','Deer','Wolf','FreshwaterFish','Tiger']){
  const near=createWildlifeGeometry(species,'Female','near');
  const mid=createWildlifeGeometry(species,'Female','mid');
  const far=createWildlifeGeometry(species,'Female','far');
  assert.equal(near.userData.wildlifeSurfaceKind,'fused-implicit');
  assert.equal(near.userData.wildlifeAuthoredVersion,'Q1');
  assert(near.index.count>mid.index.count*1.3,'Near mesh insufficiently detailed '+species);
  assert(mid.index.count>far.index.count*1.3,'Far LOD insufficiently lighter '+species);
  assert(near.boundingBox.min.y>=-1e-6&&mid.boundingBox.min.y>=-1e-6);
  assert(near.getAttribute('wildlifeSpeciesId'));
  assert(near.getAttribute('normal').array.every(Number.isFinite));
  near.dispose();mid.dispose();far.dispose();
}
const doe=createWildlifeGeometry('Deer','Female','near'),
  buck=createWildlifeGeometry('Deer','Male','near');
assert(buck.boundingBox.max.y>doe.boundingBox.max.y+.15,
  'Male deer must grow true authored antlers');
doe.dispose();buck.dispose();
console.log('PASS 5 seamless fur surfaces, sex differences and 3 actual GPU LODs');
const animals = ['Hare', 'Deer', 'Wolf'].map((species, i) => ({id: String(i), species, sex: 'Female',
  gridX: -2 * grid.gridCellsPerChunk + 16 + i, gridY: 3 * grid.gridCellsPerChunk + 16, ageDays: 900}));
const wildlife = {available: true, geographicallyConditioned: false, regionalWeatherApplied: false, animals};
const layer = new WildlifeLayer(); const snapshot = {...terrain, wildlife};
const original = JSON.stringify(snapshot); layer.setTerrain(snapshot);
assert.equal(layer.instanceCount, 3); assert.equal(JSON.stringify(snapshot), original);
const first = layer.group.children.map(mesh => [...mesh.instanceMatrix.array]);
layer.setTerrain(snapshot); assert.deepEqual(layer.group.children.map(mesh => [...mesh.instanceMatrix.array]), first);
layer.setTerrain({...terrain, wildlife: {...wildlife, animals: [animals[0], animals[0], {...animals[1], gridX: NaN}]}});
assert.equal(layer.instanceCount, 1);
layer.setTerrain({...terrain, wildlife: {...wildlife, animals: []}}); assert.equal(layer.instanceCount, 0);
layer.setTerrain(snapshot); assert.equal(layer.instanceCount, 3);
const moving={...terrain,wildlife:{...wildlife,animals:[
  {...animals[0],gridX:animals[0].gridX+3,behavior:'Flee'},...animals.slice(1)
]}};
layer.setTerrain(moving);
const m0=[...layer.group.children[0].instanceMatrix.array];
layer.update(.016);
const m1=[...layer.group.children[0].instanceMatrix.array];
assert.notDeepEqual(m0,m1);
const nextFarAnimal = {...animals[0],gridX:animals[0].gridX+8,behavior:'Hunt'};
layer.setTerrain({...moving,wildlife:{...moving.wildlife,animals:[nextFarAnimal,...animals.slice(1)]}});
const farX = (nextFarAnimal.gridX / grid.gridCellsPerChunk - terrain.centerChunkX - .5) * grid.worldUnitsPerChunk;
const farMatrix = new THREE.Matrix4(), farPosition = new THREE.Vector3();
const readFarX = () => {
  layer.group.children[0].getMatrixAt(0,farMatrix);
  return farPosition.setFromMatrixPosition(farMatrix).x;
};
assert(Math.abs(readFarX()-farX)<.0001,'the 3D ground projection immediately shows the observed distant cell');
layer.update(.016);
assert(Math.abs(readFarX()-farX)<.0001,'no invented long-distance Hunt gait after a checkpoint gap');
// Repeated authority while paused freezes old interpolation. A genuinely new
// land destination while paused (e.g. after day fast-forward) takes effect
// without stepping the clock or animating an unobserved route.
const observed=(x,y)=>({...snapshot,wildlife:{...wildlife,animals:[{...animals[0],gridX:x,gridY:y}]}});
const firstAnimal=animals[0];
const x0=firstAnimal.gridX,y0=firstAnimal.gridY;
layer.setTerrain(observed(x0,y0));
layer.rebasePresentation();
layer.setTerrain(observed(x0+1,y0));
layer.update(.032);
const movingX=readFarX();
const projected=(x)=>(x/grid.gridCellsPerChunk-terrain.centerChunkX-.5)*grid.worldUnitsPerChunk;
assert(movingX>projected(x0)&&movingX<projected(x0+1),'adjacent live observations interpolate');
layer.setSimulationSpeed(0);
layer.setTerrain(observed(x0+1,y0)); layer.update(.032);
assert.equal(readFarX(),movingX,'ordinary pause and identical authority preserve current interpolation');
layer.setTerrain(observed(x0+1,y0+1)); layer.update(.032);
assert(Math.abs(readFarX()-projected(x0+1))<.0001,'new paused land observation displays the authoritative destination immediately');
const pausedMatrix=new THREE.Matrix4(),landMesh=layer.group.children[0];
landMesh.getMatrixAt(0,pausedMatrix);layer.update(.1);
assert.deepEqual(landMesh.instanceMatrix.array.slice(0,16),Float32Array.from(pausedMatrix.toArray()),'new paused position does not advance animation or interpolation');
layer.setSimulationSpeed(1);
layer.setTerrain(observed(x0+2,y0+1));layer.update(.032);
assert(readFarX()>projected(x0+1)&&readFarX()<projected(x0+2),'the next live move remains smooth');
for(let i=0;i<100;i++)layer.update(.1);
layer.setTerrain(terrain); assert.equal(layer.instanceCount, 0);
layer.setTerrain({...snapshot, available: false}); assert.equal(layer.instanceCount, 0);
let disposed = 0; for (const mesh of layer.group.children) mesh.geometry.addEventListener('dispose', () => disposed++);
layer.dispose(); assert.equal(disposed, 18); assert.equal(layer.group.children.length, 0);
console.log('PASS Core-only observation, deduplication, removal, legacy runtime, reload, disposal');

// Use the actual rendered freshwater surface and body bounds: adult fish must
// not protrude above water, and shallow water must not bury them in the bed.
const { buildFlowWaterSurfaceGeometry } = await source('render/water-geometry.ts');
const fishLayer = new WildlifeLayer();
for (const ageDays of [0, 900]) for (const bed of [.2, .3]) {
  const lake = {...terrain, chunks: [{...chunk, waterKind: 'Lake', salinity: 'Fresh',
    waterAvailability: 1, elevationSamples: Array(289).fill(bed)}],
    wildlife: {...wildlife, animals: [{...animals[0], species: 'FreshwaterFish', ageDays}]}};
  fishLayer.setTerrain(lake);
  if (bed === .3) { assert.equal(fishLayer.instanceCount, 0); continue; }
  assert.equal(fishLayer.instanceCount, 1);
  const fish = fishLayer.group.children[3], matrix = new THREE.Matrix4();
  fish.getMatrixAt(0, matrix);
  const bounds = fish.geometry.boundingBox.clone().applyMatrix4(matrix);
  const waterGeometry = buildFlowWaterSurfaceGeometry(lake);
  const waterMaterial = new THREE.MeshBasicMaterial({side: THREE.DoubleSide});
  const water = new THREE.Mesh(waterGeometry, waterMaterial); water.updateMatrixWorld();
  ray.set(new THREE.Vector3(0, 100, 0), new THREE.Vector3(0, -1, 0));
  const surface = ray.intersectObject(water)[0]; assert(surface);
  ground.setTerrain(lake, lake.centerChunkX, lake.centerChunkY);
  assert(bounds.min.y > ground.height(0, 0));
  assert(bounds.max.y < surface.point.y);
  waterGeometry.dispose(); waterMaterial.dispose();
}
fishLayer.dispose();
console.log('PASS juvenile/adult fish fit below actual water and above bed; shallow fish hidden');

{
  // Regression corresponds to the observed shape Rest position -> local step
  // (still Rest) -> Flee label without a new position. This is not a new route.
  const observer = new WildlifeLayer(undefined,null);
  let last;
  observer.native.draw = pose => { last=pose; return true; };
  const h=animals[0];
  const at=(x,behavior)=>({...terrain,wildlife:{...wildlife,animals:[{...h,gridX:x,behavior}]}});
  observer.setTerrain(at(h.gridX,'Rest'));
  observer.setTerrain(at(h.gridX+1,'Rest'));
  observer.update(.016);
  assert.equal(last.behavior,'Rest');
  assert(last.speed>0);
  const formerSpeed=last.speed;
  const formerHeading=last.heading;
  observer.setTerrain(at(h.gridX+1,'Flee'));
  observer.update(.016);
  assert.equal(last.behavior,'Rest','a Flee observation without a step cannot relabel the existing segment');
  assert.equal(last.speed,formerSpeed,'a label-only update cannot accelerate the preceding step');
  assert.equal(last.heading,formerHeading,'a label-only update cannot turn the animal');
  observer.setTerrain(at(h.gridX+2,'Flee'));
  observer.update(.016);
  assert.equal(last.behavior,'Flee','a new observed local flee step still uses the flee gait');
  assert(last.speed>formerSpeed);
  for(let i=0;i<100;i++)observer.update(.032);
  assert.equal(last.speed,0,'do not keep running on the spot at the authoritative destination');
  assert.equal(last.behavior,'Flee','once stationary, current Core behavior remains visible to the consumer');
  observer.dispose();
  console.log('PASS classic wildlife gait belongs to the observed displacement, not a label-only update');
}

{
  // Public Core seed 17, hare -12:35:16134948085204779011: m714 Flee,
  // m720 Flee two cells north, m726 explicitly Rest at that same endpoint.
  // Use the local dry fixture to isolate the render-frame scheduling.
  const observer=new WildlifeLayer(undefined,null), h=animals[0];
  let last; observer.native.draw=p=>{last=p;return true;};
  const at=(dy,behavior)=>({...terrain,wildlife:{...wildlife,animals:[{...h,gridY:h.gridY+dy,behavior}]}});
  observer.setTerrain(at(0,'Flee')); const origin=last.z;
  observer.setTerrain(at(-2,'Flee')); observer.update(.5);
  const goal=origin-2*8/32, inTransit=last.z;
  assert(inTransit>goal&&inTransit<origin&&last.speed>0,'delayed render legitimately still in transit');
  observer.setSimulationSpeed(0);
  observer.setTerrain(at(-2,'Flee'));
  assert.equal(last.z,inTransit,'ordinary pause and an unchanged label freeze the step');
  const heading=last.heading;
  observer.setTerrain(at(-2,'Rest'));
  assert.equal(last.z,goal,'new authoritative rest ends the old movement at the observed point');
  assert.equal(last.heading,heading);assert.equal(last.speed,0);assert.equal(last.behavior,'Rest');
  observer.setSimulationSpeed(1);
  observer.setTerrain(at(-1,'Rest')); observer.update(.016);
  assert(last.z>goal&&last.speed>0,'a position change marked Rest is still a real step');
  observer.setTerrain(at(-1,undefined)); observer.update(.016);
  assert(last.speed>0,'missing legacy behavior is not evidence of stopping');
  observer.setTerrain(at(-1,'Rest')); observer.update(.016);
  assert(last.speed>0,'a previously missing label does not prove an observed transition');
  observer.dispose();
  console.log('PASS observed new land rest ends only a prior labeled same-target movement tail');
}
