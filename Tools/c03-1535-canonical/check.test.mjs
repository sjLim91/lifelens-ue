import {test} from 'node:test';import assert from 'node:assert/strict';import {checkResult,summarize} from './check.mjs';
const routes=['ordinary','exact-cas'],cases=['same-bytes-invalid-metadata','same-size-noncanonical','same-size-valid-other','independent-concurrent','native-abort','stale-minute','stale-cas-same-identity-other-bytes','stale-cas-peer-successor'];
const labels=['small measurements','large1 measurements','large2 measurements','small negative controls','native-loss stock','native-loss candidate'];
const lockTrace=()=>labels.flatMap(label=>[{label:'before '+label,polls:1,held:0,pending:0},{label:'granted '+label},{label:label.startsWith('native-loss')?'after native-loss peer '+label.split(' ').at(-1):'after '+label,polls:2,held:0,pending:0}]);
const make=()=>({pass:true,errors:[],lockTrace:lockTrace(),rows:['small','large1','large2'].map((label,i)=>{
 const a={minute:480,bytes:17000,sha256:'A'},b={minute:481,bytes:18000+i*900000,sha256:'B'},durable={...b},fixture={label,pins:[a,b],restoreReplayEqual:true};
 const samples=routes.flatMap(route=>Array.from({length:9},(_,pair)=>(pair%2?['candidate','stock']:['stock','candidate']).map(arm=>({arm,route,pair,warmup:pair<2,elapsedMs:arm==='stock'?30:20,scans:null,durable}))).flat());
 const trace=routes.flatMap(route=>Array.from({length:3},(_,pair)=>(pair%2?['candidate','stock']:['stock','candidate']).map(arm=>({arm,route,pair,elapsedMs:null,scans:[...Array(arm==='stock'?2:1).fill({lane:'incoming',ok:true}),{lane:'predecessor',ok:true}],durable}))).flat());
 const negatives=i?[]:cases.map(caseName=>['stock','candidate'].map(arm=>({arm,caseName,error:caseName==='same-size-valid-other'?null:caseName.startsWith('stale-cas-')?'원래 월드 저장본이 달라져':'err',durable,
    terminalOrder:caseName==='native-abort'?['put','terminal:abort','promise:rejected']:[],scans:[{lane:'other',ok:caseName==='same-size-valid-other'}]})));
 const loss=i?[]:['stock','candidate'].map(arm=>({arm,reason:'AbortError',peerPreserved:true,err:'쓰기 잠금이 해제',polls:2,durable:a}));
 return{fixture,samples,trace,negatives,loss};
})});
test('correct raw paired counts and scan evidence',()=>{const r=make();checkResult(r);assert(summarize(r).every(x=>x.conservativeImprovementSignal&&x.fasterPairs===7))});
for(const [name,fn] of [
 ['lost timing row',r=>r.rows[0].samples.pop()],
 ['blocked lock peer',r=>r.rows[0].loss[0].peerPreserved=false],
 ['unreleased native lock',r=>r.lockTrace.find(t=>t.label==='after small measurements').held=1],
 ['candidate scan no reuse',r=>r.rows[1].trace[1].scans.push({lane:'incoming',ok:true})],
 ['bytes differed',r=>r.rows[0].samples[1].durable={minute:481,bytes:18000,sha256:'bad'}],
 ['negative result differs',r=>r.rows[0].negatives[0][1].error='not same'],
 ['timing influenced by instrumentation',r=>r.rows[0].trace[0].elapsedMs=1],
 ['wrong CAS route timing',r=>r.rows[1].samples.find(x=>x.route==='exact-cas').route='ordinary'],
 ['CAS bytes rejection omitted',r=>r.rows[0].negatives.find(x=>x[0].caseName==='stale-cas-same-identity-other-bytes')[1].error='incorrect'],
 ['premature native abort rejection',r=>r.rows[0].negatives.find(x=>x[0].caseName==='native-abort')[1].terminalOrder=['put','promise:rejected','terminal:abort']],
 ['unhandled error',r=>r.errors.push('nativeError')]
])test(name,()=>{const r=make();fn(r);assert.throws(()=>checkResult(r))});
test('no universal improvement conclusion despite correct causal scan',()=>{const r=make();r.rows[1].samples.filter(x=>x.arm==='candidate'&&x.route==='exact-cas').forEach(x=>x.elapsedMs=33);assert(!summarize(r).find(x=>x.fixture==='large1'&&x.route==='exact-cas').conservativeImprovementSignal)});
