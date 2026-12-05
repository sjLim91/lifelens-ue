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
await call('Page.navigate',{url:base+(prefix+'&g02pigment=radial&g02shiftraster='+fractional+'&g02stable='+stable+(variant==='strips'?'&g02strips=1':''))+'&qaCoverageSumOn='+process.env.QA_MASK+(process.env.QA_BITMAP_SURFACE==='1'?'&qaBitmapSurface=1':'')+'&qaRetireOtherMaterial=1'+(process.env.QA_PROJECT_MEMO==='1'?'&qaProjectMemo=1':'')+'&g02motion=fast&g02decor=cache&g02seam=underlay'+({baseline:'',contact:'&g04contact=soft',walk:'&g04walk=bridge',integrated:'&g04contact=soft&g04walk=bridge'}[mode]??assert.fail('unknown condition'))});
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
await fs.mkdir('results/ground',{recursive:true});
const file=async(name,png)=>fs.writeFile('results/ground/'+name+'.png',Buffer.from(png.split(',')[1],'base64'));
const coastPortrait=save.label==='coast'&&process.env.QA_VIEWPORT==='portrait';
for(const zoom of (save.label==='coast'?(coastPortrait?[1.15,1.55,1.9,2.05]:[1.15,1.55]):[.88,1.42]))for(const axis of ['x','y'])for(const dir of [-1,1]){
  const name=[String(zoom).replace('.','p'),axis,dir===1?'plus':'minus'].join('-');
  if(process.env.QA_PAIRED==='1'&&!(save.label==='coast'
    ? (zoom===1.15&&axis==='y')||(zoom===1.55&&axis==='x'&&dir===-1)||(coastPortrait&&((zoom===1.9&&axis==='y'&&dir===1)||(zoom===2.05&&axis==='x'&&dir===-1)))
    : (zoom===1.42&&((axis==='y'&&dir===1)||(axis==='x'&&dir===-1)))||(zoom===.88&&axis==='y'&&dir===1)))continue;
  const [x,y]=axis==='x'?[dir*7.68,0]:[0,dir*7.68];
  await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(${zoom},${x},${y})`);
  await delay(650);
  await until('(()=>{const w=__g04ContactProbe.workerInfo?.();return w&&!w.busy&&!w.pending&&!w.ready})()',120);
  const start=await groundProof();start.fringe=await ev('window.__qaCoverageSumOn??null');await file(name+'-before',lastProofPNG);
  const pt=await ev(`(()=>{
    const rect=__g04ContactProbe.status().canvas;
    for(const y of [.48,.55,.41,.61,.34,.65,.30])for(const x of [.5,.45,.58,.37,.65,.30,.70]){
      const px=Math.round(rect.left+x*rect.width),py=Math.round(rect.top+y*rect.height);
      if([-57,-29,0,29,57].every(d=>document.elementFromPoint(px+(${JSON.stringify(axis)}==='x'?d:0),py+(${JSON.stringify(axis)}==='y'?d:0))?.id==='worldCanvas'))return [px,py];
    }return null;
  })()`);
  assert(pt,'no unobstructed real touch region '+name);
  await ev('window.__llRealBoundaryPointer.length=0;window.__qaChunkCost=[];window.__llCameraStages=[];window.__qaPendingMaskRuns=0;window.__qaProjectCalls=0;window.__qaProjectHits=0');
  const touch=(type,k)=>call('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:pt[0]+(axis==='x'?k:0),y:pt[1]+(axis==='y'?k:0),id:1}]});
  await touch('touchStart',0);
  await ev('window.__qaBitmapProof=[];window.__qaBitmapSurface=[];window.__qaBitmapProofLimit=8');
  const moves=[];
  for(const [i,d] of [9,17,29,43,53].entries()){
     await touch('touchMove',-d*dir);await delay(55);
     const live=await groundProof();const shot=lastProofPNG;
     if(i===0||i===3)await file(name+'-move-'+i,shot);
     if(save.label==='coast'){
       live.wet=await ev(`__g04ContactProbe.bankPixels(14,7)?.filter(x=>['wet-core','wet-inbound','wet-rim','untouched-tile'].includes(x[4]))`);
       assert(Array.isArray(live.wet),'missing in-motion water samples');
     }
     live.coverageSum=await ev('window.__qaCoverageSum??null');moves.push(live);
  }
  const drySameFrame=await ev('window.__qaBitmapProof');
  const handoff=await ev('window.__qaBitmapSurface');
  assert(handoff.every(x=>!x[5]&&x[4]===(process.env.QA_BITMAP_SURFACE==='1')),'unexpected WebGL handoff fallback');
  await ev('window.__qaBitmapProofLimit=0');
  await touch('touchEnd',0);
  const immediate=await groundProof();immediate.coverageSum=await ev('window.__qaCoverageSum??null');await file(name+'-released',lastProofPNG);
  const trace=await ev('({routes:__qaChunkCost,pointers:__llRealBoundaryPointer,stages:__llCameraStages,mask:window.__qaPendingMaskRuns??0,computed:window.__qaProjectCalls??0,reused:window.__qaProjectHits??0})');
  assert(trace.pointers.length>=2&&trace.pointers.every(([ok,type])=>ok&&type==='touch'),'not trusted touch');
  const wet=async()=>save.label==='coast'?await ev(`__g04ContactProbe.bankPixels(14,7)?.filter(x=>['wet-core','wet-inbound','wet-rim','untouched-tile'].includes(x[4]))`):null;
  const wetEnd=await wet();
  let settled=null,prev=null;
  for(let i=0;i<20;i++){
    await delay(130);settled=await groundProof();
    const pending=await ev('(()=>{const w=__g04ContactProbe.workerInfo?.();return !!(w?.busy||w?.pending||w?.ready)})()');
    if(i>=4&&!pending&&JSON.stringify(settled)===JSON.stringify(prev))break;
    prev=settled;
  }
  await until('(()=>{const w=__g04ContactProbe.workerInfo?.();return w&&!w.busy&&!w.pending&&!w.ready})()',100);
  settled=await groundProof();
  await file(name+'-settled',lastProofPNG);
  settled.fullCanvas=hash(await ev('__g04ContactProbe.canvasImage()'));
  const wetSettled=await wet();
  const sameLocation=JSON.stringify([immediate.center,immediate.pan])===JSON.stringify([settled.center,settled.pan]);
  const pickSame=JSON.stringify(immediate.points)===JSON.stringify(settled.points);
  const wetSame=JSON.stringify(wetEnd)===JSON.stringify(wetSettled);
  const crossing=immediate.center[axis==='x'?0:1]-start.center[axis==='x'?0:1];
  results.push({name,zoom,axis,dir,start,moves,immediate,settled,drySameFrame,handoff,sameLocation,pickSame,wetSame,wetSamples:wetEnd?.length??0,crossing,trace,wetSettled});
  console.log('G02_LIVE_GRID '+JSON.stringify({name,crossing,sameLocation,pickSame,wetSame,wetSamples:wetEnd?.length??0,shadowBatches:drySameFrame.length,handoff:handoff.length,immediateIdentical:immediate.ground===settled.ground,pointers:trace.pointers.length}));
}
await fs.writeFile(result,JSON.stringify({seed:save.worldSeed,label:save.label,viewport:process.env.QA_VIEWPORT,treatment:process.env.QA_PROJECT_MEMO,coverageSum:await ev('window.__qaCoverageSum??null'),policy:'untouched geometry; in-order persistent GPU raster groups of original verified dry geometry; preserve stock paths and moves; matched native snapshots, no device performance claims',results},null,2));
assert(results.some(r=>r.crossing!==0),'no crossing observed');

if(process.env.QA_MASK!=='0')assert(await ev('(window.__qaCoverageSum?.gpuGroups??0)>0'),'no actual GPU dry triangle group rendered');
if(process.env.QA_MASK==='2')assert(await ev('(window.__qaCoverageSum?.guardSegments??0)>0'),'no verified common dry edge guarded');
if(process.env.QA_MASK==='6')assert(await ev('(window.__qaCoverageSum?.singlePresents??0)>0&&(window.__qaCoverageSum?.stockUploads??0)>0'),'no actual one-present mixed ground frame');
assert.equal(errors.length,0,JSON.stringify(errors));
assert.equal(failedResponses.length,0,JSON.stringify(failedResponses));
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
