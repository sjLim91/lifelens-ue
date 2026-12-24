import {test} from 'node:test';import assert from 'node:assert/strict';import {pins,checkGroup} from './check.mjs';
function rows(){return ['stock','candidate'].flatMap(arm=>['queue','ai'].flatMap(test=>[false,true].map(loss=>{
 const stock=arm==='stock',red=stock&&loss,blocked=loss&&!stock;
 const r={pass:true,test,stock,loss,denied:{denied:true},revoked:loss,controlPeer:loss?{granted:true,mode:'exclusive'}:null,trace:loss?['old-lock-rejected:AbortError']:[],unhandled:[],steps:[],displaySpeed:blocked?0:1,actionsReady:!blocked,peerStillOwnerAfterStaleCleanup:loss?{count:1,peerAwaitingRelease:true}:null};
 if(test==='queue'){
  const B=[481,pins.B],C=[482,pins.C],durable=blocked?B:C;
  Object.assign(r,{firstFinish:'complete',queuedCapture:[{minute:482,revoked:false}],initial:[480,pins.A],B,C,durable,peerRead:{minute:durable[0],sha256:durable[1],bytes:22480,seed:'77'},puts:blocked?[{minute:481,revoked:false}]:[{minute:481,revoked:false},{minute:482,revoked:loss}],lossState:C,after:blocked?C:[483,'new'],runtime:blocked?'error':'ready'});
 }else Object.assign(r,{provider:'deterministic controlled existing test hook, not Qwen',minute:480,submits:blocked?[]:[{accepted:true,changed:true,revoked:loss}],before:'a',after:blocked?'a':'b',status:blocked?'error':'ready',suspended:blocked});
 return {arm,test,loss,raw:JSON.stringify(r),codeSha:pins[arm],errors:[],external:[],observed:['js','wasm'],sandbox:true}
})))}
test('synthetic oracle accepts exact eight distinct controls',()=>checkGroup(rows()));
for(const [name,modify] of [
 ['duplicate',x=>x[1]=x[0]],['no actual native steal',x=>{const r=JSON.parse(x[1].raw);r.controlPeer.granted=false;x[1].raw=JSON.stringify(r)}],
 ['candidate queue wrote after revoke',x=>{const r=JSON.parse(x[5].raw);r.puts.push({minute:482,revoked:true});x[5].raw=JSON.stringify(r)}],
 ['candidate continued advancing',x=>{const r=JSON.parse(x[5].raw);r.after=[483,'new'];x[5].raw=JSON.stringify(r)}],
 ['candidate AI altered post-loss state',x=>{const r=JSON.parse(x[7].raw);r.after='b';x[7].raw=JSON.stringify(r)}],
 ['stock negative control did not reproduce',x=>{const r=JSON.parse(x[1].raw);r.puts.pop();x[1].raw=JSON.stringify(r)}],
 ['peer durable mismatch',x=>{const r=JSON.parse(x[5].raw);r.peerRead.minute=482;x[5].raw=JSON.stringify(r)}],
 ['foreign network',x=>x[0].external=['external']],['missing runtime',x=>x[0].observed=[]],['wrong sandbox',x=>x[0].sandbox=false],['old cleanup released new owner',x=>{const r=JSON.parse(x[5].raw);r.peerStillOwnerAfterStaleCleanup.count=0;x[5].raw=JSON.stringify(r)}],['candidate actions remain enabled',x=>{const r=JSON.parse(x[7].raw);r.actionsReady=true;x[7].raw=JSON.stringify(r)}],['C not actually queued by lifecycle',x=>{const r=JSON.parse(x[5].raw);r.queuedCapture=[];x[5].raw=JSON.stringify(r)}],['candidate postloss Core timestep',x=>{const r=JSON.parse(x[5].raw);r.steps=[{revoked:true,from:482,to:483}];x[5].raw=JSON.stringify(r)}]
])test(name,()=>{const a=rows();modify(a);assert.throws(()=>checkGroup(a))});
