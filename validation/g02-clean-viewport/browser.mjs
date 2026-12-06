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
   throw Error('준비 지연 '+expression+' '+JSON.stringify(await ev('window.__g04ContactProbe?.status()??document.body?.innerText?.slice(0,300)')));};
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
  await c('Page.navigate',{url:base+'/?view=field&g04probe=1&terrain=adaptive-g02&g02pan=chunks&g02bitmap=1&g02raster=worker&g02stable=1&g02shiftraster=1&g02debounce=1&g02strips=1&g02dryedge=1&g02seam=underlay&g02pigment=radial&g02roots=1&g02cull='+flag});
  await until('__g04ContactProbe?.status().ready&&__g04ContactProbe.status().world.worldSeed==='+JSON.stringify(save.worldSeed));
  await ev(`__g04ContactProbe.reset(${save.x},${save.y})`);
  const frames=[];
  for(const i of [0,1,0]){
   await size(i);
   for(const [zoom,x,y] of [[.88,0,0],[2.3,3.45,-2.6],[3.2,-5.2,4.1]]){
    await ev(`__g04ContactProbe.pose(${zoom},${x},${y})`);
    await until('!!__g04ContactProbe.mappedGround()');
    let previous=-1,quiet=0;
    for(let attempt=0;attempt<45&&quiet<4;attempt++){
     await wait(210);
     const w=await ev('__g04ContactProbe.workerInfo()');
     assert(w&&!w.unavailable,'worker path must be available');
     quiet=!w.busy&&w.pending===0&&w.ready===0&&w.applied===previous?quiet+1:0;
     previous=w.applied;
    }
    assert.equal(quiet,4,'settled ground could not be established');
    const frame=await ev(`(()=>{
     const p=__g04ContactProbe,s=p.status(),b=s.canvas,positions=[];
     for(let y=1;y<=5;y++)for(let x=1;x<=5;x++)positions.push(p.read(b.left+b.width*x/6,b.top+b.height*y/6));
     return {png:p.mappedGround(),core:p.sampleCore(),positions,seed:s.world.worldSeed,minute:s.world.minute,center:[s.centerX,s.centerY],viewport:s.buffer};
    })()`);
    assert.deepEqual(frame.center,[save.x,save.y]);assert.equal(frame.minute,save.minute);
    frames.push({...frame,png:sha(frame.png),core:sha(frame.core)});
   }
  }
  await ev('__g04ContactProbe.pose(.88,0,0);__g04ContactProbe.beginMotion()');
  for(let i=0;i<8;i++){
   if(i===4||i===7){await size(i===4?1:0);await wait(550);}
   const {canvas:b}=await ev('__g04ContactProbe.status()');
   const x=Math.round(b.left+b.width*.53),y=Math.round(b.top+b.height*.51);
   const point=(off,vertical)=>({x:x+(vertical?0:off),y:y+(vertical?off:0),id:1});
   await touch('touchStart',[point(0,i%2)]);
   for(const step of [9,23,41,58]){
    await wait(55);await touch('touchMove',[point((i%4<2?1:-1)*step,i%2)]);
   }
   await touch('touchEnd',[]);await wait(120);
  }
  const m=await ev('__g04ContactProbe.endMotion()');
  assert(m.events.filter(x=>x[1]&&x[2]==='touch').length>=36);
  assert.equal(errors.length,0,JSON.stringify(errors.slice(0,2)));
  const culled=await ev('globalThis.__g02CleanCulled??0');
  assert(flag==='1'?culled>0:culled===0,'candidate culling must be exercised only with the flag enabled');
  return {flag,frames,events:m.events.length,culled,raf:m.raf.length,elapsed:m.elapsed,scene};
 }finally{ws?.close();chrome.kill();await Promise.race([once(chrome,'exit'),wait(1500)]).catch(()=>{});await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
}
const arms=[];
for(const flag of (process.env.ORDER??'01'))arms.push(await arm(flag));
assert(arms.length===2);
assert.deepEqual(arms[0].frames,arms[1].frames,'actual rendered ground, Core, and picked coordinates must match');
await fs.writeFile('results/clean-'+scene+'.json',JSON.stringify(arms,null,2));
console.log('G02_CLEAN_VIEWPORT '+JSON.stringify({scene,frames:arms[0].frames.length,coordinates:arms[0].frames.length*25,events:arms.map(r=>r.events),culled:arms.map(r=>r.culled),matched:true}));
