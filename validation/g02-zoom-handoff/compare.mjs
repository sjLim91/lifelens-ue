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
 const handoff=r.handoff;
 const value=(j)=>handoff.map(x=>x[j]).filter(Number.isFinite);
 const p95=a=>+[...a].sort((x,y)=>x-y)[Math.ceil(a.length*.95)-1].toFixed(3);
 const sum=a=>+a.reduce((x,y)=>x+y,0).toFixed(3);
 const area=value(0),pieces=value(1),transfer=value(2);
 const totalPx=sum(area);
 return {zoom:r.startZoom,count:handoff.length,totalPx,averageArea:Math.round(totalPx/handoff.length),areaP95:p95(area),areaMax:Math.max(...area),
 piecesP95:p95(pieces),transferP95:p95(transfer),transferTotal:sum(transfer),textureCreates:r.paletteWork.creates,rotations:r.orientationSwaps, ...r.summary};
};
assert.equal(base.startZoom,.88);
assert.equal(candidate.startZoom,2.3);
assert.equal(base.orientationSwaps,candidate.orientationSwaps);
assert.equal(base.elapsed>=94940,true);
assert.equal(candidate.elapsed>=94940,true);
assert.equal(base.final.worldSeed,candidate.final.worldSeed);
const out={scene:base.scene,order:process.env.QA_ORDER,poses:rows,baseline:stat(base),candidate:stat(candidate),seconds:base.seconds};
await fs.writeFile('results/palette-actual-comparison.json',JSON.stringify(out,null,2));
console.log('G02_ZOOM_TRANSFERS '+JSON.stringify(out));
assert.ok(rows.every(x=>x.diff.length===0),'same initial stable ground, full canvas, pick and wet samples required');
