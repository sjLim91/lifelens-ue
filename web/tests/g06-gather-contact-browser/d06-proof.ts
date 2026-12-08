import {paintFieldWorld} from './src/render/field-observer-renderer';
import {FieldResidentMotion} from './src/render/field-resident-presentation';
import {FieldSpriteAtlas} from './src/render/field-asset-atlas';
import {FieldTerrainCompositor} from './src/render/field-terrain-compositor';
import {ResidentContinuity} from './src/runtime/resident-continuity';
import {WORLD_GRID_CONTRACT} from './src/runtime/lifelens-contract';

const SEED='12345', ACTOR='4', TOOL='17246528720808737391';
const relevant=new Map([[2319,{label:'completed',hash:'bb7aeb0ba53e976bb0232b9743b3b54cfbc6b71f8dd1c8b12cd9805bb8d1ef2f'}],
  [6601,{label:'active',hash:'2abd79e5a9607d53cbff33a3e8a38f54d84048256376d345f678bd081845ee12'}]]);
const toHex=(b:ArrayBuffer)=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const digest=async(b:Uint8Array)=>toHex(await crypto.subtle.digest('SHA-256',b));
const bytes=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const assert=(ok:unknown,why:string)=>{if(!ok)throw Error(why);};
const canvas=document.querySelector('canvas')!;
const ctx=canvas.getContext('2d')!;
canvas.width=Math.round(innerWidth*devicePixelRatio);
canvas.height=Math.round(innerHeight*devicePixelRatio);
const atlas=new FieldSpriteAtlas(()=>{},true);
const compositor=new FieldTerrainCompositor(true);
const continuity=new ResidentContinuity();
const rad=(p:any,q:any)=>Math.hypot(p.x-q.x,p.y-q.y);
const poses:any[]=[], tools:any[]=[];
let ring:{x:number,y:number}|null=null;
const ellipse=ctx.ellipse.bind(ctx);
ctx.ellipse=(...a:Parameters<typeof ellipse>)=>{
 if(ctx.strokeStyle==='#fff2af')ring={x:a[0],y:a[1]};
 return ellipse(...a);
};
const rig=atlas.drawRigResident.bind(atlas);
atlas.drawRigResident=(...args:Parameters<typeof rig>)=>{
 const matrix=args[0].getTransform();
 const painted=rig(...args);
 if(painted)poses.push({pose:args[4],facing:args[3],x:matrix.e,y:matrix.f});
 return painted;
};
const tr=ctx.translate.bind(ctx);
ctx.translate=(x:number,y:number)=>{
 if(x===26&&y===-56){
   const a=ctx.getTransform();
   tools.push({x:a.e,y:a.f});
 }
 return tr(x,y);
};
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
 const images:any={};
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
    const view={width:canvas.width,height:canvas.height,zoom:3.2,centerChunkX,centerChunkY,
      panX:(target.gridX/32-centerChunkX-.5)*unit,panZ:(target.gridY/32-centerChunkY-.5)*unit};
    const terrain=JSON.parse(core.terrainWindowJson(centerChunkX,centerChunkY,2));
    const environment=JSON.parse(core.dynamicEnvironmentJson(centerChunkX,centerChunkY));
    const civilization=JSON.parse(core.civilizationWorldJson(32));
    const worldObjects=JSON.parse(core.worldObjectsJson());
    const options:any={terrain,residents,environment,civilization,worldObjects,
      centerX:centerChunkX,centerY:centerChunkY,zoom:3.2,pixelRatio:devicePixelRatio,
      paused:false,worldMinute:minute,selectedResidentId:ACTOR,residentCloseup:true};
    let rendered:any=null;
    for(let retries=0;retries<90;retries++){
     poses.length=0;tools.length=0;ring=null;
     const motion=new FieldResidentMotion();
     const actual=motion.frame.bind(motion);
     let chosen:any=null;
     motion.frame=(...args:Parameters<typeof actual>)=>{
       const f=actual(...args);
       if(args[0].id===ACTOR)chosen=f;
       return f;
     };
     const report=paintFieldWorld(ctx,view,options,continuity,atlas,motion,200,compositor);
     const marker=report.markers.find(m=>m.kind==='resident'&&m.id===ACTOR);
     if(marker&&chosen&&ring){
       const anchor=ring;
       const rows=poses.filter(p=>rad(p,anchor)<.1);
       if(rows.length===1&&rows[0].pose===chosen.pose){
         rendered={marker,anchor,actualPose:rows[0].pose,renderedTool:tools.some(p=>rad(p,anchor)<.1),
           selectedTool:chosen.tool?.id??null};break;
       }
     }
     await pause(50);
    }
    assert(rendered,'resident authored rig not painted '+minute);
    assert(core.saveSnapshotBase64()===snapshot,'renderer or observer mutated Core '+minute);
    result.cases[fixture.label]={minute,saveSHA,core:{x:target.gridX,y:target.gridY,
       token:target.presentation.contextActionToken,tool:target.presentation.artifactTool.id},
       ...rendered};
    images[fixture.label]=canvas.toDataURL();
   }
   if(minute<6601)core.runMinutes(1);
  }
  Object.assign(window,{d06Result:result,d06Images:images});
 }finally{core.delete();atlas.dispose();compositor.clear();}
}
go().catch(e=>Object.assign(window,{d06Error:e?.stack??String(e)}));
