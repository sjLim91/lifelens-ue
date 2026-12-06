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
   layer:{...r.groundValue,compares:undefined,comps:r.groundValue.compares.length,comparesP95:r.groundValue.compares.length?[...r.groundValue.compares].sort((a,b)=>a-b)[Math.ceil(r.groundValue.compares.length*.95)-1]:null},
   ...r.summary};
};
assert.equal(base.groundValueOn,false);
assert.equal(candidate.groundValueOn,true);
assert.equal(base.groundValue.compares.length,0);
assert.equal(candidate.groundValue.compares.length,candidate.groundValue.changedReference);
assert.equal(base.final.worldSeed,candidate.final.worldSeed);
const out={scene:base.scene,order:process.env.QA_ORDER,poses:rows,baseline:stat(base),candidate:stat(candidate),seconds:base.seconds};
await fs.writeFile('results/palette-actual-comparison.json',JSON.stringify(out,null,2));
console.log('G02_LAYER_VALUES '+JSON.stringify(out));
assert.ok(rows.every(x=>x.diff.length===0),'same initial stable ground, full canvas, pick and wet samples required');
