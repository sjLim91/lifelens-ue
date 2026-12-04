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
const keyMode='radial';
const variant=process.env.BOUNDARY_VARIANT;
assert(['stock','repeat'].includes(variant));
const result=process.env.SOAK_RESULT||`results/soak-${mode}.json`;
const save=records.find(x=>x.label==='dry-ridge-window');
assert(save&&seconds>=15);
const metrics=(width,height)=>({width,height,deviceScaleFactor:2,mobile:true});
await call('Emulation.setDeviceMetricsOverride',metrics(412,915));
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
await call('Page.navigate',{url:base+(prefix+'&g02pigment=radial'+(variant==='repeat'?'&qag02repeat=1':'')+(keyMode==='overlay'?'&g02ground=detail':''))+'&g02motion=fast&g02decor=cache&g02seam=underlay'+({baseline:'',contact:'&g04contact=soft',walk:'&g04walk=bridge',integrated:'&g04contact=soft&g04walk=bridge'}[mode]??assert.fail('unknown condition'))});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(2.05,${(save.u-.5)*8},${(save.v-.5)*8})`);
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
const resultRows=[];let round=0;
await ev('__g04ContactProbe.zoomProfile()');
for(const delta of [-180,180,-180,180,-180,180,-180,180]){
 if(round===4)await ev('__g04ContactProbe.qaBoundaryAdvance(30)');
 round++;
 for(const side of [1,-1]){
  const p=await ev(`(()=>{
    const q=__g04ContactProbe,r=q.status().canvas;
    q.boundaryPan(${side}*7.995,0);
    for(const xy of [[.72,.48],[.73,.60],[.72,.39],[.68,.55],[.64,.43]]){
      const x=Math.round(r.left+r.width*xy[0]),y=Math.round(r.top+r.height*xy[1]);
      if(document.elementFromPoint(x,y)?.id==='worldCanvas')return {x,y};
    }
    return null;
  })()`);
  assert(p,'open canvas gesture point');
  await delay(200);
  await ev('window.__qaChunkCost=[];window.__llCameraStages=[]');
  await call('Input.dispatchMouseEvent',{type:'mouseWheel',x:p.x,y:p.y,deltaX:0,deltaY:delta});
  await delay(550);
  const checks=await ev('__g04ContactProbe.zoomProfile()');assert(checks.length>0,'wheel event never reached game');
  const world=await groundProof();
  await ev('__g04ContactProbe.pose(2.05,0,0)');await delay(450);
  const pinned=await groundProof();
  await ev('__g04ContactProbe.pose('+world.zoom+','+world.pan[0]+','+world.pan[1]+')');
  const costs=await ev('(()=>{const a=[window.__qaChunkCost,window.__llCameraStages];window.__qaChunkCost=null;window.__llCameraStages=null;return a;})()');
  resultRows.push(...checks.map(x=>({...x,side,delta,at:p,sessionCalls:costs[0],cameraStages:costs[1],world,pinned,round})));
 }
}
const candidates=resultRows.filter(x=>x.anchor&&x.centerBefore&&x.centerAfter&&x.centerBefore.some((c,i)=>c!==x.centerAfter[i]));
const resultObject={variant,keyMode,samples:resultRows,crossing:candidates};
await fs.writeFile(result,JSON.stringify(resultObject,null,2)+'\n');
console.log('G02_REVISIT_FRESHNESS '+JSON.stringify(resultObject));
assert(candidates.every(x=>x.sessionCalls?.some(z=>z.name==='terrainWindow'||z.name==='cachedFreshTraces')&&x.cameraStages?.some(z=>z[0]==='qaSessionRefresh')),'boundary cost is not attributed');
assert(candidates.every(x=>x.sessionCalls.filter(z=>z.entries!==undefined).every(z=>z.entries<=2)),'more than two windows retained');
assert(variant==='repeat'?candidates.some(x=>x.sessionCalls.some(z=>z.name==='terrainRepeatHit')):candidates.every(x=>x.sessionCalls.every(z=>z.name!=='terrainRepeatHit')),'repeat cache not exercised in the right mode');
assert(candidates.some(x=>x.world.minute===save.minute)&&candidates.some(x=>x.world.minute===save.minute+30),'real time change did not preserve actual crossing');
for(const minute of [save.minute,save.minute+30]){
 const xs=candidates.filter(x=>x.world.minute===minute);
 assert(xs[0].sessionCalls.some(z=>z.name==='terrainWindow'),'first real window must be cold in every minute');
 assert(variant!=='repeat'||xs.some(x=>x.sessionCalls.some(z=>z.name==='terrainRepeatHit')),'warm window not exercised')
}
assert(candidates.length>=1,'the exact chunk rebase was never exercised');
assert(candidates.some(x=>x.anchorResidualCells>30),'old local-coordinate measurement was not reproduced');
assert(candidates.every(x=>x.anchorWorldResidualCells<1),'real world-coordinate drift exceeded one grid cell at chunk seam');
assert.equal(errors.length,0,JSON.stringify(errors));
assert.equal(failedResponses.length,0,JSON.stringify(failedResponses));
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
