import { observerStore as store } from './state/observer-store';
import { observerActions as actions } from './state/observer-actions';
import { LifeLensCoreBridge as Bridge } from './runtime/core-bridge';
import { WorldSession } from './runtime/world-session';
import { readPersistedWorld } from './runtime/offline-world-store';
import {FieldObserverRenderer} from './render/field-observer-renderer';
import {ResidentContinuity} from './runtime/resident-continuity';
let liveOptions:any;
const oldDraw=FieldObserverRenderer.prototype.draw;FieldObserverRenderer.prototype.draw=function(o){if((this as any).canvas?.id==='worldCanvas')liveOptions=o;return oldDraw.call(this,o)};
async function frozen(options:any){
 const live=document.querySelector('#worldCanvas') as HTMLCanvasElement, cv=document.createElement('canvas');
 cv.width=live.width;cv.height=live.height;cv.style.cssText='position:fixed;left:-10000px;top:0;width:'+live.clientWidth+'px;height:'+live.clientHeight+'px';document.body.append(cv);
 let changed=performance.now();let engine=new FieldObserverRenderer(cv,new ResidentContinuity(),()=>{changed=performance.now()});let last='',stable=0,start=performance.now();
 try{for(let i=0;i<40;i++){oldDraw.call(engine,{...options,paused:true});await wait(100);let now=cv.toDataURL('image/png');stable=now===last?stable+1:0;last=now;if(stable>=3&&performance.now()-changed>350&&performance.now()-start>600)return last;}throw Error('renderer did not settle');}
 finally{engine.dispose();cv.remove();}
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
const initial=live();if(initial.world.minute!==480||initial.residents.length!==4)throw Error('initial '+JSON.stringify(initial.world));
await wait(1600);const rows=[], png:Record<string,string>={};
const ms=(moves:number,dx:number,dy:number)=>Array.from({length:moves},()=>[dx,dy]);
const path=[[0,0],...ms(17,1,0),...ms(17,0,1),...ms(17,-1,0),...ms(17,0,-1),[1,1],[-1,-1],[-1,0],[1,0]];
for(let i=0;i<path.length;i++){
const [dx,dy]=path[i],old=live(),oldRadius=old.terrain?.radiusChunks;calls.length=0;const t=performance.now();actions.moveObserver(dx,dy);const elapsed=performance.now()-t, timings=calls.slice(),s=live(),v=s.terrain;
if(!v?.available||s.camera.centerChunkX!==old.camera.centerChunkX+dx||s.camera.centerChunkY!==old.camera.centerChunkY+dy||s.world.minute!==480)throw Error('camera or time '+i);
const ser=timings.reduce((n,x)=>n+x[1],0);rows.push({i,center:[v.centerChunkX,v.centerChunkY],radius:v.radiusChunks,oldRadius,dt:elapsed,ser,calls:timings,terrain:await textHash(v),res:await textHash(s.residents), cardinal:Math.abs(dx)+Math.abs(dy)===1});
if([0,1,9,14,17,34,51,68].includes(i)){if(!liveOptions||liveOptions.centerX!==v.centerChunkX||liveOptions.centerY!==v.centerChunkY||liveOptions.paused!==true)throw Error('unmatched active frame '+i);png[i]=await frozen(liveOptions);}
await wait(0);}
const save=session!.saveWorld();const hash=await hex(Uint8Array.from(atob(save),c=>c.charCodeAt(0)));const retired=await Bridge.connect();if(!retired.restoreSnapshotBase64(save))throw Error('restore');retired.runMinutes(1);
const next=await hex(Uint8Array.from(atob(retired.saveSnapshotBase64()),c=>c.charCodeAt(0)));retired.dispose();
if(document.querySelector('.render-fallback-banner'))throw Error('display fallback');return {rows,hash,next,png,screen:[innerWidth,innerHeight],ua:navigator.userAgent,seed:initial.world.worldSeed};}
(window as any).__cameraProof=execute;