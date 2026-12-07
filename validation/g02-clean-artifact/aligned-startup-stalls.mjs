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
  const orient=1,live=process.env.WORLD_CLOCK==='live',fit=process.env.FIT_ARM==='1',ordinal=Number(process.env.FIT_ORDINAL);
  assert(ordinal>=1&&ordinal<=4);
  await c('Emulation.setDeviceMetricsOverride',{width:1440,height:960,deviceScaleFactor:1,mobile:false});
  await c('Page.navigate',{url:base+'/?view=field&terrain=adaptive-g02&g02pan=chunks&g02bitmap=1&g02raster=worker&g02stable=1&g02shiftraster=1&g02debounce=1&g02strips=1&g02dryedge=1&g02seam=underlay&g02pigment=radial&g02roots=1&g02motion=fast&g02decor=cache'+'&g02revisit=1&g02pendingpattern=edge&g02canopy='+(fit?'dry-fit':'0')});
  await until(`!!(${inspect})&&document.querySelector('button[title=일시정지]')?.getAttribute('aria-pressed')==='true'`);
  // Desktop controls are unmounted on narrow screens. Reuse the same
  // actual React UI action without opening an overlay in the measured viewport.
  if(live)assert(await ev(`(()=>{
    const b=document.querySelector('button[title=관찰]:not(:disabled)');
    const k=b&&Object.keys(b).find(p=>p.startsWith('__reactProps'+String.fromCharCode(36)));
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
  await c('Performance.enable',{timeDomain:'timeTicks'}); 
  await c('Profiler.enable');
  await c('Profiler.setSamplingInterval',{interval:1000});
  const metrics=(await c('Performance.getMetrics')).metrics;
  const navigation=metrics.find(t=>t.name==='NavigationStart')?.value;
  const now=metrics.find(t=>t.name==='Timestamp')?.value;
  const time=await ev('performance.now()');
  assert(Math.abs((now-navigation)*1000-time)<100,'CPU 시계와 페이지 시계 정렬 실패');
  await c('Profiler.start');
  if(live){
   await ev('window.__g02ProfileResume(); delete window.__g02ProfileResume; true');
   await until(`(${inspect})?.speed===1`);
  }
  const iterations=16,marks=[time];
  for(let i=0;i<iterations;i++){
   if(i>0&&i%16===0)marks.push(await ev('performance.now()'));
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
  const stat=await ev(`(()=>{const s=__fieldFrames,t=${time};return {now:performance.now(),spans:s.spans.filter(r=>r[0]>t),long:s.long.filter(r=>r[0]>t),up:s.up.filter(v=>v>t),touch:s.touch}})()`);
  const {profile}=await c('Profiler.stop');
  const last=await ev(inspect);
  const nodes=new Map(profile.nodes.map(n=>[n.id,n]));
  const parents=new Map();
  for(const n of profile.nodes)for(const ch of n.children??[])parents.set(ch,n.id);
  let stamp=profile.startTime;
  const samples=(profile.samples??[]).map((id,i)=>{
   const end=stamp+(profile.timeDeltas[i]??1000),begin=stamp;stamp=end;
   const chain=[];
   for(let k=id;k&&chain.length<64;k=parents.get(k))chain.push(nodes.get(k).callFrame);
   const wasm=chain.find(n=>n.url?.startsWith('wasm:')||n.functionName?.startsWith('wasm-function'));
   const leaf=chain[0], group=wasm?'wasm':leaf.functionName==='(idle)'?'idle':leaf.functionName==='(program)'?'native-program':leaf.functionName==='(garbage collector)'?'gc':'js-or-canvas';
   const frame=(wasm?chain[chain.findIndex(n=>n===wasm)+1]:leaf)??leaf;
   return {begin:begin/1000-navigation*1000,end:end/1000-navigation*1000,group,key:[frame.functionName||'(anonymous)',frame.url?.split('/').at(-1)||'',frame.lineNumber,frame.columnNumber].join(':')};
  });
  assert(samples.length>4000&&samples[0].begin>=time-100&&samples[0].begin<time+150,'프로파일 샘플 시간 범위 불일치');
  const gaps=stat.spans.slice(1).map((v,i)=>[stat.spans[i][1],v[1]]).filter(([a,b])=>b-a>=100&&b<=time+20000).map(([a,b])=>{
   const groups={},stacks={};
   for(const z of samples){
    const overlap=Math.max(0,Math.min(b,z.end)-Math.max(a,z.begin));if(!overlap)continue;
    groups[z.group]=(groups[z.group]??0)+overlap;
    if(z.group!=='idle')stacks[z.key]=(stacks[z.key]??0)+overlap;
   }
   const ms=v=>Math.round(v*10)/10;
   return {start:ms(a-time),duration:ms(b-a),long:stat.long.filter(([start,d])=>start<b&&start+d>a).map(([start,d])=>[ms(start-time),ms(d)]),groups:Object.fromEntries(Object.entries(groups).map(([g,v])=>[g,ms(v)])),top:Object.entries(stacks).sort((a,b)=>b[1]-a[1]).slice(0,4).map(([k,v])=>[k,ms(v)])};
  });
  if(live)assert(last.minute>initial.minute);else assert.equal(last.minute,initial.minute);
  console.log('G02_ALIGNED_STALLS '+JSON.stringify({ordinal,live,gaps}));
  await fs.writeFile('results/attributed-'+ordinal+'.json',JSON.stringify({ordinal,live,navigation,time,gaps,stat}));
  await fs.writeFile('results/aligned-'+ordinal+'.cpuprofile',JSON.stringify(profile));
  const q=(xs,p=.95)=>xs.length?+xs.slice().sort((a,b)=>a-b)[Math.ceil(xs.length*p)-1].toFixed(2):null;
  const intervals=stat.spans.slice(1).map((r,i)=>r[1]-stat.spans[i][1]);
  const afterRelease=stat.up.map(t=>stat.spans.find(v=>v[0]>=t&&v[0]-t<500)?.[1]-t).filter(Number.isFinite);
  const marksPattern=await ev(`performance.getEntriesByName('g02-pending-pattern').length`);
  const p95=q(intervals),freq=stat.spans.length*1000/(stat.now-time);
  const segments=marks.map((since,i)=>{
   const until=marks[i+1]??stat.now;
   const list=stat.spans.filter(r=>r[1]>=since&&r[1]<until);
   return {p95:q(list.slice(1).map((r,j)=>r[1]-list[j][1])),frequency:list.length*1000/(until-since)};
  });
  const summary={scene,ordinal,fit,marksPattern,initial,last,elapsed:(stat.now-time)/1000,gestures:iterations,touch:stat.touch,
   releaseResponses:afterRelease.length,paintTasks:stat.spans.length,synchronousPaintP95:q(stat.spans.map(([s,e])=>e-s)),releaseFirstPaintP95:q(afterRelease),
   p95,freq,segments,longTasks:stat.long.length,errors:errors.length};
  await fs.writeFile('results/'+scene+'-fixed-'+ordinal+'.json',JSON.stringify({summary,stat},null,2));
  console.log('G02_DRY_FIT_COLD_TIMING '+JSON.stringify(summary));
  assert(stat.touch>=iterations*6&&stat.spans.length>=iterations&&stat.up.length===iterations&&!errors.length);
  assert.deepEqual([initial.x,initial.y,initial.seed],[last.x,last.y,last.seed]);

  assert(marksPattern>0);
 }finally{chrome.stdio[3].end();chrome.kill();if(chrome.exitCode===null&&chrome.signalCode===null)await Promise.race([once(chrome,'exit'),wait(1500)]).catch(()=>{});await fs.rm(profile,{recursive:true,force:true}).catch(()=>{});}
}
await arm();
