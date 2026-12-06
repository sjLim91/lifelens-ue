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
const startZoom=.88, coldDirect=process.env.QA_COLD_DIRECT==='1';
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
const startLandscape=false;
const device=(land)=>land?metrics(915,412):metrics(412,915);
await call('Emulation.setDeviceMetricsOverride',device(startLandscape));
await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
await call('Page.addScriptToEvaluateOnNewDocument',{source:(coldDirect?'window.__qaColdDirectAudit={compares:0,pixels:0,changedChannels:0};':'')+'window.__qaWeatherEvidence=true;window.__qaContinuousLightStats={textures:0,dryTextures:0,changedTexels:0,edgeTexels:0,delta:0};window.__qaScalarAudit={runs:0,pixels:0,changedChannels:0};window.__g02RockSlices=[];window.__qaStableMaterialWindow='+JSON.stringify(process.env.QA_WIDE_MATERIAL==='1')+';window.__qaMaterialWindows=[];window.__qaCanonicalWet='+JSON.stringify(process.env.QA_WET_SYNC==='1')+';window.__qaEdgeSyncStats=[];'});
await call('Page.navigate',{url:base+'/gesture-setup.html'});
await until("location.pathname==='/gesture-setup.html' && document.readyState==='complete'");
await ev(`new Promise((resolve,reject)=>{
 const request=indexedDB.open('LifeLensContinuingWorld',1);
 request.onupgradeneeded=()=>request.result.createObjectStore('checkpoints',{keyPath:'key'});
 request.onerror=()=>reject(request.error);
 request.onsuccess=()=>{const db=request.result,tx=db.transaction('checkpoints','readwrite');
 tx.objectStore('checkpoints').put(${JSON.stringify(Object.fromEntries(Object.entries(save).filter(([k])=>k!=='expected')))});
 tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=()=>reject(tx.error);};
})`);
const prefix='/?view=field&g04probe=1&terrain=adaptive-g02&g02pan=chunks&g02flora=cache&g02raster=worker&g02debounce=1&g02bitmap=1';
await call('Page.navigate',{url:base+prefix+'&g02stable=1&g02shiftraster=1&g02strips=1&g02pigment=radial&qaCoverageSumOn='+process.env.QA_MASK+(process.env.QA_ZOOM_FAST==='1'?'&qaZoomSingleDraw=1':'')+(process.env.QA_BITMAP_SURFACE==='1'?'&qaBitmapSurface=1':'')+'&g02motion=fast&g02decor=cache&g02seam=underlay'+(mode==='integrated'?'&g04contact=soft&g04walk=bridge':'')+(process.env.QA_RETIRE_MATERIAL==='1'?'&qaRetireOtherMaterial=1':'')+(process.env.QA_WORLD_LIVE==='1'?'&qaWorldLive=1':'')+'&qaNativeArray=1'+'&qaFieldSnapshots=1&qaFarCanopyReport=1&qaDryStone=2'+'&qaFarCanopy=1&qaPaletteWindow='+Number(paletteOn)+'&qaAspectTargets='+Number(aspectOn)+'&qaDryReuse='+Number(reuseOn)+'&qaDryProtect='+Number(protectOn)+'&qaColdDirect='+Number(coldDirect)+'&qaSeamFade=1&qaCropTransfer=1&qaCullOffscreen=1&qaAffineAnchor=1&qaWetOutput=1&qaGroundPassIndex=0&qaContinuousLight='+Number(process.env.QA_ORDERED_ATLAS==='smoothed')+''+'&qaRasterScalar='+Number(scalarOn)+(process.env.QA_LIVE_WORKER==='1'?'&qaReadyDraw=1':'')});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(${startZoom},${(save.u-.5)*8},${(save.v-.5)*8})`);
await until('__g04ContactProbe.allAtlasReady()');
await delay(400);
const state0=await ev('__g04ContactProbe.status()');
assert.equal(state0.world.minute,save.minute);

await call('DOM.enable');await call('CSS.enable');
await fs.mkdir(groundDir,{recursive:true});
const viewport=[{label:'small',width:360,height:800,mobile:true,deviceScaleFactor:2},{label:'vertical',width:412,height:915,mobile:true,deviceScaleFactor:2},{label:'wide',width:915,height:412,mobile:true,deviceScaleFactor:2},{label:'desktop',width:1440,height:900,mobile:false,deviceScaleFactor:1}];
const proof=[];
for(const {label,...size} of viewport){
 await call('Emulation.setDeviceMetricsOverride',size);
 for(const zoom of [.88,2.3]){
  await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(${zoom},0,0)`);
  const weather=await until(`(()=>{const x=window.__qaWeatherRendered,w=x?.weather;if(w?.centerChunkX!==${save.x}||w?.centerChunkY!==${save.y}||w?.simulationMinute!==${save.minute})return null;return x})()`);
  assert.equal(weather.weather.precipitationType,save.expected.precipitationType);
  assert.equal(weather.v.daylight,save.expected.calendar.daylight01);
  assert.equal(weather.v.intensity,save.expected.precipitationIntensity01);
  if(save.label==='rain')assert(weather.v.raining&&weather.v.intensity>0);
  if(save.label==='snow')assert(weather.v.snowing&&weather.v.intensity>0);
  if(save.label==='night'||save.label==='snow')assert(weather.v.nightOpacity>0);
  const ui=await ev(`(()=>{const p=[...document.querySelectorAll('h1,h2,button,span')].find(n=>n.getBoundingClientRect().width>0&&n.getBoundingClientRect().height>0&&n.children.length===0&&/라이프렌즈/.test(n.textContent));const e=p??[...document.querySelectorAll('button')].find(n=>n.getBoundingClientRect().width>0&&/[가-힣]/.test(n.textContent));if(!e)return '';e.setAttribute('data-qa-glyph','1');return e.textContent.trim();})()`);
  assert(/[가-힣]/.test(ui),'no Korean DOM label visible');
  const dom=await call('DOM.getDocument');
  const node=await call('DOM.querySelector',{nodeId:dom.root.nodeId,selector:'[data-qa-glyph="1"]'});
  assert(node.nodeId>0,'Korean glyph element unavailable');
  const fonts=(await call('CSS.getPlatformFontsForNode',{nodeId:node.nodeId})).fonts;
  assert(fonts.some(f=>/Noto Sans CJK|Noto Sans KR/i.test(f.familyName)&&f.glyphCount>0),'Korean font did not draw glyphs: '+JSON.stringify(fonts));
  const s=await ev('__g04ContactProbe.status()');
  assert.equal(s.world.minute,save.minute);
  const file=save.label+'-'+label+'-'+zoom+'.png';
  const png=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  const data=Buffer.from(png.data,'base64');
  const width=data.readUInt32BE(16),height=data.readUInt32BE(20);
  assert.equal(width,size.width*size.deviceScaleFactor);assert.equal(height,size.height*size.deviceScaleFactor);
  await fs.writeFile(groundDir+'/'+file,data);
  const map=await ev(`(()=>{const p=__g04ContactProbe,s=p.status(),points=[];
    for(let j=1;j<=6;j++)for(let i=1;i<=6;i++)points.push(p.read(s.canvas.left+s.canvas.width*i/7,s.canvas.top+s.canvas.height*j/7));
    const wet=p.bankPixels?.(24,11)?.filter(x=>['wet-core','wet-inbound','wet-rim','untouched-tile'].includes(x[4]))??null;
    return {core:p.sampleCore(),ground:p.mappedGround(),points,wet};})()`);
  assert(map.ground&&map.core,'missing ground state');
  const ground=Buffer.from(map.ground.split(',')[1],'base64');
  await fs.writeFile(groundDir+'/지면-'+file,ground);
  const coreHash=createHash('sha256').update(map.core).digest('hex');
  const terrainHash=createHash('sha256').update(ground).digest('hex');
  const frame={coreHash,terrainHash,picks:map.points,wet:map.wet,file,width,height,zoom,view:label,weather:weather.v,seed:save.worldSeed,minute:save.minute,coords:[save.x,save.y],ui,fonts,sha256:createHash('sha256').update(data).digest('hex')};
  proof.push(frame);console.log('G02_CORE_WEATHER_FRAME '+JSON.stringify(frame));
 }
}
assert.equal(errors.length+failedResponses.length,0,JSON.stringify({errors,failedResponses}));
const material=await ev('window.__qaContinuousLightStats');
assert(material.textures>0);
if(process.env.QA_ORDERED_ATLAS==='base')assert.equal(material.changedTexels,0);
console.log('G02_CONTINUOUS_LIGHT '+JSON.stringify({world:save.label,arm:process.env.QA_ORDERED_ATLAS,material,frames:proof.length,groundVersions:new Set(proof.map(p=>p.terrainHash)).size}));
await fs.writeFile(result,JSON.stringify({world:save.label,saveHash:save.digest,proof,material},null,2));
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}

// Recheck with the documented dry valley save and an untouched complete 3x3 wet guard.
