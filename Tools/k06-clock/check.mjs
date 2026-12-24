import assert from 'node:assert/strict';
const modes=['foreground-control','foreground-loss','fast-forward-control','fast-forward-loss','final-yield-loss','presentation-boot-loss','durable-read-boot-loss','handoff-boot-loss','calendar-1x-control','calendar-1x-loss','calendar-4x-control','calendar-4x-loss'];
export function check(direct,integrated){
 assert.deepEqual(direct.map(r=>r.arm),['stock','candidate']);assert.deepEqual(integrated.map(r=>r.arm),['stock','candidate']);
 for(const d of direct){
  assert(d.pass,d.error);assert.deepEqual(d.errors,[]);assert.deepEqual(d.diagnostics,[]);assert.deepEqual(d.rows.map(r=>r.rate),[1,4]);
  for(const r of d.rows){
   assert(r.forward.realMs>=0&&r.forward.realMs<50);assert(r.reverse.realMs>=240&&r.reverse.realMs<1500);
   assert.equal(r.forward.minute,r.warm.minute+r.forward.delta);assert.equal(r.reverse.minute,r.forward.minute+r.reverse.delta);
   for(const item of [r.forward,r.reverse])assert.deepEqual([item.durable.minute,item.durable.sha256],[item.minute,item.sha256]);
   assert.equal(r.reverse.durable.savedAtWallMs,r.forward.durable.savedAtWallMs+(r.reverse.delta>0?1:0));
   assert.deepEqual(r.paused,r.afterPause);assert(r.normalTimer.final.minute>r.normalTimer.initial.minute);
   if(d.arm==='stock'){assert(r.forward.delta>=120);assert.equal(r.reverse.delta,0)}else{
    const oneMinute=120000/1440;
    assert(r.forward.delta<=Math.ceil((r.forward.realMs+2)/oneMinute*r.rate));
    assert(r.reverse.delta>=Math.floor((r.reverse.realMs-2)/oneMinute*r.rate)&&r.reverse.delta<=Math.ceil((r.reverse.realMs+2)/oneMinute*r.rate));
   }
  }
 }
 for(const r of integrated){
  assert(r.pass,r.error);assert.deepEqual(r.errors,[]);assert.deepEqual(r.diagnostics,[]);assert.deepEqual(r.rows.map(x=>x.mode),modes);
  assert.equal(r.trace.filter(x=>x.label.startsWith('stale-cleanup-peer-preserved ')).length,8);
  for(const t of r.trace)if(t.label.startsWith('stale-cleanup'))assert.equal(t.held,1);else{assert(t.polls>=1);assert.deepEqual([t.held,t.pending],[0,0])}
 }
 for(let i=0;i<8;i++)assert.deepEqual(integrated[0].rows[i],integrated[1].rows[i],'existing real owner/lifecycle controls must remain identical');
 for(const [i,rate,loss] of [[8,1,false],[9,1,true],[10,4,false],[11,4,true]]){
  const stock=integrated[0].rows[i],candidate=integrated[1].rows[i];
  assert.equal(stock.clockTrace[1].minute,rate===1?601:721);assert.equal(candidate.clockTrace[1].minute,481);assert.equal(candidate.clockTrace[1].hash,candidate.clockTrace[0].hash);
  assert.equal(candidate.clockTrace[2].minute,481+3*rate);
  if(loss){for(const r of [stock,candidate]){assert.equal(r.minute,r.atRevocation.minute);assert.equal(r.hash,r.atRevocation.hash);assert.equal(r.runtime[0],'error');assert.equal(r.timers,0);assert.equal(r.captured,0);assert(r.aiSuspended)}}
  else assert.equal(candidate.minute,481+9*rate);
 }
 return {trueNativeClockControls:4,existingAuthorityLifecycleIdentical:8,controlledCalendarCandidateGreen:4,controlledCalendarStockDefectReproduced:4,nativePeerStaleCleanupPreserved:16};
}
