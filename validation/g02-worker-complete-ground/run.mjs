import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g01-gesture-');
const port=+process.env.CDP_PORT||9403, base=process.env.SOAK_BASE||'http://127.0.0.1:8924';
const chrome=spawn(process.env.CHROME_BIN||'/tmp/chromium',['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
let ws;
const fail=setTimeout(()=>{console.error('time limit');chrome.kill();process.exit(1)},(Number(process.env.SOAK_SECONDS||605)+200)*1000);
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
const dry=JSON.parse(await fs.readFile('results/core-landscape-saves.json','utf8'));
const records=dry;

const mode=process.env.SOAK_MODE||'baseline';
const seconds=Number(process.env.SOAK_SECONDS||605);
const result=process.env.SOAK_RESULT||`results/soak-${mode}.json`;
const save=records.find(x=>x.label===process.env.ROUTE_SCENE);
assert(save&&seconds>=15);
const metrics=(width,height)=>({width,height,deviceScaleFactor:2,mobile:true});
const startLandscape=process.env.QA_VIEWPORT==='landscape';
const [vw,vh]=String(process.env.QA_AUDIT_VIEW||'').split('x').map(Number);
assert(['360x800','412x915','915x412','1440x900'].includes(process.env.QA_AUDIT_VIEW));
const device=()=>({...metrics(vw,vh),mobile:vw!==1440,deviceScaleFactor:vw===1440?1:2});
await call('Emulation.setDeviceMetricsOverride',device(startLandscape));
await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
await call('Page.addScriptToEvaluateOnNewDocument',{source:'window.__g02RockSlices=[];'});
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
await call('Page.navigate',{url:base+prefix+'&g02stable=1&g02shiftraster=1&g02strips=1&g02pigment=radial&qaCoverageSumOn='+process.env.QA_MASK+(process.env.QA_ZOOM_FAST==='1'?'&qaZoomSingleDraw=1':'')+(process.env.QA_BITMAP_SURFACE==='1'?'&qaBitmapSurface=1':'')+'&g02motion=fast&g02decor=cache&g02seam=underlay'+(mode==='integrated'?'&g04contact=soft&g04walk=bridge':'')+'&qaRetireOtherMaterial=1'+(process.env.QA_DEPTH_STYLE!=='0'?'&qaDryStone='+process.env.QA_DEPTH_STYLE:'')});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(2.30,${(save.u-.5)*8},${(save.v-.5)*8})`);
await until('__g04ContactProbe.allAtlasReady()');
await delay(400);
const state0=await ev('__g04ContactProbe.status()');
assert.equal(state0.world.minute,save.minute);
const rows=[],pointChecks=[];
const q=(x,p=.95)=>{const y=x.slice().sort((a,b)=>a-b);return y.length?+y[Math.ceil(y.length*p)-1].toFixed(3):null};
const hash=data=>createHash('sha256').update(Buffer.from(data.split(',')[1],'base64')).digest('hex');
async function groundProof(){
 await until('window.__g04ContactProbe?.mappedGround()');
 const frame=await ev(`(()=>{
  const p=__g04ContactProbe,s=p.status(),a=[];
  for(let y=1;y<=9;y++)for(let x=1;x<=7;x++)a.push(p.read(s.canvas.left+s.canvas.width*x/8,s.canvas.top+s.canvas.height*y/10));
  return {points:a,core:p.sampleCore(),zoom:s.zoom,pan:[s.panX,s.panZ],center:[s.centerX,s.centerY],minute:s.world.minute,viewportPixels:[Math.round(s.canvas.width*devicePixelRatio),Math.round(s.canvas.height*devicePixelRatio)],image:p.mappedGround()};
 })()`);
 const png=frame.image;await fs.writeFile('results/ground/terrain-'+process.env.QA_DEPTH_STYLE+'-'+frame.zoom+'.png',Buffer.from(png.split(',')[1],'base64'));delete frame.image;frame.core=createHash('sha256').update(frame.core).digest('hex');frame.ground=hash(png);
 return frame;
}
await fs.mkdir('results/ground',{recursive:true});
const readProof=async tag=>{
 const p=await groundProof();
 const evidence=await ev(`(()=>{
   const p=__g04ContactProbe;
   return {png:p.canvasImage(),probe:p.wetPaintProof?.()??null,wet:${save.label!=='valley'}?p.bankPixels(24,11)?.filter(x=>['wet-core','wet-inbound','wet-rim','untouched-tile'].includes(x[4])):null};
 })()`);
 await fs.writeFile('results/ground/'+process.env.QA_BITMAP_SURFACE+'-'+tag+'.png',Buffer.from(evidence.png.split(',')[1],'base64'));
 return {...p,screen:hash(evidence.png),wet:evidence.wet,probe:evidence.probe};
};
const opPan=save.label!=='valley'?4.8:(save.u-.5)*8;
const settle=async ()=>{
 const t=performance.now();
 let n=0, lastApplied=-1,w,history=[];
 for(let i=0;i<48;i++){
  await delay(145);
  w=await ev('__g04ContactProbe.workerInfo()');
  assert(w&&!w.unavailable,'worker evidence missing');
  const idle=!w.busy&&w.pending===0&&w.ready===0;
  n=idle&&w.applied===lastApplied?n+1:0;
  lastApplied=w.applied;
  if(i%3===0)history.push([Math.round(performance.now()-t),w.applied,w.pending,w.ready,w.qaNotifies]);
  if(n>=3&&performance.now()-t>=900)return {...w,settleSampleMs:performance.now()-t,history};
 }
 return {...w,timeout:true,history};
};
const snapshots=[];
const backgroundProof=[];
for (const [tag,zoom,dx=0,panX=opPan] of [['wide',.88],['mid',1.42],['close',2.30],['detail',3.60],['seam-left',.88,0,4.8],['seam-right',.88,1,-3.2]]){
 await ev(`__g04ContactProbe.reset(${save.x+dx},${save.y});__g04ContactProbe.pose(${zoom},${panX},${(save.v-.5)*8})`);
 const worker=await settle();
 const scene=await readProof(tag);
 const tone=await ev('globalThis.__qaDryStoneTexels??0');
 assert.equal(scene.minute,save.minute,'pose changed Core minute');
 assert(Math.abs(scene.zoom-zoom)<1e-6,'pose zoom mismatch');
 const page=await call('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false});
 await fs.writeFile('results/ground/page-'+tag+'.png',Buffer.from(page.data,'base64'));
 snapshots.push({tag,...scene,worker,tone});
 if(['wide','close','seam-right'].includes(tag)){
  await ev(`globalThis.__qaCaptureWorld=true;__g04ContactProbe.pose(${zoom},${panX},${(save.v-.5)*8})`);
  const proof=await ev('globalThis.__qaFieldWorkerReplay?.()??null');
  backgroundProof.push({tag,...proof});
  console.log(JSON.stringify({event:'COMPLETE_GROUND_WORKER',tag,scene:save.label,proof}));
  await ev(`(()=>{globalThis.__qaForcePendingGround=true;globalThis.__qaCaptureWorld=true;globalThis.__qaGroundTime=true;
   try{__g04ContactProbe.pose(${zoom},${panX},${(save.v-.5)*8})}finally{globalThis.__qaForcePendingGround=false}})()`);
  const pending=await ev('globalThis.__qaFieldWorkerReplay?.()??null');
  backgroundProof.push({tag,...pending});
  console.log(JSON.stringify({event:'PENDING_GROUND_WORKER',tag,scene:save.label,proof:pending}));
  const rows=pending?.benchmarkRows??[];
  const summaries=['atlas','direct'].map(method=>{
   const a=rows.filter(x=>x.method===method);
   return {method,n:a.length,medianMs:q(a.map(x=>x.roundtripMs),.5),p95Ms:q(a.map(x=>x.roundtripMs)),snapshotMedianMs:q(a.map(x=>x.snapshotMs),.5),snapshotP95Ms:q(a.map(x=>x.snapshotMs)),tranfers:a[0]?.tranfers,bytes:a[0]?.bytes};
  });
  console.log(JSON.stringify({event:'GROUND_WARM_HANDOFF_TIME',scene:save.label,tag,view:process.env.QA_AUDIT_VIEW,rows:summaries}));

 }
 console.log(JSON.stringify({tag,view:process.env.QA_AUDIT_VIEW,site:save.label,ground:scene.ground,canvas:scene.screen,settled:!worker.timeout,wet:scene.wet?.length??0}));
}
await fs.writeFile(result,JSON.stringify({backgroundProof,scene:save.label,seed:save.worldSeed,viewport:[vw,vh],style:process.env.QA_DEPTH_STYLE,innerRange:save.innerRange,snapshots,errors,failedResponses},null,2));
assert.equal(errors.length,0,JSON.stringify(errors));
assert.equal(failedResponses.length,0,JSON.stringify(failedResponses));
console.log(JSON.stringify({event:'GROUND_ORDERED_HYBRID',scene:save.label,view:process.env.QA_AUDIT_VIEW,rows:backgroundProof.map(x=>({tag:x.tag,lane:x.lane,capturedRecipes:x.capturedRecipes,changed:x.changed,alpha:x.alpha,split:x.split,prefixDraws:x.prefixDraws,segments:x.segments,resultBitmaps:x.resultBitmaps,atlasUsed:x.atlasUsed,atlasBytes:x.atlasBytes,nativeRasterDifferences:x.nativeRasterChecks?.filter(q=>q.changed>0),originalGroups:x.originalGroups,projectedFaces:x.projectedFaces,skippedBitmapBytes:x.skippedBitmapBytes,remainingOps:x.remainingOps,workerTransfers:x.workerTransfers}))}));
assert(backgroundProof.some(x=>x.lane==='pending'&&x.segments>0&&x.originalGroups>0&&x.projectedFaces>0&&x.skippedBitmapBytes>0),'missing original geometry route');
assert(backgroundProof.some(x=>x.lane==='pending'&&x.atlasUsed&&x.originalGroups>1&&x.resultBitmaps===1),'missing atlas render coverage');
assert(backgroundProof.every(x=>x.ok&&x.workerTransfers===1&&x.prefixDraws>0), 'missing hybrid proof');
assert(backgroundProof.length===6&&backgroundProof.every(x=>x.ok&&x.ops>0&&x.covered>0&&x.changed===0&&x.alpha===0),'stage changed in worker replay');
assert(snapshots.every(x=>!x.worker.timeout),'a fixed pose did not settle; do not use unsettled images for visual review');
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
