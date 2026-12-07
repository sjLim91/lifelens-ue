import { openSession } from './session';
import { openOrderedExecutionPort } from './ordered-port.mjs';
const same=(a:unknown,b:unknown,m:string)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m);};
const digest=async(value:unknown)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)))),b=>b.toString(16).padStart(2,'0')).join('');
type View={overview:{minute:number};centerX:number;centerY:number;terrainStaticChanged:boolean;terrain:{chunks?:unknown[];available:boolean};residents:unknown[]};
type Save={minute:number;snapshot:string};
async function test(){
 const main=await openSession(),two=[];
 for(const [seed,startMinute] of [['12345',510],['2',840]] as const){
  const created=main({op:'reset',seed}) as {minute:number};
  main({op:'step',minutes:startMinute-created.minute});
  const seedSave=main({op:'snapshot'}) as Save;
  const steps=[{op:'observe'},{op:'step',minutes:3},{op:'observe'}, {op:'move',dx:1,dy:-1},
   {op:'observe'},{op:'step',minutes:4},{op:'observe'},{op:'snapshot'}] as const;
  const remote=openOrderedExecutionPort(new Worker(new URL('session-worker.js',document.baseURI),{type:'module'}),{timeoutMs:30000});
  try{
   const reset={op:'reset',seed,snapshot:seedSave.snapshot} as const;
   const a0=main(reset),b0=await remote.call(reset);same(a0,b0,'초기 저장 복원 응답 불일치');
   const local=steps.map(step=>main(step));
   const detached=await Promise.all(steps.map(step=>remote.call(step)));
   const a=await Promise.all(local.map(digest)),b=await Promise.all(detached.map(digest));
   same(a,b,'실제 세션의 관찰·시간·저장 응답 불일치');
   const views=[detached[0],detached[2],detached[4],detached[6]] as View[];
   same(views.map(v=>v.overview.minute),[startMinute,startMinute+3,startMinute+3,startMinute+7],'관찰 시점 불일치');
   same([views[2].centerX,views[2].centerY],[views[0].centerX+1,views[0].centerY-1],'현장 이동 좌표 불일치');
   const surface=views.map(v=>[v.terrainStaticChanged,v.terrain.chunks?.length??0]);
   if(!views.every(v=>v.terrain.available)||!surface[0][1]||!surface[2][1])throw Error('실제 지형 미수신');
   same(surface.map(v=>v[0]),[true,false,true,false],'지형을 같은 위치에서 반복 전달함');
   const save=detached.at(-1) as Save;
   same(save.minute,startMinute+7,'최종 저장 분 불일치');
   const restored=await remote.call({op:'reset',seed,snapshot:save.snapshot}) as {minute:number};
   same(restored.minute,save.minute,'저장 복원 뒤 시간이 다름');
   two.push({seed,observed:views.map(v=>v.overview.minute),surface,residents:views.map(v=>v.residents.length),
    orderedResponses:b,finalMinute:save.minute,restoreMinute:restored.minute,finalSaveDigest:await digest(save.snapshot)});
  }finally{remote.close();}
 }
 return two;
}
Object.assign(window,{experiment:test().then(result=>({ok:true,result}),err=>({ok:false,error:String(err?.stack||err)}))});
