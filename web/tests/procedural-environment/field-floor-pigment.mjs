import assert from 'node:assert/strict';
import { source } from './compile.mjs';
const { fieldNaturalFloorColor }=await source('render/field-natural-art.ts');

const base={waterKind:'None',elevation01:.55,grassCoverage01:.71,
  forestCoverage01:.2,rockCoverage01:.2,wetlandCoverage01:.2};
const distance=(a,b)=>Math.max(...[1,3,5].map(i=>Math.abs(
  Number.parseInt(a.slice(i,i+2),16)-Number.parseInt(b.slice(i,i+2),16))));
for(const [key,cutoff] of [
  ['forestCoverage01',.60],['rockCoverage01',.65],['wetlandCoverage01',.54],
]){
  const colorAt=(coverage)=>fieldNaturalFloorColor({...base,[key]:coverage});
  assert(distance(colorAt(cutoff-.0001),colorAt(cutoff+.0001))<=1,
    key+' must not have a visible pigment step at the old threshold');
  assert(distance(colorAt(cutoff-.04),colorAt(cutoff+.04))>=5,
    key+' should still have a recognizable material transition');
  for(let i=-5;i<5;i++)assert(distance(colorAt(cutoff+i*.01),colorAt(cutoff+(i+1)*.01))<=4,
    key+' should distribute the transition across adjacent coverages');
}
for(const [sample,color] of [
  [base,'#6e9059'],
  [{...base,forestCoverage01:.9},'#577c4c'],
  [{...base,rockCoverage01:.87},'#798465'],
  [{...base,wetlandCoverage01:.82},'#608967'],
  [{...base,waterKind:'Spring',forestCoverage01:.6001},'#5b7e4d'],
  [{...base,waterKind:'Ocean'},'#508c9a'],
  [{...base,waterKind:'Coast'},'#b9b58b'],
  [{...base,forestCoverage01:.92,rockCoverage01:.93,wetlandCoverage01:.94},'#5c8768'],
])assert.equal(fieldNaturalFloorColor(sample),color,'preserve established dominant and coast colors');
const { fieldWorldGroundColor }=await source('render/field-terrain-compositor.ts');
const west={...base,x:0,y:0,forestCoverage01:.5999};
const east={...base,x:1,y:0,forestCoverage01:.6001};
const lookup=(x,y)=>y===0?(x===0?west:x===1?east:undefined):undefined;
for(let i=0;i<=20;i++){
  const v=i/20;
  const left=fieldWorldGroundColor('77',0,0,1,v,lookup,undefined,true);
  const right=fieldWorldGroundColor('77',1,0,0,v,lookup,undefined,true);
  assert(left.every((channel,index)=>Math.abs(channel-right[index])<1e-9),
    'keep projected ground palette continuous at an observed chunk edge');
}
console.log('PASS G02 continuous field materials and strong-surface controls');

// A late meadow decode should reuse the elevation raster and leave picking
// on the displayed frame intact. Covered water stays fully opaque.
const { FieldTerrainCompositor }=await source('render/field-terrain-compositor.ts');
const saved={document:globalThis.document,Image:globalThis.Image};
try {
  let ready=0,created=0;const images=[];
  const alpha=[],noop=()=>{};
  const context={
    canvas:{width:400,height:400},save:noop,restore:noop,scale:noop,translate:noop,
    fillRect:noop,drawImage:noop,clip:noop,transform:noop,moveTo:noop,lineTo:noop,
    closePath:noop,beginPath:noop,
    createImageData:(w,h)=>{created++;return {data:new Uint8ClampedArray(w*h*4)};},
    putImageData:({data})=>alpha.push([data[(40*80+40)*4+3],data[3]]),
  };
  globalThis.document={baseURI:'https://example.test/',createElement:()=>({getContext:()=>context})};
  globalThis.Image=class {constructor(){images.push(this);}naturalWidth=0;complete=false;};
  const comp=new FieldTerrainCompositor(true);
  comp.warm(()=>ready++);
  const lake={...base,x:0,y:0,waterKind:'Lake',waterFootprintRadiusCells:5};
  const paint=()=>comp.paint(context,'77',lake,(x,y)=>x===0&&y===0?lake:undefined,
    (x,y)=>({x:200+x*300,y:200+y*300}),()=>.5);
  assert(paint());assert.deepEqual(alpha,[[255,255]]);
  const picked=comp.pick(200,200);
  assert(picked);
  // V4 must not borrow the legacy artwork whose V4 reuse is not documented.
  const image=images.find(i=>i.src.endsWith('/field/v4-dry-floor-pigment.webp'));
  assert.ok(image,'expected the independent V4 dry pigment');
  assert.ok(!images.some(i=>i.src.endsWith('/field/meadow-floor.webp')));
  const legacyImages=images.length,legacy=new FieldTerrainCompositor(false);
  legacy.warm(()=>{});
  assert.deepEqual(images.slice(legacyImages).map(i=>new URL(i.src).pathname),['/field/meadow-floor.webp']);
  image.naturalWidth=640;image.complete=true;image.onload();
  assert.equal(ready,1);
  assert.deepEqual(comp.pick(200,200),picked);
  assert(paint());assert(paint());
  assert.equal(created,1);
  assert.equal(alpha.length,2);
  assert.equal(alpha[1][0],255);assert(alpha[1][1]<255);
  comp.clear();
} finally { Object.assign(globalThis,saved); }
console.log('PASS delayed meadow load, dry cover, water mask and unchanged ground picking');

