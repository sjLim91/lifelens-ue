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
assert(save&&Number.isFinite(save.exactHeight)&&['dry-back-slope','wooded-valley'].includes(save.label));
if(save.label==='dry-back-slope')assert(save.dryNeighbors===9&&save.rock>=.28&&save.relief>=.12);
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
await call('Page.navigate',{url:base+(mode==='sync'?prefix.replace('&g02raster=worker&g02debounce=1&g02bitmap=1',''):prefix)+'&g02decor=cache'+'&g02seam=underlay'+'&g04contact=soft'+'&g02pigment=radial&qaprojective='+process.env.QA_DRY_EDGE+'&g02roots='+process.env.QA_ROOT+'&g02substrate=0&qaLandform=0'+(process.env.QA_MATERIAL==='1'?'&g02canopy=fit':'')+(mode==='overlay'?'&g02ground=detail':mode==='fallback'?'&g02ground=detail&qafaildetail=1':'')});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(2.05,${(save.u-.5)*8},${focusZ})`);
await until('__g04ContactProbe.allAtlasReady()');
await delay(400);
const state0=await ev('__g04ContactProbe.status()');
assert(state0.world.minute>=save.minute&&state0.world.minute-save.minute<=24);
const app=[];
for(const [x,y,z] of [[915,412,.88],[412,915,.88],[915,412,1.14],[412,915,1.14],[915,412,1.62],[412,915,1.62]]){
 await ev('globalThis.__qaLandformRows={};true');
 await call('Emulation.setDeviceMetricsOverride',metrics(x,y));await delay(520);
 await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(${z},${(save.u-.5)*8},${focusZ});`);
 const pose=await until(`globalThis.__qaVolumeScene?.view?.zoom===${z} && window.__qaVolumeScene`,300);
 await delay(850);
 const out=await ev(`(()=>{
  const q=__g04ContactProbe,s=q.status(),b=s.canvas;
  const points=[];for(let j=1;j<5;j++)for(let i=1;i<5;i++)points.push(q.read(b.left+b.width*i/5,b.top+b.height*j/5));
  return {minute:s.world.minute,canopyRatio:window.__qaCanopyFrameRatio,dryEdges:window.__qaDryEdgeReceipts??{},projection:window.__qaProjection,material:window.__qaSubstrate??[],landform:window.__qaLandformRows??{},wet:q.wetPaintProof(),scene:window.__qaVolumeScene,core:q.sampleCore(),points,image:q.canvasImage()};
 })()`);
 assert.equal(out.minute,save.minute);
 assert.equal(out.scene.seed,save.worldSeed);
 assert.equal(out.scene.ground.length,121);
 assert(out.scene.ground.every(c=>c.heights?.length===289),'missing actual height lattice');
 assert(out.scene.plants.length>0&&new Set(out.scene.plants.map(x=>x.species)).size>=2);
 for(const v of out.scene.plants)assert(Number.isFinite(v.gx+v.gy+v.h+v.pinX+v.pinY+v.width+v.height));
 out.core=createHash('sha256').update(out.core).digest('hex');
 await fs.writeFile('results/profile-'+x+'-'+z+'-stock.png',Buffer.from(out.image.split(',')[1],'base64')); delete out.image;
 const expected=process.env.QA_DRY_EDGE==='1';
 assert(out.projection.pins.length>=1,'too few actual projected anchors');
 for(const p of out.projection.pins){assert(p.pick,'visible pin missing mesh');assert(Math.hypot(p.x-p.pick.x,p.y-p.pick.y)<.025,'visual pin selected different source terrain');}
 assert(out.projection.pins.some(p=>expected?Math.abs(p.scale-1)>.06:p.scale===1));
 app.push({viewport:[x,y],testZoom:z,...out});
 console.log('G02_ACTUAL_SCENE_VOLUME_LAYOUT '+JSON.stringify({scene:save.label,viewport:[x,y],plants:out.scene.plants.length,ground:out.scene.ground.length,picks:out.points.length,core:out.core}));
}
await fs.writeFile('results/volume-layout.json',JSON.stringify({source:save.label,viewports:app},null,2));

