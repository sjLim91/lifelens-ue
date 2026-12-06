import {type Op,type Payload} from './session';
import { ResidentContinuity } from '../runtime/resident-continuity';
import { readPersistedWorld, writePersistedWorld } from '../runtime/offline-world-store';
import { acquireWorldWriterLease } from '../runtime/world-writer-lease';
import { FieldObserverRenderer } from '../render/field-observer-renderer';
import { decoder,type WirePayload } from './transport';
type Path='chain'|'bundle'|'window';
type Save={snapshotBase64:string;worldSeed:string;minute:number;x:number;y:number};
type Span={dispatch:number;worker:number;reply:number};
const epoch=()=>performance.timeOrigin+performance.now();
function endpoint(mode:Path){
  const worker=new Worker(new URL('./agent.ts',import.meta.url),{type:'module'});
  const limit=mode==='window'?4:1;
  let unpack=decoder(),full=0,references=0,sequence=0,expected=1,maxPending=0,closed=false,traces:Span[]=[];
  const pending=new Map<number,{sent:number;resolve:(p:Payload[])=>void;reject:(e:Error)=>void;timer:ReturnType<typeof setTimeout>}>();
  const abort=(reason:string)=>{
    closed=true;
    for(const slot of pending.values()){clearTimeout(slot.timer);slot.reject(Error(reason));}
    pending.clear();worker.terminate();
  };
  worker.onerror=e=>abort(e.message||'worker crashed');
  worker.onmessageerror=()=>abort('invalid cloned message');
  worker.onmessage=({data})=>{
    const slot=pending.get(data.id);
    if(!slot||data.id!==expected||data.error){abort(data.error||'invalid reply ordering');return;}
    try{
      traces.push({dispatch:Math.max(0,data.begin-slot.sent),worker:Math.max(0,data.end-data.begin),reply:Math.max(0,epoch()-data.end)});
      const result=(data.payload as WirePayload[]).map(wire=>{
        if(wire.observation){if(wire.observation.terrain.chunks===null)references++;else full++;}
        return unpack(wire);
      });
      clearTimeout(slot.timer);pending.delete(data.id);expected++;slot.resolve(result);
    }catch(e){abort(String(e));}
  };
  const script=(ops:Op[])=>new Promise<Payload[]>((resolve,reject)=>{
    if(closed||pending.size>=limit){reject(Error('worker unavailable or window full'));return;}
    if(ops.some(o=>o.kind==='restore')){
      if(pending.size||ops.length!==1){reject(Error('restore requires exclusivity'));return;}
      unpack=decoder();
    }
    const id=++sequence,sent=epoch(),timer=setTimeout(()=>abort('worker timeout'),30000);
    pending.set(id,{sent,resolve,reject,timer});maxPending=Math.max(maxPending,pending.size);
    worker.postMessage({id,ops});
  });
  return {script,run:async(op:Op)=>(await script([op]))[0],close:()=>abort('endpoint closed'),
    resetMetrics:()=>{maxPending=0;traces=[];},stats:()=>({full,references,maxPending,traces})};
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
async function proof(){
  const c=(renderer as unknown as {terrainPainter:{projectedLayer?:{canvas:HTMLCanvasElement};textures:Map<string,HTMLCanvasElement>;previewStats:()=>{worker?:{busy:boolean;pending:number;ready:number}}}}).terrainPainter;
  const records=[];
  for(const x of [0,4.8,0]){
    panX=x;
    let previous='',stable=0;
    for(let attempt=0;attempt<65;attempt++){
      draw();await delay(110);
      const source=c.projectedLayer?.canvas,worker=c.previewStats().worker;
      if(!source||!worker||worker.busy||worker.pending||worker.ready){stable=0;continue;}
      const digest=await sha(source.toDataURL());
      stable=previous===digest?stable+1:0;previous=digest;
      if(stable<2)continue;
      const rect=canvas.getBoundingClientRect(),picks=[];
      for(let y=1;y<=5;y++)for(let i=1;i<=5;i++){
        const p=renderer.groundPointAtClient(rect.left+rect.width*i/6,rect.top+rect.height*y/6);
        picks.push(p?{x:p.x,z:p.z}:null);
      }
      records.push({digest,picks,height:source.height,width:source.width});break;
    }
  }
  if(records.length!==3)throw Error('ground or material queue did not settle');
  return records;
}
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
  const raw:Array<{minute:number;obs:Payload['observation'];snapshot:string|undefined}>=[];
  const timing:Array<{core:number;roundTrip:number;late:number;completed:number}>=[];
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
    const groundProof=await proof();
    const cache=(renderer as unknown as {terrainPainter:{textures:Map<string,HTMLCanvasElement>}}).terrainPainter.textures;
    const materialHashes=await Promise.all([...cache.entries()].sort(([a],[b])=>a.localeCompare(b)).slice(0,24)
      .map(async([key,image])=>[key,await sha(image.toDataURL())] as const));
    const globals=globalThis as unknown as {__qaResetSpans?:Array<Record<string,number>>;__qaPaletteWork?:{hits:number;misses:number;creates:number;costs:number[]}};
    const paletteWork={hits:0,misses:0,creates:0,costs:[] as number[]};
    globals.__qaPaletteWork=paletteWork;
    const resetSpans:Array<Record<string,number>>=[];
    globals.__qaResetSpans=resetSpans;
    running=true;
    const started=performance.now();
    transport.resetMetrics();
    let commandedMinute=minute;
    const queue:Promise<void>[]=[];
    let failure:unknown=null;
    for(let tick=0;tick<batches.length;tick++){
      const target=started+250+125*tick;
      await delay(Math.max(0,target-performance.now()));
      if(queue.length>=(mode==='window'?4:1))await queue.shift();
      if(failure)throw failure;
      const request=performance.now();
      commandedMinute+=batches[tick];
      const mustBe=commandedMinute;
      const i=(tick+1)/4-1,phase=i>=8&&i<16?1:0;
      const hasObs=tick%4===3,hasSave=hasObs&&i%6===5;
      const ops:Op[]=[{kind:'advance',minutes:batches[tick],x:save.x,y:save.y,terrain:false}];
      if(hasObs)ops.push({kind:'observe',x:save.x+phase,y:save.y});
      if(hasSave)ops.push({kind:'checkpoint'});
      const task=(async()=>{
        const answers:Payload[]=[];
        if(mode==='chain'){for(const op of ops)answers.push(await transport.run(op));}
        else answers.push(...(await transport.script(ops)));
        timing.push({core:answers[0].coreMs,roundTrip:performance.now()-request,late:Math.max(0,request-target),completed:Math.max(0,performance.now()-target)});
        if(answers.length!==ops.length||answers.some(a=>a.minute!==mustBe||a.seed!==save.worldSeed))throw Error('non-atomic Core revision');
        if(minute>=mustBe)throw Error('out-of-order timeline');
        minute=mustBe;
        if(hasObs){publish(answers[1]);raw.push({minute,obs:answers[1].observation,snapshot:answers[2]?.snapshot});}
      })().catch(e=>{failure=e;});
      queue.push(task);
    }
    await Promise.all(queue);
    if(failure)throw failure;
    const measuredSeconds=(performance.now()-started)/1000;
    const last=await transport.run({kind:'checkpoint'}); verify(last);
    await delay(80);
    running=false;
    globals.__qaResetSpans=undefined;
    globals.__qaPaletteWork=undefined;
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
    return {initial:await sha(startSave.snapshot!),stream,final,groundProof,resetSpans,materialHashes,paletteWork,measuredSeconds,transfer:transport.stats(),frameGaps,drawGaps,renderMs,longTasks,inputs,timing};
  } finally {running=false;transport.close();lease.release();clearInterval(motionTimer);renderer.dispose();}
}
Object.assign(window,{g02CoreExperiment:run,g02CoreMeasuring:()=>running,g02CoreRecover:recoverPersisted});
