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
 const backing=value(6);
 assert.equal(backing.length,handoff.length,'backing area missing');
 assert(backing.every((v,i)=>v>=area[i]),'backing smaller than its crop');
 const totalPx=sum(area);
 const peakTextureCount=r.summary.maxTextureCount;
 const orientation=[0,1].map(k=>{
  const large=handoff.filter(x=>x[11]===k&&(x[7]>1024||x[8]>768));
  return {k,large:large.length,biggest:large.length?Math.max(...large.map(x=>x[6])):null,width:large.length?Math.max(...large.map(x=>x[9])):null,height:large.length?Math.max(...large.map(x=>x[10])):null,total:sum(large.map(x=>x[6]))};
 });
 const c=r.coverageSum??{};
 return {scalarOn:r.scalarOn,raster:{calls:r.raster.calls,pixels:r.raster.pixels,p95:r.raster.calls?p95(r.raster.ms):null,total:sum(r.raster.ms)},treesLogged:r.canopyReportedDuringMotion,dryReuse:r.dryReuse,orientation,count:handoff.length,totalPx,backingPx:sum(backing),backingP95:p95(backing),peakBacking:Math.max(...backing),peakTextureCount,poolSizes:c.classCounts??null,averageArea:Math.round(totalPx/handoff.length),areaP95:p95(area),areaMax:Math.max(...area),
 piecesP95:p95(pieces),transferP95:p95(transfer),transferTotal:sum(transfer),textureCreates:r.paletteWork.creates,rotations:r.orientationSwaps, ...r.summary};
};
assert.equal(base.scalarOn,false);
assert.equal(candidate.scalarOn,true);
assert(base.raster.calls>0&&candidate.raster.calls>0,'sync raster not exercised');
assert([base,candidate].every(k=>k.dryReuse.hits>0&&k.dryReuse.peakBytes<=16*1024*1024&&k.dryReuse.peakEntries<=8),'cache proof and limits');
assert.equal(base.startZoom,.88);
assert.equal(candidate.startZoom,.88);
assert.equal(base.orientationSwaps,candidate.orientationSwaps);
assert.equal(base.elapsed>=94940,true);
assert.equal(candidate.elapsed>=94940,true);
assert.equal(base.final.worldSeed,candidate.final.worldSeed);
const out={scene:base.scene,order:process.env.QA_ORDER,poses:rows,baseline:stat(base),candidate:stat(candidate),seconds:base.seconds};
await fs.writeFile('results/palette-actual-comparison.json',JSON.stringify(out,null,2));
console.log('G02_RASTER_SCALAR '+JSON.stringify(out));
assert.ok(rows.every(x=>x.diff.length===0),'same initial stable ground, full canvas, pick and wet samples required');
