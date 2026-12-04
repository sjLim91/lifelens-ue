import fs from 'node:fs';import assert from 'node:assert/strict';
const a=JSON.parse(fs.readFileSync('stock/soak-stock.json')),b=JSON.parse(fs.readFileSync('strips/soak-strips.json'));
assert.equal(a.seed,b.seed);assert.equal(a.scene,b.scene);assert.equal(a.wet,b.wet);
assert.equal(a.results.length,b.results.length);assert.equal(a.results.length,80);
assert(a.duration>=605000-20&&b.duration>=605000-20);
let picks=0;
for(let i=0;i<a.results.length;i++){
 const s=a.results[i],t=b.results[i]; assert(!s.strips);
 assert.deepEqual([s.epoch,s.round,s.name,s.after],[t.epoch,t.round,t.name,t.after]);
 assert.deepEqual(s.pinned,t.pinned,'Core, ground or selection changed at route '+i);
 picks+=s.pinned.points.length;
}
const crossings=b.results.filter(x=>x.strips);const usedEpochs=new Set(crossings.map(x=>x.epoch));
assert(crossings.length>=10&&usedEpochs.size>=8,'no long repeated actual reuse in most epochs');
console.log('G02_BOUNDARY_SOAK_PARITY '+JSON.stringify({routePairs:80,picks,used:crossings.length,activeEpochs:usedEpochs.size,duration:[a.duration,b.duration]}));
