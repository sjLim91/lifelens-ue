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
const viewName=process.env.QA_VIEWPORT;
const startLandscape=viewName!=='portrait';
const device=(land)=>viewName==='desktop'?{width:1440,height:900,deviceScaleFactor:1,mobile:false}:land?metrics(915,412):metrics(412,915);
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
await call('Page.navigate',{url:base+prefix+'&qaReplayZoom=1&g02stable=1&g02shiftraster=1&g02strips=1&g02pigment=radial&qaCoverageSumOn='+process.env.QA_MASK+(process.env.QA_ZOOM_FAST==='1'?'&qaZoomSingleDraw=1':'')+(process.env.QA_BITMAP_SURFACE==='1'?'&qaBitmapSurface=1':'')+'&g02motion=fast&g02decor=cache&g02seam=underlay'+(mode==='integrated'?'&g04contact=soft&g04walk=bridge':'')+(process.env.QA_RETIRE_MATERIAL==='1'?'&qaRetireOtherMaterial=1':'')+(process.env.QA_WIDE_BUNDLE==='1'?'&qaProjectMemo=1&qaPanPresent=1':'')});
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
  return {points:a,core:p.sampleCore(),zoom:s.zoom,pan:[s.panX,s.panZ],center:[s.centerX,s.centerY],minute:s.world.minute,image:p.mappedGround()};
 })()`);
 const png=frame.image;delete frame.image;frame.core=createHash('sha256').update(frame.core).digest('hex');frame.ground=hash(png);
 return frame;
}
await fs.mkdir('results/ground',{recursive:true});
const readProof=async tag=>{
 const p=await groundProof();
 const evidence=await ev(`(()=>{
   const p=__g04ContactProbe;
   return {png:p.canvasImage(),wet:${save.label==='coast'}?p.bankPixels(24,11)?.filter(x=>['wet-core','wet-inbound','wet-rim','untouched-tile'].includes(x[4])):null};
 })()`);
 await fs.writeFile('results/ground/'+'replay-'+tag+'.png',Buffer.from(evidence.png.split(',')[1],'base64'));
 return {...p,screen:hash(evidence.png),wet:evidence.wet};
};
const opPan=save.label==='coast'?4.8:(save.u-.5)*8;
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

const touch=(type,touchPoints)=>call('Input.dispatchTouchEvent',{type,touchPoints});
const plan=[
 {name:'middle',zoom:2.30,offset:0,offsetZ:0,points:[.52,.44,.60]},
 {name:'wide',zoom:1.28,offset:0,offsetZ:0,points:[.50,.59,.42]},
 {name:'near-chunk',zoom:2.30,offset:save.label==='coast'?4.8:2,offsetZ:1,points:[.52,.43,.61]},
];
const change=(id,p,d)=>[{id,x:p.x-d,y:p.y},{id:id+1,x:p.x+d,y:p.y}];
const clear=()=>ev('window.__qaProjectedAnchors=[];__g04ContactProbe.zoomProfile();');
const startPose=async (route,phase)=>{
 const pan=route.offset||(save.u-.5)*8;
 const z=(save.v-.5)*8+route.offsetZ;
 await ev(`window.__qaOutwardReplay=${phase};window.__qaFrameBatch=false;window.__qaStableMaterialWindow=true;window.__qaCanonicalWet=true;window.__qaEdgeSyncStats=[];window.__qaMaterialWindows=[];window.__qaFrameBypass=0;__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(${route.zoom},${pan},${z});__g04ContactProbe.primeGestureZoom(${route.zoom})`);
 const worker=await settle();
 assert(!worker.timeout&&worker.pending===0&&worker.ready===0,'start queue not settled');
 await clear();
};
const scenePoint=async x=>ev(`(()=>{
 const c=__g04ContactProbe.status().canvas;
 const xx=Math.round(c.left+c.width*${x});
 for(const f of [.53,.46,.59,.40,.66]){
  const y=Math.round(c.top+c.height*f);
  if([-57,0,57].every(dx=>document.elementFromPoint(xx+dx,y)?.id==='worldCanvas'))return{x:xx,y};
 }
 return null;
})()`);
const readZoomTrace=()=>ev('window.__qaProjectedAnchors');
const readState=(x,y)=>ev(`(()=>{
 const p=__g04ContactProbe,s=p.status(),c=s.canvas;
 return {center:[s.centerX,s.centerY],zoom:s.zoom,pan:[s.panX,s.panZ],minute:s.world.minute,seed:s.world.worldSeed,
 picks:[p.read(${x},${y}),p.read(c.left+c.width*.47,c.top+c.height*.41),p.read(c.left+c.width*.61,c.top+c.height*.66)]};
})()`);
const readWater=()=>ev(`__g04ContactProbe.bankPixels(24,11)?.filter(x=>['wet-core','wet-inbound','wet-rim','untouched-tile'].includes(x[4]))`);
await ev(`window.__qaNativeZoom={count:0,untrusted:0};
document.getElementById('worldCanvas').addEventListener('pointermove',e=>{
 if(e.isTrusted&&e.pointerType==='touch')++window.__qaNativeZoom.count;else ++window.__qaNativeZoom.untrusted;
},true)`);
const saved={"middle":[[2.3,1.8186046511627905,214,513],[1.8186046511627905,1.5511627906976742,214,513],[1.5511627906976742,1.925581395348837,214,513],[1.925581395348837,2.3,214,513],[2.3,1.8186046511627905,181,513],[1.8186046511627905,1.5511627906976742,181,513],[1.5511627906976742,1.925581395348837,181,513],[1.925581395348837,2.3,181,513],[2.3,1.8186046511627905,247,513],[1.8186046511627905,1.5511627906976742,247,513],[1.5511627906976742,1.925581395348837,247,513],[1.925581395348837,2.3,247,513],[2.3,0.72,25,488]],"wide":[[1.28,1.012093023255814,206,513],[1.012093023255814,0.8632558139534885,206,513],[0.8632558139534885,1.0716279069767443,206,513],[1.0716279069767443,1.2800000000000002,206,513],[1.2800000000000002,1.0120930232558143,243,513],[1.0120930232558143,0.8632558139534887,243,513],[0.8632558139534887,1.0716279069767445,243,513],[1.0716279069767445,1.2800000000000002,243,513],[1.2800000000000002,1.0120930232558143,173,513],[1.0120930232558143,0.8632558139534887,173,513],[0.8632558139534887,1.0716279069767445,173,513],[1.0716279069767445,1.2800000000000002,173,513],[1.2800000000000002,0.72,25,488]],"near-chunk":[[2.3,1.8186046511627905,214,513],[1.8186046511627905,1.5511627906976742,214,513],[1.5511627906976742,1.925581395348837,214,513],[1.925581395348837,2.3,214,513],[2.3,1.8186046511627905,177,513],[1.8186046511627905,1.5511627906976742,177,513],[1.5511627906976742,1.925581395348837,177,513],[1.925581395348837,2.3,177,513],[2.3,1.8186046511627905,251,513],[1.8186046511627905,1.5511627906976742,251,513],[1.5511627906976742,1.925581395348837,251,513],[1.925581395348837,2.3,251,513],[2.3,0.72,25,488]]};
const replayPrior=false;
const output={scene:save.label,landscape:startLandscape,viewName,replayPrior,results:[]};
const persist=()=>fs.writeFile(result,JSON.stringify(output,null,2));
const idle=()=>ev('__g04ContactProbe.workerInfo()');
for(const route of plan.slice(0,1)){
 await startPose(route,false);
 let id=100;
 for(const x of route.points){
  const p=await scenePoint(x);
  if(!p)continue;
  for(const seq of [[43,34,29],[29,36,43]]){
   await touch('touchStart',change(id,p,seq[0]));await delay(70);
   await touch('touchMove',change(id,p,seq[1]));await delay(75);
   await touch('touchMove',change(id,p,seq[2]));await delay(75);
   await touch('touchEnd',[]);await delay(110);
   id+=4;
  }
 }
 const natural=(await readZoomTrace()).map(t=>[t.from,t.to,...t.anchor]);
 assert(natural.length>=6&&natural.some(t=>t[1]<t[0])&&natural.some(t=>t[1]>t[0]),route.name+' no recorded zoom contractions');
 assert.equal(natural[0][0],route.zoom);
 const c=(await ev('__g04ContactProbe.status()')).canvas;
 const explicit=[natural.at(-1)[1],.72,Math.round(c.left+c.width*.06),Math.round(c.top+c.height*.5)];
 assert(explicit[0]>explicit[1],route.name+' targeted fallback must shrink');
 const commands=replayPrior?saved[route.name]:[...natural,explicit], arms=[];
 output.results.push({name:route.name,commands,native:commands.length-1,nativeThisRun:natural.length,arms});
 const order=startLandscape?[false,true,true,false]:[true,false,false,true];
 for(const [slot,enabled] of order.entries()){
  await startPose(route,enabled);
  await ev('window.__qaReadyEvents=[]');
  const before=await readProof(route.name+'-'+slot+'-start');
  const poses=[],water=[];
  for(const [n,args] of commands.entries()){
   const [from,to,x,y]=args;
   const applied=await ev(`__qaReplayZoom(${args.join(',')})`);
   assert.equal(applied,to);
   poses.push(await readState(x,y));
   if(save.label==='coast'&&(n===0||n===natural.length-1||n===commands.length-1)) water.push({n,rows:await readWater(),worker:await idle()});
  }
  const changes=await readZoomTrace();
  const profiles=await ev('__g04ContactProbe.zoomProfile()');
  const worker=await settle();
  const after=await readProof(route.name+'-'+slot+'-end');
  const trace=await ev('window.__qaReadyEvents??[]');
  const keys=new Set(worker.qaReadyKeys??[]);
  const related=trace.filter(x=>typeof x[2]==='string'?keys.has(x[2]):Array.isArray(x[2])&&x[2].some(k=>keys.has(k)));
  const materials=await ev('window.__qaMaterialWindows??[]');
  arms.push({enabled,before,poses,changes,profiles,water,worker,after,related,workerTraceTotal:trace.length,materials,wetSync:(await ev('window.__qaEdgeSyncStats')).length,bypass:await ev('window.__qaFrameBypass??0')});
  await persist();
  assert.equal(changes.length,commands.length,'replay zoom trace missing a command');
  assert.equal(profiles.length,commands.length);
  assert(changes.every((t,i)=>t.from===commands[i][0]&&t.to===commands[i][1]),'replay trajectory mismatch inside arm');
  const reductions=changes.filter(z=>z.to<z.from&&z.fast);
  assert(enabled?reductions.length>0:reductions.length===0,'outward route activation mismatch');
  assert(reductions.every(z=>z.draws===1),'guarded contractions must draw exactly once');
  assert(!changes.at(-1).fast,'edge contraction fallback did not execute');

 }

}
output.trusted=await ev('window.__qaNativeZoom');
assert(output.trusted.count>=18&&output.trusted.untrusted===0,'missing trusted actual input provenance');
assert.deepEqual(errors,[]);
assert.deepEqual(failedResponses,[]);
await persist();
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
