import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const scene=process.env.ROUTE_SCENE??'valley',args=['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-first-run'];
const base=process.env.SOAK_BASE??'http://127.0.0.1:8974', bin=process.env.CHROME_BIN??'/tmp/chromium';
const [save]=JSON.parse(await fs.readFile('results/'+scene+'.json','utf8'));
const wait=ms=>new Promise(r=>setTimeout(r,ms)), sha=x=>createHash('sha256').update(x).digest('hex');
const viewport=[[412,915],[915,412]], port=+(process.env.CDP_PORT??9407);
async function arm(flag){
 const profile=await fs.mkdtemp('/tmp/ll-g02-clean-');
 const chrome=spawn(bin,[...args,'--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
 let err='';chrome.stderr.on('data',b=>{if(err.length<3000)err+=b;});
 let ws;
 try{
  let page;for(let i=0;i<120&&!page;i++){
   try{page=(await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json())).find(p=>p.type==='page');}catch{}
   if(!page)await wait(100);
  }
  assert(page,err);
  ws=new WebSocket(page.webSocketDebuggerUrl);await once(ws,'open');
  const jobs=new Map(), errors=[];let seq=0;
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=jobs.get(m.id);if(p){jobs.delete(m.id);m.error?p[1](m.error):p[0](m.result);}}
    else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);};
  const c=(method,params={})=>new Promise((resolve,reject)=>{jobs.set(++seq,[resolve,reject]);ws.send(JSON.stringify({id:seq,method,params}));});
  const ev=async expression=>{const r=await c('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
  const until=async expression=>{for(let i=0;i<160;i++){try{if(await ev(expression))return;}catch{}await wait(125);}
   throw Error('준비 지연 '+expression+' '+JSON.stringify(await ev('window.__g02PinchProbe?.status()??document.body?.innerText?.slice(0,300)')));};
  const size=(i)=>c('Emulation.setDeviceMetricsOverride',{width:viewport[i][0],height:viewport[i][1],deviceScaleFactor:2,mobile:true});
  const touch=(type,touchPoints)=>c('Input.dispatchTouchEvent',{type,touchPoints});
  await c('Page.enable');await c('Runtime.enable');await size(0);
  await c('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  await c('Page.navigate',{url:base+'/gesture-setup.html'});
  await until("location.pathname==='/gesture-setup.html'&&document.readyState==='complete'");
  await ev(`new Promise((resolve,reject)=>{
   const request=indexedDB.open('LifeLensContinuingWorld',1);
   request.onupgradeneeded=()=>request.result.createObjectStore('checkpoints',{keyPath:'key'});
   request.onerror=()=>reject(String(request.error));
   request.onsuccess=()=>{const db=request.result,tx=db.transaction('checkpoints','readwrite');
    tx.objectStore('checkpoints').put(${JSON.stringify(save)});
    tx.oncomplete=()=>{db.close();resolve(true);};tx.onerror=()=>reject(String(tx.error));
   };
  })`);
  await c('Page.navigate',{url:base+'/?view=field&g02pinchprobe=1&terrain=adaptive-g02&g02pan=chunks&g02bitmap=1&g02raster=worker&g02stable=1&g02shiftraster=1&g02debounce=1&g02strips=1&g02dryedge=1&g02seam=underlay&g02pigment=radial&g02roots=1&g02cull=1&g02anchor='+flag});
  await until('__g02PinchProbe?.status().ready&&__g02PinchProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
  await ev(`__g02PinchProbe.reset(${save.x},${save.y})`);
  const replies=[];
  const worldBefore=await ev('__g02PinchProbe.status().world');
  const cellScale=await ev('__g02PinchProbe.cellScale');
  let gestureNo=0;
  for(const i of [0,1,0]){
   await size(i);await wait(300);
   for(let j=0;j<5;j++){
    const point=await ev(`(()=>{
     const r=__g02PinchProbe.status().canvas;
     for(const u of [.53,.44,.64])for(const v of [.49,.42,.6]){
      const x=Math.round(r.left+u*r.width),y=Math.round(r.top+v*r.height);
      if([-65,0,65].every(d=>document.elementFromPoint(x+d,y)?.id==='worldCanvas')&&__g02PinchProbe.read(x,y))return {x,y};
     }
     return null;
    })()`);
    assert(point,'visible ground at pinch center');
    const {x,y}=point, fingers=r=>[{x:x-r,y,id:1},{x:x+r,y,id:2}];
    const before=await ev(`__g02PinchProbe.read(${x},${y})`);
    const radius=gestureNo++%2?[44,39,34]:[34,39,44];
    await touch('touchStart',fingers(radius[0]));await wait(70);
    for(const r of radius.slice(1)){await touch('touchMove',fingers(r));await wait(90);}
    await touch('touchEnd',[]);await wait(100);
    const after=await ev(`__g02PinchProbe.read(${x},${y})`);
    assert(before&&after,'anchor should stay selectable');
    const drift=Math.max(Math.abs(before.x-after.x),Math.abs(before.z-after.z))*cellScale;
    replies.push(drift);
   }
  }
  const check=await ev('({world:__g02PinchProbe.status().world,samples:__g02PinchProbe.samples(),events:__g02PinchProbe.events()})');
  assert.equal(check.world.worldSeed,worldBefore.worldSeed);assert.equal(check.world.minute,worldBefore.minute);
  assert(check.events.filter(x=>x[1]&&x[2]==='touch').length>=90);
  assert.equal(errors.length,0,JSON.stringify(errors.slice(0,2)));
  const samples=check.samples.filter(r=>r.zoomAfter!==r.zoomBefore);
  const fast=samples.filter(r=>r.path==='한 번'),retried=samples.filter(r=>r.path==='재확인');
  assert(samples.length>=20);
  assert.equal(fast.every(r=>r.draws===1),true);
  const gate=Object.fromEntries(['forecast','within','followResidents','closeupWasActive','occluded','hidden','hadPoint'].map(k=>[k,samples.filter(r=>r[k]).length]));
  console.log('G02_CLEAN_ANCHOR_GATES '+JSON.stringify({flag,scene,samples:samples.length,fast:fast.length,retried:retried.length,gate}));
  assert(flag==='1'?fast.length>=Math.ceil(samples.length*.65):fast.length===0,'affine fast path not exercised enough within the supported zoom range');
  const q=(a,p=.95)=>a.slice().sort((x,y)=>x-y)[Math.ceil(p*a.length)-1];
  return {flag,scene,events:check.events.length,angles:samples.length,fast:fast.length,retried:retried.length,
   maxCells:q(replies,1),p95Cells:q(replies),drawP95:q(samples.map(r=>r.draws)),inputP95:q(samples.map(r=>r.ms))};
 }finally{ws?.close();chrome.kill();await Promise.race([once(chrome,'exit'),wait(1500)]).catch(()=>{});await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
}
const arms=[];
for(const flag of (process.env.ORDER??'01'))arms.push(await arm(flag));
assert(arms.length===2);
await fs.writeFile('results/clean-anchor-'+scene+'.json',JSON.stringify(arms,null,2));
console.log('G02_CLEAN_ANCHOR '+JSON.stringify(arms));
const test=arms.find(x=>x.flag==='1'),baseArm=arms.find(x=>x.flag==='0');
assert(test.maxCells<=Math.max(.55,baseArm.maxCells+.1),'pinch does not preserve the actual ground anchor');
