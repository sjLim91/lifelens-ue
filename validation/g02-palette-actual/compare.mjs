import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const [base,candidate]=await Promise.all(['off','on'].map(k=>fs.readFile('results/palette-'+k+'.json','utf8').then(JSON.parse)));
const rows=['portrait','landscape','nearPortrait','nearLandscape'].map(k=>{
 const a=base.frozen[k],b=candidate.frozen[k];
 const diff=[];
 for(const key of ['ground','core','points','wet','screen']){
  try{assert.deepEqual(a[key],b[key]);}catch{diff.push(key);}
 }
 if(a.worker.timeout||b.worker.timeout)diff.push('unsettled');
 return {pose:k,diff};
});
const stat=(r)=>{
 const q=[...r.paletteWork.costs].sort((a,b)=>a-b);
 return {creates:r.paletteWork.creates,hit:r.paletteWork.hits,miss:r.paletteWork.misses,
   createMsP95:q[Math.ceil(q.length*.95)-1],endMinute:r.final.minute,
   ...r.summary};
};
assert.equal(base.paletteOn,false);
assert.equal(candidate.paletteOn,true);
assert.equal(base.final.worldSeed,candidate.final.worldSeed);
const out={scene:base.scene,order:process.env.QA_ORDER,poses:rows,baseline:stat(base),candidate:stat(candidate),seconds:base.seconds};
await fs.writeFile('results/palette-actual-comparison.json',JSON.stringify(out,null,2));
console.log('G02_PALETTE_ACTUAL '+JSON.stringify(out));
assert.ok(rows.every(x=>x.diff.length===0),'same initial stable ground, full canvas, pick and wet samples required');
