import assert from 'node:assert/strict';
const routes=['ordinary','exact-cas'],countercases=['same-bytes-invalid-metadata','same-size-noncanonical','same-size-valid-other','independent-concurrent','native-abort','stale-minute','stale-cas-same-identity-other-bytes','stale-cas-peer-successor'];
const median=xs=>{const a=[...xs].sort((x,y)=>x-y);const n=a.length;return n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2};
const percentile=(xs,p)=>[...xs].sort((x,y)=>x-y)[Math.ceil(xs.length*p)-1];
export function checkResult(result){
 assert.equal(result.pass,true,result.error);assert.deepEqual(result.errors,[]);
 assert.equal(result.rows.length,3);assert.equal(new Set(result.rows.map(r=>r.fixture.label)).size,3);
 const expectedLabels=[...result.rows.map(r=>r.fixture.label+' measurements'),'small negative controls','native-loss stock','native-loss candidate'];
 assert.equal(result.lockTrace.length,expectedLabels.length*3);
 for(const label of expectedLabels){
  const terminal=label.startsWith('native-loss')?'after native-loss peer '+label.split(' ').at(-1):'after '+label;
  for(const l of ['before '+label,terminal]){const matches=result.lockTrace.filter(t=>t.label===l);assert.equal(matches.length,1,l);assert(matches[0].polls>=1);assert.deepEqual([matches[0].held,matches[0].pending],[0,0]);}
  assert.equal(result.lockTrace.filter(t=>t.label==='granted '+label).length,1);
 }
 for(const r of result.rows){
  const b=r.fixture.pins[1];assert.equal(r.fixture.restoreReplayEqual,true);
  assert.equal(r.samples.length,36);assert.equal(r.trace.length,12);
  for(const t of r.samples){assert(['stock','candidate'].includes(t.arm));assert(routes.includes(t.route));assert(Number.isFinite(t.elapsedMs)&&t.elapsedMs>=0);assert.equal(t.scans,null);assert.equal(t.warmup,t.pair<2);assert.deepEqual(t.durable,{minute:b.minute,bytes:b.bytes,sha256:b.sha256});}
  for(const route of routes)for(let i=0;i<9;i++){const p=r.samples.filter(x=>x.route===route&&x.pair===i);assert.deepEqual(p.map(x=>x.arm),i%2?['candidate','stock']:['stock','candidate']);}
  for(const t of r.trace){assert.equal(t.elapsedMs,null);assert(routes.includes(t.route));assert.equal(t.scans.filter(x=>x.lane==='incoming'&&x.ok).length,t.arm==='stock'?2:1);assert.equal(t.scans.filter(x=>x.lane==='predecessor'&&x.ok).length,1);assert.equal(t.scans.length,t.arm==='stock'?3:2);assert.deepEqual(t.durable,{minute:b.minute,bytes:b.bytes,sha256:b.sha256});}
  for(const route of routes)for(let i=0;i<3;i++){const p=r.trace.filter(x=>x.route===route&&x.pair===i);assert.deepEqual(p.map(x=>x.arm),i%2?['candidate','stock']:['stock','candidate']);}
  if(r.fixture.label==='small'){
   assert.equal(r.negatives.length,countercases.length);assert.equal(r.loss.length,2);
   assert.deepEqual(r.negatives.map(([s])=>s.caseName),countercases);
   for(const [s,c] of r.negatives){
    assert.equal(s.arm,'stock');assert.equal(c.arm,'candidate');assert.equal(s.caseName,c.caseName);assert.equal(s.error,c.error);assert.deepEqual(s.durable,c.durable);
    if(s.caseName==='native-abort'){assert.deepEqual(s.terminalOrder,['put','terminal:abort','promise:rejected']);assert.deepEqual(c.terminalOrder,s.terminalOrder);}
    if(s.caseName.startsWith('stale-cas-'))assert.match(c.error,/원래 월드 저장본이 달라져/);
    if(s.caseName==='same-size-valid-other')assert(c.scans.some(x=>x.lane==='other'&&x.ok));
    if(['same-size-noncanonical','independent-concurrent'].includes(s.caseName))assert(c.scans.some(x=>x.lane==='other'&&!x.ok));
   }
   assert.deepEqual(r.loss.map(x=>x.arm),['stock','candidate']);
   for(const loss of r.loss){assert.equal(loss.reason,'AbortError');assert.equal(loss.peerPreserved,true);assert.match(loss.err,/쓰기 잠금이 해제/);assert(loss.polls>=1);const a=r.fixture.pins[0];assert.deepEqual(loss.durable,{minute:a.minute,bytes:a.bytes,sha256:a.sha256});}
  }else{assert.deepEqual(r.negatives,[]);assert.deepEqual(r.loss,[])}
 }
}
export function summarize(result){
 checkResult(result);
 return result.rows.flatMap(r=>routes.map(route=>{
 const measured=r.samples.filter(x=>!x.warmup&&x.route===route),stock=measured.filter(x=>x.arm==='stock').map(x=>x.elapsedMs),candidate=measured.filter(x=>x.arm==='candidate').map(x=>x.elapsedMs);
 const pairedDelta=stock.map((x,i)=>candidate[i]-x),deltaMedian=median(pairedDelta),spread=median(pairedDelta.map(x=>Math.abs(x-deltaMedian)));
 const summarizeLane=xs=>({median:median(xs),min:Math.min(...xs),max:Math.max(...xs),p95:percentile(xs,.95)});
 return {fixture:r.fixture.label,route,bytes:r.fixture.pins[1].bytes,stock:summarizeLane(stock),candidate:summarizeLane(candidate),pairedDeltasMs:pairedDelta,pairedMedianDeltaMs:deltaMedian,pairedDeltaMAD:spread,fasterPairs:pairedDelta.filter(x=>x<0).length,pairedN:pairedDelta.length,conservativeImprovementSignal:deltaMedian<0&&-deltaMedian>spread&&pairedDelta.filter(x=>x<0).length>=6,scope:'Chromium adapter only; no UI/mobile-frame/time/physical-device claim'};
 }));
}
