import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import ts from 'typescript';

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