const tracks=[];
const measure=()=>ev(`(()=>{
  const q=__g04ContactProbe,s=q.status(),v=__qaVolumeScene;
  const row=v.plants.find(r=>r.species==='pine'&&r.pinX>=0&&r.pinX<v.view.width&&r.pinY>=0&&r.pinY<v.view.height);
  return {zoom:v.view.zoom,inputZoom:q.qaInputZoom(),ratio:__qaCanopyFrameRatio,minute:s.world.minute,
    view:[v.view.width,v.view.height,v.view.panX,v.view.panZ],pin:row?[row.gx,row.gy,row.h,row.pinX,row.pinY]:null};
})()`);
for(const [w,h] of [[915,412],[412,915]]){
  await call('Emulation.setDeviceMetricsOverride',metrics(w,h));await delay(400);
  await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(.88,${(save.u-.5)*8},${focusZ});`);
  await until('Math.abs(__qaVolumeScene?.view?.zoom-.88)<1e-8',350);
  const box=await ev('__g04ContactProbe.status().canvas');
  const x=box.left+box.width*.52,y=box.top+box.height*.47;
  const touch=(type,r)=>call('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[
    {x:x-r,y,id:1},{x:x+r,y,id:2}]});
  const before=await measure(),rows=[before];
  assert.equal(await ev('__g04ContactProbe.qaInputZoom()'),before.zoom,'pinch internal start must match view');
  const image=await ev('__g04ContactProbe.canvasImage()');
  await fs.writeFile('results/profile-touch-'+w+'-before.png',Buffer.from(image.split(',')[1],'base64'));
  await touch('touchStart',64);
  try{
    for(const radius of [...Array.from({length:20},(_,i)=>64+(i+1)*3),...Array.from({length:20},(_,i)=>124-(i+1)*3)]){
      await touch('touchMove',radius);await delay(95);
      const f=await measure();rows.push(f);
      if(rows.length===21){
        const image=await ev('__g04ContactProbe.canvasImage()');
        await fs.writeFile('results/profile-touch-'+w+'-maximum.png',Buffer.from(image.split(',')[1],'base64'));
      }
    }
  }finally{await touch('touchEnd',0);}
  await delay(850);const after=await measure();
  const imageAfter=await ev('__g04ContactProbe.canvasImage()');
  await fs.writeFile('results/profile-touch-'+w+'-after.png',Buffer.from(imageAfter.split(',')[1],'base64'));
  tracks.push({viewport:[w,h],rows,after});
}
await fs.writeFile('results/soak-canopy-touch.json',JSON.stringify({scene:save.label,tracks},null,2));
for(const t of tracks){
  const peak=Math.max(...t.rows.map(r=>r.zoom));
  assert(peak>1.30,'trusted pinch did not reach original canopy size');
  assert(Math.abs(t.after.zoom-.88)<.075,'trusted pinch did not return to original zoom');
  assert(t.rows.every(r=>r.minute===save.minute)&&t.after.minute===save.minute);
  for(const r of [...t.rows,t.after]){
    const expected=process.env.QA_MATERIAL==='1'?Math.max(.64,Math.min(1,.64+.36*(r.zoom-.88)/.40)):1;
    assert(Math.abs(r.ratio-expected)<1e-8,'canopy curve moment differs from actual viewport zoom');
    assert(Math.abs(r.inputZoom-r.zoom)<1e-8,'input model and actual viewport diverged');
  }
  assert(new Set(t.rows.map(r=>r.zoom.toFixed(3))).size>=10,'too few distinct real viewport poses');
  console.log('G02_TOUCH_CANOPY '+JSON.stringify({viewport:t.viewport,peak,after:t.after,poses:t.rows.length}));
}

assert(app.every(v=>v.canopyRatio>0&&v.canopyRatio<=1));
const ratios=app.map(x=>x.canopyRatio);
assert(ratios[4]===1&&ratios[5]===1);
if(process.env.QA_MATERIAL==='1')assert(ratios[0]===.64&&ratios[1]===.64&&ratios[2]>.64&&ratios[2]<1,'distant size option was not exercised');
else assert(ratios.every(r=>r===1),'baseline received distance scale');
console.log('G02_CANOPY_RATIO '+JSON.stringify({ratios,poses:app.length}));
assert.deepEqual(errors,[]);assert.deepEqual(failedResponses.filter(o=>!o.url.endsWith('/favicon.ico')),[]);
}finally{clearTimeout(fail);ws?.close();chrome.kill();await chromeLog.close().catch(()=>{});await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
