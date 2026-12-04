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
const canopy=process.env.QA_CANOPY;assert(['continuous'].includes(canopy));
const billboard=process.env.QA_CLIFF;assert(['stock','mesh'].includes(billboard));
const seconds=Number(process.env.SOAK_SECONDS||605);
const result=process.env.SOAK_RESULT||`results/soak-${mode}.json`;
const save=records.find(x=>x.label===(process.env.SOAK_SCENE||'open-ridge'));
assert(save&&Number.isFinite(save.exactHeight)&&save.surrounding<=.43&&save.forest<=.36&&save.dry>=32);
// Center the real elevated point instead of centering a fictitious flat base.
const depth=Number(process.env.QA_DEPTH);
assert([.77,.98].includes(depth));
const focusZ=((save.v-.5)-(save.exactHeight-.5)*1.30/depth)*8;
assert(save&&seconds>=15);
const metrics=(width,height)=>({width,height,deviceScaleFactor:2,mobile:true});
await call('Emulation.setDeviceMetricsOverride',metrics(412,915));
await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
await call('Page.addScriptToEvaluateOnNewDocument',{source:'window.__g02RockSlices=[];window.__g02MemoAccounting={hit:0,miss:0};window.__qaVolumeProof=true;window.__qaTerrainCrossSection='+JSON.stringify({x:save.x,y:save.y,u:save.u,v:save.v,hideTrees:false})+';'});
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
await call('Page.navigate',{url:base+(mode==='sync'?prefix.replace('&g02raster=worker&g02debounce=1&g02bitmap=1',''):prefix)+'&g02decor=cache'+'&g02seam=underlay'+'&g04contact=soft'+'&g02pigment=radial&qaprojective='+process.env.QA_DRY_EDGE+'&g02roots='+process.env.QA_ROOT+(mode==='overlay'?'&g02ground=detail':mode==='fallback'?'&g02ground=detail&qafaildetail=1':'')});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(2.05,${(save.u-.5)*8},${focusZ})`);
await until('__g04ContactProbe.allAtlasReady()');
await delay(400);
const state0=await ev('__g04ContactProbe.status()');
assert(state0.world.minute>=save.minute&&state0.world.minute-save.minute<=24);
const app=[];
for(const [x,y] of [[915,412],[412,915]]){
 await call('Emulation.setDeviceMetricsOverride',metrics(x,y));await delay(520);
 await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(.88,${(save.u-.5)*8},${focusZ});`);
 const pose=await until(`globalThis.__qaVolumeScene?.view?.zoom===.88 && window.__qaVolumeScene`,300);
 await delay(850);
 const out=await ev(`(()=>{
  const q=__g04ContactProbe,s=q.status(),b=s.canvas;
  const points=[];for(let j=1;j<5;j++)for(let i=1;i<5;i++)points.push(q.read(b.left+b.width*i/5,b.top+b.height*j/5));
  return {minute:s.world.minute,dryEdges:window.__qaDryEdgeReceipts??{},projection:window.__qaProjection,wet:q.wetPaintProof(),scene:window.__qaVolumeScene,core:q.sampleCore(),points,image:q.canvasImage()};
 })()`);
 assert.equal(out.minute,save.minute);
 assert.equal(out.scene.seed,save.worldSeed);
 assert.equal(out.scene.ground.length,121);
 assert(out.scene.ground.every(c=>c.heights?.length===289),'missing actual height lattice');
 assert(out.scene.plants.length>0&&new Set(out.scene.plants.map(x=>x.species)).size>=2);
 for(const v of out.scene.plants)assert(Number.isFinite(v.gx+v.gy+v.h+v.pinX+v.pinY+v.width+v.height));
 out.core=createHash('sha256').update(out.core).digest('hex');
 await fs.writeFile('results/profile-'+x+'-stock.png',Buffer.from(out.image.split(',')[1],'base64')); delete out.image;
 const expected=process.env.QA_DRY_EDGE==='1';
 assert(out.projection.pins.length>=4,'too few actual projected anchors');
 for(const p of out.projection.pins){assert(p.pick,'visible pin missing mesh');assert(Math.hypot(p.x-p.pick.x,p.y-p.pick.y)<.025,'visual pin selected different source terrain');}
 assert(out.projection.pins.some(p=>expected?Math.abs(p.scale-1)>.06:p.scale===1));
 app.push({viewport:[x,y],...out});
 console.log('G02_ACTUAL_SCENE_VOLUME_LAYOUT '+JSON.stringify({scene:save.label,viewport:[x,y],plants:out.scene.plants.length,ground:out.scene.ground.length,picks:out.points.length,core:out.core}));
}
await fs.writeFile('results/volume-layout.json',JSON.stringify({source:save.label,viewports:app},null,2));
// A genuine browser input crosses the top/bottom ground clipping line.
const W=412,H=915;
await call('Emulation.setDeviceMetricsOverride',metrics(W,H));await delay(450);
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(.88,${(save.u-.5)*8},${focusZ});`);
await delay(700);
await ev(`window.__rootPointer=[]; document.addEventListener('pointermove',e=>window.__rootPointer.push([e.isTrusted,e.pointerType,e.clientY]),{capture:true,passive:true});true`);
const capture=(withWet=false)=>ev(`(()=>{
 const s=__g04ContactProbe.status(),v=window.__qaVolumeScene;
 if(!v?.plants)throw Error('root metadata absent');
 const b=s.canvas, q=__g04ContactProbe;
 const pick=${withWet}?[[.3,.25],[.5,.5],[.7,.75]].map(([x,y])=>q.read(b.left+x*b.width,b.top+y*b.height)):null;
 return {pan:[s.centerX,s.centerY,s.panX,s.panZ],minute:s.world.minute, view:v.view,plants:v.plants,wet:${withWet}?q.wetPaintProof():null,pick};
 })()`);
const route=[];
for(const [leg,dir] of [1,-1,1,-1].entries()){
 const p=await ev(`(()=>{
  const r=__g04ContactProbe.status().canvas;
  for(const x of [.5,.44,.60,.38])for(const y of [.47,.53,.60,.41,.65]){
   const px=Math.round(r.left+x*r.width),py=Math.round(r.top+y*r.height);
   if([0,24,48,72,96,120].every(d=>document.elementFromPoint(px,py+d*${dir})?.id==='worldCanvas'))return [px,py];
  }
  return null;
 })()`);
 assert(p,'cannot reach uninterrupted real canvas');
 const [x,y]=p;
 const send=(type,n)=>call('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y:y+n*dir,id:1}]});
 const frames=[await capture(true)];
 await send('touchStart',0);await delay(65);
 for(const n of [24,48,72,96,120]){
   await send('touchMove',n);await delay(112);
   frames.push(await capture(false));
 }
 await send('touchEnd',0);await delay(430);
 frames.push(await capture(true));
 assert(frames.every(o=>o.minute===save.minute),'world advanced during isolated touch test');
 assert(new Set(frames.map(o=>JSON.stringify(o.pan))).size>=4,'actual view did not move for several frames');
 route.push({leg,dir,frames});
}
const touches=await ev('window.__rootPointer');
assert(touches.length>=12&&touches.every(o=>o[0]&&o[1]==='touch'),'actual trusted touch events missing');
await fs.writeFile('results/root-motion.json',JSON.stringify({source:save.label,option:process.env.QA_ROOT,touches,route},null,2));
console.log('G02_TRUSTED_ROOTS '+JSON.stringify({scene:save.label,option:process.env.QA_ROOT,legs:route.length,touches:touches.length}));
assert.deepEqual(errors,[]);assert.deepEqual(failedResponses.filter(o=>!o.url.endsWith('/favicon.ico')),[]);
}finally{clearTimeout(fail);ws?.close();chrome.kill();await chromeLog.close().catch(()=>{});await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
