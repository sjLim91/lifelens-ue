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
const paintedFish=(chunk,animals)=>{
  const noop=()=>{};
  const ctx={globalAlpha:1,...Object.fromEntries([
    'clearRect','fillRect','beginPath','closePath','moveTo','lineTo','ellipse','fill',
    'stroke','save','restore','translate','scale','rotate','arc','fillText','strokeText',
  ].map(name=>[name,noop]))};
  const actual=[];
  const painter={draw:()=>false,rect:()=>null,image:()=>null,building:()=>null,
    drawWildlife:(_,animal)=>{actual.push(animal.id);return true;}};
  const view={width:390,height:844,zoom:3.6,centerChunkX:chunk.x,centerChunkY:chunk.y,
    panX:0,panZ:0};
  paintFieldWorld(ctx,view,{terrain:{available:true,worldSeed:'8',chunks:[chunk],
    wildlife:{available:true,animals}},residents:[],civilization:{available:false},
    centerX:chunk.x,centerY:chunk.y,worldMinute:480,paused:true},
    {positionFor:()=>null},painter,undefined,0,undefined,new FieldWildlifeMotion());
  return actual.sort();
};
assert.deepEqual(paintedFish(spring,springFish),springFish.map(a=>a.id).sort(),
  'actual Spring fish all reach the 2.5D draw path');
assert.deepEqual(paintedFish(spring,[
  {...springFish[0],gridX:springFish[0].gridX+1},
  {...springFish[1],gridY:springFish[1].gridY-32},
]),[],'dry bank and missing owner chunk remain excluded');
assert.deepEqual(paintedFish({...spring,waterKind:'Coast'},springFish),[],
  'a non-freshwater surface remains excluded');
assert.deepEqual(paintedFish({...spring,waterFootprintRadiusCells:0},springFish),[],
  'a Spring label alone is not a wet footprint');
console.log('PASS E11 actual v4 Spring fish reach the 2.5D painter; negative controls remain excluded');
