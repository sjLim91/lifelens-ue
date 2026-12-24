import {test} from 'node:test';import assert from 'node:assert/strict';import {checkGroup,pins} from './check.mjs';
const rows=['stock','candidate'].flatMap(arm=>[false,true].map(abort=>{
 const a=pins.input,b='f613806a25724a770e76c8f2095e1d29b0b2888cfbf5c43d6239f8fb51946ae6';
 return {arm,abort,raw:JSON.stringify({pass:!(arm==='stock'&&abort),transactionEvents:abort?[{event:'error',releaseAlreadyObserved:false},{event:'abort',releaseAlreadyObserved:arm==='stock'}]:[{event:'complete',releaseAlreadyObserved:false}],mountedBefore:1,unmountedAfter:0,txEvent:abort?'abort':'complete',putCount:1,reacquired:true,stock:arm==='stock',abort,trace:arm==='stock'&&abort?['acquire','put','unmounted','release','abort']:['acquire','put','unmounted',abort?'abort':'complete','release'],minutes:[480,481,abort?480:481],bytes:[17112,22480,abort?17112:22480],hashes:[a,b,abort?a:b],unhandled:arm==='stock'&&abort?['AbortError']:[]}),observed:['js','wasm'],errors:[],external:[],sandbox:true,codeSha:pins[arm]};
}));
test('positive synthetic oracle only',()=>checkGroup(rows));
for(const [label,edit] of [
 ['missing case',x=>x.pop()],['duplicate case',x=>x[1]=x[0]],['timeout text',x=>x[0].raw='RUNNING'],['pass false',x=>x[0].raw=x[0].raw.replace('"pass":true','"pass":false')],
 ['wrong SHA',x=>x[0].codeSha=pins.pages],['premature release',x=>x[0].raw=x[0].raw.replace('complete','abort')],
 ['wrong bytes',x=>x[0].raw=x[0].raw.replace('[17112,22480,22480]','[17112,22480,17112]')],['foreign error',x=>x[1].raw=x[1].raw.replace('AbortError','ReferenceError')],
 ['duplicate put',x=>x[0].raw=x[0].raw.replace('\"putCount\":1','\"putCount\":2')],['lock still held',x=>x[0].raw=x[0].raw.replace('\"reacquired\":true','\"reacquired\":false')],
 ['cross-arm input mismatch',x=>x[0].raw=x[0].raw.replace(pins.input,'c'.repeat(64))],
 ['sandbox not proved',x=>x[0].sandbox=false],['wrong core',x=>x[0].observed=[]],['network fallback',x=>x[0].external=['raw']],['actual root never rendered',x=>x[0].raw=x[0].raw.replace('\"mountedBefore\":1','\"mountedBefore\":0')],['unmount incomplete',x=>x[0].raw=x[0].raw.replace('\"unmountedAfter\":0','\"unmountedAfter\":1')],['real transaction terminal event absent',x=>x[0].raw=x[0].raw.replace('\"txEvent\":\"complete\"','\"txEvent\":null')],
 ['candidate abort releases before terminal',x=>{const r=JSON.parse(x[3].raw);r.trace=['acquire','put','unmounted','release','abort'];r.transactionEvents[1].releaseAlreadyObserved=true;x[3].raw=JSON.stringify(r)}],
 ['baseline unsafe trace misreported green',x=>{const r=JSON.parse(x[1].raw);r.pass=true;x[1].raw=JSON.stringify(r)}]]
){test(label,()=>{const x=structuredClone(rows);edit(x);assert.throws(()=>checkGroup(x))});}
