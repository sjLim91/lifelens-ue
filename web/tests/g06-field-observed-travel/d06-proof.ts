import {paintFieldWorld} from './src/render/field-observer-renderer';
import {FieldResidentMotion} from './src/render/field-resident-presentation';
import {FieldWildlifeMotion} from './src/render/field-wildlife-motion';
import {FieldSpriteAtlas} from './src/render/field-asset-atlas';
import {FieldTerrainCompositor} from './src/render/field-terrain-compositor';
import {ResidentContinuity} from './src/runtime/resident-continuity';
import {WORLD_GRID_CONTRACT as GRID} from './src/runtime/lifelens-contract';

const ACTOR='1', HARE='-26:-18:10861317966201356289';
const hash=async(b:Uint8Array)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),n=>n.toString(16).padStart(2,'0')).join('');
const pause=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const assert=(value:unknown,message:string)=>{if(!value)throw Error(message);};
const canvas=document.querySelector('canvas')!,ctx=canvas.getContext('2d')!;
canvas.width=Math.round(innerWidth*devicePixelRatio);canvas.height=Math.round(innerHeight*devicePixelRatio);
const atlas=new FieldSpriteAtlas(()=>{},true),terrainPainter=new FieldTerrainCompositor(true),continuity=new ResidentContinuity();
const residentDraw=atlas.drawRigResident.bind(atlas), wildlifeDraw=atlas.drawWildlife.bind(atlas);
let bodies:any[]=[],animals:any[]=[];
atlas.drawRigResident=(...args:Parameters<typeof residentDraw>)=>{
 const m=args[0].getTransform();
 const ok=residentDraw(...args);
 if(ok)bodies.push({x:m.e,y:m.f,pose:args[4],facing:args[3],step:args[5]});
 return ok;
};
atlas.drawWildlife=(...args:Parameters<typeof wildlifeDraw>)=>{
 const ok=wildlifeDraw(...args);
 if(ok&&args[1].id===HARE)animals.push({x:args[3],y:args[4],...args[2]});
 return ok;
};
const cx=-26,cy=-18,zoom=1.15,centerX=-807,centerY=-549;
const view={width:canvas.width,height:canvas.height,zoom,centerChunkX:cx,centerChunkY:cy,
 panX:(centerX/32-cx-.5)*GRID.worldUnitsPerChunk,panZ:(centerY/32-cy-.5)*GRID.worldUnitsPerChunk};
async function go(){
 const wasmURL=new URL('./runtime/lifelens_core.wasm',document.baseURI),jsURL=new URL('./runtime/lifelens_core.js',document.baseURI);
 const wasm=new Uint8Array(await (await fetch(wasmURL)).arrayBuffer()),wasmSHA=await hash(wasm);
 assert(wasmSHA==='29b91bf3172ab904fa5744dbef23d3ce3f06c4bd9051055763c14537fd4ec633','WASM changed');
 const {default:create}=await import(/* @vite-ignore */jsURL.href);
 const mod=await create({wasmBinary:wasm,locateFile:()=>wasmURL.href}),c=new mod.LifeLensWebClient();
 assert(c.newGame('12345','',4),'new world');
 const snapshot=async(minute:number)=>{
  while(JSON.parse(c.worldOverviewJson()).minute<minute)c.runMinutes(1);
  const save=await hash(Uint8Array.from(atob(c.saveSnapshotBase64()),ch=>ch.charCodeAt(0)));
  const expected=minute===534?'dd1ed78e34668c748286ca392a6cbb60d79913a5ae168a5d5a5f8e2c615cd960':'3793857de5b27661cec9e2047b3bf9b0f1dac6957bd8a2465f4038524a05a278';
  assert(save===expected,'save identity '+minute);
  const residents=JSON.parse(c.residentRuntimeJson()).residents;
  const terrain=JSON.parse(c.terrainWindowJson(cx,cy,2));
  const environment=JSON.parse(c.dynamicEnvironmentJson(cx,cy));
  const civilization=JSON.parse(c.civilizationWorldJson(32));
  const worldObjects=JSON.parse(c.worldObjectsJson());
  const actor=residents.find((r:any)=>r.id===ACTOR),hare=terrain.wildlife.animals.find((a:any)=>a.id===HARE);
  assert(actor?.presentation?.phase==='Moving'&&actor.presentation.contextActionToken==='1'&&actor.presentation.civilizationResourceNode==='6789799674875131376'&&actor.presentation.targetGridX===-806&&actor.presentation.targetGridY===-550&&hare,'observations missing');
  return {save,actor,hare,opts:{terrain,residents,environment,civilization,worldObjects,centerX:cx,centerY:cy,
   zoom,pixelRatio:devicePixelRatio,paused:false,worldMinute:minute,selectedResidentId:ACTOR,residentCloseup:true}};
 };
 try{
  const first=await snapshot(534),second=await snapshot(540); const frames:any[]=[];const images:any={};
  const residentMotion=new FieldResidentMotion(),wildMotion=new FieldWildlifeMotion();
  function paint(which:any,time:number){
    bodies=[];animals=[];
    const stats=paintFieldWorld(ctx,view,which.opts,continuity,atlas,residentMotion,time,terrainPainter,wildMotion);
    const a=stats.markers.find(m=>m.kind==='resident'&&m.id===ACTOR);
    const b=a&&bodies.find(v=>Math.hypot(v.x-a.x,v.y-a.y-6)<.1);
    const h=animals[0];return b&&h?{time,resident:b,hare:h}:null;
  }
  for(let n=0;n<120&&!paint(first,0);n++)await pause(50);
  for(const [i,t] of [0,499,500,583,666,750,833,916,999].entries()){
    let f=paint(t<500?first:second,t);
    for(let retries=0;retries<100&&!f;retries++){await pause(35);f=paint(t<500?first:second,t);}
    assert(f,'Actual matched render missing '+t);
    frames.push(f);if([0,500,666,916].includes(t))images[t]=canvas.toDataURL();
  }
  const final=await hash(Uint8Array.from(atob(c.saveSnapshotBase64()),ch=>ch.charCodeAt(0)));
  assert(final===second.save,'save changed');
  Object.assign(window,{d06Result:{wasmSHA,phaseCadence:{realMs:500,simMinutes:6},mobile:{w:innerWidth,h:innerHeight,dpr:devicePixelRatio},
   first:{save:first.save,actor:first.actor,hare:first.hare},second:{save:second.save,actor:second.actor,hare:second.hare},frames},d06Images:images});
 }finally{c.delete();atlas.dispose();terrainPainter.clear();}
}
go().catch(e=>Object.assign(window,{d06Error:e?.stack??String(e)}));
