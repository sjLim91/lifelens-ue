import {makeSession,type Op,type Payload} from './session';
type Path = 'main'|'worker';
type Save = {snapshotBase64:string; worldSeed:string; minute:number; x:number; y:number};
function endpoint(mode:Path) {
  if (mode==='main') return {run:makeSession(),close:()=>{}};
  const worker=new Worker(new URL('./agent.ts',import.meta.url),{type:'module'});
  let sequence=0, closed=false;
  let pending: {id:number; fulfill:(p:Payload)=>void; reject:(e:Error)=>void; timer:ReturnType<typeof setTimeout>}|null=null;
  const abort=(why:string)=>{
    closed=true;
    if(pending){clearTimeout(pending.timer);pending.reject(Error(why));pending=null;}
    worker.terminate();
  };
  worker.onerror=(event)=>abort(event.message||'worker crashed');
  worker.onmessageerror=()=>abort('worker message could not be decoded');
  worker.onmessage=({data})=>{
    if(!pending||pending.id!==data.id){abort('unexpected worker reply');return;}
    const handle=pending; pending=null; clearTimeout(handle.timer);
    if(data.error){handle.reject(Error(data.error));abort('worker op rejected');}
    else handle.fulfill(data.payload);
  };
  return {run:(op:Op)=>new Promise<Payload>((fulfill,reject)=>{
    if(closed||pending){reject(Error('endpoint closed or occupied'));return;}
    const id=++sequence;
    const timer=setTimeout(()=>abort('worker timeout'),25000);
    pending={id,fulfill,reject,timer};
    worker.postMessage({id,op});
  }),close:()=>abort('endpoint closed')};
}
const delay=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms));
const sha=async (s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
const batches=[1,2,1,2,6,1,2,3,12,1,2,1,2,1,6,2,1,2,12,2,1,2,6,1];
const frameGaps:number[]=[], longTasks:number[]=[], inputs:number[]=[];
let running=false,previous:number|null=null;
const watch=new PerformanceObserver(list=>{ if(running) for(const entry of list.getEntries()) longTasks.push(entry.duration); });
watch.observe({entryTypes:['longtask']});
const canvas=document.querySelector('canvas')!, ctx=canvas.getContext('2d')!;
function paint(t:number) {
  if(running){
    if(previous!==null) frameGaps.push(t-previous);
    previous=t;
    ctx.fillStyle='#21303b';ctx.fillRect(0,0,320,180);
    ctx.fillStyle='#97cec2';ctx.fillRect((t/20)%280,70,40,40);
  } else previous=null;
  requestAnimationFrame(paint);
}
requestAnimationFrame(paint);
window.addEventListener('pointermove',ev=>{if(running&&ev.isTrusted) inputs.push(performance.now()-ev.timeStamp);},{passive:true});
async function run(mode:Path, save:Save) {
  const transport=endpoint(mode);
  let minute=save.minute;
  const stream=[], timing=[];
  const verify=(result:Payload)=>{if(result.minute!==minute||result.seed!==save.worldSeed) throw Error('World/minute mismatch '+JSON.stringify([result.minute,minute,result.seed,save.worldSeed]));};
  try {
    verify(await transport.run({kind:'restore',snapshot:save.snapshotBase64}));
    const startSave=await transport.run({kind:'checkpoint'}); verify(startSave);
    running=true;
    const started=performance.now();
    for (let i=0;i<batches.length;i++) {
      await delay(Math.max(0,started+250+125*i-performance.now()));
      const request=performance.now();
      const result=await transport.run({kind:'advance',minutes:batches[i],x:save.x,y:save.y,terrain:i%6===0});
      timing.push({core:result.coreMs,roundTrip:performance.now()-request});
      minute+=batches[i]; verify(result);
      if(!result.observation) throw Error('missing observation');
      const obs=JSON.stringify(result.observation);
      const checkpoint=i%6===5?await transport.run({kind:'checkpoint'}):null;
      if(checkpoint) verify(checkpoint);
      stream.push({minute, observationBytes:new TextEncoder().encode(obs).byteLength, observation:await sha(obs), save:checkpoint?await sha(checkpoint.snapshot!):null});
    }
    const last=await transport.run({kind:'checkpoint'}); verify(last);
    await delay(80);
    running=false;
    const final=await sha(last.snapshot!);
    const recovery=endpoint(mode==='main'?'worker':'main');
    // Stop the current owner before restoring its last acknowledged checkpoint in the opposite realm.
    transport.close();
    try {
      verify(await recovery.run({kind:'restore',snapshot:last.snapshot!}));
      const roundTrip=await recovery.run({kind:'checkpoint'}); verify(roundTrip);
      // Then continue identical real minutes after reopening in the opposite realm.
      minute+=7;
      const resumed=await recovery.run({kind:'advance',minutes:7,x:save.x,y:save.y,terrain:true});verify(resumed);
      const continuation=await recovery.run({kind:'checkpoint'});verify(continuation);
      return {initial:await sha(startSave.snapshot!), stream, final, reopened:await sha(roundTrip.snapshot!), continued:await sha(continuation.snapshot!), recoveredObservation:await sha(JSON.stringify(resumed.observation)),frameGaps,longTasks,inputs,timing};
    } finally { recovery.close(); }
  } finally {running=false;transport.close();}
}
Object.assign(window,{g02CoreExperiment:run,g02CoreMeasuring:()=>running});
