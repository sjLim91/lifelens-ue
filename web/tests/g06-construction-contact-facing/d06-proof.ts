import {paintFieldWorld} from './src/render/field-observer-renderer';
import {FieldResidentMotion} from './src/render/field-resident-presentation';
import {FieldSpriteAtlas} from './src/render/field-asset-atlas';
import {FieldTerrainCompositor} from './src/render/field-terrain-compositor';
import {ResidentContinuity} from './src/runtime/resident-continuity';
import {WORLD_GRID_CONTRACT} from './src/runtime/lifelens-contract';

const SEED='12345', ACTOR='1';
const relevant=new Map([[1246,{label:'work',hash:'7785d7c5c367b247f1436e9c452f8dc551e2b897e111725bc1c5cd5e99e7ae21'}], [1252,{label:'idle',hash:'8ab97b87a606b66f71416a479d0066afc5b0914686252e507491ffd82b1c8b56'}]]);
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
let ring:{x:number,y:number;drawIndex:number}|null=null;
const ellipse=ctx.ellipse.bind(ctx);
ctx.ellipse=(...a:Parameters<typeof ellipse>)=>{
 if(ctx.strokeStyle==='#f6e9b1')ring={x:a[0],y:a[1],drawIndex:poses.length};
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
 assert(wasmSHA==='29b91bf3172ab904fa5744dbef23d3ce3f06c4bd9051055763c14537fd4ec633','unexpected runtime');
 const {default:create}=await import(/* @vite-ignore */ jsURL.href);
 const module=await create({wasmBinary:wasm,locateFile:()=>wasmURL.href});
 const core=new module.LifeLensWebClient();
 assert(core.newGame(SEED,'',4),'newGame failed');
 const result:any={wasmSHA,mobile:{w:innerWidth,h:innerHeight,dpr:devicePixelRatio,coarse:matchMedia('(pointer:coarse)').matches},cases:{}};
 const images:any={};
 try{
  for(let minute=480;minute<=1252;minute++){
   const fixture=relevant.get(minute);
   if(fixture){
    assert(JSON.parse(core.worldOverviewJson()).minute===minute,'native clock mismatch');
    const snapshot=core.saveSnapshotBase64();
    const saveSHA=await digest(bytes(snapshot));
    assert(saveSHA===fixture.hash,'native save mismatch '+minute);
    const residents=JSON.parse(core.residentRuntimeJson()).residents;
    const target=residents.find((r:any)=>r.id===ACTOR);
    if(fixture.label==='work')assert(target?.presentation?.facilityAction==='Work'&&target.presentation.contextActionToken==='63','native stage mismatch '+minute);
    const centerChunkX=Math.floor(target.gridX/32),centerChunkY=Math.floor(target.gridY/32);
    const unit=WORLD_GRID_CONTRACT.worldUnitsPerChunk;
    const view={width:canvas.width,height:canvas.height,zoom:3.2,centerChunkX,centerChunkY,
      panX:(target.gridX/32-centerChunkX-.5)*unit,panZ:(target.gridY/32-centerChunkY-.5)*unit};
    const terrain=JSON.parse(core.terrainWindowJson(centerChunkX,centerChunkY,2));
    const environment=JSON.parse(core.dynamicEnvironmentJson(centerChunkX,centerChunkY));
    const civilization=JSON.parse(core.civilizationWorldJson(32));
    const worldObjects=JSON.parse(core.worldObjectsJson());
    const facility=civilization.facilities.find((site:any)=>site.id===target.presentation.facilityId);
    if(fixture.label==='work')assert(facility?.state==='UnderConstruction'&&facility.kind==='SleepingPlace'
      &&facility.gridX===target.presentation.targetGridX&&facility.gridY===target.presentation.targetGridY,'actual facility mismatch');
    const options:any={terrain,residents,environment,civilization,worldObjects,
      centerX:centerChunkX,centerY:centerChunkY,zoom:3.2,pixelRatio:devicePixelRatio,
      paused:false,worldMinute:minute,selectedResidentId:ACTOR,residentCloseup:true};
    let rendered:any=null;
    let debug:any=null;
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
     debug={marker,chosen,ring,poses:poses.slice(0,8)};
     if(marker&&chosen){
       // The active painter emits the hit marker at the draw footpoint y - 6.
       // Selected accent rings are independent, including off-screen rings.
       const anchor={x:marker.x,y:marker.y+6};
       const matches=poses.filter(row=>rad(row,anchor)<.1);
       // Two residents may share a Core cell. Accept the actual layered paint
       // only when every body there matches the selected observation.
       const row=matches.length&&matches.every(v=>v.pose===chosen.pose&&v.facing===chosen.facing)?matches[0]:undefined;
       if(row){
         rendered={marker,anchor,actualPose:row.pose, actualFacing:row.facing, renderedTool:tools.some(p=>rad(p,anchor)<.1),
           selectedTool:chosen.tool?.id??null};break;
       }
     }
     await pause(50);
    }
    assert(rendered,'resident authored rig not painted '+minute+' '+JSON.stringify(debug));
    assert(core.saveSnapshotBase64()===snapshot,'renderer or observer mutated Core '+minute);
    result.cases[fixture.label]={minute,saveSHA,core:{x:target.gridX,y:target.gridY,
       token:target.presentation.contextActionToken,facility,expectedFacing:fixture.label==='work'?'NE':'S',stage:target.presentation.facilityAction},
       ...rendered};
    images[fixture.label]=canvas.toDataURL();
   }
   if(minute<1252)core.runMinutes(1);
  }
  Object.assign(window,{d06Result:result,d06Images:images});
 }finally{core.delete();atlas.dispose();compositor.clear();}
}
go().catch(e=>Object.assign(window,{d06Error:e?.stack??String(e)}));
