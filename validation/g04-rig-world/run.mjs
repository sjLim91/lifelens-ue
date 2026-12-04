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
const dry=JSON.parse(await fs.readFile('results/g02-directional-relief-saves-local.json','utf8'));
const records=JSON.parse(await fs.readFile('results/core-landscape-saves.json','utf8'));

const mode=process.env.SOAK_MODE||'baseline';
const seconds=Number(process.env.SOAK_SECONDS||605);
const result=process.env.SOAK_RESULT||`results/soak-${mode}.json`;
const save=records.find(x=>x.label===(process.env.SOAK_SCENE||'ridge'));
assert(save&&seconds>=15);
const metrics=(width,height)=>({width,height,deviceScaleFactor:2,mobile:true});
await call('Emulation.setDeviceMetricsOverride',metrics(412,915));
await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
await call('Page.addScriptToEvaluateOnNewDocument',{source:'window.__g02RockSlices=[];window.__g02MemoAccounting={hit:0,miss:0};'});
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
await call('Page.navigate',{url:base+(mode==='sync'?prefix.replace('&g02raster=worker&g02debounce=1&g02bitmap=1',''):prefix)+'&g02motion=fast'+(mode==='fast-bridge'?'&g04walk=bridge':'')+'&g02decor=cache'+'&g02seam=underlay'+'&g04contact=soft'});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
await ev(`__g04ContactProbe.reset(${save.x},${save.y});__g04ContactProbe.pose(2.05,${(save.u-.5)*8},${(save.v-.5)*8})`);
await until('__g04ContactProbe.allAtlasReady()');
await delay(400);
const state0=await ev('__g04ContactProbe.status()');
assert(state0.world.minute>=save.minute&&state0.world.minute-save.minute<=24);

const synthetic=await ev(`(async()=>{
 const {FieldResidentMotion}=await import('/src/render/field-resident-presentation.ts');
 const make=(target=4)=>({id:'render-contract',hasPosition:true,presentation:{active:true,phase:'Moving',hasTargetGrid:true,targetGridX:target,targetGridY:0}});
 const inactive={...make(),presentation:{active:false,phase:'Idle'}};
 const start=(enabled,r=make())=>{const m=new FieldResidentMotion(enabled);m.frame(r,0,0,0);m.frame(r,1,0,100);return m;};
 const b=start(true),l=start(false),stop=start(true),end=start(true,make(1)),jump=start(true);
 return {bridge:b.frame(make(),1,0,530).pose,default:l.frame(make(),1,0,530).pose,
   expiry:b.frame(make(),1,0,651).pose,stopped:stop.frame(inactive,1,0,450).pose,
   reached:end.frame(make(1),1,0,450).pose,teleport:jump.frame(make(),11,0,200).pose};
})()`);
assert.deepEqual(synthetic,{bridge:'walk',default:'idle',expiry:'idle',stopped:'idle',reached:'idle',teleport:'idle'});
console.log(JSON.stringify({event:'RESIDENT_WALK_GUARDS',...synthetic}));
await ev('__g04ContactProbe.startResidentTrace()');
for(let elapsed=0;elapsed<seconds;elapsed+=5)await delay(5000);
const report=await ev('__g04ContactProbe.stopResidentTrace()');
assert(Array.isArray(report.rows)&&report.rows.length>10, 'missing resident render trace');
assert.equal(errors.length,0,JSON.stringify(errors));
assert.equal(failedResponses.length,0,JSON.stringify(failedResponses));
const by=new Map();
for(const row of report.rows){
 const [id]=row;
 if(!by.has(id))by.set(id,[]);
 by.get(id).push(row);
}
const dirs=['E','SE','S','SW','W','NW','N','NE'];
const summarize=rows=>{
 let observed=0,directed=0,opposite=0,moving=0,holdIdle=0,walk=0,staleWalk=0,staleWalk650=0,activeTarget=0,idleWithTarget=0;
 const gap=[],walkSpan=[];
 let anchor=null,lastMove=null;
 for(let i=0;i<rows.length;i++){
  const [,t,mt,minute,x,y,phase,active,pose,facing,step,hasTarget]=rows[i];
  if(phase==='Moving'&&active){moving++;if(pose==='idle')holdIdle++;}
  if(phase==='Moving'&&active&&hasTarget){activeTarget++;if(pose==='idle')idleWithTarget++;}
  if(pose==='walk')walk++;
  if(i){
   const [,prevT,,prevMinute,px,py]=rows[i-1],dx=x-px,dy=y-py,dist=Math.hypot(dx,dy);
   if(dist>.025&&dist<=3&&t-prevT<=5000){
    observed++;
    if(lastMove!==null)gap.push(t-lastMove);
    if(anchor!==null)walkSpan.push(anchor);
    anchor=null;lastMove=t;
    const expect=dirs[(Math.round(Math.atan2(dy,dx)*4/Math.PI)+8)%8];
    if(pose==='walk'&&facing===expect)directed++;
    if(pose==='walk'&&facing===dirs[(dirs.indexOf(expect)+4)%8])opposite++;
   }
  }
  if(lastMove!==null&&pose==='walk'&&t-lastMove>500)staleWalk++;
  if(lastMove!==null&&pose==='walk'&&t-lastMove>650)staleWalk650++;
  if(lastMove!==null&&pose==='walk'&&t-lastMove<1000)anchor=t-lastMove;
 }
 const pct=(a,p)=>a.length?[...a].sort((x,y)=>x-y)[Math.floor((a.length-1)*p)]:null;
 return {samples:rows.length,observed,directed,opposite,moving,holdIdle,walk,staleWalk,staleWalk650,activeTarget,idleWithTarget,observationGapMedian:pct(gap,.5),observationGapP95:pct(gap,.95),walkSpanMedian:pct(walkSpan,.5)};
};
const summary=[...by.values()].map(summarize);
console.log(JSON.stringify({event:'RESIDENT_WORLD_MOTION',mode,minuteStart:report.start,minuteEnd:report.end,summary}));
await fs.writeFile(result,JSON.stringify({mode,summary,...report},null,2)+'\n');
}finally{clearTimeout(fail);ws?.close();chrome.kill();await chromeLog.close().catch(()=>{});await fs.rm(profile,{recursive:true,force:true,maxRetries:8,retryDelay:100}).catch(()=>{});}
