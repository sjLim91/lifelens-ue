import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import ts from 'typescript';
import {source as compileProduct} from '../procedural-environment/compile.mjs';

const options={compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}};
const source=async name=>ts.transpileModule(
  await fs.readFile(new URL('../../src/render/'+name+'.ts',import.meta.url),'utf8'),options,
).outputText;
const encode=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const moveUrl=encode(await source('wildlife-motion'));
const field=(await source('field-wildlife-motion')).replace("'./wildlife-motion'",JSON.stringify(moveUrl));
const {FieldWildlifeMotion}=await import(encode(field));

const id='-32:-29:4314791224360828931';
// Unedited released Core observation, seed 16616437913577436908 at m1439–1441.
const sample=(behavior,gridY,ageDays=71)=>({id,species:'Hare',sex:'Female',gridX:-1010,gridY,ageDays,behavior});
const before=sample('Rest',-916,70),flee=sample('Flee',-915),rest=sample('Rest',-915);
const original=JSON.stringify([before,flee,rest]);
const t=new FieldWildlifeMotion();
assert.equal(t.frame(before,0).clip,'rest');
const active=t.frame(flee,83);
assert.equal(active.clip,'run');
const parked=t.frame(rest,166);
assert.deepEqual([parked.clip,parked.gridX,parked.gridY,parked.direction],['rest',-1010,-915,active.direction]);
assert.equal(t.frame(rest,183).gridY,-915);
const renewed=t.frame(sample('Roam',-914),200);
assert.equal(renewed.clip,'walk');
assert.equal(renewed.gridY,-915);
assert.equal(t.frame(sample('Roam',-914),600).gridY,-914);
assert.equal(JSON.stringify([before,flee,rest]), original);

const movingRest=new FieldWildlifeMotion();
movingRest.frame(before,0);
const changed=sample('Rest',-915);
assert.equal(movingRest.frame(changed,83).clip,'walk');
assert.ok(movingRest.frame(changed,166).gridY < -915);
assert.equal(movingRest.frame(changed,600).clip,'rest');

const legacy=new FieldWildlifeMotion();
legacy.frame(before,0);
legacy.frame(flee,83);
const continuation=legacy.frame(sample(undefined,-915),166);
assert.ok(continuation.gridY < -915);
assert.equal(continuation.clip,'walk');

const pause=new FieldWildlifeMotion();
pause.frame(before,0);
pause.frame(flee,83);
assert.equal(pause.frame(flee,125,true).gridY,-915);
assert.equal(pause.frame(flee,126).gridY,-915);
console.log('PASS exact hare rest stops the presentation tail; genuine displacement, resume, and legacy remain unchanged');

// Actual Core hare: source seed 16616437913577436908, m719–721, m720 last
// position change. The m721 Flee label does not start a new trip.
const hare=(gridX,gridY,behavior)=>({
  id:'-31:-29:14183102967791484930',species:'Hare',sex:'Male',ageDays:50,gridX,gridY,behavior,
});
const m719=hare(-979,-913,'Flee'),m720=hare(-981,-915,'Rest'),m721=hare(-981,-915,'Flee');
const probe=new FieldWildlifeMotion();
assert.equal(probe.frame(m719,0).clip,'idle');
assert.equal(probe.frame(m720,83).clip,'walk');
const oldSegment=probe.frame(m721,166);
assert.deepEqual([oldSegment.clip,oldSegment.gridX,oldSegment.gridY,oldSegment.direction],
  ['walk',-979.415,-913.415,3]);
const settled=probe.frame(m721,600);
assert.deepEqual([settled.clip,settled.gridX,settled.gridY],['idle',-981,-915]);
probe.reset();
assert.equal(probe.frame(m721,12).clip,'idle');
const pauseTail=new FieldWildlifeMotion();
pauseTail.frame(m719,0);pauseTail.frame(m720,83);
const snapped=pauseTail.frame(m721,166,true);
assert.deepEqual([snapped.clip,snapped.gridX,snapped.gridY],['idle',-981,-915]);
// Controlled discontinuity, not additional animal movement evidence.
const jump=new FieldWildlifeMotion();
jump.frame(m719,0);
const distant=jump.frame(hare(-987,-920,'Flee'),83);
assert.deepEqual([distant.clip,distant.gridX,distant.gridY],['idle',-987,-920]);
// Controlled reversal: actual new Flee displacement gets its own segment.
const reversal=new FieldWildlifeMotion();
reversal.frame(m719,0);reversal.frame(m720,83);reversal.frame(m721,166);
const back=reversal.frame(hare(-979,-913,'Flee'),190);
assert.deepEqual([back.clip,back.direction,back.gridX,back.gridY],
  ['run',7,-979.535,-913.535]);
