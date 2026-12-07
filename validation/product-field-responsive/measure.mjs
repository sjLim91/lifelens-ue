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
  await c('Page.navigate',{url:base+'/?view=field'});
  await until(`!!(${inspect})&&document.querySelector('button[title=일시정지]')?.getAttribute('aria-pressed')==='true'&&window.__fieldFrames?.spans.length>0`);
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
  // A default 1× tick may land before the boot-time pause click. Reject
  // any larger offset, then record and freeze the actual start minute.
  assert(initial.minute>=save.minute&&initial.minute<=save.minute+1,'초기 정지 전에 월드가 한 분 넘게 진행됨');
  await wait(2600);
  const rawShot=await c('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false});
  await fs.writeFile(scene+'-viewport.png',Buffer.from(rawShot.data,'base64'));
  const viewportBox=await ev(`(()=>{const r=document.getElementById('worldCanvas').getBoundingClientRect();return {x:Math.round(r.left+r.width*.51),y:Math.round(r.top+r.height*.5),w:r.width}})()`);
  const {x,y,w}=viewportBox;
  assert(await ev(`document.elementFromPoint(${x},${y})?.id==='worldCanvas'`),'제스처 시작점');
  const before=await ev(inspect);
  assert.equal(before.minute,initial.minute,'실제 테스트 전 일시정지 유지 실패');
  
  const point=(dx,dy)=>({x:x+dx,y:y+dy,id:1});
  const pinch=d=>[{x:x-d,y,id:1},{x:x+d,y,id:2}];
  const liveSelector='button[title="관찰"]:not(:disabled)';
  // Mobile mounts playback controls only inside 메뉴 → 월드 설정.
  const mobile=!(await ev(`!!document.querySelector('${liveSelector}')`));
  if(mobile){
    await ev("Array.from(document.querySelectorAll('.mobile-navigation button')).find(b=>b.textContent.trim()==='메뉴').click();0");
    await until("!!document.querySelector('.mobile-menu-grid')");
    await ev("Array.from(document.querySelectorAll('.mobile-menu-grid button')).find(b=>b.querySelector('strong')?.textContent.trim()==='월드 설정').click();0");
  }
  await until(`!!document.querySelector('${liveSelector}')`);
  await ev(`document.querySelector('${liveSelector}').click(); 0`);
  await until(`document.querySelector('${liveSelector}')?.getAttribute('aria-pressed')==='true'`);
  if(mobile){
    await ev("document.querySelector('.mobile-modal-close').click();0");
    await until("!document.querySelector('.mobile-modal-backdrop')");
  }
  await ev("__gesture={raf:[],t:performance.now(),navigation:(performance.timeOrigin-Date.now()+performance.now())};requestAnimationFrame(function cb(t){if(window.__gesture){__gesture.raf.push(t);requestAnimationFrame(cb)}}); 0");
  let gestures=0;
  for(let cycle=0;cycle<7;cycle++){
    for(const direction of [1,-1]){
      await touch('touchStart',[point(0,0)]);
      for(let i=1;i<=8;i++){await touch('touchMove',[point(Math.round(w*.14*direction*i/8),i)]);await wait(30);}
      await touch('touchEnd',[]); await wait(130);gestures++;
      const a=direction===1?30:65,b=direction===1?65:30;
      await touch('touchStart',pinch(a));
      for(let i=1;i<=8;i++){await touch('touchMove',pinch(Math.round(a+(b-a)*i/8)));await wait(30);}
      await touch('touchEnd',[]); await wait(180);gestures++;
    }
  }
  const raw=await ev(`(()=>{const g=__gesture;window.__gesture=null;const s=__fieldFrames;
     return {elapsed:performance.now()-g.t,raf:g.raf,paints:s.spans.filter(p=>p[0]>=g.t),
       long:s.long.filter(p=>p[0]>=g.t),touch:s.touch,openings:performance.getEntriesByName('g02-tree-worksite-opening').at(-1)?.detail??0};})()`);
  const delta=v=>v.slice(1).map((n,i)=>n-v[i]).filter(v=>v>0);
  const p95=v=>[...v].sort((a,b)=>a-b)[Math.ceil(v.length*.95)-1];
  const raf=delta(raw.raf),paint=delta(raw.paints.map(p=>p[0]));
  assert(raf.length>17&&paint.length>20&&raw.touch>40&&gestures===28,'제스처와 캔버스 표본 필요');
  const final=await ev(inspect);
  assert(final.minute>before.minute,'실제 Core 시간이 진행되어야 함');
  // Keep the app's existing in-app checkpoint route. Do not simulate a
  // direct browser exit or change save behavior; confirm the returned world.
  const pause='button[title="일시정지"]:not(:disabled)';
  if(!(await ev(`!!document.querySelector('${pause}')`))){
    await ev("Array.from(document.querySelectorAll('.mobile-navigation button')).find(b=>b.textContent.trim()==='메뉴').click();0");
    await until("!!document.querySelector('.mobile-menu-grid')");
    await ev("Array.from(document.querySelectorAll('.mobile-menu-grid button')).find(b=>b.querySelector('strong')?.textContent.trim()==='월드 설정').click();0");
  }
  await until(`!!document.querySelector('${pause}')`);
  await ev(`document.querySelector('${pause}').click();0`);
  await until(`document.querySelector('${pause}')?.getAttribute('aria-pressed')==='true'`);
  await ev("document.querySelector('.mobile-modal-close')?.click();0");
  await until("!document.querySelector('.mobile-modal-backdrop')");
  const saved=await ev(inspect);
  const openView=async(label)=>{
    const query=`button.isometric-view-switch[aria-label="${label}"]:not(:disabled)`;
    await until(`!!document.querySelector('${query}')`);
    await ev(`document.querySelector('${query}').click();0`);
  };
  await openView('지역 2.5D 지도 열기');
  await until(`!!document.querySelector('button.isometric-view-switch[aria-label="현장 2.5D 관찰 화면 열기"]:not(:disabled)')&&!!(${inspect})`);
  const regional=await ev(inspect);
  await openView('현장 2.5D 관찰 화면 열기');
  await until(`!!document.querySelector('button.isometric-view-switch[aria-label="지역 2.5D 지도 열기"]:not(:disabled)')&&!!(${inspect})`);
  const restored=await ev(inspect);
  for(const v of [regional,restored]){
    assert.equal(v.seed,saved.seed,'뷰 전환 중 시드 변경');
    assert(v.minute>=saved.minute,'뷰 전환 중 저장 시각 되감김');
  }
  assert(restored.minute>=regional.minute,'지역→현장의 게임 시각 되감김');
  const saveRoundTrip={saved:saved.minute,regional:regional.minute,restored:restored.minute,seed:restored.seed};
  assert.equal(errors.length,0);
  const out={scene,saveRoundTrip,screenshot:sha(rawShot.data),initial,before,final,gestures,orientation:orient,elapsedMs:raw.elapsed,rafP95:p95(raf),canvasP95:p95(paint),paintCostP95:p95(raw.paints.map(p=>p[1]-p[0])),paintHz:raw.paints.length*1000/raw.elapsed,rafGaps100:raf.filter(v=>v>=100).length,canvasGaps100:paint.filter(v=>v>=100).length,maxRaf:Math.max(...raf),maxCanvas:Math.max(...paint),longTasks:raw.long.length,openings:raw.openings};
  await fs.writeFile(scene+'-result.json',JSON.stringify({out,raw},null,2));
  console.log('PRODUCT_FIELD_RESPONSIVE '+JSON.stringify(out));
  }finally{ws?.close();chrome.kill();await Promise.race([once(chrome,'exit'),wait(1500)]).catch(()=>{});await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
}
await arm('default');
