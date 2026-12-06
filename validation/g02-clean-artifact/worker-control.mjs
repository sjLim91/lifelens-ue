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
    const stats=window.__fieldFrames={spans:[],touch:0,long:[],resizes:0};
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
  const orient=Number(process.env.ORIENTATION??1), seconds=Number(process.env.SECONDS_RUN??40);
  await size(orient);
  await c('Page.addScriptToEvaluateOnNewDocument',{source:`
    (()=>{const proto=Worker.prototype, post=proto.postMessage;
      const memo=new WeakMap();
      const stats={sent:0,replies:0,ok:0,error:0,bytes:0,duration:0};
      window.__g02WorkerTrial=stats;
      proto.postMessage=function(arg,...rest){
        if(!arg||!Number.isInteger(arg.id)||!(arg.faces instanceof Float64Array)||!(arg.texture instanceof Uint8ClampedArray)){
          return post.call(this,arg,...rest);
        }
        let times=memo.get(this);
        if(!times){
          times=new Map();memo.set(this,times);
          this.addEventListener('message',({data})=>{
            if(!times.has(data?.id))return;
            times.delete(data.id);
            stats.replies++;
            if(data.error)stats.error++; else if(data.rgba||data.bitmap)stats.ok++;
            if(Number.isFinite(data.ms))stats.duration+=data.ms;
          });
        }
        if(times.size>=16)times.delete(times.keys().next().value);
        times.set(arg.id,performance.now());
        const bytes=arg.faces.byteLength+arg.texture.byteLength;
        const res=post.call(this,arg,...rest);stats.sent++;stats.bytes+=bytes;return res;
      };
    })();
  `});
  await c('Page.navigate',{url:base+'/?view=field&terrain=adaptive-g02&g02pan=chunks&g02bitmap=1&g02raster=worker&g02stable=1&g02shiftraster=1&g02debounce='+((process.env.G02_WORKER_QUIET==='0')?'0':'1')+'&g02strips=1&g02dryedge=1&g02seam=underlay&g02pigment=radial&g02roots=1&g02motion=fast&g02decor=cache'+(process.env.G02_REVISIT==='1'?'&g02revisit=1':'')+(process.env.G02_WORKER_EARLY==='1'?'&g02workerearly=1':'')});
  await until(`!!(${inspect})&&window.__fieldFrames.spans.length>=20`);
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
  console.log('G02_CLEAN_LOCATION '+JSON.stringify({scene,fixture:[save.x,save.y],observed:initial}));
  const view=()=>ev(`(()=>{const c=document.getElementById('worldCanvas'),r=c.getBoundingClientRect();return {width:innerWidth,height:innerHeight,client:[r.width,r.height],buffer:[c.width,c.height]};})()`);
  await c('Performance.enable');
  const memory=async()=>{const r=await c('Performance.getMetrics');return Object.fromEntries(r.metrics.filter(m=>['JSHeapUsedSize','JSHeapTotalSize','Nodes','Documents','JSEventListeners'].includes(m.name)).map(m=>[m.name,m.value]));};
  const marks=[{ms:0,orientation:orient,view:await view(),memory:await memory()}];
  const time=await ev('performance.now()');marks[0].pageMs=time;
  const beforeWorker=await ev('({...window.__g02WorkerTrial})');
  let attempts=0,activeOrient=orient;
  const stressRotation=process.env.ROTATE==='1';
  let rotateAt=0;
  const rotateFraction=[.165,.33,.495,.66,.825];
  const start=Date.now();
  const deadline=start+seconds*1000;
  while(Date.now()<deadline){
    if(stressRotation&&rotateAt<rotateFraction.length&&Date.now()-start>=rotateFraction[rotateAt]*seconds*1000){
      activeOrient=1-activeOrient;
      await size(activeOrient);
      await until(`innerWidth===${viewport[activeOrient][0]}&&innerHeight===${viewport[activeOrient][1]}&&document.getElementById('worldCanvas')?.width>0`);
      await wait(150);
      const rect=await view();
      assert.deepEqual([rect.width,rect.height],viewport[activeOrient]);
      marks.push({ms:Date.now()-start,pageMs:await ev('performance.now()'),orientation:activeOrient,view:rect,memory:await memory()});
      rotateAt++;
    }
    const point=await ev(`(()=>{const r=document.getElementById('worldCanvas').getBoundingClientRect();
     for(const u of [.5,.4,.6])for(const v of [.5,.42,.60]){
      const x=Math.round(r.left+r.width*u),y=Math.round(r.top+r.height*v);
      if([-65,0,65].every(d=>document.elementFromPoint(x+d,y)?.id==='worldCanvas'))return {x,y};
     }return null;})()`);
    assert(point);
    const fingers=r=>[{x:point.x-r,y:point.y,id:1},{x:point.x+r,y:point.y,id:2}];
    const order=attempts++%2===0?[34,41,48]:[48,41,34];
    await touch('touchStart',fingers(order[0]));await wait(60);
    for(const radius of order.slice(1)){await touch('touchMove',fingers(radius));await wait(80);}
    await touch('touchEnd',[]);await wait(1150);
  }
  const stat=await ev(`(()=>{const now=performance.now(),t=${time};return {now,spans:__fieldFrames.spans.filter(r=>r[0]>t),long:__fieldFrames.long.filter(r=>r[0]>t),touch:__fieldFrames.touch}})()`);
  const last=await ev(inspect);
  const q=(xs,p=.95)=>xs.length?+xs.slice().sort((a,b)=>a-b)[Math.ceil(xs.length*p)-1].toFixed(2):null;
  const intervals=stat.spans.slice(1).map((r,i)=>r[1]-stat.spans[i][1]);
  const afterWorker=await ev('({...window.__g02WorkerTrial})');
  const worker=Object.fromEntries(Object.entries(afterWorker).map(([k,v])=>[k,v-beforeWorker[k]]));
  const eager=await ev(`({submitted:performance.getEntriesByName('g02-eager-raster-submitted').length,accepted:performance.getEntriesByName('g02-eager-raster-accepted').length})`);
  const priorHits=await ev(`performance.getEntriesByName('g02-exact-prior-zoom').length`);
  const segments=marks.map((m,i)=>{const stop=marks[i+1]?.pageMs??stat.now;const times=stat.spans.filter(r=>r[1]>=m.pageMs&&r[1]<stop).map(r=>r[1]);return {orientation:m.orientation,elapsed:(stop-m.pageMs)/1000,draws:times.length,p95:q(times.slice(1).map((t,j)=>t-times[j])),rate:times.length*1000/(stop-m.pageMs)};});
  const result={scene,orient,rotate:stressRotation,worker,eager,priorHits,marks,segments,memoryAtEnd:await memory(),initial,last,attempts,touch:stat.touch,elapsed:(stat.now-time)/1000,intervalP95:q(intervals),frequency:stat.spans.length*1000/(stat.now-time),synchronousPaintP95:q(stat.spans.map(([s,e])=>e-s)),long:stat.long.length,num:stat.spans.length,errors:errors.length};
  await fs.writeFile(scene+'-baseline.json',JSON.stringify({result,stat},null,2));
  console.log('G02_CLEAN_BASELINE '+JSON.stringify(result));
  assert(stat.touch>=attempts*6&&stat.spans.length>seconds*5&&!errors.length);
  assert.equal(initial.seed,last.seed);
  assert.deepEqual([initial.x,initial.y],[last.x,last.y]);
  if(stressRotation) {
    assert.equal(marks.length,6,'화면 크기 전환 중 일부가 기록되지 않았습니다.');
    assert(stat.now-time>=seconds*1000);
    assert(marks.slice(1).every((m,i)=>m.ms>marks[i].ms&&m.orientation!==marks[i].orientation));
  }
 }finally{ws?.close();chrome.kill();await Promise.race([once(chrome,'exit'),wait(1500)]).catch(()=>{});await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
}
await arm('default');
