import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g01-gesture-');
const port=9403, base='http://127.0.0.1:8924';
const chrome=spawn(process.env.CHROME_BIN||'/tmp/chromium',['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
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
const dry=JSON.parse(await fs.readFile('results/g02-directional-relief-saves-local.json','utf8'));
const wet=JSON.parse(await fs.readFile('results/g02-zoom-wet-save.json','utf8'));
const records=[...dry,wet];
const entries=[];
await call('Emulation.setDeviceMetricsOverride',{width:412,height:915,deviceScaleFactor:2,mobile:true});
await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
for(const save of records){

 for(const variant of (process.env.SHADOW_ONLY?['shadow']:save.label==='ridge'?['fast','baseline']:['baseline','fast'])){
  const root=variant==='baseline'?base:'http://127.0.0.1:8925';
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
  const suffix='&terrain=adaptive-g02&g02pan=chunks&g02flora=cache&g02raster=worker&g02debounce=1&g02bitmap=1';
  await call('Page.navigate',{url:root+'/?view=field&g04probe=1'+suffix+(variant==='baseline'?'':'&g02zoomQA='+variant)});
  await until('window.__g04ContactProbe?.status().ready && window.__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
  const realm=await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.status()`);
  assert.equal(realm.mode,'field-canvas');assert.equal(realm.world.minute,save.minute);
  assert.equal(realm.centerX,save.x);assert.equal(realm.centerY,save.y);
  const coreHash=createHash('sha256').update(await ev('__g04ContactProbe.sampleCore()')).digest('hex');
  await ev(`__g04ContactProbe.pose(2.3,${(save.u-.5)*8},${(save.v-.5)*8})`);
  await delay(400);
  await ev('__g04ContactProbe.zoomProfile()');
  await ev('__g04ContactProbe.beginMotion()');
  await ev('__g04ContactProbe.endMotion()');
  const t0=performance.now();
  const windows=[];
  for(let i=0;i<12;i++){
   if(i===4||i===8){
     const m=i===4?{width:915,height:412}:{width:412,height:915};
     await call('Emulation.setDeviceMetricsOverride',{...m,deviceScaleFactor:2,mobile:true});
     await delay(125);
   }
   const p=await ev(`(()=>{
      const r=__g04ContactProbe.status().canvas;
      for(const u of [.52,.42,.62,.32,.72])for(const v of [.52,.44,.60,.36,.68]){
        const x=Math.round(r.left+u*r.width),y=Math.round(r.top+v*r.height);
        if(document.elementFromPoint(x-55,y)?.id==='worldCanvas'&&document.elementFromPoint(x+55,y)?.id==='worldCanvas')return {x,y};
      }
      return null;
   })()`);
   assert(p,'canvas input point');
   const {x,y}=p;
   const point=(dx,dy,id)=>({x:x+dx,y:y+dy,id});
   const fingers=n=>[point(-n,0,i*4+1),point(n,0,i*4+2)];
   const set=(type,touchPoints)=>call('Input.dispatchTouchEvent',{type,touchPoints});
   await set('touchStart',fingers(i%2?48:34));await delay(65);
   await set('touchMove',fingers(41));await delay(55);
   await set('touchMove',fingers(i%2?34:48));await delay(50);
   await set('touchEnd',[]);await delay(120);
   const s=await ev('__g04ContactProbe.status()');
   const worker=await ev('__g04ContactProbe.workerInfo()');
   const stages=await ev('__g04ContactProbe.previewTiming()');
   windows.push({minute:s.world.minute,zoom:s.zoom,buffer:s.buffer,worker,commitMs:stages?.commitMs,projectMs:stages?.projectMs});
  }
  const rows=await ev('__g04ContactProbe.zoomProfile()');
  assert(rows.length>=18,JSON.stringify(rows));
  assert(new Set(windows.map(d=>d.buffer.join('×'))).size===2);
  const final=await ev('__g04ContactProbe.status()');
  entries.push({label:save.label,seed:save.worldSeed,variant,coreHash,rows,windows,final});
  if(process.env.SHADOW_ONLY)assert(rows.filter(r=>r.prediction).every(r=>r.geometryError===0),'geometry differs from actual canvas picks');

  await fs.writeFile('results/'+(process.env.SHADOW_ONLY?'shadow-':'fast-')+'g02-zoom-geometry-progress.json',JSON.stringify(entries,null,2)+'\n');
  console.log(save.label,variant,rows.length,rows.filter(r=>r.prediction).length,rows.filter(r=>r.draws===1).length,rows.filter(r=>r.geometryError>0).length);
 }
}
assert.equal(errors.length,0,JSON.stringify(errors));
assert.equal(failedResponses.length,0,JSON.stringify(failedResponses));
const version=await fetch(dbg+'/json/version').then(r=>r.json());
await fs.writeFile('results/'+(process.env.SHADOW_ONLY?'shadow-':'fast-')+'g02-zoom-geometry-local.json',JSON.stringify({productCommit:process.env.PRODUCT_COMMIT,coreCommit:'bd272a4021204c6e47f418e84a9fd26f5c252342',browser:version.Browser,errors,failedResponses,entries},null,2)+'\n');
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
