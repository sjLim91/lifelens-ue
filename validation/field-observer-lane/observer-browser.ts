import { FieldObserverRenderer } from '../../web/src/render/field-observer-renderer';
import { ResidentContinuity } from '../../web/src/runtime/resident-continuity';
import type { WorldSessionSnapshot } from '../../web/src/runtime/world-session';
import { openSession, type Command } from './observer-core-session';
import { ObserverSurfaceReceiver, type ObserverPacket } from './observer-surface';
import { openOrderedExecutionPort } from './ordered-port.mjs';

type Fixture={worldSeed:string;minute:number;snapshotBase64:string;x:number;y:number};
type Save={minute:number;snapshot:string};
const wait=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms));
const ensure=(value:unknown,msg:string)=>{if(!value)throw Error(msg);};
const digest=async(value:unknown)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',
 new TextEncoder().encode(JSON.stringify(value)))),b=>b.toString(16).padStart(2,'0')).join('');
const p95=(v:number[])=>[...v].sort((a,b)=>a-b)[Math.max(0,Math.ceil(v.length*.95)-1)]??0;
const drawGap=(a:number[])=>a.slice(1).map((x,i)=>x-a[i]);

async function run(mode:'local'|'worker',fixture:Fixture){
 const canvas=document.createElement('canvas');
 canvas.width=innerWidth*devicePixelRatio;canvas.height=innerHeight*devicePixelRatio;
 document.body.replaceChildren(canvas);
 const continuity=new ResidentContinuity(),r=new FieldObserverRenderer(canvas,continuity,()=>{});
 const remote=mode==='worker'?openOrderedExecutionPort(new Worker(new URL('./observer-worker.ts',import.meta.url),{type:'module'}),{timeoutMs:30000}):null;
 const main=remote?null:await openSession();
 const call=(command:Command):Promise<unknown>=>remote?remote.call(command):Promise.resolve(main!(command));
 const receiver=new ObserverSurfaceReceiver();receiver.begin(1);
 let view:WorldSessionSnapshot|null=null,paused=true,frame=0,timer=0,inMeasure=false;
 const frameStamps:number[]=[],paintStamps:number[]=[],paintCosts:number[]=[],ack:number[]=[];
 const observed:number[]=[],centers:number[][]=[],terrainCopied:boolean[]=[],longTask:number[]=[];
 const longObserver=new PerformanceObserver(l=>{if(inMeasure)for(const e of l.getEntries())longTask.push(e.duration);});
 longObserver.observe({type:'longtask'});
 async function observe(){
   const wire=await call({op:'observe'}) as ObserverPacket;
   view=receiver.accept(1,wire);
   continuity.stabilize({available:true,residents:view.residents},view.overview.livingResidents??view.residents.length);
   return {view,copied:wire.terrain.chunks!==undefined};
 }
 function render(){
   if(!view)return;
   const now=performance.now();
   r.draw({terrain:view.terrain,residents:view.residents,civilization:view.civilization,environment:view.environment,
    worldMinute:view.overview.minute,paused,centerX:view.centerX,centerY:view.centerY,zoom:1.25,panX:0,panZ:0});
   if(inMeasure){paintStamps.push(now);paintCosts.push(performance.now()-now);}
 }
 function renderFrame(t:number){
   if(inMeasure)frameStamps.push(t);
   frame=requestAnimationFrame(renderFrame);
 }
 try{
   await call({op:'reset',seed:fixture.worldSeed,snapshot:fixture.snapshotBase64});
   const origin=await observe();
   await call({op:'move',dx:fixture.x-origin.view.centerX,dy:fixture.y-origin.view.centerY});
   const first=await observe();
   ensure(first.view.terrain.available&&first.view.terrain.chunks.length,'정착지 지층 미수신');
   ensure(first.view.overview.minute===fixture.minute,'시작 월드 분 불일치');
   render();await wait(1900);render();
   const initialImage=canvas.toDataURL();
   const pick=()=>{const box=canvas.getBoundingClientRect();return [.40,.50,.60].map(u=>r.groundPointAtClient(box.left+box.width*u,box.top+box.height*.56));};
   const initialPick=pick();
   ensure(initialPick.every(Boolean),'현장 지면 선택 미검증');
   const began=performance.now();
   paused=false;inMeasure=true;frame=requestAnimationFrame(renderFrame);
   timer=window.setInterval(render,30);
   for(let i=0;i<20;i++){
     await wait(Math.max(0,began+(i+1)*540-performance.now()));
     const started=performance.now();
     if(i===5||i===14)await call({op:'move',dx:i===5?1:-1,dy:0});
     await call({op:'step',minutes:2});
     const now=await observe();
     ack.push(performance.now()-started);
     const minute=now.view.overview.minute;
     if(minute===undefined)throw Error('현재 월드 분이 누락됐습니다.');
     observed.push(minute);
     centers.push([now.view.centerX,now.view.centerY]);
     terrainCopied.push(now.copied);
   }
   const elapsed=performance.now()-began;
   inMeasure=false;paused=true;clearInterval(timer);cancelAnimationFrame(frame);render();
   const finalPick=pick(),ending=(await call({op:'snapshot'})) as Save;
   ensure(ending.minute===fixture.minute+40,'명령 실행 분 또는 최종 저장 분 불일치');
   await call({op:'reset',seed:fixture.worldSeed,snapshot:ending.snapshot});
   receiver.begin(2);
   const restored=receiver.accept(2,await call({op:'observe'}) as ObserverPacket);
   ensure(restored.overview.minute===ending.minute,'복원 시간 불일치');
   ensure(terrainCopied.filter(Boolean).length===2,'카메라 이동 두 번 외에 지층이 다시 전달됨');
   return {mode,elapsed,drawHz:paintStamps.length*1000/elapsed,drawGapP95:p95(drawGap(paintStamps)),rafP95:p95(drawGap(frameStamps)),
    drawP95:p95(paintCosts),longCount:longTask.length,longMax:Math.max(0,...longTask),ackP95:p95(ack),observed,centers,terrainCopied,
    initialPick,finalPick,finalMinute:ending.minute,restoreMinute:restored.overview.minute,saveDigest:await digest(ending.snapshot),initialImage};
 }finally{
   inMeasure=false;clearInterval(timer);cancelAnimationFrame(frame);longObserver.disconnect();r.dispose();remote?.close();canvas.remove();
 }
}
async function test(){
 const fixture=await fetch(new URL('fixture.json',document.baseURI)).then(r=>r.json()) as Fixture;
 const order=new URLSearchParams(location.search).get('order')==='worker' ? ['worker','local'] as const : ['local','worker'] as const;
 return await (async()=>{
   const seq=await run(order[0],fixture),other=await run(order[1],fixture);
   for(const k of ['observed','centers','terrainCopied','initialPick','finalPick','finalMinute','restoreMinute','saveDigest'] as const){
     ensure(JSON.stringify(seq[k])===JSON.stringify(other[k]),'같은 입력의 비교 실패: '+k);
   }
   return [seq,other];
 })();
}
Object.assign(window,{experiment:test().then(result=>({ok:true,result}),error=>({ok:false,error:String(error?.stack??error)}))});
