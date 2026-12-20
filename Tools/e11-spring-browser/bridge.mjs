
// Validation entry only. Loaded before the normal LifeLens entry, from an isolated copy.
import {observerStore} from '../../src/state/observer-store.ts';
import {observerActions} from '../../src/state/observer-actions.ts';
import {readPersistedWorld} from '../../src/runtime/offline-world-store.ts';
import {FieldObserverRenderer} from '../../src/render/field-observer-renderer.ts';
import {FieldSpriteAtlas} from '../../src/render/field-asset-atlas.ts';

const idList=Array.from({length:7},(_,i)=>'-14:-14:949046921970004788'+(i+1));
const ids=new Set(idList);
const expectedY=[-438,-434,-443,-432,-444,-441,-448];
const ready=()=>observerStore.getSnapshot();
const check=(ok,message)=>{if(!ok)throw new Error(message);};
async function until(test,message,ms=15000){
  const end=performance.now()+ms;
  do{if(await test())return;await new Promise(r=>setTimeout(r,50));}while(performance.now()<end);
  throw new Error(message);
}
function selectedFish(s){
  const t=s.terrain?.wildlife?.animals??[];
  return idList.map(id=>t.find(a=>a.id===id)??null);
}
function assertExact(s){
  check(String(s.world.worldSeed)==='8'&&Number(s.world.minute)===480&&s.simulationSpeed===0,
    'Require normal seed 8/v4 paused at m480; do not advance or restore a fixture');
  check(s.camera.centerChunkX===-14&&s.camera.centerChunkY===-14,'Wrong observer centre');
  const spring=s.terrain?.chunks?.find(c=>c.x===-14&&c.y===-14);
  check(spring?.waterKind==='Spring'&&spring.waterFootprintRadiusCells===0.658123&&
    spring.hasDownstream&&spring.downstreamChunkX===-14&&spring.downstreamChunkY===-15,
    'Wrong Core spring geometry');
  const observed=selectedFish(s);
  check(observed.every((a,i)=>a?.species==='FreshwaterFish'&&a.gridX===-432&&a.gridY===expectedY[i]),
    'Require all seven actual Core fish at their original positions');
  return observed.map(a=>({id:a.id,x:a.gridX,y:a.gridY,which:a.species}));
}
const atlasDraw=FieldSpriteAtlas.prototype.drawWildlife;
const imageDraw=CanvasRenderingContext2D.prototype.drawImage;
const fieldDraw=FieldObserverRenderer.prototype.draw;
let requested=null, active=null, activeId=null;
const frameAttempts=new Map();
function pixels(ctx,b){return ctx.getImageData(b.x,b.y,b.w,b.h).data;}
function same(a,b,k){return a[k]===b[k]&&a[k+1]===b[k+1]&&a[k+2]===b[k+2]&&a[k+3]===b[k+3];}
function boxFor(ctx,dx,dy,w,h){
  const m=ctx.getTransform();
  const p=[[dx,dy],[dx+w,dy],[dx,dy+h],[dx+w,dy+h]]
    .map(([x,y])=>[m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f]);
  const x=Math.max(0,Math.floor(Math.min(...p.map(x=>x[0])))-1);
  const y=Math.max(0,Math.floor(Math.min(...p.map(x=>x[1])))-1);
  const r=Math.min(ctx.canvas.width,Math.ceil(Math.max(...p.map(x=>x[0])))+1);
  const b=Math.min(ctx.canvas.height,Math.ceil(Math.max(...p.map(x=>x[1])))+1);
  return r>x&&b>y?{x,y,w:r-x,h:b-y}:null;
}
FieldSpriteAtlas.prototype.drawWildlife=function(ctx,animal,...tail){
  if(!active||ctx.canvas.id!=='worldCanvas'||!ids.has(animal.id))return atlasDraw.call(this,ctx,animal,...tail);
  const previous=activeId;
  activeId=animal.id;
  try {
    const drawn=atlasDraw.call(this,ctx,animal,...tail);
    frameAttempts.set(animal.id,drawn);
    return drawn;
  } finally {activeId=previous;}
};
CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
  if(!active||!activeId||this.canvas.id!=='worldCanvas'||!(image instanceof HTMLImageElement)||
     !new URL(image.currentSrc||image.src,location.href).pathname.endsWith('/field/wildlife-freshwater-fish.webp')||
     args.length!==8)return imageDraw.call(this,image,...args);
  let b,before;
  try {
    b=boxFor(this,...args.slice(4));
    if(b&&b.w*b.h<=20000)before=pixels(this,b);
    else active.errors.push('fish rectangle absent or too large');
  } catch(e){active.errors.push(String(e));}
  const result=imageDraw.call(this,image,...args);
  if(before)try{
    active.events.push({id:activeId,b,before,after:pixels(this,b),ctx:this,
      spriteSource:args.slice(0,4),destination:args.slice(4)});
  }catch(e){active.errors.push(String(e));}
  return result;
};
FieldObserverRenderer.prototype.draw=function(opts){
  const job=requested;
  if(!job||opts.centerX!==-14||opts.centerY!==-14||opts.residentCloseup||
    !opts.paused||opts.worldMinute!==480)return fieldDraw.call(this,opts);
  requested=null;
  active={events:[],errors:[]};
  frameAttempts.clear();
  let result;
  try{result=fieldDraw.call(this,opts);}catch(e){active=null;frameAttempts.clear();job.reject(e);throw e;}
  try {
    const canvas=document.querySelector('#worldCanvas');
    const rows=active.events.map(({id,b,before,after,ctx,spriteSource,destination})=>{
      const final=pixels(ctx,b);let changed=0,retained=0;
      for(let i=0;i<after.length;i+=4)if(!same(before,after,i)){
        changed++;
        if(same(after,final,i))retained++;
      }
      return {id,changed,retained,b,spriteSource,destination};
    });
    const s=ready(),observed=assertExact(s);
    job.resolve({observed,rows,attempts:Object.fromEntries(frameAttempts),errors:active.errors,
      viewport:{w:canvas.width,h:canvas.height,cssW:canvas.clientWidth,cssH:canvas.clientHeight,
        dpr:devicePixelRatio,zoom:opts.zoom,panX:opts.panX??0,panY:opts.panZ??0},
      canvasPng:canvas.toDataURL('image/png')});
  }catch(e){job.reject(e);}finally{active=null;frameAttempts.clear();}
  return result;
};
async function prepare(){
  await until(()=>ready().runtime.status==='ready'&&observerActions.ready,'Observer never became ready');
  observerActions.setSimulationSpeed(0);
  await until(async()=>Boolean(await readPersistedWorld()),'Synthetic initial world did not save');
  let fired=false;
  const un=observerStore.subscribe(()=>{
    if(fired||String(ready().world.worldSeed)!=='8')return;
    fired=true;
    queueMicrotask(()=>observerActions.setSimulationSpeed(0));
  });
  try{
    observerActions.createWorld('8');
    await until(()=>String(ready().world.worldSeed)==='8'&&ready().simulationSpeed===0,'Real New Game refused');
  }finally{un();}
  check(Number(ready().world.minute)===480,'New world advanced before pause; no state correction allowed');
  observerActions.selectResident(null);
  const cam=ready().camera;
  observerActions.moveObserver(-14-cam.centerChunkX,-14-cam.centerChunkY);
  await until(()=>selectedFish(ready()).every(Boolean),'Actual Core fish not received');
  return assertExact(ready());
}
function capture(){
  check(!requested,'a capture is already pending');
  assertExact(ready());
  return new Promise((resolve,reject)=>{
    const clock=setTimeout(()=>{if(requested?.clock===clock)requested=null;reject(new Error('No exact field draw'));},4000);
    requested={clock, resolve:x=>{clearTimeout(clock);resolve(x);},reject:e=>{clearTimeout(clock);reject(e);}};
    // Existing camera action; already centered and planned pan is zero.
    observerActions.moveObserver(0,0);
  });
}
function uninstall(){
  check(!requested&&!active,'do not remove observers mid-frame');
  FieldObserverRenderer.prototype.draw=fieldDraw;
  FieldSpriteAtlas.prototype.drawWildlife=atlasDraw;
  CanvasRenderingContext2D.prototype.drawImage=imageDraw;
  return FieldObserverRenderer.prototype.draw===fieldDraw&&FieldSpriteAtlas.prototype.drawWildlife===atlasDraw&&
    CanvasRenderingContext2D.prototype.drawImage===imageDraw;
}
window.e11SpringVisual={prepare,capture,uninstall,assertExact:()=>assertExact(ready())};
