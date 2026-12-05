import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g01-gesture-');
const base=process.env.SOAK_BASE||'http://127.0.0.1:8924';
const chrome=spawn(process.env.CHROME_BIN||'/tmp/chromium',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
let chromeLog='';chrome.stderr.on('data',s=>{chromeLog=(chromeLog+s).slice(-4000);});
let ws;
const fail=setTimeout(()=>{console.error('time limit');chrome.kill();process.exit(1)},(Number(process.env.SOAK_SECONDS||605)+360)*1000);
try{
let page;
for(let i=0;i<330&&!page;i++){
  try{
    const port=+(await fs.readFile(profile+'/DevToolsActivePort','utf8')).split('\n')[0];
    page=(await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json())).find(x=>x.type==='page');
  }catch{}
  if(!page)await delay(100);
}
assert(page,'CDP page did not start: '+chromeLog);console.log('CDP');
ws=new WebSocket(page.webSocketDebuggerUrl);await once(ws,'open');
const jobs=new Map(),errors=[],failedResponses=[];let id=0;
ws.onmessage=e=>{const x=JSON.parse(e.data);if(x.id){const p=jobs.get(x.id);jobs.delete(x.id);if(p)(x.error?p[1]:p[0])(x.error??x.result);}if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails);if(x.method==='Network.responseReceived'&&x.params.response.status>=400)failedResponses.push({url:x.params.response.url,status:x.params.response.status});};
const call=(method,params={})=>new Promise((res,rej)=>{
 const request=++id,label=method==='Runtime.evaluate'?method+': '+String(params.expression).slice(0,88):method;
 const timeout=setTimeout(()=>{jobs.delete(request);rej(Error('CDP 응답 시간 초과: '+label));},12000);
 jobs.set(request,[v=>{clearTimeout(timeout);res(v);},e=>{clearTimeout(timeout);rej(e);}]);
 ws.send(JSON.stringify({id:request,method,params}));
});
const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
const until=async(pred,n=200)=>{for(let i=0;i<n;i++){let got;try{got=await ev(pred);}catch(e){if(i===n-1||String(e).includes('CDP 응답 시간 초과'))throw e;}if(got)return got;await delay(100);}throw Error('wait: '+pred+' '+JSON.stringify(await ev('window.__g02live?.status()??{href:location.href,page:document.body?.innerText?.slice(0,600)}'))+' '+JSON.stringify(failedResponses.slice(-5)));};
console.log('WS');await call('Runtime.enable');await call('Page.enable');await call('Network.enable');
console.log('protocol', await ev('location.href'));
const seed=process.env.QA_SEED;
await call('Page.navigate',{url:base+'/field-actions.html?seed='+seed});
await until("Boolean(window.__qaCatalog||window.__qaCatalogError)",1800);
assert.equal(await ev('window.__qaCatalogError??null'),null);
const summary=await ev('({...window.__qaCatalog,entries:window.__qaCatalog.entries.map(({checkpoint,...m})=>m)})');
assert.equal(summary.seed,seed);
assert(summary.runs.length>0,'no actual resident action intervals');
await fs.writeFile('results/field-catalog.json',JSON.stringify(summary,null,2));
for(const [i,x] of summary.entries.entries()){
 const b64=await ev('window.__qaCatalog.entries['+i+'].checkpoint');
 await fs.writeFile('results/saved-'+i+'.json',JSON.stringify({...x,snapshotBase64:b64,digest:createHash('sha256').update(Buffer.from(b64,'base64')).digest('hex')}));
}
console.log('ACTION_CATALOG '+JSON.stringify({seed,entries:summary.entries.length,intervals:summary.runs.length,keys:summary.entries.map(x=>x.key)}));
assert.equal(errors.length,0,JSON.stringify(errors));
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