const continued=reversal.frame(hare(-978,-912,'Flee'),260);
assert.deepEqual([continued.clip,continued.direction,continued.gridX,continued.gridY],
  ['run',7,-979.329025,-913.329025]);
const atNewTarget=reversal.frame(hare(-978,-912,'Flee'),900);
assert.deepEqual([atNewTarget.clip,atNewTarget.gridX,atNewTarget.gridY],['idle',-978,-912]);
console.log('PASS G07 real stationary Flee cannot relabel an already observed travel segment');

// Unedited fish observations from the public Core's normal seed 8/v4 New Game,
// minute 480, terrainWindowJson(-14,-14,0). Keep only render-relevant fields.
const spring={x:-14,y:-14,elevation01:0.544086,waterKind:"Spring",waterFootprintRadiusCells:0.658123,waterFootprintLinear:true,salinity:"Fresh",waterAvailability:0.783819,hasDownstream:true,downstreamChunkX:-14,downstreamChunkY:-15,grassCoverage01:0.473892,forestCoverage01:0.372099,wetlandCoverage01:0.14863,rockCoverage01:0.495572};
const springFish=[
  ['-14:-14:9490469219700047881',-432,-438,110,'Female'],
  ['-14:-14:9490469219700047882',-432,-434,111,'Male'],
  ['-14:-14:9490469219700047883',-432,-443,79,'Female'],
  ['-14:-14:9490469219700047884',-432,-432,76,'Female'],
  ['-14:-14:9490469219700047885',-432,-444,79,'Male'],
  ['-14:-14:9490469219700047886',-432,-441,101,'Male'],
  ['-14:-14:9490469219700047887',-432,-448,93,'Male'],
].map(([id,gridX,gridY,ageDays,sex])=>({id,gridX,gridY,ageDays,sex,
  species:'FreshwaterFish',behavior:'Swim'}));

