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
const dry=JSON.parse(await fs.readFile('results/core-landscape-saves.json','utf8'));
const records=dry;

const mode=process.env.SOAK_MODE||'baseline';
const seconds=Number(process.env.SOAK_SECONDS||605);
const stable=process.env.STABLE_FACES;
const fractional=process.env.QA_FRACTIONAL;
const heat=process.env.ROUTE_HEAT;
assert(['warm','cold'].includes(heat));
assert(['0','1'].includes(fractional));
assert(['0','1'].includes(stable));
const variant=process.env.BOUNDARY_VARIANT;
assert(['stock','strips'].includes(variant));
const result=process.env.SOAK_RESULT||`results/soak-${mode}.json`;
const save=records.find(x=>x.label===process.env.ROUTE_SCENE);
assert(save&&seconds>=15);
const metrics=(width,height)=>({width,height,deviceScaleFactor:2,mobile:true});
await call('Emulation.setDeviceMetricsOverride',save.label==='coast'?metrics(915,412):metrics(412,915));
await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
await call('Page.addScriptToEvaluateOnNewDocument',{source:'window.__g02RockSlices=[];window.__qaRasterCapacity={peak:0,commits:0,last:0};window.__qaFractionalTerrain={enabled:'+(fractional==='1')+',calls:0,faces:0,ms:0,reasons:{}};'});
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
await call('Page.navigate',{url:base+(prefix+'&g02pigment=radial&g02shiftraster='+fractional+'&g02stable='+stable+(variant==='strips'?'&g02strips=1':''))+'&g02motion=fast&g02decor=cache&g02seam=underlay'+({baseline:'',contact:'&g04contact=soft',walk:'&g04walk=bridge',integrated:'&g04contact=soft&g04walk=bridge'}[mode]??assert.fail('unknown condition'))});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(2.05,${(save.u-.5)*8},${(save.v-.5)*8})`);
await until('__g04ContactProbe.allAtlasReady()');
await delay(400);
const state0=await ev('__g04ContactProbe.status()');
assert.equal(state0.world.minute,save.minute);
const rows=[],pointChecks=[];
const q=(x,p=.95)=>{const y=x.slice().sort((a,b)=>a-b);return y.length?+y[Math.ceil(y.length*p)-1].toFixed(3):null};
const hash=data=>createHash('sha256').update(Buffer.from(data.split(',')[1],'base64')).digest('hex');
let lastProofPNG;
const retained=[];
async function groundProof(){
 await until('window.__g04ContactProbe?.mappedGround()');
 const frame=await ev(`(()=>{
  const p=__g04ContactProbe,s=p.status(),a=[];
  for(let y=1;y<=9;y++)for(let x=1;x<=7;x++)a.push(p.read(s.canvas.left+s.canvas.width*x/8,s.canvas.top+s.canvas.height*y/10));
  return {points:a,core:p.sampleCore(),zoom:s.zoom,pan:[s.panX,s.panZ],center:[s.centerX,s.centerY],minute:s.world.minute,image:p.mappedGround()};
 })()`);
 const png=frame.image;lastProofPNG=png;delete frame.image;frame.core=createHash('sha256').update(frame.core).digest('hex');frame.ground=hash(png);
 return frame;
}

await ev(`(function(){
 window.__llRealBoundaryPointer=[];window.__qaStableFaceFallback={calls:0,faces:0,ms:0};
 document.getElementById('worldCanvas').addEventListener('pointermove',e=>{
  window.__llRealBoundaryPointer.push([e.isTrusted,e.pointerType]);
 },true);
})()`);
const results=[];
const route=Array.from({length:80},(_,n)=>n%2===0?1:-1);
const soakStarted=performance.now();
const epochs=[];
for(const [round,dx] of route.entries()){
 if(round%8===0){
   const epoch=round/8;
   const deadline=soakStarted+epoch*60000;
   if(deadline>performance.now())await delay(deadline-performance.now());
   const track=await ev('window.__qaRasterCapacity');
   assert(track&&track.peak<=32*1024*1024,'product cache exceeds 32 MiB');
   epochs.push({epoch,elapsed:performance.now()-soakStarted,track});
   console.log('G02_SHIFT_LONG_EPOCH '+JSON.stringify(epochs.at(-1)));
 }
 await ev(`__g04ContactProbe.pose(2.05,${dx*7.68},0);window.__qaChunkCost=[];window.__llCameraStages=[];window.__llRealBoundaryPointer.length=0;window.__llCameraStages=[];`);
 // Separate from the older rapid cold route. Wait equally in each condition before the gesture.
 if(heat==='warm'){
   await delay(720);
   await until('(__g04ContactProbe.workerInfo?.()?.pending??0)===0',80);
 }
 await ev('window.__qaChunkCost=[];window.__llCameraStages=[];window.__llRealBoundaryPointer.length=0;');
 const before=await ev('__g04ContactProbe.status()');
 const point=await ev(`(()=>{
  const rect=__g04ContactProbe.status().canvas;
  for(const y of [.45,.54,.61,.36])for(const x of [.51,.42,.61,.28]){
   const px=Math.round(rect.left+x*rect.width),py=Math.round(rect.top+y*rect.height);
   if([-55,-30,0,30,55].every(d=>document.elementFromPoint(px+d,py)?.id==='worldCanvas'))return [px,py];
  }
  return null;
 })()`);
 assert(point,'no unobstructed real touch region');
 const [px,py]=point;
 const touch=(type,dxp)=>call('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:px+dxp,y:py,id:1}]});
 await touch('touchStart',0);await delay(75);
 for(const d of [10,22,34,47]){await touch('touchMove',d*-dx);await delay(95);}
 await touch('touchEnd',0);
 const actual=await ev(`(()=>({state:__g04ContactProbe.status(),trace:window.__qaChunkCost,pointers:window.__llRealBoundaryPointer,stages:window.__llCameraStages}))()`);
 assert(actual.pointers.length>=2&&actual.pointers.every(([trusted,type])=>trusted&&type==='touch'),'not a trusted browser touch route');
 assert.deepEqual([actual.state.centerX,actual.state.centerY],[before.centerX+dx,before.centerY],'actual touch did not cross intended adjacent chunk: '+JSON.stringify({before:[before.centerX,before.centerY,before.panX],after:[actual.state.centerX,actual.state.centerY,actual.state.panX],dx}));
 const immediate=await groundProof();
 const img=lastProofPNG;
 const wetNow=async()=>{
  if(save.label!=='coast')return null;
  const rows=await ev(`__g04ContactProbe.bankPixels(14,7)?.filter(x=>['wet-core','wet-inbound','wet-rim','untouched-tile'].includes(x[4]))`);
  assert(Array.isArray(rows));
  return {rows, sizes:rows.reduce((o,x)=>(o[x[4]]=(o[x[4]]??0)+1,o),{})};
 };
 const wetImmediate=await wetNow();
 const t0=performance.now(),after=[];
 let scene,previous=null;
 for(let i=0;i<12;i++){
   await delay(i===0?220:135);
   scene=await groundProof();
   const waiting=await ev('__g04ContactProbe.workerInfo?.()?.pending??0');
   const sig=JSON.stringify(scene);
   after.push({ms:performance.now()-t0,ground:scene.ground,waiting,unchanged:sig===previous});
   if(sig===previous&&!waiting&&performance.now()-t0>=475)break;
   previous=sig;
 }
 assert(after.at(-1).unchanged&&!after.at(-1).waiting,'renderer did not settle after real touch');
 assert.deepEqual(scene.pan,immediate.pan,'camera unexpectedly moved while paused after touch');
 const routes=actual.trace.filter(x=>x.name==='qaStripPolicy');
 assert(routes.length>0);
 console.log('G02_TOUCH_SEAM '+JSON.stringify({round,dx,center:scene.center,minute:scene.minute,pointers:actual.pointers.length,routes}));
 const wetSettled=await wetNow();
 if(wetSettled)assert.deepEqual(wetImmediate.rows,wetSettled.rows,'actual wet terrain changed while settling');
 assert.deepEqual(immediate.points,scene.points,'immediate picking changed on settle');
 const cache=await ev('__g04ContactProbe.previewTiming()?.cachedBytes??0');
 assert(cache<=32*1024*1024&&cache>=0,'invalid post-settle cached raster bytes');
 if(round===2)retained.push(img,lastProofPNG);
 results.push({round,dx,scene,immediate,after,pointers:actual.pointers,stages:actual.stages,routes,wetImmediate,wetSettled,cache});
}
const remainder=soakStarted+605000-performance.now();
if(remainder>0)await delay(remainder);
const elapsed=performance.now()-soakStarted;
const track=await ev('window.__qaRasterCapacity');
assert(elapsed>=605000&&results.length===80&&epochs.length===10&&track?.commits>0&&track.peak<=32*1024*1024);
const used=results.flatMap(x=>x.routes).filter(x=>x.used);
assert.equal(used.length,80);
assert.equal(variant==='stock',used.length===0,'expected at least one real touch reuse only on candidate');
assert(used.every(x=>x.priorRadius===x.radius&&Number(x.snapshotMinute)===x.priorMinute&&x.dynamicQueries===1&&x.tileQueries>0));
const fallback=await ev('window.__qaStableFaceFallback');
assert(fallback&&fallback.calls>0,'same-geometry fallback never executed');
const shifted=await ev('window.__qaFractionalTerrain');
assert(shifted&&shifted.enabled===(fractional==='1'));
console.log('G02_SHIFT_ELIGIBILITY '+JSON.stringify(shifted));
if(fractional==='1'&&heat==='warm'&&save.label==='valley')assert(shifted.calls>0,'subpixel-cache did not actually run '+JSON.stringify(shifted));
await fs.mkdir('results/ground',{recursive:true});
for(const [i,png] of retained.entries())await fs.writeFile('results/ground/'+result.split('/').at(-1)+'-'+i+'.png',Buffer.from(png.split(',')[1],'base64'));
console.log('G02_SHIFT_LONG_RESULT '+JSON.stringify({elapsed,epochs:epochs.length,peak:track.peak,commits:track.commits,reuse:used.length,shifted:shifted.calls,picks:results.reduce((s,r)=>s+r.scene.points.length,0),wet:results.reduce((s,r)=>s+(r.wetSettled?.rows.length??0),0)}));
await fs.writeFile(result,JSON.stringify({elapsed,epochs,track,variant,stable,fractional,shifted,heat,label:save.label,coreWetChunks:save.wet,seed:save.worldSeed,used:used.length,fallback,results},null,2));

assert.equal(errors.length,0,JSON.stringify(errors));
assert.equal(failedResponses.length,0,JSON.stringify(failedResponses));
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
