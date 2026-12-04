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
const sourced=true, projection=process.env.QA_SOURCE_PROJECTION;
assert(['planar','slope'].includes(projection));
const canopy=process.env.QA_CANOPY;assert(['continuous'].includes(canopy));
const billboard=process.env.QA_CLIFF;assert(['stock','mesh'].includes(billboard));
const seconds=Number(process.env.SOAK_SECONDS||605);
const result=process.env.SOAK_RESULT||`results/soak-${mode}.json`;
const save=records.find(x=>x.label===(process.env.SOAK_SCENE||'ridge'));
assert(save&&Number.isFinite(save.exactHeight));
// Center the real elevated point instead of centering a fictitious flat base.
const depth=Number(process.env.QA_DEPTH);
assert([.77,.98].includes(depth));
const focusZ=((save.v-.5)-(save.exactHeight-.5)*1.30/depth)*8;
assert(save&&seconds>=15);
const metrics=(width,height)=>({width,height,deviceScaleFactor:2,mobile:true});
await call('Emulation.setDeviceMetricsOverride',metrics(412,915));
await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
await call('Page.navigate',{url:base+'/gesture-setup.html'});
await until("location.pathname==='/gesture-setup.html' && document.readyState==='complete'");
const tiles=sourced?await ev(`Promise.all(['grass_ground','forrest_ground_01','aerial_grass_rock'].flatMap(key=>
 ['Diffuse','nor_gl'].map(async channel=>{
  const image=new Image();image.src='/qa-ground-source/'+key+'-'+channel+'.jpg';await image.decode();
  if(image.naturalWidth!==1024||image.naturalHeight!==1024)throw Error('unexpected published texture size');
  const canvas=document.createElement('canvas');canvas.width=96;canvas.height=96;
  const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,96,96);
  const data=ctx.getImageData(0,0,96,96).data;
  let means=[0,0,0],pixels=[];
  for(let i=0;i<data.length;i+=4){for(let k=0;k<3;k++){means[k]+=data[i+k];pixels.push(data[i+k]);}}
  means=means.map(v=>v/(96*96));return {means,pixels};
 })))`):null;
await call('Page.addScriptToEvaluateOnNewDocument',{source:'window.__g02RockSlices=[];window.__g02MemoAccounting={hit:0,miss:0};window.__qaTerrainCrossSection='+JSON.stringify({x:save.x,y:save.y,u:save.u,v:save.v,hideTrees:false})+';window.__qaSourcedMaterials='+JSON.stringify(tiles)+';'});
await ev(`new Promise((resolve,reject)=>{
 const request=indexedDB.open('LifeLensContinuingWorld',1);
 request.onupgradeneeded=()=>request.result.createObjectStore('checkpoints',{keyPath:'key'});
 request.onerror=()=>reject(request.error);
 request.onsuccess=()=>{const db=request.result,tx=db.transaction('checkpoints','readwrite');
 tx.objectStore('checkpoints').put(${JSON.stringify(save)});
 tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=()=>reject(tx.error);};
})`);
const prefix='/?view=field&g04probe=1&terrain=adaptive-g02&g02pan=chunks&g02flora=cache';
await call('Page.navigate',{url:base+(mode==='sync'?prefix.replace('&g02raster=worker&g02debounce=1&g02bitmap=1',''):prefix)+'&g02motion=fast&g02decor=cache'+'&g02seam=underlay'+'&g04contact=soft'+'&g02pigment=radial'+(mode==='overlay'?'&g02ground=detail':mode==='fallback'?'&g02ground=detail&qafaildetail=1':'')});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(2.05,${(save.u-.5)*8},${focusZ})`);
await until('__g04ContactProbe.allAtlasReady()');
await delay(400);
const state0=await ev('__g04ContactProbe.status()');
assert(state0.world.minute>=save.minute&&state0.world.minute-save.minute<=24);
const measurements=[];
for(const [w,h] of [[412,915],[915,412]]){
 await call('Emulation.setDeviceMetricsOverride',metrics(w,h));await delay(450);
 for(const zoom of [.88,1.48,2.3]){
  await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(${zoom},${(save.u-.5)*8},${focusZ})`);
  await delay(1050);
  const next=await ev(`(async()=>{
    const p=__g04ContactProbe,q=__qaTerrainCrossSection,out=[];
    let previous='',streak=0;
    for(let n=0;n<120;n++){
      const im=p.mappedGround(),worker=p.workerInfo();
      streak=im&&im===previous&&(!worker||!worker.pending&&!worker.busy)?streak+1:0;
      previous=im;if(streak>=3)break;
      await new Promise(r=>setTimeout(r,45));
    }
    if(streak<3)throw Error('Unsettled ground');
    for(const hide of [false,true,false]){
      q.hideTrees=hide;
      p.qaCrownStrength(.45);
      const a=p.status(),b=a.canvas,picks=[];
      for(let x=1;x<=4;x++)for(let y=1;y<=4;y++)picks.push(p.read(b.left+b.width*x/5,b.top+b.height*y/5));
      out.push({hide,hidden:__qaTerrainHidden,profile:__qaTerrainProjected,minute:a.world.minute,
        core:p.sampleCore(),picks,ground:p.mappedGround(),image:p.canvasImage()});
    }
    return out;
  })()`);
  const [before,without,returned]=next;
  assert.equal(before.minute,save.minute);
  assert.equal(before.hidden,0);assert(without.hidden>0,'no actual tree sprites in shot');
  for(const a of next){
    assert.equal(a.minute,before.minute);assert.equal(a.core,before.core);
    assert.deepEqual(a.profile,before.profile);assert.deepEqual(a.picks,before.picks);
    assert.equal(a.ground,before.ground);
  }
  assert.notEqual(before.image,without.image,'trees diagnostic was not rendered');
  assert.equal(before.image,returned.image,'restoring trees did not restore exact screen');
  assert.equal(before.profile.length,39,'expected actual multi-chunk profile');
  const stats={viewport:[w,h],zoom,removed:without.hidden,profile:before.profile, authoredBuilds:await ev('window.__qaSourcedBuilds??0'), slopeSamples:await ev('window.__qaRockSlopeSamples??0'),
    coreHash:createHash('sha256').update(before.core).digest('hex'),
    groundHash:createHash('sha256').update(before.ground).digest('hex')};
  for(const [mode,image] of [['normal',before.image],['no-trees',without.image],['ground',before.ground]]){
    await fs.writeFile('results/profile-'+w+'-'+zoom+'-'+mode+'.png',Buffer.from(image.split(',')[1],'base64'));
  }
  measurements.push(stats);
  console.log('G02_ACTUAL_PROFILE '+JSON.stringify({...stats,profile:undefined,onscreen:stats.profile.filter(x=>x.onscreen).length}));
 }
}
assert(sourced?measurements.some(m=>m.authoredBuilds>0):measurements.every(m=>m.authoredBuilds===0));
assert(projection==='slope'?measurements.some(m=>m.slopeSamples>0):measurements.every(m=>m.slopeSamples===0),'side projection inactive');
assert.deepEqual(errors,[]);assert.deepEqual(failedResponses.filter(o=>!o.url.endsWith('/favicon.ico')),[]);
await fs.writeFile('results/profile-visibility.json',JSON.stringify({label:save.label,sourced,projection,measurements},null,2));
}finally{clearTimeout(fail);ws?.close();chrome.kill();await chromeLog.close().catch(()=>{});await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
