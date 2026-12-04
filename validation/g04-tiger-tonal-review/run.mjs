import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g04-live-atlas-');
const base=process.env.SOAK_BASE||'http://127.0.0.1:8924';
const chrome=spawn(process.env.CHROME_BIN||'/tmp/chromium',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
let chromeLog='';chrome.stderr.on('data',s=>{chromeLog=(chromeLog+s).slice(-4000);});
let ws;
const fail=setTimeout(()=>{console.error('time limit');chrome.kill();process.exit(1)},180000);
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
const scene=JSON.parse(await fs.readFile('results/wildlife-case.json','utf8'));
const shade=process.env.QA_SHADE;assert(['stock','tonal'].includes(shade));
const trackedId=JSON.stringify(scene.animal.id);
const results=[];
await call('Emulation.setDeviceMetricsOverride',{width:915,height:412,deviceScaleFactor:2,mobile:true});
await call('Page.navigate',{url:base+'/gesture-setup.html'});
await until("location.pathname==='/gesture-setup.html'&&document.readyState==='complete'");
await ev(`new Promise((resolve,reject)=>{
 const request=indexedDB.open('LifeLensContinuingWorld',1);
 request.onupgradeneeded=()=>request.result.createObjectStore('checkpoints',{keyPath:'key'});
 request.onerror=()=>reject(request.error);
 request.onsuccess=()=>{const db=request.result,tx=db.transaction('checkpoints','readwrite');
 tx.objectStore('checkpoints').put(${JSON.stringify(scene)});
 tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=()=>reject(tx.error);};
})`);
await call('Page.navigate',{url:base+'/?view=field&g04probe=1&qaWildlifeReview=1&terrain=adaptive-g02&g02seam=underlay'+(shade==='tonal'?'&qaTigerTonal=1':'')});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(scene.worldSeed));
const x=(scene.u-.5)*8,y=(scene.v-.5-(scene.elev-.5)*1.30/.77)*8;
for(const [width,height] of [[915,412],[412,915]]){
 await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:2,mobile:true});
 await ev(`__g04ContactProbe.reset(${scene.cx},${scene.cy});__g04ContactProbe.pose(3.35,${x},${y});`);
 await until('window.__qaWildlifeReview?.['+trackedId+']?.id');
 await ev('__g04ContactProbe.qaWildlifeNow(0)');
 for(const t of [0,250,550,850,1150,1450,1750,2050]){
  const a=await ev(`(()=>{const q=__g04ContactProbe;q.qaWildlifeNow(${t});const s=q.status();
   return {frame:window.__qaWildlifeReview[${trackedId}],marker:q.markerProof().find(m=>m.kind==='animal'&&m.id===${trackedId}),world:s.world,screen:q.canvasImage(),buffer:s.buffer};})()`);
  assert.equal(a.world.minute,scene.minute);
  assert.equal(a.frame.species,scene.animal.species);assert.equal(a.frame.id,scene.animal.id);
  assert.deepEqual(a.frame.grid,[scene.animal.gridX,scene.animal.gridY]);assert(a.marker);
  assert(a.frame.center.every(Number.isFinite)&&a.frame.size>0);
  assert(a.frame.center[0]>=0&&a.frame.center[0]<a.buffer[0]&&a.frame.center[1]>0&&a.frame.center[1]<a.buffer[1]);
  await fs.writeFile('results/'+width+'-at-'+t+'.png',Buffer.from(a.screen.split(',')[1],'base64'));delete a.screen;
  results.push({width,height,t,...a});
 }
}
assert(new Set(results.map(x=>x.frame.row)).size>=3,'actual wildlife sheet frames did not change');
assert.deepEqual(errors,[]);
assert.deepEqual(failedResponses.filter(s=>!s.url.endsWith('/favicon.ico')),[]);
await fs.writeFile('results/field-wildlife-proof.json',JSON.stringify(results,null,2));
if(shade==='tonal')assert(results.every(v=>v.frame.tone==='local-atlas-cell'),'tiger tone candidate did not paint');
console.log('G04_TIGER_TONAL_REVIEW '+JSON.stringify({species:scene.animal.species,id:scene.animal.id,digest:scene.digest,ages:results.map(a=>a.frame.age),rows:results.map(a=>a.frame.row),shade,tone:results[0].frame.tone??null,key:results[0].frame.key,clip:results[0].frame.clip,size:results[0].frame.size,grid:results[0].frame.grid}));
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
