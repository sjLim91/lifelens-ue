import {WorldRenderer} from './src/render/world-renderer';
import {WORLD_GRID_CONTRACT} from './src/runtime/lifelens-contract';
const SEED='12345', ACTOR='4', TOOL='17246528720808737391';
const relevant=new Map([[2319,{label:'completed',hash:'bb7aeb0ba53e976bb0232b9743b3b54cfbc6b71f8dd1c8b12cd9805bb8d1ef2f'}],
  [6601,{label:'active',hash:'2abd79e5a9607d53cbff33a3e8a38f54d84048256376d345f678bd081845ee12'}]]);
const toHex=(b:ArrayBuffer)=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const digest=async(b:Uint8Array)=>toHex(await crypto.subtle.digest('SHA-256',b));
const bytes=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const assert=(ok:unknown,why:string)=>{if(!ok)throw Error(why);};

const pause=(ms:number)=>new Promise(ok=>setTimeout(ok,ms));
async function go(){
 const wasmURL=new URL('./runtime/lifelens_core.wasm',document.baseURI);
 const jsURL=new URL('./runtime/lifelens_core.js',document.baseURI);
 const wasm=new Uint8Array(await (await fetch(wasmURL)).arrayBuffer());
 const wasmSHA=await digest(wasm);
 assert(wasmSHA==='ed2ca54aa007306527d6fa79a825639180642dc3eb6e36efc1c062ab1bc25c74','unexpected runtime');
 const {default:create}=await import(/* @vite-ignore */ jsURL.href);
 const module=await create({wasmBinary:wasm,locateFile:()=>wasmURL.href});
 const core=new module.LifeLensWebClient();
 assert(core.newGame(SEED,'',4),'newGame failed');
 const result:any={wasmSHA,mobile:{w:innerWidth,h:innerHeight,dpr:devicePixelRatio,coarse:matchMedia('(pointer:coarse)').matches},cases:{}};
 
 try{
  for(let minute=480;minute<=6601;minute++){
   const fixture=relevant.get(minute);
   if(fixture){
    assert(JSON.parse(core.worldOverviewJson()).minute===minute,'native clock mismatch');
    const snapshot=core.saveSnapshotBase64();
    const saveSHA=await digest(bytes(snapshot));
    assert(saveSHA===fixture.hash,'native save mismatch '+minute);
    const residents=JSON.parse(core.residentRuntimeJson()).residents;
    const target=residents.find((r:any)=>r.id===ACTOR);
    assert(target?.presentation?.artifactTool?.id===TOOL,'native tool mismatch '+minute);
    assert(target.presentation.contextActionToken===(minute===2319?'0':'284'),'native stage mismatch '+minute);

    const centerChunkX=Math.floor(target.gridX/32),centerChunkY=Math.floor(target.gridY/32);
    const unit=WORLD_GRID_CONTRACT.worldUnitsPerChunk;
    const view={width:innerWidth,height:innerHeight,zoom:3.2,centerChunkX,centerChunkY,
      panX:(target.gridX/32-centerChunkX-.5)*unit,panZ:(target.gridY/32-centerChunkY-.5)*unit};
    const terrain=JSON.parse(core.terrainWindowJson(centerChunkX,centerChunkY,2));
    const environment=JSON.parse(core.dynamicEnvironmentJson(centerChunkX,centerChunkY));
    const civilization=JSON.parse(core.civilizationWorldJson(32));
    const worldObjects=JSON.parse(core.worldObjectsJson());

    const canvas=document.createElement('canvas');
    canvas.style.cssText='width:100vw;height:100vh;display:block;';
    document.body.replaceChildren(canvas);
    let rendererError='';
    const renderer=new WorldRenderer(canvas,(reason,error)=>{rendererError=reason+': '+String(error)});
    renderer.resize(innerWidth,innerHeight);
    renderer.setTerrain(terrain);renderer.setAuthoritativeSpatialTargets(civilization,worldObjects,terrain);
    renderer.setSelectedResident(ACTOR);
    renderer.setResidents(residents,terrain,centerChunkX,centerChunkY);
    renderer.setSimulationMinute(minute);renderer.setSimulationSpeed(1);
    renderer.setEnvironment(environment);
    renderer.setCamera({...view, angle:0.65,elevation:0.5},true);
    renderer.start();
    try {
      const live=renderer as any;
      const layer=live.world.residentLayer;
      let actor:any=null;
      for(let i=0;i<240;i++){
        actor=layer.actors.get(ACTOR);
        if(rendererError)throw Error(rendererError);
        if(actor?.root.visible&&actor?.actions?.get('harvest')&&actor.active&&live.renderer.info.render.calls>0)break;
        await pause(100);
      }
      assert(actor?.root.visible&&actor.actions.get('harvest')&&actor.active,'resident or authored harvest clip not active '+minute);
      const draw=()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
      let actorDraws=0,propDraws=0,cueDraws=0;
      const watch=(o:any,counter:()=>void)=>{
        const previous=o.onAfterRender;
        o.onAfterRender=function(...args:any[]){
          if(args[2]===live.world.camera)counter();
          previous.apply(this,args);
        };
      };
      actor.model.traverse((o:any)=>{if(o.isMesh)watch(o,()=>actorDraws++);});
      watch(actor.inventoryProps.load,()=>propDraws++);
      if(actor.actionCue?.sprite)watch(actor.actionCue.sprite,()=>cueDraws++);
      for(let i=0;i<30&&!actorDraws;i++)await draw();
      assert(actorDraws>0,'selected resident never drawn into the camera '+minute);
      const active=actor.active, action=actor.actions.get(active);
      const before=action?.time;
      for(let i=0;i<12&&action.time===before;i++){await pause(80);await draw();}
      const info=live.renderer.info.render;
      const allowed=layer.productionTargets.interacting(actor.presentation,actor.current.x,actor.current.z,centerChunkX,centerChunkY);
      assert(!rendererError&&action.isRunning()&&action.time!==before&&info.calls>0,'no actual WebGL animation '+minute);
      assert(core.saveSnapshotBase64()===snapshot,'renderer mutated Core '+minute);
      result.cases[fixture.label]={minute,core:target.presentation,saveSHA,active,
        clip:action.getClip().name,knownHarvestClip:actor.actions.get('harvest').getClip().name,
        activeToken:actor.presentation.contextActionToken,position:actor.current.toArray(),
        running:action.isRunning(),actuallyAdvanced:action.time!==before,visible:actor.root.visible,
        actualDraws:info.calls,actorDraws,propDraws,painterAllowed:allowed,
        cue:{text:actor.actionCue?.text??null,visible:actor.actionCue?.sprite.visible===true,draws:cueDraws},
        propVisible:actor.inventoryProps.loadRoot.visible,
        propVertices:actor.inventoryProps.load.geometry.getAttribute('position')?.count??0};

      (window as any).d06CaptureFixture=fixture.label;
      for(let i=0;i<240 && (window as any).d06CapturedFixture!==fixture.label;i++)await pause(100);
      assert((window as any).d06CapturedFixture===fixture.label,'runner capture timeout');
    } finally{renderer.dispose();}
   }
   if(minute<6601)core.runMinutes(1);
  }
  Object.assign(window,{d06Result:result});
 }finally{core.delete();}
}
go().catch(e=>Object.assign(window,{d06Error:e?.stack??String(e)}));
