import {gapReport} from './gap-report.mjs';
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
const groundDir=process.env.QA_GROUND_DIR||'results/ground';
const paletteOn=true;
const arm=process.env.QA_SEAM_ARM||'candidate';
const startZoom=.88, coldDirect=false;
const poolOn=true;
const aspectOn=true;
const repeatOn=false;
const reuseOn=true;
const protectOn=false;
const quietOn=true;
const scalarOn=true;
const save=records.find(x=>x.label===process.env.ROUTE_SCENE);
assert(save&&seconds>=15);
const metrics=(width,height)=>({width,height,deviceScaleFactor:2,mobile:true});
const startLandscape=process.env.QA_VIEWPORT==='landscape';
const device=(land)=>land?metrics(915,412):metrics(412,915);
await call('Emulation.setDeviceMetricsOverride',device(startLandscape));
await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
await call('Page.addScriptToEvaluateOnNewDocument',{source:(coldDirect?'window.__qaColdDirectAudit={compares:0,pixels:0,changedChannels:0};':'')+'window.__qaScalarAudit={runs:0,pixels:0,changedChannels:0};window.__g02RockSlices=[];window.__qaStableMaterialWindow='+JSON.stringify(process.env.QA_WIDE_MATERIAL==='1')+';window.__qaMaterialWindows=[];window.__qaCanonicalWet='+JSON.stringify(process.env.QA_WET_SYNC==='1'&&arm!=='no-wet-sync')+';window.__qaEdgeSyncStats=[];'});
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
await call('Page.navigate',{url:base+prefix+'&g02stable=1&g02shiftraster=1&g02strips=1&g02pigment=radial&qaCoverageSumOn='+process.env.QA_MASK+(process.env.QA_ZOOM_FAST==='1'?'&qaZoomSingleDraw=1':'')+(process.env.QA_BITMAP_SURFACE==='1'?'&qaBitmapSurface=1':'')+'&g02motion=fast&g02decor=cache'+(arm==='no-underlay'?'':'&g02seam=underlay')+(mode==='integrated'?'&g04contact=soft&g04walk=bridge':'')+(process.env.QA_RETIRE_MATERIAL==='1'?'&qaRetireOtherMaterial=1':'')+(process.env.QA_WORLD_LIVE==='1'?'&qaWorldLive=1':'')+'&qaNativeArray='+Number(arm!=='no-array')+'&qaFieldSnapshots=1&qaFarCanopyReport=1&qaDryStone='+Number(arm!=='no-rock')*2+'&qaFarCanopy=1&qaPaletteWindow='+Number(paletteOn)+'&qaAspectTargets='+Number(aspectOn)+'&qaDryReuse='+Number(reuseOn)+'&qaDryProtect='+Number(protectOn)+'&qaColdDirect='+Number(coldDirect)+'&qaSeamSource=1&qaSeamFade='+Number(arm==='seam-fade')+'&qaRasterScalar='+Number(scalarOn)+(process.env.QA_LIVE_WORKER==='1'?'&qaReadyDraw=1':'')});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(${startZoom},${(save.u-.5)*8},${(save.v-.5)*8})`);
await until('__g04ContactProbe.allAtlasReady()');
await delay(400);
const state0=await ev('__g04ContactProbe.status()');
assert.equal(state0.world.minute,save.minute);
const rows=[],pointChecks=[];
const q=(x,p=.95)=>{const y=x.slice().sort((a,b)=>a-b);return y.length?+y[Math.ceil(y.length*p)-1].toFixed(3):null};
const hash=data=>createHash('sha256').update(Buffer.from(data.split(',')[1],'base64')).digest('hex');
async function groundProof(tag){
 await until('window.__g04ContactProbe?.mappedGround()');
 const frame=await ev(`(()=>{
  const p=__g04ContactProbe,s=p.status(),a=[];
  for(let y=1;y<=9;y++)for(let x=1;x<=7;x++)a.push(p.read(s.canvas.left+s.canvas.width*x/8,s.canvas.top+s.canvas.height*y/10));
  return {points:a,core:p.sampleCore(),zoom:s.zoom,pan:[s.panX,s.panZ],center:[s.centerX,s.centerY],minute:s.world.minute,image:p.mappedGround()};
 })()`);
 const png=frame.image;await fs.writeFile(groundDir+'/layer-'+process.env.QA_WIDE_BUNDLE+'-'+tag+'.png',Buffer.from(png.split(',')[1],'base64'));delete frame.image;frame.core=createHash('sha256').update(frame.core).digest('hex');frame.ground=hash(png);
 return frame;
}
await fs.mkdir(groundDir,{recursive:true});
const readProof=async tag=>{
 const p=await groundProof(tag);
 const evidence=await ev(`(()=>{
   const p=__g04ContactProbe;
   return {png:p.canvasImage(),wet:${save.label==='coast'}?p.bankPixels(24,11)?.filter(x=>['wet-core','wet-inbound','wet-rim','untouched-tile'].includes(x[4])):null};
 })()`);
 await fs.writeFile(groundDir+'/'+process.env.QA_WIDE_BUNDLE+'-'+tag+'.png',Buffer.from(evidence.png.split(',')[1],'base64'));
 return {...p,screen:hash(evidence.png),wet:evidence.wet};
};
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

const viewport=process.env.QA_VISUAL_VIEWPORT;
const dims={small:[360,800,2,true],portrait:[412,915,2,true],landscape:[915,412,2,true],desktop:[1440,900,1,false]}[viewport];
assert(dims,'expected planned viewport');
const [width,height,deviceScaleFactor,mobile]=dims;
await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor,mobile});
const recordsOut=[];
const landmarks=async (tag,zoom,cx,cy)=>{
  const px=(save.u-.5)*8,pz=(save.v-.5)*8;
  await ev(`__g04ContactProbe.reset(${cx},${cy});__g04ContactProbe.pose(${zoom},${px},${pz})`);
  await delay(220);
  const worker=await settle();
  const p=await readProof(tag);
  const chunks=JSON.parse(await ev('__g04ContactProbe.sampleCore()'));
  const heightValues=chunks.map(c=>c.elevation01).filter(Number.isFinite);
  const waterKinds=Object.create(null);
  for(const c of chunks)waterKinds[c.waterKind]=(waterKinds[c.waterKind]??0)+1;
  const png=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await fs.writeFile(groundDir+'/screen-'+tag+'.png',Buffer.from(png.data,'base64'));
  const count=p.points.filter(i=>i&&Number.isFinite(i.x)&&Number.isFinite(i.z)).length;
  const row={tag,viewport,width,height,seed:save.worldSeed,zoom:p.zoom,center:p.center,pan:p.pan,minute:p.minute,core:p.core,ground:p.ground,screen:p.screen,witnessPicks:count,waterKinds,wetSamples:p.wet?.length??0,elevation:[Math.min(...heightValues),Math.max(...heightValues)],workerTimeout:!!worker.timeout,queue:{ready:worker.ready,pending:worker.pending}};
  console.log('G02_VISUAL_POSE '+JSON.stringify(row));
  recordsOut.push(row);
  return {row,points:p.points};
};
const groups=[];
for(const [label,zoom] of [['mid',1.4373333333333334]]){
  const a=await landmarks(label+'-base',zoom,save.x,save.y);
  const b=await landmarks(label+'-neighbor',zoom,save.x+1,save.y);
  const c=await landmarks(label+'-return',zoom,save.x,save.y);
  const samePicks=JSON.stringify(a.points)===JSON.stringify(c.points);
  const usableField=a.row.witnessPicks>10&&b.row.witnessPicks>10&&c.row.witnessPicks>10;
  const group={label,samePicks,usableField,sameGround:a.row.ground===c.row.ground,sameCore:a.row.core===c.row.core,acrossChunk:b.row.center[0]-a.row.center[0],changedGround:b.row.ground!==a.row.ground,
    sameMinutes:[a,b,c].every(q=>q.row.minute===state0.world.minute),settled:[a,b,c].every(q=>!q.row.workerTimeout&&!q.row.queue.ready&&!q.row.queue.pending)};
  groups.push(group);
  console.log('G02_VISUAL_GROUP '+JSON.stringify(group));
}
const seam=await ev(`(async ()=>{
 const image=new Image();image.src=__g04ContactProbe.mappedGround();await image.decode();
 const c=document.createElement('canvas');c.width=image.width;c.height=image.height;
 const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
 const b=ctx.getImageData(0,0,c.width,c.height).data;
 const read=(x,y,ch)=>b[(y*c.width+x)*4+ch];
 const p=__g04ContactProbe,status=p.status(),chunks=JSON.parse(p.sampleCore());
 const isDry=c=>c?.waterKind==='None'&&!c.waterFootprintLinear&&!(Number(c.waterFootprintRadiusCells)>0);
 const at=(x,y)=>chunks.find(c=>c.x===x&&c.y===y);
 const atPick=(x,y)=>{const q=p.read(status.canvas.left+x*status.canvas.width/c.width,status.canvas.top+y*status.canvas.height/c.height);if(!q)return null;const cx=Math.floor(q.x/8+.5),cy=Math.floor(q.z/8+.5),ch=at(cx,cy);return {q,cx,cy,biome:ch?.biome,water:ch?.waterKind,rock:ch?.rockCoverage01,canRock:[-1,0,1].every(dx=>[-1,0,1].every(dy=>isDry(at(cx+dx,cy+dy))))};};
 const edge=[];for(let x=20;x<230;x++){
 const v=[];for(let y=240;y<930;y++)v.push((Math.abs(read(x-1,y,0)-read(x,y,0))+Math.abs(read(x-1,y,1)-read(x,y,1))+Math.abs(read(x-1,y,2)-read(x,y,2)))/3);
 edge.push([x,v.reduce((s,i)=>s+i,0)/v.length,v.filter(i=>i>=8).length]);}
 const strongest=edge.slice().sort((a,b)=>b[1]-a[1]).slice(0,8);
 const atRows=[];for(const y of [260,380,500,620,740,860,980,1060]){const neighbors=[101,104,105,106,107,110].map(x=>[x,[read(x,y,0),read(x,y,1),read(x,y,2)],atPick(x,y)]);atRows.push([y,neighbors]);}
 const raw=(globalThis.__qaSeamSourceTextures??[]).map(x=>[x.cx,x.cy,x.dryStone,x.stone,x.tex.toDataURL('image/png')]);
 return {size:[c.width,c.height],strongest,near106:edge.find(p=>p[0]===106),fixedBand:[20,229,240,929],atRows,raw};
})()`);
for(const [cx,cy,dryStone,stone,png] of seam.raw){await fs.writeFile(groundDir+'/texture-'+cx+'-'+cy+'-'+Number(dryStone)+'-'+stone+'.png',Buffer.from(png.split(',')[1],'base64'));}
const tex=seam.raw.map(row=>[...row.slice(0,4),hash(row[4])]);delete seam.raw;
console.log('G02_SEAM_RESULT '+JSON.stringify({arm,seam,tex,base:recordsOut[0],checks:groups}));
const final={arm,seam,scene:save.label,viewport,width,height,groups,errors,failedResponses,records:recordsOut};
await fs.writeFile('results/visual.json',JSON.stringify(final,null,2));
console.log('G02_VISUAL_RESULT '+JSON.stringify({scene:save.label,viewport,groups,errors:errors.length,failed:failedResponses.length}));
assert(groups.every(q=>q.samePicks&&q.usableField&&q.sameGround&&q.sameCore&&q.acrossChunk===1&&q.changedGround&&q.sameMinutes&&q.settled),'visual pose or picked ground validation failed');
assert.equal(errors.length,0,JSON.stringify(errors));assert.equal(failedResponses.length,0,JSON.stringify(failedResponses));
} finally {clearTimeout(fail);if(ws)ws.close();chrome.kill();await once(chrome,'exit').catch(()=>{});await fs.rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:120});}
