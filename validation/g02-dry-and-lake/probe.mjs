import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g01-gesture-');
const base=process.env.SOAK_BASE||'http://127.0.0.1:8924';
const chromeLog=await fs.open((process.env.SOAK_RESULT||'results/soak-fast.json')+'.chrome.log','w');
const chrome=spawn(process.env.CHROME_BIN||'/tmp/chromium',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore',chromeLog.fd,chromeLog.fd]});
let launchError;
chrome.on('error',error=>{launchError=error;});
let ws;
const fail=setTimeout(()=>{console.error('time limit');chrome.kill();process.exit(1)},(Number(process.env.SOAK_SECONDS||605)+200)*1000);
try{
let page,dbg,lastDiscovery;
for(let i=0;i<420&&!page;i++){
 if(launchError)throw launchError;
 if(chrome.exitCode!==null || chrome.signalCode!==null)throw Error('Chrome stopped before discovery: '+chrome.exitCode+'/'+chrome.signalCode);
 try{
   const port=Number((await fs.readFile(profile+'/DevToolsActivePort','utf8')).split('\n')[0]);
   assert(Number.isInteger(port)&&port>0,'Chrome-owned CDP port');
   dbg='http://127.0.0.1:'+port;
   const list=await fetch(dbg+'/json/list',{signal:AbortSignal.timeout(2000)}).then(r=>r.json());
   page=list.find(x=>x.type==='page'&&x.webSocketDebuggerUrl);
 }catch(error){lastDiscovery=String(error);}
 if(!page)await delay(100);
}
if(!page)console.error('Chrome discovery:',lastDiscovery);
assert(page,'CDP page');console.log('CDP');
ws=new WebSocket(page.webSocketDebuggerUrl);await once(ws,'open');
const jobs=new Map(),errors=[],failedResponses=[];let id=0;
ws.onmessage=e=>{const x=JSON.parse(e.data);if(x.id){const p=jobs.get(x.id);jobs.delete(x.id);if(p)(x.error?p[1]:p[0])(x.error??x.result);}if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails);if(x.method==='Network.responseReceived'&&x.params.response.status>=400)failedResponses.push({url:x.params.response.url,status:x.params.response.status});};
const call=(method,params={})=>new Promise((res,rej)=>{jobs.set(++id,[res,rej]);ws.send(JSON.stringify({id,method,params}));});
const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
const until=async(pred,n=200)=>{for(let i=0;i<n;i++){let got;try{got=await ev(pred);}catch(e){if(i===n-1)throw e;}if(got)return got;await delay(100);}throw Error('wait: '+pred+' '+JSON.stringify(await ev('window.__g02live?.status()??{href:location.href,page:document.body?.innerText?.slice(0,600)}'))+' '+JSON.stringify(failedResponses.slice(-5)));};
console.log('WS');await call('Runtime.enable');await call('Page.enable');await call('Network.enable'); await call('Performance.enable',{timeDomain:'timeTicks'});
console.log('protocol', await ev('location.href'));
const records=JSON.parse(await fs.readFile('results/core-landscape-saves.json','utf8'));

const channel=process.env.QA_STRIPE;assert(['stock','broad'].includes(channel));
const mode='baseline';
const seconds=Number(process.env.SOAK_SECONDS||605);
const result=process.env.SOAK_RESULT||`results/soak-${mode}.json`;
const save=records.find(x=>x.label===(process.env.SOAK_SCENE||'ridge'));
assert(save&&Number.isFinite(save.exactHeight));
// Center the real elevated point instead of centering a fictitious flat base.
const depth=Number(process.env.QA_DEPTH);
assert([.77,.98].includes(depth));
const focusZ=((save.v-.5)-(save.exactHeight-.5)*1.30/depth)*8;
assert(save&&seconds>=15);
const metrics=(width,height)=>({width,height,deviceScaleFactor:2,mobile:true});
await call('Emulation.setDeviceMetricsOverride',metrics(412,915));
await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
await call('Page.addScriptToEvaluateOnNewDocument',{source:'window.__g02RockSlices=[];window.__g02MemoAccounting={hit:0,miss:0};'});
await call('Page.navigate',{url:base+'/gesture-setup.html'});
await until("location.pathname==='/gesture-setup.html' && document.readyState==='complete'");
await ev(`new Promise((resolve,reject)=>{
 const request=indexedDB.open('LifeLensContinuingWorld',1);
 request.onupgradeneeded=()=>request.result.createObjectStore('checkpoints',{keyPath:'key'});
 request.onerror=()=>reject(request.error);
 request.onsuccess=()=>{const db=request.result,tx=db.transaction('checkpoints','readwrite');
 tx.objectStore('checkpoints').put(${JSON.stringify(save)});
 tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=()=>reject(tx.error);};
})`);
const prefix='/?view=field&g04probe=1&terrain=adaptive-g02&g02pan=chunks&g02flora=cache&g02raster=worker&g02debounce=1&g02bitmap=1';
await call('Page.navigate',{url:base+(mode==='sync'?prefix.replace('&g02raster=worker&g02debounce=1&g02bitmap=1',''):prefix)+'&g02motion=fast&g02decor=cache'+'&g02seam=underlay'+'&g04contact=soft'+'&g02pigment=radial'+(mode==='overlay'?'&g02ground=detail':mode==='fallback'?'&g02ground=detail&qafaildetail=1':'')});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(2.05,${(save.u-.5)*8},${focusZ})`);
await until('__g04ContactProbe.allAtlasReady()');
await delay(400);
const state0=await ev('__g04ContactProbe.status()');
assert(state0.world.minute>=save.minute&&state0.world.minute-save.minute<=24);
const measurements=[],wetProof=[];
for(const [w,h] of [[412,915],[915,412]]){
 await call('Emulation.setDeviceMetricsOverride',metrics(w,h));await delay(350);
 for(const zoom of [2.3,3.6]){
  await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(${zoom},${(save.u-.5)*8},${focusZ})`);
  await delay(1300);
  const row=await ev(`(async()=>{
   const q=__g04ContactProbe,s=q.status(),raw=q.mappedGround();
   const img=new Image();img.src=raw;await img.decode();
   const cv=document.createElement('canvas');cv.width=img.naturalWidth;cv.height=img.naturalHeight;
   const c=cv.getContext('2d',{willReadFrequently:true});c.drawImage(img,0,0);
   const {width,height}=cv,d=c.getImageData(0,0,width,height).data;
   const light=(x,y)=>{const i=(y*width+x)*4;return d[i+3]<245?NaN:.22*d[i]+.70*d[i+1]+.08*d[i+2];};
   const diff=(x,y)=>{let v=0;for(let k=1;k<=4;k++)v+=light(x,y+k)-light(x,y-k);return v/4;};
   const b=s.canvas,pick=(x,y)=>q.read(b.left+x*b.width/width,b.top+y*b.height/height),columns=[];
   for(let n=1;n<=17;n++){
    const x=Math.round(width*(.10+.8*n/18));
    let best=null;const stripe=[];
    for(let y=Math.round(height*.30);y<=Math.round(height*.70);y+=2){
      const delta=diff(x,y);stripe.push(Number.isFinite(delta)?[y,+delta.toFixed(3)]:[y,null]);
      if(Number.isFinite(delta)&&(!best||Math.abs(delta)>Math.abs(best.delta)))best={x,y,delta};
    }
    if(!best)continue;
    const steps=[],samples=[];
    for(let j=-8;j<=8;j+=2){
      const py=best.y+j,p=pick(x,py),prev=samples.at(-1)?.p;
      if(prev&&p)steps.push(Math.hypot(p.x-prev.x,p.z-prev.z));
      samples.push({j,p,light:light(x,py)});
    }
    columns.push({...best,samples,steps,stripe});
   }
   const shared=JSON.parse(q.sampleCore()).map(o=>({key:[o.x,o.y].join(','),content:JSON.stringify(o)}));
   const center=q.read(b.left+b.width*.50,b.top+b.height*.51);
   const cqs=[.43,.47,.50,.53,.57].map(y=>q.read(b.left+b.width*.50,b.top+b.height*y));
   return {columns,minute:s.world.minute,zoom:s.zoom,center,cqs,shared,display:q.canvasImage(),ground:raw};
  })()`);
  assert(row.columns.length>=10,'actual visible terrain columns required');
  if(save.label==='coast'){
  const wet=await ev(`(()=>{
   const b=__g04ContactProbe,d=b.bankPixels(4,1);
   if(!d)return null;
   const protectedKeys=new Set(['untouched-tile','wet-core','wet-inbound','wet-rim','missing-ring']);
   const counts={}, samples=[];
   for(const o of d){
     counts[o[4]]=(counts[o[4]]??0)+1;
     if(protectedKeys.has(o[4]))samples.push(o);
   }
   return {counts,samples};
  })()`);
  assert(wet?.samples.length>=25,'real protected water or bank sampling required');
  assert((wet.counts['wet-core']??0)+(wet.counts['wet-inbound']??0)+(wet.counts['wet-rim']??0)+(wet.counts['untouched-tile']??0)>=25,'not enough actual wet sites');
  wetProof.push({zoom,viewport:[w,h],...wet});
  }
  assert.equal(row.minute,save.minute);
  assert.equal(row.zoom,zoom);
  assert(row.center&&row.cqs.every(Boolean),'real picked ground at anchor and its stripe');
  const expected=[(save.x+save.u-.5)*8,(save.y+save.v-.5)*8];
  row.anchorError=Math.hypot(row.center.x-expected[0],row.center.z-expected[1]);
  row.expected=expected;
  assert(row.shared.some(x=>x.key===save.x+','+save.y),'same real anchor chunk present');
  row.sharedHashes=Object.fromEntries(row.shared.map(x=>[x.key,createHash('sha256').update(x.content).digest('hex')]));
  delete row.shared;
  for(const k of ['display','ground']){
   await fs.writeFile('results/seam-'+save.label+'-'+w+'-'+zoom+'-'+k+'.png',Buffer.from(row[k].split(',')[1],'base64'));
   delete row[k];
  }
  measurements.push({zoom,viewport:[w,h],...row});
 }
}
assert.deepEqual(errors,[]);
assert.deepEqual(failedResponses.filter(o=>!o.url.endsWith('/favicon.ico')),[]);
await fs.writeFile('results/relief-boundary.json',JSON.stringify({fixture:save.label,seed:save.worldSeed,depth,channel,measurements},null,2));
await fs.writeFile('results/broad-wet-samples.json',JSON.stringify(wetProof,null,2));
console.log('G02_BROAD_WET_COUNT '+JSON.stringify(wetProof.map(({zoom,viewport,counts})=>({zoom,viewport,counts}))));
console.log('G02_BROAD_SLOPE '+JSON.stringify(measurements.map(s=>({channel,depth,zoom:s.zoom,viewport:s.viewport,anchorError:s.anchorError,center:s.center,expected:s.expected,columns:s.columns.map(({y,delta,steps})=>[y,+delta.toFixed(2),Math.max(0,...steps)])}))));
}finally{clearTimeout(fail);ws?.close();chrome.kill();await chromeLog.close().catch(()=>{});await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