const {paintFieldWorld}=await compileProduct('render/field-observer-renderer.ts');
const {FieldTerrainCompositor}=await compileProduct('render/field-terrain-compositor.ts');
const {WORLD_GRID_CONTRACT}=await compileProduct('runtime/lifelens-contract.ts');
const previous={document:globalThis.document,Path2D:globalThis.Path2D};
class RecordedPath{
  polygons=[];
  moveTo(x,y){this.polygons.push([[x,y]]);}
  lineTo(x,y){this.polygons.at(-1).push([x,y]);}
  closePath(){}
  rect(x,y,w,h){this.polygons.push([[x,y],[x+w,y],[x+w,y+h],[x,y+h]]);}
  addPath(path){this.polygons.push(...path.polygons);}
}
function clipContains(clip,x,y){
  if(!clip)return false;
  const hits=clip.path.polygons.filter(poly=>{
    let inside=false;
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const [x0,y0]=poly[i], [x1,y1]=poly[j], hx=x-clip.x,hy=y-clip.y;
      if((y0>hy)!==(y1>hy)&&hx<(x1-x0)*(hy-y0)/(y1-y0)+x0)inside=!inside;
    }
    return inside;
  }).length;
  return clip.rule==='evenodd' ? hits%2===1 : hits>0;
}
const noop=()=>{},gradient=()=>({addColorStop:noop});
function canvas(width,height){
  const paper={width,height};
  const ctx={canvas:paper,x:0,y:0,clipped:null,globalAlpha:1,createLinearGradient:gradient,createRadialGradient:gradient,
    translate(x,y){this.x+=x;this.y+=y;},
    save(){stack.push([this.x,this.y,this.clipped,this.globalAlpha]);},
    restore(){[this.x,this.y,this.clipped,this.globalAlpha]=stack.pop();},
    clip(path,rule){if(path instanceof RecordedPath)this.clipped={path,x:this.x,y:this.y,rule};},
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:noop,
  };
  const stack=[];
  for(const name of ['drawImage','clearRect','fillRect','strokeRect','transform','scale','rotate','beginPath','closePath',
    'moveTo','lineTo','arc','ellipse','bezierCurveTo','quadraticCurveTo','stroke','fill','fillText','strokeText','setLineDash'])
    ctx[name]=noop;
  paper.getContext=()=>ctx;return paper;
}
try{
  globalThis.document={createElement:()=>canvas(0,0)};
  globalThis.Path2D=RecordedPath;
  const terrain=(chunks,animals)=>({available:true,worldSeed:'8',chunks,wildlife:{available:true,animals}});
  const springView=terrain([spring],springFish);
  const paintedFish=(t,compositor,panX=0,motion=new FieldWildlifeMotion(),nowMs=0,paused=true)=>{
    const view={width:390,height:844,zoom:2.7868421890192705,centerChunkX:spring.x,centerChunkY:spring.y,panX,panZ:0};
    const ctx=canvas(view.width,view.height).getContext('2d'),actual=[];
    const painter={draw:()=>false,rect:()=>null,image:()=>null,building:()=>null,
      drawWildlife:(ctx,animal,frame,x,y)=>{
        actual.push({id:animal.id,x,y,gridX:frame.gridX,gridY:frame.gridY,
          clip:ctx.clipped,tx:ctx.x,ty:ctx.y});return true;
      }};
    const result=paintFieldWorld(ctx,view,{terrain:t,residents:[],civilization:{available:false},
      centerX:spring.x,centerY:spring.y,worldMinute:480,paused},
      {positionFor:()=>null},painter,undefined,nowMs,compositor,motion);
    assert.equal(ctx.clipped,null,'actor clip never leaks to later rendering');
    return {actual,marks:result.markers.filter(r=>r.kind==='animal')};
  };
  const comp=new FieldTerrainCompositor(true);
  const ordinary=paintedFish(springView,comp);
  assert.deepEqual(ordinary.actual.map(r=>r.id).sort(),springFish.map(a=>a.id).sort());
  assert(ordinary.actual.every(r=>r.clip&&r.tx===0&&r.ty===0),'Spring fish use the real owner path without moving sprite coordinates');
  const edge=ordinary.actual.find(r=>r.id.endsWith('7887'));
  assert(clipContains(edge.clip,edge.x,edge.y+2),'retain visible water just inside this edge anchor');
  assert(!clipContains(edge.clip,edge.x,edge.y-2),'clip beyond the Core owner edge');
  assert(!clipContains(edge.clip,edge.x+13,edge.y+2),'no bounding-box substitute for the projected channel');
  const shifted=paintedFish(springView,comp,WORLD_GRID_CONTRACT.worldUnitsPerChunk*.01).actual.find(r=>r.id===edge.id);
  assert.equal(shifted.clip.path,edge.clip.path,'pan reuses exact projected mask');
  assert(Math.abs((shifted.x-edge.x)-(shifted.clip.x-edge.clip.x))<1e-8,'mask tracks cached pan');
  assert.equal(shifted.tx,0);
  const missing=paintedFish(springView,undefined);
  assert.deepEqual([missing.actual,missing.marks],[[],[]],'no valid mask means no new legacy fish or marker');
  globalThis.Path2D=undefined;
  const unsupported=paintedFish(springView,new FieldTerrainCompositor(true));
  assert.deepEqual([unsupported.actual,unsupported.marks],[[],[]],'unsupported Path2D stays on old safe path');
  globalThis.Path2D=RecordedPath;
  const wrong=paintedFish(terrain([{...spring,waterKind:'Coast'}],springFish),comp);
  assert.deepEqual([wrong.actual,wrong.marks],[[],[]]);
  assert(!comp.hasSpringFishMask(spring.x,spring.y),'previous-world mask cleared by the next terrain frame');
  const dry=paintedFish(terrain([spring],[{...springFish[0],gridX:springFish[0].gridX+1},
    {...springFish[1],gridY:springFish[1].gridY-32}]),comp);
  assert.deepEqual([dry.actual,dry.marks],[[],[]],'dry bank and unknown owner remain excluded');
  const empty=paintedFish(terrain([{...spring,waterFootprintRadiusCells:0}],springFish),comp);
  assert.deepEqual([empty.actual,empty.marks],[[],[]],'no wet footprint exists for an empty Spring');
  const other=paintedFish(terrain([{...spring,waterKind:'Stream'}],springFish),new FieldTerrainCompositor(true));
  assert.equal(other.actual.length,7);
  assert(other.actual.every(r=>r.clip),'Stream fish must not paint their bodies on the bank');
  const bank=other.actual.find(r=>r.id===edge.id);
  assert(clipContains(bank.clip,bank.x+.3,bank.y-3),'an adjoining chunk is not dry just because this owner ends');
  assert(clipContains(bank.clip,bank.x+.3,bank.y+3),'the actual channel remains visible');
  assert(!clipContains(bank.clip,bank.x+13,bank.y+3),'the dry bank inside this chunk excludes body pixels');
  const noMesh=paintedFish(terrain([{...spring,waterKind:'Stream'}],springFish),undefined);
  assert.equal(noMesh.actual.length,7);
  assert(noMesh.actual.every(r=>!r.clip),'safe/legacy Stream sprites stay available without a projected mesh');
  const addPath=RecordedPath.prototype.addPath;
  try{
    RecordedPath.prototype.addPath=undefined;
    const partial=paintedFish(terrain([{...spring,waterKind:'Stream'}],springFish),new FieldTerrainCompositor(true));
    assert.equal(partial.actual.length,7);
    assert(partial.actual.every(r=>!r.clip),'partial Path2D must keep the established safe stream drawing');
  }finally{RecordedPath.prototype.addPath=addPath;}
  const river=paintedFish(terrain([{...spring,waterKind:'River'}],springFish),new FieldTerrainCompositor(true));
  assert.equal(river.actual.length,7);
  assert(river.actual.every(r=>!r.clip),'unmeasured River path is unchanged');
  // Controlled DTO boundary: only explicit false is negative, while the
  // existing wetAt and owner masks still govern true and unknown.
  const controls=springFish.map((a,i)=>({...a,
    ...(i===0?{freshwaterContact:false}:i===1?{freshwaterContact:true}:i===2?{freshwaterContact:null}:{})}));
  const controlJson=JSON.stringify(controls);
  const expectedIds=springFish.slice(1).map(a=>a.id).sort();
  const stream={...spring,waterKind:'Stream'};
  for(const compositor of [new FieldTerrainCompositor(true),undefined]){
    const seen=paintedFish(terrain([stream],controls),compositor);
    assert.deepEqual(seen.actual.map(a=>a.id).sort(),expectedIds,'false fish must not draw');
    assert.deepEqual(seen.marks.map(a=>a.id).sort(),expectedIds,'false fish must not have a pick marker');
    assert(seen.actual.every(a=>compositor?!!a.clip:!a.clip),'old Stream mask semantics');
    const onDry=[{...springFish[0],freshwaterContact:true,gridX:springFish[0].gridX+1}];
    const bad=paintedFish(terrain([stream],onDry),compositor);
    assert.deepEqual([bad.actual,bad.marks],[[],[]],'true contact cannot override old wet footprint');
    const unknown=paintedFish(terrain([stream],springFish),compositor);
    assert.deepEqual(unknown.actual.map(a=>a.id).sort(),springFish.map(a=>a.id).sort(),'old missing field stays visible');
  }
  const trueSpring=paintedFish(terrain([spring],[{...springFish[1],freshwaterContact:true}]),comp);
  assert.deepEqual(trueSpring.actual.map(a=>a.id),[springFish[1].id]);
  const noSpringMask=paintedFish(terrain([spring],[{...springFish[1],freshwaterContact:true}]),undefined);
  assert.deepEqual([noSpringMask.actual,noSpringMask.marks],[[],[]],'true cannot override a missing Spring mask');
  assert.equal(JSON.stringify(controls),controlJson,'observer never modifies its Core DTO');
  for(const compositor of [new FieldTerrainCompositor(true),undefined]){
    // A false contact can interrupt an in-flight display-only segment. Its
    // later true observation must start at the actual endpoint, not the old
    // cached interpolated point, even within the prior step distance.
    const motion=new FieldWildlifeMotion();
    const fishAt=(gridY,contact)=>({...springFish[0],gridY,freshwaterContact:contact});
    const paint=(sample,time)=>paintedFish(terrain([stream],[sample]),compositor,0,motion,time,false);
    assert.equal(paint(fishAt(-438,true),0).actual[0].gridY,-438);
    assert.equal(paint(fishAt(-437,true),83).actual[0].gridY,-438,'existing visual motion interpolates a real step');
    const invisible=paint(fishAt(-436,false),166);
    assert.deepEqual([invisible.actual,invisible.marks],[[],[]],'negative observation drops the in-flight track');
    const renewed=paint(fishAt(-436,true),190);
    assert.equal(renewed.actual[0].gridY,-436,'renewed true contact begins at its real endpoint');
    assert.deepEqual(renewed.marks.map(a=>a.id),[springFish[0].id]);
  }
  console.log('PASS D02 explicit negative freshwater contact never draws or picks; true/missing masks and renewed visual track preserved');
  console.log('PASS E11 owner-only projected mask, edge clipping, exact pan lifetime, safe fallback, interior Stream banks and open adjoining water');
}finally{Object.assign(globalThis,previous);}
