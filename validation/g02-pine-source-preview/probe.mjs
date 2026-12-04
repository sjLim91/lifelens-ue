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
const mode='baseline',foot=process.env.QA_PINE_TOP;assert(['stock','true-top'].includes(foot));
const canopy=process.env.QA_CANOPY;assert(['continuous'].includes(canopy));
const billboard=process.env.QA_CLIFF;assert(['stock','mesh'].includes(billboard));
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
await call('Page.addScriptToEvaluateOnNewDocument',{source:'window.__g02RockSlices=[];window.__g02MemoAccounting={hit:0,miss:0};window.__qaPineTop='+JSON.stringify(foot)+';'});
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
const prefix='/?view=field&g04probe=1&terrain=adaptive-g02&g02pan=chunks&g02flora=cache';
await call('Page.navigate',{url:base+(mode==='sync'?prefix.replace('&g02raster=worker&g02debounce=1&g02bitmap=1',''):prefix)+'&g02motion=fast&g02decor=cache'+'&g02seam=underlay'+'&g04contact=soft'+'&g02pigment=radial'+(mode==='overlay'?'&g02ground=detail':mode==='fallback'?'&g02ground=detail&qafaildetail=1':'')});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(2.05,${(save.u-.5)*8},${focusZ})`);
await until('__g04ContactProbe.allAtlasReady()');
if(foot==='true-top')await until('window.__qaPineLoaded===true');
await delay(400);
const state0=await ev('__g04ContactProbe.status()');
assert(state0.world.minute>=save.minute&&state0.world.minute-save.minute<=24);
const measurements=[];
for(const [w,h] of [[412,915],[915,412]]){
 await call('Emulation.setDeviceMetricsOverride',metrics(w,h));await delay(450);
 for(const zoom of [.88,1.48,2.3]){
  await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(${zoom},${(save.u-.5)*8},${focusZ})`);
  await delay(1150);
  const next=await ev(`(async()=>{
   const q=__g04ContactProbe,before=q.status(),b=before.canvas;
   const wait=()=>new Promise(r=>requestAnimationFrame(r));
   const frames=[];
   const settle=async(strength)=>{
     let old='',streak=0;
     for(let n=0;n<120;n++){
       q.qaCrownStrength(strength);
       await wait();await new Promise(r=>setTimeout(r,35));
       const worker=q.workerInfo(),preview=q.mappedGround();
       if(preview&&(!worker||!worker.busy&&!worker.pending&&!worker.ready)){
         streak=preview===old?streak+1:1;old=preview;
         if(streak>=3)return {polls:n+1,worker};
       }else{old='';streak=0;}
     }
     throw new Error('real 2D raster could not settle: '+JSON.stringify(q.workerInfo()));
   };
   for(const strength of [.45]){
     const settled=await settle(strength);
     const a=q.status(),picks=[];
     for(let x=1;x<=4;x++)for(let y=1;y<=4;y++)picks.push(q.read(b.left+b.width*x/5,b.top+b.height*y/5));
     frames.push({strength,minute:a.world.minute,center:[a.centerX,a.centerY],core:q.sampleCore(),picks,
       ground:q.mappedGround(),image:q.canvasImage(),settled,foreground:window.__qaPineTopAudit,crowns:window.__qaG02Crowns,scenery:window.__qaG02Scenery});
   }return frames;
  })()`);
  const q={...next[0]};
  for(const [i,a] of next.entries()){
   assert.equal(a.minute,save.minute);
   assert.deepEqual(a.center,q.center);assert.equal(a.core,q.core);assert.deepEqual(a.picks,q.picks,'world selection changed: '+JSON.stringify([w,h,zoom,a.strength,a.settled]));
   assert.equal(a.ground,q.ground,'same canvas ground changed when only canopy draw strength changed');
   assert(a.crowns&&a.scenery);
   if(zoom===2.3)assert.equal(a.foreground.clipped,0,'close canopy altered');
   if(zoom===2.3)assert.equal(a.image,q.image,'close presentation is unchanged');
   await fs.writeFile('results/crown-'+w+'-'+zoom+'-'+i+'.png',Buffer.from(a.image.split(',')[1],'base64'));
   await fs.writeFile('results/ground-'+w+'-'+zoom+'.png',Buffer.from(a.ground.split(',')[1],'base64'));
   a.groundHash=createHash('sha256').update(a.ground).digest('hex');
   a.coreHash=createHash('sha256').update(a.core).digest('hex');
   a.pickHash=createHash('sha256').update(JSON.stringify(a.picks)).digest('hex');
   delete a.image;delete a.ground;delete a.core;
  }
  measurements.push({viewport:[w,h],zoom,frames:next});
 }
}
const clips=measurements.map(m=>m.frames[0].foreground);
assert(clips.every(c=>c&&c.clipped<=c.treeCount));
if(foot==='true-top')assert(clips.some(x=>x.clipped>0),'no actual distant pine was drawn');
else assert(clips.every(x=>x.clipped===0));
console.log('G04_PINE_SOURCE_TRANSITION '+JSON.stringify({foot,clips}));
assert.deepEqual(errors,[]);assert.deepEqual(failedResponses.filter(o=>!o.url.endsWith('/favicon.ico')),[]);
await fs.writeFile('results/pine-source-preview.json',JSON.stringify({label:save.label,measurements},null,2));
console.log('G04_PINE_SOURCE_CAPTURE '+JSON.stringify(measurements.map(x=>({view:x.viewport,zoom:x.zoom,
   foot,core:x.frames[0].coreHash,pick:x.frames[0].pickHash,ground:x.frames[0].groundHash,count:x.frames.map(a=>['pine','cedar','oak'].map(k=>a.scenery[k]).reduce((a,b)=>a+b,0)),
   scales:x.frames.map(a=>a.crowns.min)}))));
}finally{clearTimeout(fail);ws?.close();chrome.kill();await chromeLog.close().catch(()=>{});await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
