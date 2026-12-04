import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
const delay=ms=>new Promise(r=>setTimeout(r,ms)),tmp=await fs.mkdtemp('/tmp/g04-atomic-');
const child=spawn(process.env.CHROME_BIN,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-port=0','--user-data-dir='+tmp,'http://127.0.0.1:8924/qa-creator-test.html'],{stdio:'ignore'});
let ws;
try{
 let tab;
 for(let i=0;!tab&&i<200;i++){
  try{const p=+(await fs.readFile(tmp+'/DevToolsActivePort','utf8')).split('\n')[0];tab=(await fetch('http://127.0.0.1:'+p+'/json/list').then(r=>r.json())).find(q=>q.type==='page');}catch{}
  if(!tab)await delay(100);
 }
 assert(tab);
 ws=new WebSocket(tab.webSocketDebuggerUrl);await once(ws,'open');
 const queue=new Map();let n=0;
 ws.onmessage=e=>{const v=JSON.parse(e.data),k=queue.get(v.id);if(!k)return;queue.delete(v.id);if(v.error)k[1](Error(JSON.stringify(v.error)));else k[0](v.result)};
 const call=(expression,awaitPromise=false)=>new Promise((res,rej)=>{const id=++n;queue.set(id,[res,rej]);ws.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,awaitPromise,returnByValue:true}}));});
 let ready=false;
 for(let i=0;!ready&&i<120;i++){ready=(await call("typeof window.__tested==='function'")).result.value;if(!ready)await delay(100);}
 assert(ready);
 const y=await call('window.__tested()',true);
 assert(!y.exceptionDetails,JSON.stringify(y.exceptionDetails));
 const rows=y.result.value;
 assert.equal(rows.filter(x=>x.route==='creator').length,4);
 assert.equal(rows.filter(x=>x.route==='stock').length,48);
 assert(rows.filter(x=>x.route==='stock').every(x=>x.published===0));
 await fs.writeFile('results/atomic.json',JSON.stringify(rows,null,2)+'\n');
 console.log('G04_CREATOR_ATOMIC_READY '+JSON.stringify({intact:4,failedClosed:48,partial:0}));
}finally{ws?.close();child.kill();await fs.rm(tmp,{recursive:true,force:true}).catch(()=>{});}
