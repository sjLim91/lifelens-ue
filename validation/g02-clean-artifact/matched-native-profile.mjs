import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

const scene=process.env.ROUTE_SCENE??'valley',args=['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--no-first-run'];
const base=process.env.SOAK_BASE??'http://127.0.0.1:8974', bin=process.env.CHROME_BIN??'/tmp/chromium';
const [save]=JSON.parse(await fs.readFile((process.env.FIXTURE_PATH??('../clean-g02-release/results/'+scene+'.json')),'utf8'));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const viewport=[[412,915],[915,412]];
async function arm(){
 const profile=await fs.mkdtemp('/tmp/ll-g02-clean-');
 const chrome=spawn(bin,[...args,'--remote-debugging-pipe','--user-data-dir='+profile,'about:blank'],
   {stdio:['ignore','ignore','pipe','pipe','pipe']});
 let err='',buffer='',sessionId,seq=0;
 chrome.stderr.on('data',b=>{if(err.length<3000)err+=b;});
 const jobs=new Map(),errors=[];
 const fail=e=>{for(const p of jobs.values()){clearTimeout(p.timer);p.reject(e);}jobs.clear();};
 chrome.once('error',fail);
 chrome.once('exit',(code,signal)=>fail(Error('Chrome 종료: '+code+'/'+signal+' '+err)));
 chrome.stdio[3].on('error',fail);
 chrome.stdio[4].on('error',fail);
 chrome.stdio[4].setEncoding('utf8');
 chrome.stdio[4].on('data',part=>{
  buffer+=part;
  for(let end;(end=buffer.indexOf('\0'))>=0;){
   const packet=buffer.slice(0,end);buffer=buffer.slice(end+1);
   if(!packet)continue;
   let m;try{m=JSON.parse(packet);}catch(e){fail(e);return;}
   if(m.id){
    const p=jobs.get(m.id);if(!p)continue;
    jobs.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);
   }else if(m.sessionId===sessionId&&m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);
  }
 });
 const c=(method,params={})=>new Promise((resolve,reject)=>{
  const id=++seq;
  const timer=setTimeout(()=>{jobs.delete(id);reject(Error('CDP 응답 지연 '+method+' '+err));},25000);
  jobs.set(id,{resolve,reject,timer});
  const target=sessionId?{sessionId}:{};
  chrome.stdio[3].write(JSON.stringify({id,method,params,...target})+'\0');
 });
 try{
  const {targetId}=await c('Target.createTarget',{url:'about:blank'});
  ({sessionId}=await c('Target.attachToTarget',{targetId,flatten:true}));
  const ev=async expression=>{const r=await c('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
  const until=async expression=>{for(let i=0;i<160;i++){try{if(await ev(expression))return;}catch{}await wait(125);}
   throw Error('준비 지연 '+expression+' '+JSON.stringify({page:await ev('({body:document.body?.innerText?.slice(0,350), stats:window.__smoke,html:document.body?.innerHTML?.slice(0,160),url:location.href})'),errors:errors.slice(0,3),err:err.slice(0,1500)}));};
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
    const stats=window.__fieldFrames={spans:[],touch:0,long:[],resizes:0,up:[]};
    const stop=new MutationObserver(()=>{
       const p=document.querySelector('button[title="일시정지"]:not(:disabled)');
       const g=document.querySelector('.isometric-view-switch:not(:disabled)');
       if(p&&g){stop.disconnect();if(p.getAttribute('aria-pressed')!=='true')p.click();}
    });
    stop.observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled']});
    p.clearRect=function(x,y,w,h){
      const r=Reflect.apply(clear,this,arguments);
      if(this.canvas.id==='worldCanvas'&&x===0&&y===0&&w===this.canvas.width&&h===this.canvas.height&&!active){
       active=true;painted=false;const start=performance.now();
       queueMicrotask(()=>{if(painted)stats.spans.push([start,performance.now()]);active=false;});
      }
      return r;
    };
    p.drawImage=function(){const r=Reflect.apply(draw,this,arguments);if(active&&this.canvas.id==='worldCanvas')painted=true;return r;};
    for(const n of ['pointerdown','pointermove','pointerup','pointercancel'])window.addEventListener(n,e=>{
      if(e.isTrusted&&e.pointerType==='touch'&&e.target?.id==='worldCanvas'){
       stats.touch++;if(e.type==='pointerup'&&e.isPrimary)stats.up.push(performance.now());
      }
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
      speed:o.simulationSpeed,centerWater:c?.waterKind,water:o.terrain.chunks.filter(t=>t.waterKind&&t.waterKind!=='None').length,n:o.terrain.chunks.length};
    }
   }return null;
  })()`;
  const orient=Number(process.env.ORIENTATION??1), live=process.env.PROFILE_MODE==='live';
  await c('Emulation.setDeviceMetricsOverride',{width:1440,height:960,deviceScaleFactor:1,mobile:false});
  await c('Page.navigate',{url:base+'/?view=field&terrain=adaptive-g02&g02pan=chunks&g02bitmap=1&g02raster=worker&g02stable=1&g02shiftraster=1&g02debounce=1&g02strips=1&g02dryedge=1&g02seam=underlay&g02pigment=radial&g02roots=1&g02motion=fast&g02decor=cache'+(process.env.G02_REVISIT==='1'?'&g02revisit=1':'')});
  await until(`!!(${inspect})&&document.querySelector('button[title=일시정지]')?.getAttribute('aria-pressed')==='true'`);
  // The desktop controls are unmounted on narrow screens. Reuse the
  // exact same UI action without changing the viewport or opening an overlay.
  if(live)assert(await ev(`(()=>{
    const b=document.querySelector('button[title=관찰]:not(:disabled)');
    const k=b&&Object.keys(b).find(p=>p.startsWith('__reactProps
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
   await ev('__fieldFrames.touch=0');
  }
  const initial=await ev(inspect);
  assert.equal(String(initial.seed),String(save.worldSeed));
  assert.equal(initial.minute,save.minute,'검사 시작 월드 시간이 고정되지 않음');
  const mode=live?'live':'paused';
  await c('Profiler.enable');await c('Profiler.setSamplingInterval',{interval:1000});
  const time=await ev('performance.now()');
  await c('Profiler.start');
  if(live){
   await ev('window.__g02ProfileResume(); delete window.__g02ProfileResume; true');
   await until(`(${inspect})?.speed===1`);
  }
  for(let i=0;i<14;i++){
   const point=await ev(`(()=>{const r=document.getElementById('worldCanvas').getBoundingClientRect();
    for(const u of [.5,.4,.6])for(const v of [.5,.42,.60]){
     const x=Math.round(r.left+r.width*u),y=Math.round(r.top+r.height*v);
     if([-65,0,65].every(d=>document.elementFromPoint(x+d,y)?.id==='worldCanvas'))return {x,y};
    }return null;})()`);
   assert(point);
   const fingers=r=>[{x:point.x-r,y:point.y,id:1},{x:point.x+r,y:point.y,id:2}];
   const radii=i%2===0?[34,41,48]:[48,41,34];
   await touch('touchStart',fingers(radii[0]));await wait(60);
   for(const radius of radii.slice(1)){await touch('touchMove',fingers(radius));await wait(80);}
   await touch('touchEnd',[]);await wait(1000);
  }
  const {profile}=await c('Profiler.stop');await c('Profiler.disable');
  const stat=await ev(`(()=>{const s=__fieldFrames,t=${time};return {now:performance.now(),spans:s.spans.filter(r=>r[0]>t),long:s.long.filter(r=>r[0]>t),up:s.up.filter(v=>v>t),touch:s.touch}})()`);
  const last=await ev(inspect);
  const q=(xs,p=.95)=>xs.length?+xs.slice().sort((a,b)=>a-b)[Math.ceil(xs.length*p)-1].toFixed(2):null;
  const intervals=stat.spans.slice(1).map((r,i)=>r[1]-stat.spans[i][1]);
  const afterRelease=stat.up.map(t=>stat.spans.find(v=>v[0]>=t&&v[0]-t<500)?.[1]-t).filter(Number.isFinite);
  const cost=new Map(),cpuGroups={},nodes=new Map(profile.nodes.map(n=>[n.id,n])),parents=new Map();
  for(const n of profile.nodes)for(const child of n.children??[])parents.set(child,n.id);
  for(const [i,id] of (profile.samples??[]).entries()){
    const n=nodes.get(id);if(!n)continue;
    const weight=Math.min(20000,Math.max(0,profile.timeDeltas?.[i]??1000))/1000;
    const frames=[];
    for(let k=id;k&&frames.length<99;k=parents.get(k))frames.push(nodes.get(k)?.callFrame);
    const f=n.callFrame,name=f.functionName||'(익명)',url=f.url??'';
    const g=name==='(idle)'?'idle':frames.some(f=>/wasm-function|^wasm:/i.test((f?.functionName??'')+' '+(f?.url??'')))?'wasm':
      frames.some(f=>/paintPendingFaces|projectFaces|paintProjectedLayer|paintMesh/.test(f?.functionName??''))?'terrain_stack':
      /^(drawImage|clip|restore|putImageData|fillRect|fill|transform|setTransform)$/.test(name)?'native_canvas_without_terrain_stack':'other';
    cpuGroups[g]=(cpuGroups[g]??0)+weight;
    const key=[name,url.includes('/assets/')?url.split('/').at(-1):url,f.lineNumber,f.columnNumber].join(' ');
    cost.set(key,(cost.get(key)??0)+weight);
  }
  for(const g of Object.keys(cpuGroups))cpuGroups[g]=+cpuGroups[g].toFixed(1);
  const top=[...cost].sort((a,b)=>b[1]-a[1]).slice(0,18).map(([name,ms])=>[name,+ms.toFixed(1)]);
  const summary={scene,mode,orientation:orient,initial,last,samples:profile.samples?.length,gestures:14,touch:stat.touch,releaseResponses:afterRelease.length,
   paintTasks:stat.spans.length,synchronousPaintP95:q(stat.spans.map(([s,e])=>e-s)),releaseFirstPaintP95:q(afterRelease),
   liveIntervalP95:live?q(intervals):null,durationsOver50ms:stat.long.length,cpuGroups,top,errors:errors.length};
  const prefix=scene+'-'+orient+'-'+mode;
  await fs.writeFile('results/'+prefix+'.cpuprofile',JSON.stringify(profile));
  await fs.writeFile('results/'+prefix+'.json',JSON.stringify({summary,stat},null,2));
  console.log('G02_MATCHED_NATIVE_PROFILE '+JSON.stringify(summary));
  assert(stat.touch>=14*6&&stat.spans.length>=14&&stat.up.length===14&&!errors.length);
  assert((profile.samples?.length??0)>100);
  assert.deepEqual([initial.x,initial.y,initial.seed],[last.x,last.y,last.seed]);
  if(live)assert(last.minute>initial.minute);else assert.equal(initial.minute,last.minute);
 }finally{chrome.stdio[3].end();chrome.kill();if(chrome.exitCode===null&&chrome.signalCode===null)await Promise.race([once(chrome,'exit'),wait(1500)]).catch(()=>{});await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
}
await arm();
));
    const action=k&&b[k]?.onClick;
    if(typeof action!=='function')return false;
    window.__g02ProfileResume=action;
    return true;
  })()`),'관찰 버튼의 실제 UI 동작을 찾지 못함');
  await size(orient);
  await wait(500);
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
   await ev('__fieldFrames.touch=0');
  }
  const initial=await ev(inspect);
  assert.equal(String(initial.seed),String(save.worldSeed));
  assert.equal(initial.minute,save.minute,'검사 시작 월드 시간이 고정되지 않음');
  const mode=live?'live':'paused';
  await c('Profiler.enable');await c('Profiler.setSamplingInterval',{interval:1000});
  const time=await ev('performance.now()');
  await c('Profiler.start');
  if(live){
   assert(await ev(`(()=>{const b=document.querySelector('button[title=관찰]:not(:disabled)');if(!b)return false;b.click();return true;})()`));
   await until(`document.querySelector('button[title=관찰]')?.getAttribute('aria-pressed')==='true'`);
  }
  for(let i=0;i<14;i++){
   const point=await ev(`(()=>{const r=document.getElementById('worldCanvas').getBoundingClientRect();
    for(const u of [.5,.4,.6])for(const v of [.5,.42,.60]){
     const x=Math.round(r.left+r.width*u),y=Math.round(r.top+r.height*v);
     if([-65,0,65].every(d=>document.elementFromPoint(x+d,y)?.id==='worldCanvas'))return {x,y};
    }return null;})()`);
   assert(point);
   const fingers=r=>[{x:point.x-r,y:point.y,id:1},{x:point.x+r,y:point.y,id:2}];
   const radii=i%2===0?[34,41,48]:[48,41,34];
   await touch('touchStart',fingers(radii[0]));await wait(60);
   for(const radius of radii.slice(1)){await touch('touchMove',fingers(radius));await wait(80);}
   await touch('touchEnd',[]);await wait(1000);
  }
  const {profile}=await c('Profiler.stop');await c('Profiler.disable');
  const stat=await ev(`(()=>{const s=__fieldFrames,t=${time};return {now:performance.now(),spans:s.spans.filter(r=>r[0]>t),long:s.long.filter(r=>r[0]>t),up:s.up.filter(v=>v>t),touch:s.touch}})()`);
  const last=await ev(inspect);
  const q=(xs,p=.95)=>xs.length?+xs.slice().sort((a,b)=>a-b)[Math.ceil(xs.length*p)-1].toFixed(2):null;
  const intervals=stat.spans.slice(1).map((r,i)=>r[1]-stat.spans[i][1]);
  const afterRelease=stat.up.map(t=>stat.spans.find(v=>v[0]>=t&&v[0]-t<500)?.[1]-t).filter(Number.isFinite);
  const cost=new Map(),cpuGroups={},nodes=new Map(profile.nodes.map(n=>[n.id,n])),parents=new Map();
  for(const n of profile.nodes)for(const child of n.children??[])parents.set(child,n.id);
  for(const [i,id] of (profile.samples??[]).entries()){
    const n=nodes.get(id);if(!n)continue;
    const weight=Math.min(20000,Math.max(0,profile.timeDeltas?.[i]??1000))/1000;
    const frames=[];
    for(let k=id;k&&frames.length<99;k=parents.get(k))frames.push(nodes.get(k)?.callFrame);
    const f=n.callFrame,name=f.functionName||'(익명)',url=f.url??'';
    const g=name==='(idle)'?'idle':frames.some(f=>/wasm-function|^wasm:/i.test((f?.functionName??'')+' '+(f?.url??'')))?'wasm':
      frames.some(f=>/paintPendingFaces|projectFaces|paintProjectedLayer|paintMesh/.test(f?.functionName??''))?'terrain_stack':
      /^(drawImage|clip|restore|putImageData|fillRect|fill|transform|setTransform)$/.test(name)?'native_canvas_without_terrain_stack':'other';
    cpuGroups[g]=(cpuGroups[g]??0)+weight;
    const key=[name,url.includes('/assets/')?url.split('/').at(-1):url,f.lineNumber,f.columnNumber].join(' ');
    cost.set(key,(cost.get(key)??0)+weight);
  }
  for(const g of Object.keys(cpuGroups))cpuGroups[g]=+cpuGroups[g].toFixed(1);
  const top=[...cost].sort((a,b)=>b[1]-a[1]).slice(0,18).map(([name,ms])=>[name,+ms.toFixed(1)]);
  const summary={scene,mode,orientation:orient,initial,last,samples:profile.samples?.length,gestures:14,touch:stat.touch,releaseResponses:afterRelease.length,
   paintTasks:stat.spans.length,synchronousPaintP95:q(stat.spans.map(([s,e])=>e-s)),releaseFirstPaintP95:q(afterRelease),
   liveIntervalP95:live?q(intervals):null,durationsOver50ms:stat.long.length,cpuGroups,top,errors:errors.length};
  const prefix=scene+'-'+orient+'-'+mode;
  await fs.writeFile('results/'+prefix+'.cpuprofile',JSON.stringify(profile));
  await fs.writeFile('results/'+prefix+'.json',JSON.stringify({summary,stat},null,2));
  console.log('G02_MATCHED_NATIVE_PROFILE '+JSON.stringify(summary));
  assert(stat.touch>=14*6&&stat.spans.length>=14&&stat.up.length===14&&!errors.length);
  assert((profile.samples?.length??0)>100);
  assert.deepEqual([initial.x,initial.y,initial.seed],[last.x,last.y,last.seed]);
  if(live)assert(last.minute>initial.minute);else assert.equal(initial.minute,last.minute);
 }finally{chrome.stdio[3].end();chrome.kill();if(chrome.exitCode===null&&chrome.signalCode===null)await Promise.race([once(chrome,'exit'),wait(1500)]).catch(()=>{});await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
}
await arm();
