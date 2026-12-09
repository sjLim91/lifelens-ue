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
