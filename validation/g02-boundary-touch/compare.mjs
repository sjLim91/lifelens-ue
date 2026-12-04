import fs from 'node:fs';import assert from 'node:assert/strict';
const a=JSON.parse(fs.readFileSync('stock/soak-stock.json')),b=JSON.parse(fs.readFileSync('strips/soak-strips.json'));
assert.equal(a.seed,b.seed);assert(a.used===0&&b.used>0);assert.equal(a.results.length,8);assert.equal(a.results.length,b.results.length);
let picks=0;
for(const [i,x]of a.results.entries()){
 const t=b.results[i];const pick=c=>({minute:c.minute,zoom:c.zoom,pan:c.pan,center:c.center,points:c.points,core:c.core,ground:c.ground});
 assert.deepEqual(pick(x.scene),pick(t.scene),'gesture caused divergence at '+i);
 picks+=x.scene.points.length;
}
console.log('G02_TOUCH_SEAM_PARITY '+JSON.stringify({pairs:a.results.length,picks,actualReuse:b.used}));