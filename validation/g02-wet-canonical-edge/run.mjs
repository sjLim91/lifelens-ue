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


const commands=({"desktop":[[2.3,1.8186046511627905,562,507],[1.8186046511627905,1.5511627906976742,562,507],[1.5511627906976742,1.925581395348837,562,507],[1.925581395348837,2.3,562,507],[2.3,1.8186046511627905,475,507],[1.8186046511627905,1.5511627906976742,475,507],[1.5511627906976742,1.925581395348837,475,507],[1.925581395348837,2.3,475,507],[2.3,1.8186046511627905,648,507],[1.8186046511627905,1.5511627906976742,648,507],[1.5511627906976742,1.925581395348837,648,507],[1.925581395348837,2.3,648,507],[2.3,0.72,65,482]],"portrait":[[2.3,1.8186046511627905,214,513],[1.8186046511627905,1.5511627906976742,214,513],[1.5511627906976742,1.925581395348837,214,513],[1.925581395348837,2.3,214,513],[2.3,1.8186046511627905,181,513],[1.8186046511627905,1.5511627906976742,181,513],[1.5511627906976742,1.925581395348837,181,513],[1.925581395348837,2.3,181,513],[2.3,1.8186046511627905,247,513],[1.8186046511627905,1.5511627906976742,247,513],[1.5511627906976742,1.925581395348837,247,513],[1.925581395348837,2.3,247,513],[2.3,0.72,25,488]]})[viewName];
assert(commands?.length===13&&commands.at(-1)[1]===.72,'recorded shared zoom commands');
const startZoom=commands[0][0];
const query=(id,args=null)=>ev(`(()=>{
 const p=__g04ContactProbe;
 if(${!!args}) {
  const zoom=__qaReplayZoom(${(args||[0,0,0,0]).join(',')});
  if(zoom!==${args?.[1]??0})throw new Error('same exact zoom callback required');
 }
 const s=p.status(),c=s.canvas;
 const valid=l=>l?.filter(x=>['wet-core','wet-inbound','wet-rim','untouched-tile'].includes(x[4]));
 return {tag:${JSON.stringify(id)},core:p.sampleCore(),zoom:s.zoom,minute:s.world.minute,seed:s.world.worldSeed,
  center:[s.centerX,s.centerY],pan:[s.panX,s.panZ],picks:[p.read(c.left+c.width*.5,c.top+c.height*.52),p.read(c.left+c.width*.61,c.top+c.height*.65),p.read(c.left+c.width*.26,c.top+c.height*.42)],
  worker:p.workerInfo(),wet:valid(p.bankPixels(24,11)),wetOffset:valid(p.bankPixels(24,23)),
  ground:p.mappedGround(),canvas:p.canvasImage()};
})()`);
const out={scene:save.label,view:viewName,commands,runs:[]};
const write=()=>fs.writeFile(result,JSON.stringify(out,null,2));
const saveFrame=async v=>{
 for(const k of ['ground','canvas']){
  const data=Buffer.from(v[k].split(',')[1],'base64');
  await fs.writeFile('results/ground/'+v.tag+'-'+k+'.png',data);
  v[k]=createHash('sha256').update(data).digest('hex');
 }
 v.core=createHash('sha256').update(v.core).digest('hex');
 return v;
};
const nextApp=await ev('location.href');
const rewind=async()=>{
 await call('Page.navigate',{url:base+'/gesture-setup.html'});
 await until("location.pathname==='/gesture-setup.html' && document.readyState==='complete'");
 await ev(`new Promise((resolve,reject)=>{
  const q=indexedDB.open('LifeLensContinuingWorld',1);
  q.onupgradeneeded=()=>q.result.createObjectStore('checkpoints',{keyPath:'key'});
  q.onerror=()=>reject(q.error);q.onsuccess=()=>{
   const db=q.result,k=db.transaction('checkpoints','readwrite');
   k.objectStore('checkpoints').put(${JSON.stringify(save)});
   k.oncomplete=()=>{db.close();resolve(true)};k.onerror=()=>reject(k.error);
  };
 })`);
 await call('Page.navigate',{url:nextApp});
 await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
 await until('__g04ContactProbe.allAtlasReady()');
};
for(const [index,enabled] of [false,true,true,false].entries()){
 await rewind();
 await ev(`window.__qaCanonicalWet=${enabled};window.__qaEdgeSyncStats=[];window.__qaOutwardReplay=false;window.__qaStableMaterialWindow=true;window.__qaFrameBatch=false;__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(${startZoom},${(save.u-.5)*8},${(save.v-.5)*8});__g04ContactProbe.primeGestureZoom(${startZoom})`);
 const initialWorker=await settle();
 assert(!initialWorker.timeout&&initialWorker.ready===0,'initial pose did not settle');
 for(const a of commands.slice(0,-1)) {
  assert.equal(await ev(`__qaReplayZoom(${a.join(',')})`),a[1]);
 }
 const beforeWorker=await settle();
 assert(!beforeWorker.timeout&&!beforeWorker.busy&&beforeWorker.ready===0&&beforeWorker.pending===0,'identical ready state before final camera input');
 const w0=await saveFrame(await query('arm-'+index+'-before'));
 assert.equal(w0.minute,save.minute);
 await ev('window.__qaEdgeSyncStats=[]');
 const w1=await saveFrame(await query('arm-'+index+'-first',commands.at(-1)));
 const stableWorker=await settle();
 assert(!stableWorker.timeout&&!stableWorker.busy&&stableWorker.ready===0&&stableWorker.pending===0,'could not get settled comparison');
 const w2=await saveFrame(await query('arm-'+index+'-settled'));
 assert(w0.wet?.length>=0&&w1.wet?.length>=20&&w2.wet?.length>=20);
 const syncStats=await ev('window.__qaEdgeSyncStats');
 out.runs.push({index,enabled,before:w0,first:w1,settled:w2,stableWorker,syncStats});
 await write();
}
assert.deepEqual(errors,[]);assert.deepEqual(failedResponses,[]);
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
