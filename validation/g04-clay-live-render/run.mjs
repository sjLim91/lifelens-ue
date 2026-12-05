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
const action=process.env.ACTION_KIND;
assert(['wash','gather'].includes(action));
await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
await call('Page.navigate',{url:base+'/field-actions.html?action='+action});
console.log('후보 페이지 이동 성공');
await until("Boolean(window.__fieldActionSaves||window.__fieldActionError)",1200);
assert.equal(await ev('window.__fieldActionError??null'),null);
const key=JSON.stringify(action);
const save=await ev(`(()=>{const s=window.__fieldActionSaves[${key}];if(!s)return null;const {snapshotBase64,...meta}=s;return meta;})()`);
assert(save,'first day has no actual '+action);
console.log('관측한 행동 스냅샷 준비: '+action+' @ '+save.minute);
await ev(`new Promise((ok,bad)=>{
 const q=indexedDB.open('LifeLensContinuingWorld',1);
 q.onupgradeneeded=()=>q.result.createObjectStore('checkpoints',{keyPath:'key'});
 q.onerror=()=>bad(q.error);
 q.onsuccess=()=>{const db=q.result,tx=db.transaction('checkpoints','readwrite');
 tx.objectStore('checkpoints').put({...window.__fieldActionSaves[${key}],minute:window.__fieldActionSaves[${key}].loadedMinute});
 tx.oncomplete=()=>{db.close();ok(true)};tx.onerror=()=>bad(tx.error);};
})`);
console.log('격리 브라우저에 스냅샷 저장 성공');
await call('Page.navigate',{url:base+'/?view=field&g04probe=1&terrain=adaptive-g02&g02raster=worker&g02stable=1&g02shiftraster=1'});
await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
const placement=`__g04ContactProbe.pose(2.0,${(save.u-.5)*8},${(save.v-.5)*8})`;
await ev(`__g04ContactProbe.reset(${save.x},${save.y});${placement}`);
await until('__g04ContactProbe.allAtlasReady()');
assert.equal(await ev('__g04ContactProbe.status().world.minute'),save.loadedMinute);
if(action==='gather'){
  await ev('__g04ContactProbe.qaFirstDayActualStep()');
  assert.equal(await ev('__g04ContactProbe.status().world.minute'),save.minute);
}
await delay(900);
const actor=JSON.stringify(save.id);
await ev(`(()=>{
 window.__qaFieldActual=null;
 window.__qaFieldActionPaint=(ctx,r,f,x,y,h)=>{
   if(r.id!==${actor})return false;
   const p=r.presentation;
   window.__qaFieldActual={pose:f.pose,tool:!!f.tool,facing:f.facing,
    grid:[r.gridX,r.gridY],target:[p?.targetGridX,p?.targetGridY],
    present:!!p,phase:p?.phase,active:p?.active,kind:p?.kind,
    intent:p?.civilizationIntent,resource:!!p?.civilizationResourceNode,
    material:p?.civilizationMaterial,x,y,h};return false;
 };
 ${placement};
 return true;
})()`);
await until('window.__qaFieldActual');
const actual=await ev('window.__qaFieldActual');
console.log('G04 실제 현장 자세 '+JSON.stringify(actual));
const getView=()=>ev(`(()=>({status:__g04ContactProbe.status(),marker:__g04ContactProbe.markerProof().find(r=>r.kind==='resident'&&r.id===${actor}),core:__g04ContactProbe.sampleCore(),image:__g04ContactProbe.canvasImage(),test:window.__qaFieldContact??null,native:window.__qaFieldNativePaint??null}))()`);
const state=await getView();assert(state.marker&&state.status.world.minute===save.minute,'actual source person not in test field');
const hash=x=>createHash('sha256').update(x).digest('hex');
async function png(name,data){const bytes=Buffer.from(data.split(',')[1],'base64');await fs.writeFile('results/'+name+'.png',bytes);return hash(bytes);}
const baseline=await png('field-original',state.image);
await fs.writeFile('results/field-source.json',JSON.stringify({action,minute:save.minute,grid:save.grid,target:save.target,actual},null,2));
assert.equal(actual.pose,action,'Core 원본 동작과 복원 후 현장 표시가 다름');
assert.equal(actual.tool,false,'손 자세 시안은 실제 도구가 없는 경우만 검증');
// Exercise the same native art reader, same person and same wardrobe.
const sameRig=[];
for(const phase of [.16,.67]){
 await ev(`window.__qaFieldNativePaint=null;window.__qaFieldNativePhase={actor:${actor},action:${JSON.stringify(action)},phase:${phase}};
 ${placement};true`);
 await until(`window.__qaFieldNativePaint?.phase===${phase}&&window.__qaFieldNativePaint.calls.length`);
 const real=await getView();assert.deepEqual(real.marker,state.marker);assert.equal(real.core,state.core);
 assert.equal(real.status.world.minute,save.minute);
 assert.equal(real.native.action,action);
 assert(Math.abs(real.native.x-state.marker.x)<1e-9&&Math.abs(real.native.y-state.marker.y-6)<1e-9);
 const sha=await png('field-native-'+String(phase).replace('.','-'),real.image);
 sameRig.push({...real.native,sha});
}
await ev('window.__qaFieldNativePhase=null;true');
assert.deepEqual(sameRig[0].calls.map(v=>v.asset),sameRig[1].calls.map(v=>v.asset),'same resident changed stock atlas identity');
assert.notDeepEqual(sameRig[0].calls.map(v=>v.rect),sameRig[1].calls.map(v=>v.rect),'stock atlas did not vary by action phase');
await fs.writeFile('results/field-native-proof.json',JSON.stringify({action,minute:save.minute,sourceHash:hash(state.core),sameRig},null,2));
// Only the actual first-day resident with Core-confirmed empty-hand clay
// gather gets the opt-in screenshot comparison. Product artwork untouched.
assert.equal(action,'gather');
assert.deepEqual(actual.grid,[595,1130]);assert.deepEqual(actual.target,[594,1130]);
assert.equal(actual.facing,'S');
assert.equal(actual.material,'Clay');
const poses=JSON.parse(await fs.readFile('results/poses/receipt.json','utf8'));
const encoded=Object.fromEntries(await Promise.all(poses.poses.map(async receipt=>
 [receipt.name,{receipt,src:'data:image/png;base64,'+(await fs.readFile('results/poses/'+receipt.name+'.png')).toString('base64')}]))); 
