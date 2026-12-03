import fs from 'node:fs';
import assert from 'node:assert/strict';
const [a,b]=['worker','underlay'].map(m=>JSON.parse(fs.readFileSync('soak-seams-'+m+'.json','utf8')));
for(const x of [a,b]){assert(x.elapsed>=605000&&!x.errors.length&&!x.failedResponses.length&&x.matchingPosePicks);}
assert.equal(a.scene,b.scene);assert.equal(a.frozenProof.length,6);
const positions=x=>x.frozenProof.map(({w,h,z,points})=>({w,h,z,points}));
assert.deepEqual(positions(a),positions(b));
assert.deepEqual(a.setupGround.points,b.setupGround.points);
assert.deepEqual(a.finalGround.points,b.finalGround.points);
assert(b.summary.underlaySamples>0);
console.log('확인:',a.scene, a.frozenProof.length*a.frozenProof[0].points.length);
