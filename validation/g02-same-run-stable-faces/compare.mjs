import fs from 'node:fs';
import assert from 'node:assert/strict';
const xs=[0,1,2,3].map(i=>JSON.parse(fs.readFileSync('results/soak-'+i+'.json')));
assert.deepEqual(xs.map(x=>x.stable),['0','1','1','0']);
assert(xs.every(x=>x.seed===xs[0].seed&&x.variant==='strips'&&x.used===8&&x.results.length===8));
const id=x=>JSON.stringify(x),same=(a,b)=>id(a)===id(b);
const scene=({minute,pan,zoom,center,core})=>({minute,pan,zoom,center,core});
const quant=(v,q)=>v.slice().sort((a,b)=>a-b)[Math.ceil(v.length*q)-1];
const panels=[];
const passes=xs.map((x,i)=>{
 const stats={i,wetCount:0,wetSettledChanged:0,wetDirectChanged:0,wetMaskDifferences:0,stable:x.stable,groundDiffSettled:0,picksDiffSettled:0,picksDiffUntilSettle:0,groundDiffUntilSettle:0,changedRoutes:[],pending:x.fallback};
 x.results.forEach((r,j)=>{
  const t=xs[0].results[j];
  assert.deepEqual(scene(t.scene),scene(r.scene),'Core/camera differs');
  assert.deepEqual(scene(r.immediate),scene(r.scene),'camera changed during settle');
  assert.equal(r.scene.points.length,63);
  stats.groundDiffSettled+=r.scene.ground!==t.scene.ground;
  stats.picksDiffSettled+=r.scene.points.filter((p,k)=>!same(p,t.scene.points[k])).length;
  const cnt=r.immediate.points.filter((p,k)=>!same(p,r.scene.points[k])).length;
  stats.picksDiffUntilSettle+=cnt;
  if(cnt)stats.changedRoutes.push([j,cnt]);
  stats.groundDiffUntilSettle+=r.immediate.ground!==r.scene.ground;
  if(r.wetSettled){
   const ref=new Map(t.wetSettled.rows.map(r=>[r.slice(0,2).join(','),r]));
   const now=new Map(r.wetImmediate.rows.map(r=>[r.slice(0,2).join(','),r]));
   stats.wetCount+=r.wetSettled.rows.length;
   stats.wetMaskDifferences+=Math.abs(r.wetSettled.rows.length-t.wetSettled.rows.length);
   for(const px of r.wetSettled.rows){
    const k=px.slice(0,2).join(','),b=ref.get(k),d=now.get(k);
    if(!b||!same(b.slice(2,5),px.slice(2,5)))stats.wetMaskDifferences++;
    else if(!same(px.slice(5),b.slice(5)))stats.wetSettledChanged++;
    if(!d||!same(px.slice(2),d.slice(2)))stats.wetDirectChanged++;
   }
  }
 });
 const pan=x.results.flatMap(r=>r.stages.filter(m=>m[0]==='panDraw').map(m=>m[2]));
 assert(pan.length>8&&pan.every(x=>Number.isFinite(x)&&x>=0));
 if(x.label==='coast')assert(x.coreWetChunks>0&&stats.wetCount>0,'coast provides no visible protected samples');
 panels.push(pan);
 return {...stats,panSamples:pan.length,median:quant(pan,.5),p95:quant(pan,.95)};
});
console.log('G02_STABLE_SAME_RUN '+JSON.stringify({scene:xs[0].label,coreWetChunks:xs[0].coreWetChunks,passes,pooled:{old:quant([...panels[0],...panels[3]],.95),stable:quant([...panels[1],...panels[2]],.95)}}));
