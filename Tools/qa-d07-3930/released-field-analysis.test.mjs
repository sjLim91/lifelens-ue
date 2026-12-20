import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {cadence,reduceWindow,WINDOW,MINUTE} from './released-field-analysis.mjs';
const at=(n,delta)=>Array.from({length:n},(_,i)=>i*delta);
const m=(count)=>Array.from({length:count},(_,i)=>[i*40,'1/0/0']);
function raw(){
 return {elapsedMs:600005,raf:at(37500,16),paints:m(15000),bodies:[],bodyHookAvailable:true,alphaScanWallMs:[]};
}
test('true 600 wall seconds mandatory, cannot report from 599999',()=>{
 assert.throws(()=>reduceWindow({...raw(),elapsedMs:599999}),/actual 600-second/);
});
test('proper 10 minutes p95 on RAF and canvas, with bodies not conflated',()=>{
 const r=reduceWindow(raw());
 assert.equal(r.raf.pms.p95,16);assert.equal(r.canvas.pms.p95,40);
 assert.equal(r.raf.buckets.length,10);assert.equal(r.bodyDraws.buckets[3].count,0);
 assert.equal(r.alphaCertifiedBodyDraws.pms,null);assert.equal(r.certifiedBodyP95AtMost50Ms,null);
});
test('interrupted minute retains missing sample and no whole true body claim',()=>{
 const p=raw();
 p.bodies=p.paints.map(([t],i)=>[i,t+.1,113,350,'female','abcdf123abcd00ef',1,1])
    .filter(row=>Math.floor(row[1]/MINUTE)!==4);
 const x=reduceWindow(p);
 assert.equal(x.bodyDraws.buckets[4].count,0);assert.equal(x.bodyDraws.buckets[4].pms,null);
 assert.equal(x.bodyDraws.pms,null);assert.equal(x.certifiedBodyP95AtMost50Ms,null);
 assert(x.bodyDraws.observedPms.max>MINUTE,'long observed gap not deleted');
});
test('rAF 16ms does not assert canvas p95 when a full canvas consistently arrives at 100ms',()=>{
 const p=raw();p.paints=at(6000,100).map(t=>[t,'g']);
 const x=reduceWindow(p);
 assert.equal(x.rafP95AtMost50Ms,true);assert.equal(x.canvasP95AtMost50Ms,false);
});
test('lost hook is UNMEASURED, not equivalent to 0 measured body draws',()=>{
 const p=raw();p.paints=null;p.bodyHookAvailable=false;
 const x=reduceWindow(p);
 assert.equal(x.canvas.counts,null);assert.equal(x.bodyDraws.counts,null);
});
test('two equal clock readings do not inflate percentiles or suppress valid starts',()=>{
 const x=cadence([0,0,1,1,2]);assert.equal(x.sameClockStampCount,2);assert.equal(x.counts,5);
 assert.equal(x.observedPms.p95,1);assert.equal(x.pms,null);
 assert.throws(()=>cadence([10,9]));assert.throws(()=>cadence([600000]));
});
test('uncertified tag-only draws do not prove a normalized raster or p95',()=>{
 const p=raw();
 p.bodies=p.paints.map(([t],i)=>[i,t+.1,113,350,'female',null,1,1]);
 const x=reduceWindow(p);assert(x.bodyDraws.fullWindow);assert(!x.alphaCertifiedBodyDraws.fullWindow);
 assert.equal(x.certifiedBodyP95AtMost50Ms,null);
});
test('certified body true p95 needs all ten minutes, 40ms stable mock overhead not actual browser',()=>{
 const p=raw();
 p.bodies=p.paints.map(([t],i)=>[i,t+.1,113,350,'female','abcdf123abcd00ef',1,1]);
 const x=reduceWindow(p);assert(x.bodyDraws.fullWindow&&x.alphaCertifiedBodyDraws.fullWindow);
 assert.equal(x.certifiedBodyP95AtMost50Ms,true);assert.equal(x.alphaCertifiedBodyDraws.pms.p95,40);
});
test('unambiguous nearest body moving vs different raster at fixed anchor separately counted',()=>{
 const p=raw();p.paints=[[2,'g'],[30,'g'],[59,'g'],[88,'g'],[117,'other']];
 const a='abcdf123abcd00ef',b='abcdf123abcd00ee',c='abcdf123abcd00ed';
 p.bodies=[[0,3,100,350,'female',a,1,1],[1,31,102,350,'female',a,1,1],
  [2,60,102,350,'female',b,1,2],[3,89,103,350,'female',b,1,2],
  [4,118,120,350,'female',c,1,3]];
 const x=reduceWindow(p).bodyByMinute[0];assert.equal(x.linked,3);assert.equal(x.movingLinks,2);
 assert.equal(x.rasterChangedAtFixedAnchor,1);assert.equal(x.missingGroundStamp,1);
 assert.equal(x.sourceProjectionDistance,3);
});
test('cross/ambiguous body links rejected, missing stamp no movement story',()=>{
 const p=raw();p.paints=[[0,'g'],[30,'g'],[60,null]];
 const a='abcdf123abcd00ef';
 p.bodies=[[0,1,100,350,'female',a,1,1],[0,2,104,350,'female',a,1,1],
   [1,32,102,350,'female',a,1,1],[2,61,100,350,'female',a,1,1]];
 const x=reduceWindow(p).bodyByMinute[0];assert.equal(x.linked,0);
 assert.equal(x.uncertainOrUnlinked,2);assert.equal(x.missingGroundStamp,1);
});
test('reject off-scene/absent paint and invalid fingerprint instead of inferring sample',()=>{
 for(const sample of [[18000,0,100,350,'female',null,1,1],[0,1,390,350,'female',null,1,1],
  [0,1,100,350,'female','0',1,1],[1,1,100,350,'female',null,1,1]]){
  assert.throws(()=>reduceWindow({...raw(),bodies:[sample]}),/invalid\/unbound/i);
 }
});
test('exact source invariants, no simulated timer or added animation',()=>{
 const p=readFileSync(new URL('./released-field-recorder.mjs',import.meta.url),'utf8');
 assert(p.includes('performance.now()')&&p.includes('if(stopped||stamp>=end)return;'));
 for(const x of ["dataset.figureSource","w/2,ay=y+95*h/112","getImageData(0,0,192,224)","nextRasterMs=at+250","paintSequence=-1","maxFrequencyHz:4"])
  assert(p.includes(x),x);
});
