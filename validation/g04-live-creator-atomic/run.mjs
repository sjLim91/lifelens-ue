import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const profile=await fs.mkdtemp('/tmp/ll-g04-live-atlas-');
const base=process.env.SOAK_BASE||'http://127.0.0.1:8924';
const chrome=spawn(process.env.CHROME_BIN||'/tmp/chromium',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
let chromeLog='';chrome.stderr.on('data',s=>{chromeLog=(chromeLog+s).slice(-4000);});
let ws;
const fail=setTimeout(()=>{console.error('time limit');chrome.kill();process.exit(1)},180000);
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
const until=async(pred,n=200)=>{for(let i=0;i<n;i++){let got;try{got=await ev(pred);}catch(e){if(i===n-1)throw e;}if(got)return got;await delay(100);}throw Error('wait: '+pred+' '+JSON.stringify(await ev('window.__g02live?.status()??{href:location.href,page:document.body?.innerText?.slice(0,600),atomic:window.__qaCreatorAtomic,qaCreatorFailure:window.__qaCreatorFailure,secure:isSecureContext}'))+' '+JSON.stringify(failedResponses.slice(-5)));};
console.log('WS');await call('Runtime.enable');await call('Page.enable');await call('Network.enable');
console.log('protocol', await ev('location.href'));
const fixtures=JSON.parse(await fs.readFile('results/fixtures.json','utf8'));
const mode=process.env.PACK_MODE;assert(['stock','candidate','missing'].includes(mode));
await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
const proof=[],sha=x=>createHash('sha256').update(x).digest('hex');
const prefix='/?view=field&g04probe=1&qaliveatlas=1&terrain=adaptive-g02&g02pan=chunks&g02flora=cache&g02raster=worker&g02debounce=1&g02bitmap=1&g02motion=fast&g02decor=cache&g02seam=underlay&g04contact=soft&g04walk=bridge';
for(const scene of fixtures){
 await call('Page.navigate',{url:base+'/gesture-setup.html'});
 await until("location.pathname==='/gesture-setup.html' && document.readyState==='complete'");
 await ev(`new Promise((resolve,reject)=>{
  const request=indexedDB.open('LifeLensContinuingWorld',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('checkpoints',{keyPath:'key'});
  request.onerror=()=>reject(request.error);
  request.onsuccess=()=>{const db=request.result,tx=db.transaction('checkpoints','readwrite');
   tx.objectStore('checkpoints').put(${JSON.stringify(scene.record)});
   tx.oncomplete=()=>{db.close();resolve(true);};tx.onerror=()=>reject(tx.error);};
 })`);
 await call('Page.navigate',{url:base+prefix+(mode==='stock'?'':'&qaCreatorAtomic=1')});
 await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==="2"');
 await ev(`__g04ContactProbe.reset(${scene.cx},${scene.cy});__g04ContactProbe.qaLifeAdvance(${scene.replayMinutes});`);
 for(const [label,width,height] of [['portrait',412,915],['landscape',915,412]]){
  await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:2,mobile:true});
  const x=(scene.gridX/32-scene.cx-.5)*8,y=((scene.gridY/32-scene.cy-.5)-(scene.baseElevation-.5)*1.30/.77)*8;
  await ev(`globalThis.__qaLiveAtlas={};__g04ContactProbe.pose(3.15,${x},${y});`);
  const id=JSON.stringify(scene.id);
  console.log('G04_QA_FIELD_VIEW_TARGET '+JSON.stringify({label,scene:scene.label,id:scene.id,x,y,baseElevation:scene.baseElevation}));
  const body=await until(`(()=>{const a=window.__qaLiveAtlas?.[${id}],p=__g04ContactProbe?.status();return a&&p&&a.x>30&&a.x<p.buffer[0]-30&&a.y>a.h*.75&&a.y<p.buffer[1]-35?a:null;})()`);
  if(mode!=='stock')await until(`window.__qaCreatorAtomic===${JSON.stringify(mode==='candidate'?'creator':'stock')}`,280);
  await until('__g04ContactProbe.allAtlasReady()');
  await delay(500);
  const r=await ev(`(()=>{const p=__g04ContactProbe,s=p.status(),pts=[];for(let i=1;i<5;i++)for(let j=1;j<5;j++)pts.push(p.read(s.canvas.left+s.canvas.width*i/5,s.canvas.top+s.canvas.height*j/5));
   return {s,pts,body:__qaLiveAtlas[${id}],marker:p.markerProof().find(m=>m.kind==='resident'&&m.id===${id}),paint:window.__qaLifePaint?.[${id}],directive:p.qaLifeDirective(${id}),bundle:window.__qaCreatorAtomic??'stock',packFailure:window.__qaCreatorFailure??null,shownArt:window.__qaCreatorDrawn??null,core:p.sampleCore(),image:p.canvasImage(),ground:p.mappedGround()};})()`);
  assert.equal(r.s.world.minute,scene.minute,'QA core time advanced');
  assert(r.marker&&r.body,'target is not drawn in the live field');
  const known=scene.readOnlyAppearance.presentation, actual=r.directive;
  if(scene.group==='material'){
    assert(actual?.active&&actual.phase==='Interacting'&&actual.kind==='Civilization');
    assert.equal(actual.civilizationIntent,'Gather');
    assert.equal(actual.civilizationResourceNode,known.civilizationResourceNode);
    assert.equal(actual.civilizationMaterial,known.civilizationMaterial);
  }else assert.equal(actual?.physicalGoal,known.physicalGoal);
  assert.equal(r.body.pose,scene.label,'observed pose from actual directive: '+JSON.stringify(actual));
  assert.equal(r.bundle,mode==='candidate'?'creator':'stock');
  if(mode==='missing')assert(r.packFailure?.endsWith('unavailable wake-rig-adult-female-wrap.png'),r.packFailure);
  if(mode==='candidate')assert(r.shownArt?.licenseSource==='creator','creator source not used by actual renderer');
  else assert(!r.shownArt,'partial creator path leaked');
  assert(r.paint?.painted&&r.paint.pose===scene.label,'actual action sheet did not paint: '+JSON.stringify(r.paint));
  const bytes=Buffer.from(r.image.split(',')[1],'base64');
  await fs.writeFile('results/'+scene.label+'-'+label+'.png',bytes);
  proof.push({mode,scene:scene.label,orientation:label,id:scene.id,sex:scene.sex,minute:scene.minute,snapshot:scene.sha,canvas:r.s.buffer,core:sha(r.core),picks:r.pts,marker:r.marker,paint:r.paint,bundle:r.bundle,packFailure:r.packFailure,directive:r.directive,replay:[scene.replayFrom,scene.replayMinutes],body:r.body,screen:sha(bytes),ground:sha(Buffer.from(r.ground.split(',')[1],'base64'))});
 }
}
assert.equal(proof.length,4);
await fs.rm('results/fixtures.json');
await fs.writeFile('results/live-atlas-metadata.json',JSON.stringify(proof,null,2));
console.log('G04_CREATOR_ATOMIC_LIVE '+JSON.stringify(proof.map(({picks,...r})=>r)));
assert.deepEqual(errors,[]);
const intended=failedResponses.filter(s=>!s.url.endsWith('/favicon.ico'));
if(mode==='missing')assert(intended.length>0&&intended.every(s=>s.status===404&&new URL(s.url).pathname==='/qa-creator/wake-rig-adult-female-wrap.png'));
else assert.deepEqual(intended,[]);
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
