import fs from 'node:fs';
import assert from 'node:assert/strict';
const [a,b]=['worker','underlay'].map(m=>JSON.parse(fs.readFileSync('results/soak-'+m+'.json','utf8')));
for(const x of [a,b]){assert(x.elapsed>=605000&&x.errors.length===0&&x.failedResponses.length===0);assert(x.matchingPosePicks);}
assert.equal(a.scene,b.scene);assert.equal(a.frozenProof.length,6);
const pointOnly=x=>x.frozenProof.map(p=>({w:p.w,h:p.h,z:p.z,points:p.points}));
assert.deepEqual(pointOnly(b),pointOnly(a),'positions must not change');
assert.deepEqual(b.setupGround.points,a.setupGround.points);
assert.deepEqual(b.finalGround.points,a.finalGround.points);
assert(b.summary.underlaySamples>0);
console.log(JSON.stringify({event:'UNDERLAY_SOAK',scene:a.scene,seconds:a.seconds,poses:6,pointsPerPose:a.frozenProof[0].points.length,
 summaries:[a,b].map(x=>({mode:x.mode,s:x.summary,elapsed:x.elapsed,minute:x.final.minute,posePicks:x.matchingPosePicks,worldSeed:x.final.worldSeed}))}));
