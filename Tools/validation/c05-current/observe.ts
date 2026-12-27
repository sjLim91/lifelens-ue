import { observerStore as store } from './state/observer-store';
import { observerActions as actions } from './state/observer-actions';
import { LifeLensCoreBridge as Bridge } from './runtime/core-bridge';
import { WorldSession } from './runtime/world-session';
import { readPersistedWorld } from './runtime/offline-world-store';
import {FieldObserverRenderer} from './render/field-observer-renderer';
import {ResidentContinuity} from './runtime/resident-continuity';
let liveOptions:any;
const oldDraw=FieldObserverRenderer.prototype.draw;FieldObserverRenderer.prototype.draw=function(o){if((this as any).canvas?.id==='worldCanvas')liveOptions=o;return oldDraw.call(this,o)};

async function paired(options:any,full:any){
 const live=document.querySelector('#worldCanvas') as HTMLCanvasElement, cv=document.createElement('canvas');
 cv.width=live.width;cv.height=live.height;cv.style.cssText='position:fixed;left:-10000px;top:0;width:'+live.clientWidth+'px;height:'+live.clientHeight+'px';document.body.append(cv);
 const inputs=[{...options,terrain:full,paused:true},{...options,paused:true}];let lastChange=performance.now(),lastCheck=0;
 const engines=inputs.map(()=>new FieldObserverRenderer(cv,new ResidentContinuity(),()=>{lastChange=performance.now()}));
 try{let previous=['',''],steady=0;const start=performance.now();
 for(let t=0;t<45;t++){const images=inputs.map((v,i)=>{oldDraw.call(engines[i],v);return cv.toDataURL('image/png')});
 steady=(images[0]===previous[0]&&images[1]===previous[1])?steady+1:0;previous=images;
 if(steady>=3&&performance.now()-lastChange>350&&performance.now()-start>650){
 oldDraw.call(engines[0],inputs[0]);const back=cv.toDataURL('image/png');if(back!==images[0])throw Error('full Core frame did not repeat on same canvas');return {direct:images[0],actual:images[1]};}await wait(100);}
 throw Error('renderer did not settle');}finally{engines.forEach(x=>x.dispose());cv.remove();}
}
const p=Bridge.prototype, real=p.terrainWindow, calls:any[]=[];
p.terrainWindow=function(...args){const t=performance.now();const value=real.apply(this,args);calls.push([args[2],value.chunks?.length??0,performance.now()-t]);return value;};
let session:WorldSession|null=null;const refresh=WorldSession.prototype.refresh;
WorldSession.prototype.refresh=function(...args){session=this;return refresh.apply(this,args);};
const wait=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const hex=async(x:Uint8Array)=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',x))].map(v=>v.toString(16).padStart(2,'0')).join('');
const textHash=async(v:unknown)=>hex(new TextEncoder().encode(JSON.stringify(v)));
const live=()=>store.getSnapshot();
async function until(pred:()=>any,t=15000){const end=performance.now()+t;while(!await pred()){if(performance.now()>end)throw Error('timeout:'+JSON.stringify([live().runtime,live().world]));await wait(50);}}
async function execute(){await until(()=>live().runtime.status==='ready'&&session,60000);
actions.setSimulationSpeed(0);
await until(async()=>Boolean(await readPersistedWorld()));
actions.createWorld('874213954');await until(()=>String(live().world.worldSeed)==='874213954');actions.setSimulationSpeed(0);
const mode=(window as any).__mode as string;const checkpoints:any[]=[];const initial=live();if(initial.world.minute!==480||initial.residents.length!==4)throw Error('initial '+JSON.stringify(initial.world));
await wait(1600);const rows=[], png:Record<string,string>={},pairs:any[]=[];
const ms=(moves:number,dx:number,dy:number)=>Array.from({length:moves},()=>[dx,dy]);
const path=[[0,0],[1,1],[1,-1],[-1,-1],[-1,1],[1,1],[1,1],[-1,1],[-1,-1],[-1,1],[1,1],[1,1],[1,-1],[1,-1],[1,1],[1,1],[1,0],[1,1],[-1,1],[0,1],[-1,1],[-1,-1],[-1,-1],[-1,0],[1,1],[1,1],[1,-1],[1,-1],[-1,0]];
for(let i=0;i<path.length;i++){
if(i===12){if(mode==='fast')await actions.fastForwardDays(1);else session!.runMinutes(60);}const [dx,dy]=path[i],counterBefore=(session as any).residentDetailRefreshCountdown,old=live(),oldRadius=old.terrain?.radiusChunks;calls.length=0;const t=performance.now();actions.moveObserver(dx,dy);const elapsed=performance.now()-t, timings=calls.slice(),s=live(),v=s.terrain;
if(!v?.available||s.camera.centerChunkX!==old.camera.centerChunkX+dx||s.camera.centerChunkY!==old.camera.centerChunkY+dy||s.world.minute!==(i<12?480:mode==='fast'?1920:540))throw Error('camera or time '+i);
if([11,12,13].includes(i)){const core=(session as any).core;checkpoints.push({i,minute:s.world.minute,counterBefore,counterAfter:(session as any).residentDetailRefreshCountdown,display:JSON.parse(JSON.stringify(s.residents)),detail:JSON.parse(JSON.stringify((session as any).residentDetailSnapshot)),authoritativeFull:core.residents().residents,runtime:core.residentRuntime().residents});}const ser=timings.reduce((n,x)=>n+x[1],0);rows.push({i,center:[v.centerChunkX,v.centerChunkY],radius:v.radiusChunks,oldRadius,dt:elapsed,ser,dx,dy,minute:s.world.minute,calls:timings,terrain:await textHash(v),res:await textHash(s.residents), cardinal:Math.abs(dx)+Math.abs(dy)===1});
if([0,1,3,5,8,12,17,26].includes(i)){if(!liveOptions||liveOptions.centerX!==v.centerChunkX||liveOptions.centerY!==v.centerChunkY||liveOptions.paused!==true)throw Error('unmatched active frame '+i);const actual=liveOptions.terrain;const full=(session as any).core.terrainWindow(v.centerChunkX,v.centerChunkY,v.radiusChunks);
 const got=await textHash([actual.available,actual.worldSeed,actual.centerChunkX,actual.centerChunkY,actual.radiusChunks,actual.chunks,actual.humanTraces,actual.wildlife]);
 const expect=await textHash([full.available,full.worldSeed,full.centerChunkX,full.centerChunkY,full.radiusChunks,full.chunks,full.humanTraces,full.wildlife]);
 if(got!==expect)throw Error('actual/full Core terrain or live state mismatch at '+i);const both=await paired(liveOptions,full);png[i+'-full']=both.direct;png[i+'-product']=both.actual;
 pairs.push({i,equal:both.direct===both.actual,got,actualKeys:Object.keys(actual),fullKeys:Object.keys(full),optionHash:await textHash(liveOptions),uagent:navigator.userAgent});}
await wait(0);}
const save=session!.saveWorld();const hash=await hex(Uint8Array.from(atob(save),c=>c.charCodeAt(0)));const retired=await Bridge.connect();if(!retired.restoreSnapshotBase64(save))throw Error('restore');retired.runMinutes(1);
const next=await hex(Uint8Array.from(atob(retired.saveSnapshotBase64()),c=>c.charCodeAt(0)));retired.dispose();
if(document.querySelector('.render-fallback-banner'))throw Error('display fallback');return {mode,checkpoints,rows,hash,next,png,pairs,screen:[innerWidth,innerHeight],ua:navigator.userAgent,seed:initial.world.worldSeed};}
(window as any).__cameraProof=execute;