import {spawn} from 'node:child_process';
import {once} from 'node:events';
import fs from 'node:fs/promises';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const dir=await fs.mkdtemp('/tmp/lifelens-execution-lane-');
const chrome=spawn(process.env.CHROME_BIN||'/tmp/chromium',['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--remote-debugging-port=9476','--user-data-dir='+dir,'about:blank'],{stdio:'ignore'});
let ws;
try{
 let tab;
 for(let n=0;n<140&&!tab;n++){
  try{tab=(await fetch('http://127.0.0.1:9476/json').then(r=>r.json())).find(x=>x.type==='page');}catch{}
  if(!tab)await wait(100);
 }
 if(!tab)throw Error('Chrome target unavailable');
 ws=new WebSocket(tab.webSocketDebuggerUrl);
 await once(ws,'open');
 let i=0;const waiting=new Map();
 ws.onmessage=e=>{
  const j=JSON.parse(e.data),p=waiting.get(j.id);
  if(p){waiting.delete(j.id);clearTimeout(p.timer);j.error?p.reject(Error(JSON.stringify(j.error))):p.resolve(j.result);}
 };
 const call=(method,params={})=>new Promise((resolve,reject)=>{
  const id=++i,timer=setTimeout(()=>{waiting.delete(id);reject(Error('Timeout '+method));},100000);
  waiting.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));
 });
 const ev=async expression=>{
  const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
  if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));
  return r.result.value;
 };
 await call('Page.enable');
 await call('Emulation.setDeviceMetricsOverride',(process.env.BENCH_VIEWPORT==='portrait'?{width:412,height:915,deviceScaleFactor:2,mobile:true}:{width:915,height:412,deviceScaleFactor:2,mobile:true}));
 await call('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
 await call('Page.navigate',{url:process.env.BENCH_URL||'http://127.0.0.1:8991/test.html'});
 let result;
 const counts={};
 const dispatch=(type,touchPoints)=>call('Input.dispatchTouchEvent',{type,touchPoints});
 const seq=async box=>{
  const [x,y,direction]=box;
  await dispatch('touchStart',[{id:1,x,y}]);await wait(45);
  for(let k=1;k<=5;k++){
   await dispatch('touchMove',[{id:1,x:x+direction*k*6,y:y+k}]);await wait(45);
  }
  await dispatch('touchEnd',[]);await wait(90);
  const point=dist=>[{id:1,x:x-dist,y},{id:2,x:x+dist,y}];
  const widths=direction>0?[31,39,48,58,64]:[64,58,48,39,31];
  await dispatch('touchStart',point(widths[0]));await wait(45);
  for(const d of widths.slice(1)){await dispatch('touchMove',point(d));await wait(60);}
  await dispatch('touchEnd',[]);await wait(110);
 };
 const deadline=Date.now()+160000;
 while(Date.now()<deadline){
  const state=await ev(`(()=>{
   if(window.experimentFinished)return {done:true};
   const r=document.querySelector('canvas')?.getBoundingClientRect();
   const t=window.observerTrial;
   return t?.active&&r?{mode:t.mode,x:Math.round(r.left+r.width*.50),y:Math.round(r.top+r.height*.52)}:null;
  })()`);
  if(state?.done){result=await ev('window.experiment');break;}
  if(state&&((counts[state.mode]??0)<5)){
   const n=(counts[state.mode]??0)+1;
   await seq([state.x,state.y,n%2?1:-1]);counts[state.mode]=n;
  }else await wait(100);
 }
 if((counts.local??0)<4||(counts.worker??0)<4)throw Error('브라우저에서 양쪽 4회 이상 실제 조작하지 못했습니다: '+JSON.stringify(counts)+' / '+JSON.stringify(result?.error));
 if(!result?.ok)throw Error(result?.error||'experiment did not start');
 const tag=process.env.BENCH_VIEWPORT||'landscape';
 const metrics=[];
 for(const {initialImage,...row} of result.result){
  if(!initialImage?.startsWith('data:image/png;base64,'))throw Error('검증 장면 캡처 없음');
  await fs.writeFile(tag+'-'+row.mode+'.png',Buffer.from(initialImage.split(',')[1],'base64'));
  metrics.push(row);
 }
 await fs.writeFile(tag+'-worker-results.json',JSON.stringify(metrics,null,2));
 console.log('FIELD_WORLD_TOUCH_LANE '+JSON.stringify({tag,counts,metrics}));
}finally{ws?.close();chrome.kill();await Promise.race([once(chrome,'exit'),wait(1000)]);await fs.rm(dir,{recursive:true,force:true}).catch(()=>{});}
