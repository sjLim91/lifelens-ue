import {makeSession,type Op,type Payload} from './session';
import { ResidentContinuity } from '../runtime/resident-continuity';
import { readPersistedWorld, writePersistedWorld } from '../runtime/offline-world-store';
import { acquireWorldWriterLease } from '../runtime/world-writer-lease';
import { FieldObserverRenderer } from '../render/field-observer-renderer';
import { decoder,type WirePayload } from './transport';
type Path = 'main'|'worker-reuse';
type Save = {snapshotBase64:string; worldSeed:string; minute:number; x:number; y:number};
function endpoint(mode:Path) {
  if(mode==='main')return {run:makeSession(),close:()=>{},stats:()=>({full:0,references:0})};
  let unpack=decoder();
  let full=0,references=0;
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
    else {
      const wire:WirePayload=data.payload;
      if(wire.observation){
        if(wire.observation.terrain.chunks===null)references++;else full++;
      }
      try{handle.fulfill(unpack(wire));}
      catch(error){handle.reject(error instanceof Error?error:Error(String(error)));abort('invalid observation revision');}
    }
  };
  return {run:(op:Op)=>new Promise<Payload>((fulfill,reject)=>{
    if(closed||pending){reject(Error('endpoint closed or occupied'));return;}
    const id=++sequence;
    const timer=setTimeout(()=>abort('worker timeout'),25000);
    pending={id,fulfill,reject,timer};
    if(op.kind==='restore')unpack=decoder();
    worker.postMessage({id,op,reuse:mode==='worker-reuse'});
  }),close:()=>abort('endpoint closed'),stats:()=>({full,references})};
}
const delay=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms));
const sha=async (s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
const batches=Array.from({length:96},(_,i)=>i%2===0?1:2);
const frameGaps:number[]=[], longTasks:number[]=[], inputs:number[]=[];
let running=false,previous:number|null=null;
const watch=new PerformanceObserver(list=>{ if(running) for(const entry of list.getEntries()) longTasks.push(entry.duration); });
watch.observe({entryTypes:['longtask']});
const canvas=document.querySelector('canvas')!;
const continuity=new ResidentContinuity(), drawGaps:number[]=[], renderMs:number[]=[];
let latest: NonNullable<Payload['observation']>|null=null;
let priorDraw=0, panX=0,panZ=0, previousPoint:{x:number;y:number}|null=null;
const renderer=new FieldObserverRenderer(canvas,continuity,()=>{});
window.addEventListener('pointerup',()=>{previousPoint=null;});
window.addEventListener('pointercancel',()=>{previousPoint=null;});
function draw() {
  if(!latest)return;
  const start=performance.now(),rect=canvas.getBoundingClientRect();
  const dpr=Math.min(devicePixelRatio,1.5);
  const width=Math.round(rect.width*dpr),height=Math.round(rect.height*dpr);
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  const {overview,terrain,residents,centerX,centerY,environment,civilization}=latest;
  renderer.draw({terrain,residents,centerX,centerY,environment,civilization,worldMinute:overview.minute,
    zoom:.88,panX,panZ,paused:false,selectedResidentId:null,selectedHumanTraceId:null,selectedSettlementId:null});
  if(running){
    if(priorDraw)drawGaps.push(start-priorDraw);
    priorDraw=start;
    renderMs.push(performance.now()-start);
  }
}
function paint(t:number) {
  if(running){
    if(previous!==null)frameGaps.push(t-previous);
    previous=t;
  } else {previous=null;priorDraw=0;}
  requestAnimationFrame(paint);
}
requestAnimationFrame(paint);
const motionTimer=window.setInterval(()=>{if(running)draw();},30);
window.addEventListener('pointermove',ev=>{
  if(!running||!ev.isTrusted)return;
  inputs.push(performance.now()-ev.timeStamp);
  if(previousPoint){
    panX=Math.max(-100,Math.min(100,panX-(ev.clientX-previousPoint.x)*0.25));
    panZ=Math.max(-90,Math.min(90,panZ-(ev.clientY-previousPoint.y)*0.25));
  }
  previousPoint={x:ev.clientX,y:ev.clientY};
},{passive:true});
function publish(p:Payload){
  if(!p.observation)throw Error('missing field snapshot');
  latest=p.observation;
  continuity.stabilize({available:true,residents:latest.residents},Number(latest.overview.livingResidents));
}
async function recoverPersisted(mode:Path, x:number,y:number) {
  const lease=await acquireWorldWriterLease();
  const recovery=endpoint(mode);
  try {
    const stored=await readPersistedWorld();
    if(!stored)throw Error('missing stored checkpoint after navigation');
    const restored=await recovery.run({kind:'restore',snapshot:stored.snapshotBase64});
    if(restored.minute!==stored.minute||restored.seed!==stored.worldSeed)throw Error('persisted identity or time mismatch');
    const roundTrip=await recovery.run({kind:'checkpoint'});
    if(roundTrip.snapshot!==stored.snapshotBase64)throw Error('stored bytes did not reopen');
    const resumed=await recovery.run({kind:'advance',minutes:7,x,y,terrain:true});
    const renewed=await recovery.run({kind:'observe',x,y});
    const continuation=await recovery.run({kind:'checkpoint'});
    if(resumed.minute!==stored.minute+7||continuation.minute!==resumed.minute||resumed.seed!==stored.worldSeed)
      throw Error('wrong recovery progression');
    return {reopened:await sha(roundTrip.snapshot!),continued:await sha(continuation.snapshot!),recoveredObservation:await sha(JSON.stringify(renewed.observation))};
  } finally {recovery.close();lease.release();}
}
async function run(mode:Path, save:Save) {
  const lease=await acquireWorldWriterLease();
  const transport=endpoint(mode);
  let minute=save.minute;
  const raw=[], timing=[];
  const verify=(result:Payload)=>{if(result.minute!==minute||result.seed!==save.worldSeed) throw Error('World/minute mismatch '+JSON.stringify([result.minute,minute,result.seed,save.worldSeed]));};
  try {
    verify(await transport.run({kind:'restore',snapshot:save.snapshotBase64}));
    const startSave=await transport.run({kind:'checkpoint'}); verify(startSave);
    let secondWriterRejected=false;
    try{(await acquireWorldWriterLease()).release();}catch{secondWriterRejected=true;}
    if(!secondWriterRejected)throw Error('world writer lock admitted a second owner');
    const first=await transport.run({kind:'observe',x:save.x,y:save.y});
    verify(first);publish(first);draw();
    // Let both renderers receive initial asset and material tasks before measuring.
    const allAtlasReady=()=>{
      const atlas=(renderer as unknown as {atlas:Record<string,Map<string,HTMLImageElement>>}).atlas;
      return [atlas.images,atlas.rigSheets,atlas.motionSheets,atlas.wildlifeSheets].flatMap(m=>[...m.values()])
        .every(asset=>asset.complete&&asset.naturalWidth>0);
    };
    for(let i=0;i<60&&!allAtlasReady();i++){await delay(140);draw();}
    if(!allAtlasReady())throw Error('candidate field art did not finish loading');
    for(let i=0;i<4;i++){await delay(140);draw();}
    running=true;
    const started=performance.now();
    for(let tick=0;tick<batches.length;tick++){
      const target=started+250+125*tick;
      await delay(Math.max(0,target-performance.now()));
      const request=performance.now();
      const batch=await transport.run({kind:'advance',minutes:batches[tick],x:save.x,y:save.y,terrain:false});
      timing.push({core:batch.coreMs,roundTrip:performance.now()-request,late:Math.max(0,request-target)});
      minute+=batches[tick];verify(batch);
      if(tick%4!==3)continue;
      const i=(tick+1)/4-1,phase=i>=8&&i<16?1:0;
      const result=await transport.run({kind:'observe',x:save.x+phase,y:save.y});
      verify(result);publish(result);
      const checkpoint=i%6===5?await transport.run({kind:'checkpoint'}):null;
      if(checkpoint)verify(checkpoint);
      raw.push({minute,obs:result.observation,snapshot:checkpoint?.snapshot});
    }
    const measuredSeconds=(performance.now()-started)/1000;
    const last=await transport.run({kind:'checkpoint'}); verify(last);
    await delay(80);
    running=false;
    const final=await sha(last.snapshot!);
    const stream=await Promise.all(raw.map(async row=>{const obs=JSON.stringify(row.obs);return {minute:row.minute,observationBytes:new TextEncoder().encode(obs).byteLength,observation:await sha(obs),save:row.snapshot?await sha(row.snapshot):null};}));
    if(!lease.active)throw Error('missing checkpoint authority');
    const record={key:'active-world' as const,schemaVersion:1 as const,worldSeed:save.worldSeed,
      minute,savedAtWallMs:Date.now(),snapshotBase64:last.snapshot!,earthOrigin:null};
    await writePersistedWorld(record);
    if((await readPersistedWorld())?.snapshotBase64!==last.snapshot)throw Error('IndexedDB bytes mismatch');
    let staleRejected=false;
    try{await writePersistedWorld({...record,minute:save.minute,snapshotBase64:save.snapshotBase64});}catch{staleRejected=true;}
    if(!staleRejected)throw Error('old checkpoint overwrote current world');
    return {initial:await sha(startSave.snapshot!),stream,final,measuredSeconds,transfer:transport.stats(),frameGaps,drawGaps,renderMs,longTasks,inputs,timing};
  } finally {running=false;transport.close();lease.release();clearInterval(motionTimer);renderer.dispose();}
}
Object.assign(window,{g02CoreExperiment:run,g02CoreMeasuring:()=>running,g02CoreRecover:recoverPersisted});
