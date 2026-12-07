import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const scene=process.env.ROUTE_SCENE??'valley',args=['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-first-run'];
const base=process.env.SOAK_BASE??'http://127.0.0.1:8974', bin=process.env.CHROME_BIN??'/tmp/chromium';
const [save]=JSON.parse(await fs.readFile((process.env.FIXTURE_PATH??('../clean-g02-release/results/'+scene+'.json')),'utf8'));
const wait=ms=>new Promise(r=>setTimeout(r,ms)), sha=x=>createHash('sha256').update(x).digest('hex');
const viewport=[[412,915],[915,412]];
async function arm(flag){
 const profile=await fs.mkdtemp('/tmp/ll-g02-clean-');
 const chrome=spawn(bin,[...args,'--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
 let err='';chrome.stderr.on('data',b=>{if(err.length<3000)err+=b;});
 let ws;
 try{
  let page;for(let i=0;i<300&&!page;i++){
   try{const port=Number((await fs.readFile(profile+'/DevToolsActivePort','utf8')).split('\n')[0]);if(port)page=(await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(2000)}).then(r=>r.json())).find(p=>p.type==='page');}catch{}
   if(!page)await wait(100);
  }
  assert(page,err);
  ws=new WebSocket(page.webSocketDebuggerUrl);await once(ws,'open');
  const jobs=new Map(), errors=[];let seq=0;
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=jobs.get(m.id);if(p){jobs.delete(m.id);m.error?p[1](m.error):p[0](m.result);}}
    else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);};
  const c=(method,params={})=>new Promise((resolve,reject)=>{jobs.set(++seq,[resolve,reject]);ws.send(JSON.stringify({id:seq,method,params}));});
  const ev=async expression=>{const r=await c('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
  const until=async expression=>{for(let i=0;i<55;i++){try{if(await ev(expression))return;}catch{}await wait(125);}
   throw Error('준비 지연 '+expression+' '+JSON.stringify({page:await ev('({body:document.body?.innerText?.slice(0,350), stats:{events:window.__fieldFrames?.touch,count:window.__fieldFrames?.spans?.length,ground:!!window.__fieldFrames?.ground,buttons:[...document.querySelectorAll(\".time-speed-control button\")].map(b=>[b.title,b.disabled,b.getAttribute(\"aria-pressed\")]),draw:window.__fieldFrames?.src},html:document.body?.innerHTML?.slice(0,160),url:location.href})'),errors:errors.slice(0,3),err:err.slice(0,1500)}));};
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
  await c('Page.addScriptToEvaluateOnNewDocument',{source:`{
    const p=CanvasRenderingContext2D.prototype, clear=p.clearRect, draw=p.drawImage;
    let active=false,painted=false;
    const stats=window.__fieldFrames={spans:[],touch:0,long:[],resizes:0};
    p.clearRect=function(x,y,w,h){
      const r=Reflect.apply(clear,this,arguments);
      if(this.canvas.id==='worldCanvas'&&x===0&&y===0&&w===this.canvas.width&&h===this.canvas.height&&!active){
       active=true;painted=false;const start=performance.now();
       queueMicrotask(()=>{if(painted)stats.spans.push([start,performance.now()]);active=false;});
      }
      return r;
    };
    p.drawImage=function(src){
     const r=Reflect.apply(draw,this,arguments);
     if(active&&this.canvas.id==='worldCanvas'){
      if(!painted)stats.src=[src?.constructor?.name,src?.width,src?.height,this.canvas.width,this.canvas.height];
      if(src instanceof HTMLCanvasElement&&src.width===this.canvas.width&&src.height===this.canvas.height)stats.ground=src;
      painted=true;
     }
     return r;
    };
    const observer=new MutationObserver(()=>{
      const p=document.querySelector('button[title="일시정지"]:not(:disabled)');
      const g=document.querySelector('.isometric-view-switch:not(:disabled)');
      if(p&&g){observer.disconnect();p.click();}
    });
    observer.observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled']});
    for(const n of ['pointerdown','pointermove','pointerup','pointercancel'])window.addEventListener(n,e=>{
      if(e.isTrusted&&e.pointerType==='touch'&&e.target?.id==='worldCanvas')stats.touch++;
    },true);
    window.addEventListener('resize',()=>stats.resizes++);
    new PerformanceObserver(l=>{for(const e of l.getEntries())stats.long.push([e.startTime,e.duration]);}).observe({type:'longtask'});
  }`});
  const inspect=`(()=>{
   const root=document.querySelector('.world-overlay');
   const k=root&&Object.keys(root).find(k=>k.startsWith('__reactFiber$'));
   for(let f=k?root[k]:null;f;f=f.return){
    const o=f.memoizedProps?.snapshot;
    if(o?.world?.worldSeed&&o.camera&&o.terrain?.available){
     const x=o.camera.centerChunkX,y=o.camera.centerChunkY,c=o.terrain.chunks.find(q=>q.x===x&&q.y===y);
     return {x,y,zoom:o.camera.zoom,pan:[o.camera.panX,o.camera.panZ],seed:o.world.worldSeed,minute:o.world.minute,biome:c?.biome,
      centerWater:c?.waterKind,water:o.terrain.chunks.filter(t=>t.waterKind&&t.waterKind!=='None').length,n:o.terrain.chunks.length};
    }
   }return null;
  })()`;
  const orient=Number(process.env.ORIENTATION??1);
  await c('Emulation.setDeviceMetricsOverride',{width:1440,height:960,deviceScaleFactor:1,mobile:false});
  await c('Page.navigate',{url:base+'/?view=field&terrain=adaptive-g02&g02pan=chunks&g02bitmap=1&g02raster=worker&g02stable=1&g02shiftraster=1&g02debounce=1&g02strips=1&g02dryedge=1&g02seam=underlay&g02pigment=radial&g02roots=1&g02motion=fast&g02decor=cache'+'&g02revisit=1&g02pendingpattern='+'edge&g02canopy='+(['0','fit','dry-fit'][Number(process.env.G02_CANOPY_FIT??0)])+(process.env.CONTACT_MODE==='2'?'&g02facilityground=worn':process.env.CONTACT_MODE==='1'||process.env.CONTACT_MODE==='3'?'&g02facilityground=contact':'')+(process.env.CONTACT_MODE==='3'?'&g02campsight=1':'')});
  await until(`!!(${inspect})&&document.querySelector('button[title=일시정지]')?.getAttribute('aria-pressed')==='true'&&!!window.__fieldFrames.ground`);
  await size(orient);await wait(500);
  if(process.env.REACH_TARGET==='1'){
   const goal=[save.x,save.y];
   let at=await ev(inspect),visited=new Set();
   for(let i=0;i<60&&(at.x!==goal[0]||at.y!==goal[1]);i++){
    const start=await ev(`(()=>{const r=document.getElementById('worldCanvas').getBoundingClientRect();
      return {x:r.left+r.width*.51,y:r.top+r.height*.5,w:r.width,h:r.height};
    })()`);
    const clamp=(x,v)=>Math.max(-v,Math.min(v,x));
    const tile=Math.min(start.w*.49,start.h*.35)*at.zoom;
    const dx=clamp((at.x-goal[0])*tile*.9,start.w*.29);
    const dy=clamp((at.y-goal[1])*tile*.77*.84,start.h*.26);
    const p=(v)=>({x:Math.round(start.x+dx*v),y:Math.round(start.y+dy*v),id:1});
    const visible=await ev(`document.elementFromPoint(${p(0).x},${p(0).y})?.id==='worldCanvas'`);
    assert(visible,'현장 터치 시작점이 화면에 가려짐');
    await touch('touchStart',[p(0)]);await wait(50);
    await touch('touchMove',[p(.45)]);await wait(70);
    await touch('touchMove',[p(1)]);await wait(70);
    await touch('touchEnd',[]);await wait(180);
    at=await ev(inspect);
    visited.add(at.x+':'+at.y);
   }
   console.log('G02_NATIVE_ROUTE '+JSON.stringify({scene,goal,last:at,visited:visited.size}));
   assert.equal(at.x,goal[0],'현장 가로 좌표 불일치');
   assert.equal(at.y,goal[1],'현장 세로 좌표 불일치');
   await wait(850);
   
  }
  const initial=await ev(inspect);
  assert.equal(String(initial.seed),String(save.worldSeed));
  console.log('G02_CLEAN_LOCATION '+JSON.stringify({scene,fixture:[save.x,save.y],observed:initial}));
  assert.equal(initial.minute,save.minute,'검사 시작 시각과 저장 fixture 불일치');
  const frames=[];
  for(const pick of ['wide','near']){
   if(pick==='near'){
    const {x,y}=await ev(`(()=>{const r=document.getElementById('worldCanvas').getBoundingClientRect();return {x:Math.round(r.left+r.width*.5),y:Math.round(r.top+r.height*.5)}})()`);
    const f=d=>[{x:x-d,y,id:1},{x:x+d,y,id:2}];
    await touch('touchStart',f(35));await wait(60);
    await touch('touchMove',f(48));await wait(90);
    await touch('touchMove',f(68));await wait(90);
    await touch('touchEnd',[]);
   }
   // Static camera and paused clock still allow the terrain worker to finish an
   // exact raster. Do not compare a provisional layer to a final layer.
   await wait(1250);
   const samples=[];
   let ground,stable=0,previous=null;
   for(let i=0;i<28&&stable<5;i++){
    await wait(260);
    const g=await ev('__fieldFrames.ground?.toDataURL()');
    if(!g||g.length<=10000){stable=0;previous=null;continue;}
    const h=sha(g);samples.push(h);
    stable=h===previous?stable+1:1;previous=h;ground=g;
   }
   assert(stable===5&&ground,'settled terrain layer required before comparing');
   const pose=await ev(inspect);
   assert.equal(pose.minute,save.minute);
   const screenshot=await ev("document.getElementById('worldCanvas').toDataURL()");
   assert(screenshot.length>10000);
   const filename=scene+'-'+pick+'.png';
   await fs.writeFile(filename,Buffer.from(screenshot.split(',')[1],'base64'));
   await fs.writeFile(scene+'-'+pick+'-ground.png',Buffer.from(ground.split(',')[1],'base64'));
   const sightline=await ev("performance.getEntriesByName('g02-camp-sightline').length");
   frames.push({pick,filename,pose,hash:sha(screenshot),ground:sha(ground),groundSeries:samples,sightline});
  }
  assert(frames[1].pose.zoom>1.5);
  assert.equal(errors.length,0);
  await fs.writeFile(scene+'-result.json',JSON.stringify({initial,frames},null,2));
  console.log('LIFELENS_NATURAL_SETTLEMENT '+JSON.stringify({scene,frames}));
 }finally{ws?.close();chrome.kill();await Promise.race([once(chrome,'exit'),wait(1500)]).catch(()=>{});await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
}
await arm('default');
