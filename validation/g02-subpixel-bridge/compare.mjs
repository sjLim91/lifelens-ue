import fs from 'node:fs';
import assert from 'node:assert/strict';
const samples=[0,1,2,3].map(n=>JSON.parse(fs.readFileSync('results/soak-'+n+'.json')));
assert.deepEqual(samples.map(s=>s.fractional),['0','1','1','0']);
assert(samples.every(s=>s.used===8&&s.stable==='1'&&s.results.length===8));
const frame=({core,pan,zoom,center,minute,points})=>({core,pan,zoom,center,minute,points});
const pan=s=>s.results.flatMap(r=>r.stages.filter(a=>a[0]==='panDraw').map(a=>a[2]));
const score=s=>s[Math.ceil(.95*s.length)-1];
const sorted=s=>s.slice().sort((a,b)=>a-b);
const rows=[];
for(const [pass,s] of samples.entries()){
 let settled=0, immediate=0, unstablePicks=0;
 for(const [i,r]of s.results.entries()){
  const control=samples[0].results[i];
  assert.deepEqual(frame(r.scene),frame(control.scene),'settled Core, camera or picks differ');
  unstablePicks+=r.immediate.points.filter((p,j)=>JSON.stringify(p)!==JSON.stringify(r.scene.points[j])).length;
  if(r.scene.ground!==control.scene.ground)settled++;
  if(r.immediate.ground!==r.scene.ground)immediate++;
 }
 assert.equal(unstablePicks,0);
 assert.equal(settled,0,'exact worker raster did not replace shifted one');
 const draws=sorted(pan(s));assert.equal(draws.length,32);
 rows.push({pass,shifted:s.shifted,fallback:s.fallback,p95:score(draws),immediate,settled,unstablePicks});
}
console.log('G02_SUBPIXEL_BRIDGE '+JSON.stringify({rows,pooled:[score(sorted([...pan(samples[0]),...pan(samples[3])])),score(sorted([...pan(samples[1]),...pan(samples[2])]))]}));