await ev(`(async()=>{
  const source=${JSON.stringify(encoded)};
  window.__qaLayeredClay=Object.fromEntries(await Promise.all(Object.entries(source).map(async ([key,row])=>{
    const image=new Image();image.src=row.src;await image.decode();return [key,{...row,image}];
  })));
  return Object.keys(window.__qaLayeredClay).length;
})()`);
const clips=[];
for(const candidate of [false,true]){
 const result=await ev(`(async()=>{
   const canvas=Array.from(document.querySelectorAll('canvas')).find(c=>c.width>396&&c.height>500);
   if(!canvas)throw Error('missing live canvas');
   window.__qaLiveClayRows=[];
   window.__qaFieldNativePhase={actor:${actor},action:'gather',live:true,candidate:${candidate}};
   const mediaType=['video/webm;codecs=vp8','video/webm'].find(m=>MediaRecorder.isTypeSupported(m));
   if(!mediaType)throw Error('no live browser video encoder');
   // Only a 1:1 actor-area crop changes video size. Renderer stays at the
   // original mobile dimensions, pixel ratio, camera and world state.
   const crop=document.createElement('canvas');crop.width=306;crop.height=322;
   const pen=crop.getContext('2d');
   const stream=crop.captureStream(32);
   const recorder=new MediaRecorder(stream,{mimeType:mediaType});
   const chunks=[];
   recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
   const stopped=new Promise(ok=>recorder.onstop=ok);
   const started=performance.now();
   window.__qaClayEpoch=started;
   recorder.start();
   let draws=0;
   await new Promise(ok=>{
     const tick=()=>{
       ${placement};
       pen.drawImage(canvas,300,333,153,161,0,0,306,322);
       draws++;
       if(performance.now()-started<3460)requestAnimationFrame(tick);
       else ok(true);
     };
     requestAnimationFrame(tick);
   });
   recorder.stop();await stopped;
   for(const tr of stream.getTracks())tr.stop();
   const b64=await new Promise((yes,no)=>{
     const r=new FileReader();r.onload=()=>yes(r.result);r.onerror=no;
     r.readAsDataURL(new Blob(chunks,{type:mediaType}));
   });
   const rows=window.__qaLiveClayRows;
   delete window.__qaClayEpoch;
   window.__qaFieldNativePhase=null;
   return {rows,draws,b64,minute:__g04ContactProbe.status().world.minute,core:__g04ContactProbe.sampleCore(),
           marker:__g04ContactProbe.markerProof().find(r=>r.kind==='resident'&&r.id===${actor})}
 })()`);
 assert.equal(result.minute,save.minute);
 assert.equal(result.core,state.core);
 assert.deepEqual(result.marker,state.marker);
 assert(result.rows.length>=30,'too few actual rendered resident frames');
 const effective=result.rows.flatMap(r=>r.calls).filter(r=>r.candidate);
 if(candidate){
   const peak=effective.filter(r=>r.candidate.frame>=10&&r.candidate.frame<=13);
   assert(peak.length>=3,'not enough live contact');
   assert(Math.max(...peak.map(r=>r.candidate.pxError))<4);
 }else assert.equal(effective.length,0);
 const file='field-live-'+(candidate?'candidate':'stock')+'.webm';
 await fs.writeFile('results/'+file,Buffer.from(result.b64.split(',')[1],'base64'));
 delete result.b64;delete result.core;
 clips.push({candidate,file,...result});
}
await fs.writeFile('results/field-live-clay.json',JSON.stringify({seed:save.worldSeed,minute:save.minute,sourceHash:hash(state.core),clips},null,2));
assert.equal(errors.length,0,JSON.stringify(errors));
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
