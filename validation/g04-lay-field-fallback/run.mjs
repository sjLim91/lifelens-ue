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
const targetPath='/field/lay-rig-adult-'+String(process.env.PACK_SEX).toLowerCase()+'.png';
const jobs=new Map(),errors=[],failedResponses=[],missingPaths=[];let id=0;
ws.onmessage=e=>{const x=JSON.parse(e.data);if(x.id){const p=jobs.get(x.id);jobs.delete(x.id);if(p)(x.error?p[1]:p[0])(x.error??x.result);}if(x.method==='Fetch.requestPaused'){
 const p=x.params,u=new URL(p.request.url);
 if(u.origin===base&&u.pathname===targetPath){
   missingPaths.push(u.pathname);
   void call('Fetch.fulfillRequest',{requestId:p.requestId,responseCode:404,responseHeaders:[{name:'Cache-Control',value:'no-store'},{name:'Content-Type',value:'image/png'}],body:''}).catch(e=>errors.push(e));
 }else void call('Fetch.continueRequest',{requestId:p.requestId}).catch(e=>errors.push(e));
}if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails);if(x.method==='Network.responseReceived'&&x.params.response.status>=400)failedResponses.push({url:x.params.response.url,status:x.params.response.status});};
const call=(method,params={})=>new Promise((res,rej)=>{jobs.set(++id,[res,rej]);ws.send(JSON.stringify({id,method,params}));});
const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
const until=async(pred,n=200)=>{for(let i=0;i<n;i++){let got;try{got=await ev(pred);}catch(e){if(i===n-1)throw e;}if(got)return got;await delay(100);}throw Error('wait: '+pred+' '+JSON.stringify(await ev('window.__g02live?.status()??{href:location.href,page:document.body?.innerText?.slice(0,600)}'))+' '+JSON.stringify(failedResponses.slice(-5)));};
console.log('WS');await call('Runtime.enable');await call('Page.enable');await call('Network.enable');
console.log('protocol', await ev('location.href'));
const fixtures=JSON.parse(await fs.readFile('results/fixtures.json','utf8'));
const mode=process.env.PACK_VIEW;assert(mode==='separated');
const layMode=process.env.WAKE_FIELD_MODE;assert(['lay','missing'].includes(layMode));
if(layMode==='missing')await call('Fetch.enable',{patterns:[{urlPattern:base+targetPath,requestStage:'Request'}]});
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
 await call('Page.navigate',{url:base+prefix+'&qaposture='+mode+'&qalayfield=1'});
 await until('window.__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==="2"');
 await ev(`__g04ContactProbe.reset(${scene.cx},${scene.cy});`);
 for(const [label,width,height] of [['landscape',915,412]]){
  await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:2,mobile:true});
  const x=(scene.gridX/32-scene.cx-.5)*8,y=(scene.gridY/32-scene.cy-.5)*8;
  await ev(`globalThis.__qaLiveAtlas={};__g04ContactProbe.pose(3.15,${x},${y});`);
  const id=JSON.stringify(scene.id);
   await until(`window.__qaLiveAtlas?.[${id}]?.pose&&window.__qaLiveAtlas?.[${id}]?.pose!=='sleep'`);
  if(layMode==='lay')await until('__g04ContactProbe.allAtlasReady()',350);
  else {
    for(let i=0;i<120&&!missingPaths.length;i++)await delay(60);
    assert(missingPaths.length>0&&missingPaths.every(x=>x===targetPath),'targeted animation file must be the only rejected path');
    await until('__g04ContactProbe.qaAtlasExcept('+JSON.stringify(targetPath)+')',350);
  }
  const series=await ev(`(async()=>{const q=__g04ContactProbe,frames=[],pictures=[];
    const indices=new Set([0,5,6,7,10,18,25,27,28,29,30,31,32,35,41]);
    const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(performance.now())));
    for(let n=0;n<42;n++){
      await frame();
      if(n===6)q.wakeAdvanceOne();else q.wakeDraw();
      const current=window.__qaLiveAtlas?.[${id}], resident=q.wakeResident(${id}), t=performance.now();
      frames.push({n,t,minute:q.status().world.minute,current,resident});
      if(indices.has(n))pictures.push({n,image:q.canvasImage().split(',')[1]});
    }
    return {frames,pictures};
  })()`);
  const {frames,pictures}=series;
  const shown=frames.map(x=>x.current?.wake).filter(Boolean);
  if(layMode==='lay'){assert(new Set(shown.map(x=>x.column)).size>=4,'lying intermediate frames not exercised');assert(shown.every((x,i)=>!i||x.column>=shown[i-1].column),'lay phase moved backwards');assert(!frames.at(-1).current.wake,'lay phase did not finish');}else assert.equal(shown.length,0);
  assert.equal(frames.length,42);assert(frames.every(f=>f.current&&f.resident?.id===scene.id));
  assert(frames.slice(0,6).every(f=>f.minute===scene.minute&&f.current.pose!=='sleep'));
  assert(frames.slice(6).every(f=>f.minute===scene.sleepMinute));
  const firstSleep=frames.findIndex(f=>f.current.pose==='sleep');
  assert(firstSleep>=6,'resident never visibly lay down in the actual field renderer');
  assert(frames.every(f=>f.resident.x===scene.gridX&&f.resident.y===scene.gridY),'Core resident drifted');
  if(layMode==='lay')assert(frames.slice(6).every(f=>f.current.wake?f.current.qaDraw==='lay':f.current.qaDraw==='reclined'),
    'non-reclined frame after actual sleep: '+JSON.stringify(frames.slice(6).filter(f=>!['lay','reclined'].includes(f.current.qaDraw)).map(f=>[f.n,f.current.qaDraw])));
  if(layMode==='missing')assert(frames.slice(6).every(f=>f.current.qaDraw==='reclined'),'old sleeping image must show without returning to idle');
  if(layMode==='lay')assert(shown.every(x=>Number.isFinite(x.scale)&&x.scale>=1&&x.scale<=1.417),'invalid lying projection scale');
  for(const {n,image} of pictures)await fs.writeFile('results/'+label+'-'+n+'.png',Buffer.from(image,'base64'));
  proof.push({layMode,id:scene.id,sex:scene.sex,firstSleep,label,initial:scene.minute,expected:scene.sleepMinute,initialGrid:[scene.gridX,scene.gridY],restingSites:scene.restingSites,frames});
 }
}
assert.equal(proof.length,1);
await fs.rm('results/fixtures.json');
await fs.writeFile('results/sleep-entry.json',JSON.stringify(proof,null,2));
console.log('G04_LIVE_LAY_PIXELS '+JSON.stringify(proof.map(x=>({id:x.id,sex:x.sex,firstSleep:x.firstSleep,layMode:x.layMode,lay:x.frames.map(f=>f.current.wake?.column??null),drawPaths:x.frames.map(f=>f.current.qaDraw),poses:x.frames.map(f=>f.current.pose),before:x.initial,after:x.expected,coreBefore:x.frames[5].resident,coreAfter:x.frames[6].resident,restingSites:x.restingSites}))));
assert.deepEqual(errors,[]);
assert.deepEqual(failedResponses.filter(s=>!s.url.endsWith('/favicon.ico')&&!(layMode==='missing'&&s.status===404&&new URL(s.url).pathname===targetPath)),[]);
if(layMode==='missing'){assert(failedResponses.some(s=>s.status===404&&new URL(s.url).pathname===targetPath));console.log("G04_LAY_EXACT_404 "+JSON.stringify(missingPaths));}
}finally{clearTimeout(fail);ws?.close();chrome.kill();await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
