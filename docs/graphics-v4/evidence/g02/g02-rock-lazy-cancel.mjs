import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g01-gesture-');
const port=9405, base='http://127.0.0.1:8924';
const chrome=spawn(process.env.CHROME_BIN||'chromium',['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
let ws;
const fail=setTimeout(()=>{console.error('time limit');chrome.kill();process.exit(1)},420000);
try{
let page;
const dbg='http://127.0.0.1:'+port;
for(let i=0;i<120&&!page;i++){try{page=(await fetch(dbg+'/json').then(r=>r.json())).find(x=>x.type==='page');}catch{}if(!page)await delay(100);}
assert(page,'CDP page');console.log('CDP');
ws=new WebSocket(page.webSocketDebuggerUrl);await once(ws,'open');
const jobs=new Map(),errors=[],failedResponses=[];let id=0;
ws.onmessage=e=>{const x=JSON.parse(e.data);if(x.id){const p=jobs.get(x.id);jobs.delete(x.id);if(p)(x.error?p[1]:p[0])(x.error??x.result);}if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails);if(x.method==='Network.responseReceived'&&x.params.response.status>=400)failedResponses.push({url:x.params.response.url,status:x.params.response.status});};
const call=(method,params={})=>new Promise((res,rej)=>{jobs.set(++id,[res,rej]);ws.send(JSON.stringify({id,method,params}));});
const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
const until=async(pred,n=200)=>{for(let i=0;i<n;i++){let got;try{got=await ev(pred);}catch(e){if(i===n-1)throw e;}if(got)return got;await delay(100);}throw Error('wait: '+pred+' '+JSON.stringify(await ev('window.__g02live?.status()??{href:location.href,page:document.body?.innerText?.slice(0,600)}'))+' '+JSON.stringify(failedResponses.slice(-5)));};
console.log('WS');await call('Runtime.enable');await call('Page.enable');await call('Network.enable');
console.log('protocol', await ev('location.href'));
const records=JSON.parse(await fs.readFile('results/g02-directional-relief-saves-local.json','utf8'));
records.push(JSON.parse(await fs.readFile('results/g02-zoom-wet-save.json','utf8')));

const entries=[];
const hash=data=>createHash("sha256").update(Buffer.from(data.split(",")[1],"base64")).digest("hex");
const q='&terrain=adaptive-g02&g02pan=chunks&g02flora=cache&g02raster=worker&g02debounce=1&g02bitmap=1';
async function init(root,save,flags){
 await call('Page.navigate',{url:root+'/gesture-setup.html'});
 await until("location.pathname==='/gesture-setup.html' && document.readyState==='complete'");
 await ev(`new Promise((resolve,reject)=>{
    const req=indexedDB.open('LifeLensContinuingWorld',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('checkpoints',{keyPath:'key'});
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{const tx=req.result.transaction('checkpoints','readwrite');
      tx.objectStore('checkpoints').put(${JSON.stringify(save)});
      tx.oncomplete=()=>{req.result.close();resolve(true)};tx.onerror=()=>reject(tx.error);};
 })`);
 await call('Page.navigate',{url:root+'/?view=field&g04probe=1'+flags});
 await until('window.__g04ContactProbe?.status().ready&&window.__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
 await ev(`__g04ContactProbe.reset(${save.x},${save.y})`);
 await until('__g04ContactProbe.allAtlasReady()');
}

await call('Emulation.setDeviceMetricsOverride',{width:412,height:915,deviceScaleFactor:2,mobile:true});

const save=records.find(row=>row.label==='ridge');
await call('Page.addScriptToEvaluateOnNewDocument',{source:'window.__g02RockSlices=[];'});
await init('http://127.0.0.1:8926',save,q+'&g02stone=lazy');
const canceled=await ev(`(()=>{
 const a=__g04ContactProbe;
 a.pose(3.6,${(save.u-.5)*8},${(save.v-.5)*8});
 const b=a.rockLazyState();
 a.pose(2.3,${(save.u-.5)*8},${(save.v-.5)*8});
 const c=a.rockLazyState();
 return {before:b.pending,after:c.pending,epoch:c.epoch};
})()`);
assert(canceled.before>0,canceled);
assert.equal(canceled.after,0);
assert.equal(canceled.epoch,'');
await delay(400);
const after=await ev('__g04ContactProbe.rockLazyState()');
assert.equal(after.pending,0);
entries.push({canceled,after});
console.log(JSON.stringify(entries));
assert.equal(errors.length,0,JSON.stringify(errors));
assert.equal(failedResponses.length,0,JSON.stringify(failedResponses));
const version=await fetch(dbg+'/json/version').then(r=>r.json());
await fs.writeFile('results/g02-rock-lazy-cancel-results.json',JSON.stringify({productCommit:process.env.PRODUCT_COMMIT,coreCommit:'bd272a4021204c6e47f418e84a9fd26f5c252342',browser:version.Browser,errors,failedResponses,entries},null,2)+'\n');
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
