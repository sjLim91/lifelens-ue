import {openEngine} from './engine.mjs';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const same=(x,y,m)=>{if(x!==y)throw Error(m);};
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),u=>u.toString(16).padStart(2,'0')).join('');
const actual=window.actualField;
const ctx=actual?null:document.querySelector('canvas').getContext('2d');
async function openWorker(){
 const worker=new Worker('./worker.mjs',{type:'module'});
 let next=0;const waiting=new Map();
 const rejectAll=error=>{for(const [id,x] of waiting){waiting.delete(id);clearTimeout(x.timer);x.reject(Error(String(error)));}};
 worker.onerror=e=>rejectAll(e.message||'worker execution failed');
 worker.onmessage=({data:{id,result,error}})=>{const x=waiting.get(id);if(!x)return;waiting.delete(id);clearTimeout(x.timer);error?x.reject(Error(error)):x.resolve(result);};
 return {call:command=>new Promise((resolve,reject)=>{
   const id=++next,timer=setTimeout(()=>{waiting.delete(id);reject(Error('Worker 응답 시간 초과'));},15000);
   waiting.set(id,{resolve,reject,timer});worker.postMessage({id,command});
 }),close:()=>{rejectAll('closed');worker.terminate();}};
}
const steps=[1,2,1,2,1,2,3,6,1,2,1,2,1,2,6,12,1,2,1,2,1,2,3,6];
async function measure(call,start,seed){
 const restored=await call({op:'reset',seed,snapshot:start.snapshot});
 same(restored,start.overview,'시작 상태 불일치');
 const out=[],animate=[],long=[];
 const [x,y]=seed==='12345'?[-35,-31]:[16,35],camera={x,y,radius:15};
 if(actual){
  const light=await call({op:'observe',camera});
  const terrain=await call({op:'terrain',camera});
  actual.load(light,terrain);
 }
 let renderError;
 let active=true;
 const collect=new PerformanceObserver(l=>{for(const e of l.getEntries())long.push({start:e.startTime,duration:e.duration});});
 collect.observe({type:'longtask'});
 const from=performance.now();
 function frame(t){
   if(!active)return;
   if(actual){
    try{if(actual.render(t))animate.push(t);}catch(e){renderError=e;return;}
   }else{
    animate.push(t);
    ctx.fillStyle='#224225';ctx.fillRect(0,0,480,180);
    ctx.fillStyle='#e0c68d';ctx.fillRect((t/2)%450,81,30,18);
   }
   requestAnimationFrame(frame);
 }
 requestAnimationFrame(frame);
 try{
  await pause(120);
  const origin=performance.now();
  const replies=steps.map(async(minutes,n)=>{
   await pause(Math.max(0,origin+n*125-performance.now()));
   const step=call({op:'step',minutes});
   if(actual&&(n+1)%6===0){
    const observed=call({op:'observe',camera});
    const completed=await step;
    const raw=await observed;
    same(+JSON.parse(raw.overview).minute,completed,'관찰 장면과 승인 진행 분 불일치');
    actual.update(raw);
    return completed;
   }
   return step;
  });
  out.push(...await Promise.all(replies));
  await pause(200);
  const until=performance.now();
  if(renderError)throw renderError;
  if(actual&&animate.length<10)throw Error('실제 렌더러 표본 부족');
  const gaps=animate.filter(t=>t>=from&&t<=until).slice(1).map((t,i)=>t-animate[i]);
  const snapshot=await call({op:'snapshot'});
  return {out,overview:snapshot.overview,snapshotDigest:await digest(snapshot.snapshot),
   field:actual?actual.stats():null,frames:animate.length,p95:[...gaps].sort((a,b)=>a-b)[Math.ceil(gaps.length*.95)-1],
   longest:Math.max(...gaps),gaps100:gaps.filter(x=>x>=100).length,longTasks:long.filter(x=>x.start>=from&&x.start<until).length};
 }finally{active=false;collect.disconnect();}
}
async function observerParity(main,worker,start,seed,minute){
 const [x,y]=seed==='12345'?[-35,-31]:[16,35],radius=15;
 const startCamera={x,y,radius},endCamera={x:x+1,y,radius};
 const ordered=[
  {op:'observe',camera:startCamera},{op:'terrain',camera:startCamera},
  {op:'step',minutes:3},{op:'observe',camera:startCamera},
  {op:'step',minutes:4},{op:'observe',camera:endCamera},
  {op:'terrain',camera:endCamera},{op:'snapshot'},
 ];
 const summaries=[];
 const dig=[];
 for(const [lane,call] of [['main',main],['worker',worker]]){
  await call({op:'reset',seed,snapshot:start.snapshot});
  const issued=performance.now();
  const results=await Promise.all(ordered.map(cmd=>call(cmd)));
  const elapsed=performance.now()-issued;
  const [view0,terrain0,step3,view3,step7,view7,terrain7,save]=results;
  const observed=[view0,view3,view7].map(v=>+JSON.parse(v.overview).minute);
  same(JSON.stringify(observed),JSON.stringify([minute,minute+3,minute+7]),lane+' read crossed step boundary');
  same(step3,minute+3,'first step minute');same(step7,minute+7,'second step minute');
  same(terrain0.minute,observed[0],'first terrain minute');same(terrain7.minute,observed[2],'second terrain minute');
  same(terrain0.camera.x,x,'first camera');same(terrain7.camera.x,x+1,'moved camera');
  for(const c of [terrain0,terrain7]){
    const area=JSON.parse(c.terrain);
    same(area.available,true,'actual terrain unavailable');
    same(area.chunks.length,(2*radius+1)**2,'unexpected full camera area');
    if(!area.chunks.some(t=>t.x===c.camera.x&&t.y===c.camera.y))throw Error('camera center absent');
  }
  same(+JSON.parse(save.overview).minute,minute+7,'ordered snapshot minute');
  const raw=results.map(value=>JSON.stringify(value));
  dig.push(await Promise.all(raw.map(digest)));
  summaries.push({lane,elapsed,lightRequests:3,terrainRequests:2,observed,bytes:raw.map(v=>new TextEncoder().encode(v).byteLength),saveDigest:await digest(save.snapshot)});
 }
 same(JSON.stringify(dig[0]),JSON.stringify(dig[1]),'observer result byte difference');
 return {seed,requests:ordered.length,summaries,digests:dig[0]};
}
async function test(){
 const execute=await openEngine(),call=async cmd=>execute(cmd);
 const report=[];
 for(const [seed,minute] of [['12345',510],['2',840]]){
  const init=JSON.parse(await call({op:'reset',seed})).minute;
  await call({op:'step',minutes:minute-init});
  const start=await call({op:'snapshot'});
  same(JSON.parse(start.overview).minute,minute,'잘못된 시작 분');
  const worker=await openWorker(),res={seed,minute,rows:[]};
  try{
   for(const lane of seed==='12345'?['main','worker']:['worker','main']){
    const f=lane==='main'?call:worker.call;
    res.rows.push({lane,...await measure(f,start,seed)});
   }
   res.observer=await observerParity(call,worker.call,start,seed,minute);
  }finally{worker.close();}
  const [a,b]=res.rows;
  same(JSON.stringify(a.out),JSON.stringify(b.out),'명령 순서별 월드 시간이 달라짐');
  same(a.overview,b.overview,'최종 월드 요약 바이트 불일치');
  same(a.snapshotDigest,b.snapshotDigest,'최종 저장 바이트 해시 불일치');
  same(a.out.at(-1)-minute,steps.reduce((x,y)=>x+y,0),'총 경과 시간이 달라짐');
  report.push(res);
 }
 await call({op:'close'});
 return report;
}
window.experiment=test().then(result=>({ok:true,result}),e=>({ok:false,error:e.stack||String(e)}));
