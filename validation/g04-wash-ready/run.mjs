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
const fail=setTimeout(()=>{console.error('time limit');chrome.kill();process.exit(1)},(Number(process.env.SOAK_SECONDS||605)+360)*1000);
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
const call=(method,params={})=>new Promise((res,rej)=>{
 const request=++id,label=method==='Runtime.evaluate'?method+': '+String(params.expression).slice(0,88):method;
 const timeout=setTimeout(()=>{jobs.delete(request);rej(Error('CDP 응답 시간 초과: '+label));},12000);
 jobs.set(request,[v=>{clearTimeout(timeout);res(v);},e=>{clearTimeout(timeout);rej(e);}]);
 ws.send(JSON.stringify({id:request,method,params}));
});
const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
const until=async(pred,n=200)=>{for(let i=0;i<n;i++){let got;try{got=await ev(pred);}catch(e){if(i===n-1||String(e).includes('CDP 응답 시간 초과'))throw e;}if(got)return got;await delay(100);}throw Error('wait: '+pred+' '+JSON.stringify(await ev('window.__g02live?.status()??{href:location.href,page:document.body?.innerText?.slice(0,600)}'))+' '+JSON.stringify(failedResponses.slice(-5)));};
console.log('WS');await call('Runtime.enable');await call('Page.enable');await call('Network.enable');
console.log('protocol', await ev('location.href'));
const seed=process.env.QA_SEED;
await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
await call('Page.navigate',{url:base+'/field-actions.html?seed='+seed+'&before='+(process.env.QA_BEFORE||0)});
await until("Boolean(window.__qaOther||window.__qaOtherError)",1800);
assert.equal(await ev('window.__qaOtherError??null'),null);
const p=await ev('(({state,...meta})=>meta)(window.__qaOther)');
console.log('실제 월드 검사 지점 '+JSON.stringify(p));
await ev(`new Promise((ok,bad)=>{
 const q=indexedDB.open('LifeLensContinuingWorld',1);
 q.onupgradeneeded=()=>q.result.createObjectStore('checkpoints',{keyPath:'key'});
 q.onerror=()=>bad(q.error);
 q.onsuccess=()=>{const db=q.result,t=db.transaction('checkpoints','readwrite');
 t.objectStore('checkpoints').put({...window.__qaOther.state,minute:${p.before}});
 t.oncomplete=()=>{db.close();ok(true)};t.onerror=()=>bad(t.error)};
})`);
await call('Page.navigate',{url:base+'/?view=field&g04probe=1&terrain=adaptive-g02&g02raster=worker&g02stable=1&g02shiftraster=1&qaWashReady='+(process.env.QA_WASH_READY||'0')});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(seed));
await ev(`__g04ContactProbe.reset(${p.x},${p.y});__g04ContactProbe.pose(2.0,${(p.u-.5)*8},${(p.v-.5)*8})`);
await until('__g04ContactProbe.allAtlasReady()');
assert.equal(await ev('__g04ContactProbe.status().world.minute'),p.before);
const actor=JSON.stringify(p.actor);
const out=await ev(`(async()=>{
 const probe=__g04ContactProbe,notes=[];let latest=null,capture=null,last=null,clip=null,best=null;

 window.__qaLiveClayRows=[];
 window.__qaFieldNativePhase={actor:${actor},action:'wash',live:true,candidate:false};
 window.__qaFieldActionPaint=(_c,r,f,x,y,h)=>{
  if(r.id!==${actor})return false;const a=r.presentation;
  latest={pose:f.pose,facing:f.facing,tool:!!f.tool,sex:r.sex,stage:r.lifeStage,grid:[r.gridX,r.gridY],
   target:[a?.targetGridX,a?.targetGridY],directNaturalWater:!!a?.directNaturalWaterSource,designated:!!a?.designatedSanitationSite,active:a?.active,x,y,h};
  return false;
 };
 const source=Array.from(document.querySelectorAll('canvas')).find(c=>c.width>396&&c.height>500);
 if(!source)throw Error('실제 현장 캔버스를 찾지 못했습니다');
 const crop=document.createElement('canvas');crop.width=306;crop.height=322;
 const pen=crop.getContext('2d'),stream=crop.captureStream(25),recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8'});
 const bits=[];recorder.ondataavailable=e=>{if(e.data.size)bits.push(e.data)};
 const closed=new Promise(ok=>recorder.onstop=ok),started=performance.now();
 recorder.start();probe.qaClaySpeed(true);
 await new Promise((ok,reject)=>{
  const draw=()=>{try{
   const elapsed=performance.now()-started,s=probe.status();
   if(latest){
    const key=JSON.stringify([s.world.minute,latest]);if(key!==last){notes.push({ms:elapsed,minute:s.world.minute,...latest});last=key;}
    const left=Math.max(0,Math.min(source.width-153,latest.x-76)),top=Math.max(0,Math.min(source.height-161,latest.y-105));
    pen.drawImage(source,left,top,153,161,0,0,306,322);
    if(!capture&&latest.pose==='wash'&&latest.directNaturalWater&&!latest.designated){
      capture={image:probe.canvasImage(),crop:crop.toDataURL(),marker:probe.markerProof().find(v=>v.kind==='resident'&&v.id===${actor}),
       at:{...latest,minute:s.world.minute},targetGeometry:window.__qaWashPoint??null};
    }
   }
   if(elapsed<6700)requestAnimationFrame(draw);else ok();
   }catch(e){reject(e);}
  };requestAnimationFrame(draw);
 });
 const final=probe.status();probe.qaClaySpeed(false);recorder.stop();await closed;
 for(const t of stream.getTracks())t.stop();
 clip=await new Promise((yes,no)=>{const r=new FileReader();r.onload=()=>yes(r.result);r.onerror=no;r.readAsDataURL(new Blob(bits,{type:recorder.mimeType}));});
 return{capture,clip,notes,final,video:recorder.mimeType,native:window.__qaLiveClayRows,ready:window.__qaObservedActionReady??[]};
})()`);
if(out.capture){
 for(const n of ['image','crop'])if(out.capture[n]){await fs.writeFile('results/field-other-'+n+'.png', Buffer.from(out.capture[n].split(',')[1],'base64'));delete out.capture[n];}
}
await fs.writeFile('results/field-wash-real.webm',Buffer.from(out.clip.split(',')[1],'base64'));delete out.clip;
await fs.writeFile('results/field-wash-rig.json',JSON.stringify({plan:p,prewarm:process.env.QA_WASH_READY||'0',...out},null,2));
console.log('G04_WASH '+JSON.stringify({seed,plan:p.target,observed:out.capture?.at,ground:out.capture?.targetGeometry&&{waterKind:out.capture.targetGeometry.waterKind,depth:out.capture.targetGeometry.waterProof?.sourceDepth,nearest:out.capture.targetGeometry.waterProof?.nearest},draws:out.native.length,until:out.final.world.minute}));
assert(out.capture&&out.capture.at.directNaturalWater&&out.native.some(e=>e.calls?.length>0),
    'natural water wash not rendered in native clock observation');
assert.equal(errors.length,0,JSON.stringify(errors));
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}