// A drag inside the overscan can reuse the raster, but the inverse mapping
// must use exactly the displayed offset, including fractional canvas pixels.
{
  const original=globalThis.document;
  const noop=()=>{};
  const layer={drawImage:noop,save:noop,restore:noop,clip:noop,transform:noop,
    beginPath:noop,moveTo:noop,lineTo:noop,closePath:noop};
  globalThis.document={createElement:()=>({getContext(){layer.canvas=this;return layer;}})};
  try{
    const comp=new FieldTerrainCompositor(true);
    comp.create=()=>({});
    const view={width:360,height:720,centerChunkX:0,centerChunkY:0,zoom:1};
    const cell={...base,x:0,y:0},terrain={worldSeed:'77',chunks:[cell]};
    let draws=0;
    const paint=(x,y,window=terrain)=>comp.paintProjectedLayer(layer,view,window,(ctx,border)=>{
      draws++;
      comp.paint(ctx,'77',cell,()=>cell,(u,v)=>({x:x+border+300*u,y:y+border+200*v}),()=>.5);
      return 1;
    },{x,y});
    for(const [x,y] of [[180,360],[157.25,381.125],[229,343]]){
      paint(x,y);
      const p=comp.pick(x+30,y-20);
      assert(Math.abs(p.x-.1)<1e-9 && Math.abs(p.y+.1)<1e-9);
    }
    assert.equal(draws,1);
    paint(80,360);assert.equal(draws,2);
    paint(80,360,{...terrain,chunks:[cell]});assert.equal(draws,3);
    comp.clear();assert.equal(comp.pick(80,360),null);
  }finally{globalThis.document=original;}
  console.log('PASS pan buffer reuse, fractional picking and invalidation');
}

const {fieldUnderstory,fieldInlandWaterClearance}=await source('render/field-terrain-compositor.ts');
const {WORLD_GRID_CONTRACT}=await source('runtime/lifelens-contract.ts');
const river={...base,x:3,y:4,waterKind:'Stream',waterFootprintRadiusCells:2,
  waterFootprintLinear:true,hasDownstream:true,downstreamChunkX:4,downstreamChunkY:5};
const patches=fieldUnderstory('77',river);
assert(patches.length>0);
assert.deepEqual(patches,fieldUnderstory('77',river));
assert.notDeepEqual(patches,fieldUnderstory('9',river));
for(const c of [river,{...river,waterKind:'Lake',waterFootprintLinear:false},
    {...river,downstreamChunkY:4},{...river,downstreamChunkX:3}]){
  for(const {u,v,size,cell} of fieldUnderstory('77',c)){
    assert(cell>=0&&cell<9&&Number.isInteger(cell));
    assert(Math.min(u,v,1-u,1-v)>=size*.57);
    assert(fieldInlandWaterClearance(c,u,v)<=-size*.57*WORLD_GRID_CONTRACT.gridCellsPerChunk);
  }
}
for(const overrides of [{waterKind:'Coast'},{waterKind:'Ocean'},{waterFootprintRadiusCells:undefined},
  {grassCoverage01:0,forestCoverage01:0}]){
  assert.deepEqual(fieldUnderstory('77',{...river,...overrides}),[]);
}
console.log('PASS deterministic habitat cover and dry margins for lakes and diagonal or axial channels');

const {fieldBankStones}=await source('render/field-terrain-compositor.ts');
for(const dx of [-1,0,1])for(const dy of [-1,0,1]){
  const chunk={...river,downstreamChunkX:river.x+dx,downstreamChunkY:river.y+dy};
  const stones=fieldBankStones(chunk);
  assert.deepEqual(stones,fieldBankStones({...chunk}));
  assert.equal(stones.length>0,Boolean(dx||dy));
  for(const {u,v,size,cell} of stones){
    assert(u>0&&u<1&&v>0&&v<1&&size>0&&cell>=0&&cell<4);
  }
}
for(const override of [{rockCoverage01:0},{hasDownstream:false},{waterKind:'None'},
  {waterFootprintRadiusCells:0},{waterKind:'Ocean'},{waterFootprintLinear:false}]){
  assert.deepEqual(fieldBankStones({...river,...override}),[]);
}
console.log('PASS bank stones require observed rock and a valid downstream segment');
