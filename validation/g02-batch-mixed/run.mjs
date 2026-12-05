import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g01-gesture-');
const base=process.env.SOAK_BASE||'http://127.0.0.1:8924';
const chrome=spawn(process.env.CHROME_BIN||'/tmp/chromium',['--headless=new','--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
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
await call('Emulation.setDeviceMetricsOverride',process.env.QA_VIEWPORT==='landscape'?metrics(915,412):metrics(412,915));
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
await call('Page.navigate',{url:base+(prefix+'&g02pigment=radial&g02shiftraster='+fractional+'&g02stable='+stable+(variant==='strips'?'&g02strips=1':''))+'&qapendingbatch='+process.env.QA_MASK+'&g02motion=fast&g02decor=cache&g02seam=underlay'+({baseline:'',contact:'&g04contact=soft',walk:'&g04walk=bridge',integrated:'&g04contact=soft&g04walk=bridge'}[mode]??assert.fail('unknown condition'))});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(2.05,${(save.u-.5)*8},${(save.v-.5)*8})`);
await until('__g04ContactProbe.allAtlasReady()');
await delay(400);
const state0=await ev('__g04ContactProbe.status()');
assert.equal(state0.world.minute,save.minute);
const rows=[];
await ev(`document.getElementById('worldCanvas').addEventListener('pointermove',e=>{
 (window.__llRealBoundaryPointer??=[]).push([e.isTrusted,e.pointerType]);
},true);`);
const q=(arr,p=.95)=>{arr=arr.slice().sort((a,b)=>a-b);return arr.length?+arr[Math.ceil(arr.length*p)-1].toFixed(3):null};
const status=()=>ev(`(()=>{const s=__g04ContactProbe.status();return {center:[s.centerX,s.centerY],pan:[s.panX,s.panZ],minute:s.world.minute,zoom:s.zoom};})()`);
for(const phase of (save.label==='coast'?['speed','wet']:['speed']))
for(const zoom of (save.label==='coast'?[1.15,1.55]:[1.42,2.05]))for(const axis of ['x','y'])for(const dir of [-1,1]){
 const name=[phase,zoom,axis,dir].join('/');
 const [x,y]=axis==='x'?[dir*7.68,0]:[0,dir*7.68];
 await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(${zoom},${x},${y})`);
 await delay(650);await until('(__g04ContactProbe.workerInfo?.()?.pending??0)===0',120);
 const pt=await ev(`(()=>{
 const rect=__g04ContactProbe.status().canvas;
 for(const y of [.48,.55,.41,.61,.34,.65,.30])for(const x of [.5,.45,.58,.37,.65,.30,.70]){
 const px=Math.round(rect.left+x*rect.width),py=Math.round(rect.top+y*rect.height);
 if([-57,-29,0,29,57].every(d=>document.elementFromPoint(px+d*(${axis==='x'?1:0}),py+d*(${axis==='y'?1:0}))?.id==='worldCanvas'))return [px,py];}
 return null;
 })()`);
 assert(pt,'no trusted touch area');
 const start=await status();
 await ev('window.__llRealBoundaryPointer=[];window.__qaChunkCost=[];window.__llCameraStages=[];window.__qaPendingMaskRuns=0;window.__qaBatchCost={calls:0,ms:0,faces:0};window.__qaStableFaceFallback={calls:0,faces:0,ms:0};');
 const touch=(type,k)=>call('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:pt[0]+(axis==='x'?k:0),y:pt[1]+(axis==='y'?k:0),id:1}]});
 await touch('touchStart',0);
 const moves=[];
 for(const d of [9,17,29,43,53]){
  await touch('touchMove',-d*dir);await delay(55);
  if(phase==='wet'){
   const t=await ev(`(()=>{const p=__g04ContactProbe,s=p.status();return {center:[s.centerX,s.centerY],pan:[s.panX,s.panZ],minute:s.world.minute,zoom:s.zoom,mask:window.__qaPendingMaskRuns,batchFrame:window.__qaBatchFrame,rows:p.bankPixels(14,7)?.filter(x=>['wet-core','wet-inbound','wet-rim','untouched-tile'].includes(x[4]))};})()`);
   assert(Array.isArray(t.rows));moves.push(t);
  }
 }
 await touch('touchEnd',0);
 const end=await status();
 const trace=await ev('({stages:window.__llCameraStages,pointers:window.__llRealBoundaryPointer,mask:window.__qaPendingMaskRuns,batch:window.__qaBatchCost,stats:window.__qaStableFaceFallback,worker:__g04ContactProbe.workerInfo?.()})');
 assert(trace.pointers.length>=2&&trace.pointers.every(([ok,type])=>ok&&type==='touch'),'not trusted touch');
 const crossing=end.center[axis==='x'?0:1]-start.center[axis==='x'?0:1];
 rows.push({name,phase,zoom,axis,dir,start,end,crossing,trace,moves});
 console.log('G02_PENDING_COST '+JSON.stringify({name,crossing,mask:trace.mask,stats:trace.stats,pan:trace.stages.filter(x=>x[0]==='panMove').map(x=>x[2])}));
}
const speed=rows.filter(r=>r.phase==='speed');
assert(speed.some(r=>r.axis==='x'&&r.crossing!==0)&&speed.some(r=>r.axis==='y'&&r.crossing!==0));
assert(speed.some(r=>r.trace.stats.calls+r.trace.batch.calls>0)||save.label==='coast','never hit pending path');
if(process.env.QA_MASK==='1'&&save.label==='valley')assert(speed.some(r=>r.trace.batch.calls>0),'batch never used');
const pan=speed.flatMap(x=>x.trace.stages.filter(t=>t[0]==='panMove').map(t=>t[2]));
let fallback=null;
if(process.env.QA_MASK==='1'&&save.label==='valley'){
 const before=await status();
 await ev('window.__qaKillBatch?.();true');await delay(120);
 await ev('__g04ContactProbe.pose(1.42,0,7.68);window.__qaStableFaceFallback={calls:0,faces:0,ms:0};window.__qaPendingMaskRuns=0;__g04ContactProbe.qaBoundaryPanBy(0,.80);true');
 fallback=await ev('({counts:window.__qaStableFaceFallback,batch:window.__qaPendingBatch,draw:window.__qaPendingMaskRuns,contextLost:window.__qaLostBatch?.()??false,core:__g04ContactProbe.sampleCore()})');
 fallback={...fallback,before,after:await status()};
}
const receipt={fallback,seed:save.worldSeed,label:save.label,viewport:process.env.QA_VIEWPORT,mask:process.env.QA_MASK,pan95:q(pan),pan50:q(pan,.5),rows};
await fs.writeFile(result,JSON.stringify(receipt,null,2));
if(process.env.QA_MASK==='1'&&save.label==='coast')assert(rows.some(r=>r.moves.some(m=>m.batchFrame>0&&m.rows.length>0)),'no simultaneous dry batch and wet samples');
console.log('G02_COST_RECEIPT '+JSON.stringify({mask:receipt.mask,pan95:receipt.pan95,pan50:receipt.pan50,pending:speed.reduce((x,r)=>x+r.trace.stats.calls,0)}));
assert.equal(errors.length,0,JSON.stringify(errors));
assert.equal(failedResponses.length,0,JSON.stringify(failedResponses));
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
