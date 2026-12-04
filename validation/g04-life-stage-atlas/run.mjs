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
const fail=setTimeout(()=>{console.error('time limit');chrome.kill();process.exit(1)},(Number(process.env.SOAK_SECONDS||605)+200)*1000);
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
const call=(method,params={})=>new Promise((res,rej)=>{jobs.set(++id,[res,rej]);ws.send(JSON.stringify({id,method,params}));});
const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
const until=async(pred,n=200)=>{for(let i=0;i<n;i++){let got;try{got=await ev(pred);}catch(e){if(i===n-1)throw e;}if(got)return got;await delay(100);}throw Error('wait: '+pred+' '+JSON.stringify(await ev('window.__g02live?.status()??{href:location.href,page:document.body?.innerText?.slice(0,600)}'))+' '+JSON.stringify(failedResponses.slice(-5)));};
console.log('WS');await call('Runtime.enable');await call('Page.enable');await call('Network.enable');
console.log('protocol', await ev('location.href'));
await call('Page.navigate',{url:base+'/life-stage-atlas-review.html'});
const proof=await until('window.__ageAtlasReceipt',450);
const png=await ev('window.__ageAtlasPlate');
await fs.writeFile('results/life-stage-atlas.json',JSON.stringify(proof,null,2));
await fs.writeFile('results/life-stage-atlas.png',Buffer.from(png.split(',')[1],'base64'));
const groups=[];
for(const pose of ['idle','walk','gather','wash','sleep']){
 const lookup=proof.records.filter(x=>x.pose===pose);
 const bins=new Map();
 for(const x of lookup){
   const k=JSON.stringify([x.female,x.wrapped,x.facing]);
   if(!bins.has(k))bins.set(k,[]);
   bins.get(k).push(x);
 }
 groups.push({pose,checked:lookup.length,painted:lookup.filter(x=>x.painted&&x.shown>0).length,
  sameAcrossStages:[...bins.values()].filter(v=>new Set(v.map(x=>x.normalizedPixelKey)).size===1).length,totalGroups:bins.size});
}
console.log('G04_AGE_ATLAS_MATRIX '+JSON.stringify({ready:proof.ready,total:proof.total,groups,assets:proof.assets.length,non200:proof.assets.filter(a=>a.http!==200),meta:proof.meta}));
assert.equal(proof.total,960);
assert(proof.meta.every(a=>a.stage===a.observed));
assert(groups.some(x=>x.pose==='sleep'&&x.painted>0),'no real age asset rendered');
assert.equal(errors.length,0,JSON.stringify(errors));
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
