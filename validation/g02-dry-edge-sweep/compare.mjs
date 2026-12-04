import fs from 'node:fs';
import assert from 'node:assert/strict';
const samples=[0,1,2,3].map(n=>JSON.parse(fs.readFileSync('results/soak-'+n+'.json')));
assert.deepEqual(samples.map(s=>s.dryEdges),['0','1','1','0']);
assert(samples.every(s=>s.used===8&&s.stable==='1'&&s.results.length===8));
const frame=({core,pan,zoom,center,minute})=>({core,pan,zoom,center,minute});
const pan=s=>s.results.flatMap(r=>r.stages.filter(a=>a[0]==='panDraw').map(a=>a[2]));
const score=s=>s[Math.ceil(.95*s.length)-1];
const sorted=s=>s.slice().sort((a,b)=>a-b);
const rows=[];
for(const [pass,s] of samples.entries()){
 let settled=0, immediate=0, unstablePicks=0, wet=0, wetUnchanged=0,changedPicks=0,maxPickDelta=0;
 for(const [i,r]of s.results.entries()){
  const control=samples[0].results[i];
  assert.deepEqual(frame(r.scene),frame(control.scene),'settled Core, camera or picks differ');
  for(const [j,p] of r.scene.points.entries()){
   const q=control.scene.points[j];
   const error=p&&q?Math.hypot(p.x-q.x,p.z-q.z):p===q?0:Infinity;
   if(error>0)changedPicks++;maxPickDelta=Math.max(maxPickDelta,error);
  }
  unstablePicks+=r.immediate.points.filter((p,j)=>JSON.stringify(p)!==JSON.stringify(r.scene.points[j])).length;
  if(r.wetSettled){
   wet+=r.wetSettled.rows.length;
   assert.deepEqual(r.wetSettled.rows,control.wetSettled.rows,'settled protected shore differs');
   if(JSON.stringify(r.wetImmediate.rows)===JSON.stringify(control.wetImmediate.rows))wetUnchanged+=r.wetImmediate.rows.length;
  }
  if(r.scene.ground!==control.scene.ground)settled++;
  if(r.immediate.ground!==r.scene.ground)immediate++;
 }
 assert.equal(unstablePicks,0);
 const peer=samples[[3,2,1,0][pass]];
 assert.equal(s.results.filter((r,i)=>r.scene.ground!==peer.results[i].scene.ground).length,0,'same-mode settled render is nondeterministic');
 assert.equal(s.results.filter((r,i)=>JSON.stringify(r.scene.points)!==JSON.stringify(peer.results[i].scene.points)).length,0,'same-mode picks changed');
 const applied=Object.keys(s.dryReceipts).length;
 if(s.dryEdges==='0')assert.equal(applied,0);
 const draws=sorted(pan(s));assert.equal(draws.length,32);
 if(s.label==='coast')assert(wet>0,'coast positive control required');
 rows.push({pass,applied,changedPicks,maxPickDelta,wet,wetUnchanged,maxSettledCacheBytes:Math.max(...s.results.map(r=>r.cache)),shifted:s.shifted,fallback:s.fallback,p95:score(draws),immediate,settled,unstablePicks});
}
console.log('G02_DRY_EDGE_SWEEP '+JSON.stringify({label:samples[0].label,heat:samples[0].heat,rows,pooled:[score(sorted([...pan(samples[0]),...pan(samples[3])])),score(sorted([...pan(samples[1]),...pan(samples[2])]))]}));
