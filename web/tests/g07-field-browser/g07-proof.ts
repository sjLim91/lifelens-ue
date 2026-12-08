import {paintFieldWorld} from './src/render/field-observer-renderer';
import {FieldWildlifeMotion} from './src/render/field-wildlife-motion';
import {FieldSpriteAtlas} from './src/render/field-asset-atlas';
import {FieldTerrainCompositor} from './src/render/field-terrain-compositor';
import {ResidentContinuity} from './src/runtime/resident-continuity';

const SEED='16616437913577436908';
const POSITIVE='-32:-29:4314791224360828931', NEGATIVE='-32:-29:4314791224360828929';
const relevant=new Set([539,540,1439,1440,1441]);
const toHex=(b:ArrayBuffer)=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const digest=async(b:Uint8Array)=>toHex(await crypto.subtle.digest('SHA-256',b));
const bytes=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const assert=(ok:unknown,description:string)=>{if(!ok)throw Error(description);};
const canvas=document.querySelector('canvas')!;
const ctx=canvas.getContext('2d')!;
canvas.width=Math.round(innerWidth*devicePixelRatio);
canvas.height=Math.round(innerHeight*devicePixelRatio);
const scene={width:canvas.width,height:canvas.height,zoom:2.8,centerChunkX:-32,centerChunkY:-29};
const atlas=new FieldSpriteAtlas(()=>{},true);
const compositor=new FieldTerrainCompositor(true);
const continuity=new ResidentContinuity();
const draws:any[]=[];
const original:any=ctx.drawImage.bind(ctx);
(ctx as any).drawImage=(image:any,...args:number[])=>{
  original(image,...args);
  if(args.length===8 && /\/wildlife-hare\.webp(?:[?#]|$)/.test(image.src||'')){
    const [sx,sy,sw,sh,x,y,w,h]=args;
    draws.push({clip:['idle','walk','run','hunt','forage','drink','rest'][Math.floor(sy/sh/4)],
      row:sy/sh,direction:sx/sw,x:x+w/2,y:y+h*.74,asset:new URL(image.src).pathname,width:w,height:h});
  }
};
const pause=(ms:number)=>new Promise(ok=>setTimeout(ok,ms));
async function go(){
  const wasmURL=new URL('./runtime/lifelens_core.wasm',document.baseURI);
  const jsURL=new URL('./runtime/lifelens_core.js',document.baseURI);
  const wasm=new Uint8Array(await (await fetch(wasmURL)).arrayBuffer());
  const wasmSHA=await digest(wasm);
  assert(wasmSHA==='a9751f2f2cfb6d6e2c966d8d21240686710caf16183db4a4529eba7c27ce52df','unexpected runtime');
  const {default:create}=await import(/* @vite-ignore */ jsURL.href);
  const module=await create({wasmBinary:wasm,locateFile:()=>wasmURL.href});
  const core=new module.LifeLensWebClient();
  assert(core.newGame(SEED,'',4),'newGame failed');
  const frames=new Map;
  const captures:any={};
  const output:any={wasmSHA,mobile:{w:innerWidth,h:innerHeight,dpr:devicePixelRatio,coarse:matchMedia('(pointer:coarse)').matches},samples:{},positive:[],negative:[]};
  try{
    for(let minute=480;minute<=1441;minute++){
      if(relevant.has(minute)){
        const overview=JSON.parse(core.worldOverviewJson());
        assert(overview.minute===minute,'unexpected native clock '+minute);
        const snapshot=core.saveSnapshotBase64();
        const terrain=JSON.parse(core.terrainWindowJson(scene.centerChunkX,scene.centerChunkY,2));
        const residents=JSON.parse(core.residentRuntimeJson()).residents;
        const environment=JSON.parse(core.dynamicEnvironmentJson(scene.centerChunkX,scene.centerChunkY));
        const civilization=JSON.parse(core.civilizationWorldJson(32));
        const worldObjects=JSON.parse(core.worldObjectsJson());
        const targetId=minute<1000?NEGATIVE:POSITIVE;
        const live=terrain.wildlife.animals.find((a:any)=>a.id===targetId);
        assert(live,'target not found '+minute);
        assert(core.saveSnapshotBase64()===snapshot,'observation mutated snapshot '+minute);
        output.samples[minute]={live,sha:await digest(bytes(snapshot))};
        frames.set(minute,{terrain,residents,environment,civilization,worldObjects});
      }
      if(minute<1441)core.runMinutes(1);
    }
    assert(output.samples[1441].sha==='7aa604390e6ef78782d87332ae3a2762503055a157f232dd71b026cdea3aa481','unexpected native stop');
    assert(output.samples[540].sha==='051d67f01305df8ac2498bacf7a11b663a5ba0ccd74f548b3ede774d3f838d5e','unexpected moving rest control');
    const finalSave=core.saveSnapshotBase64();
    const paint=(mint:number,t:number,motion:FieldWildlifeMotion)=>{
      const sample=frames.get(mint);
      const target=mint<1000?NEGATIVE:POSITIVE;
      const options:any={...sample,centerX:-32,centerY:-29,zoom:scene.zoom,pixelRatio:devicePixelRatio,
        paused:false,worldMinute:mint,selectedResidentId:null};
      draws.length=0;
      const result=paintFieldWorld(ctx,scene,options,continuity,atlas,undefined,t,compositor,motion);
      const marker=result.markers.find(m=>m.kind==='animal'&&m.id===target);
      if(!marker)return null;
      const drawn=draws.filter(d=>Math.hypot(d.x-marker.x,d.y-marker.y)<.1);
      return drawn.length===1?{minute:mint,t,marker,drawn:drawn[0]}:null;
    };
    for(let i=0;i<100;i++){
      if(paint(1439,0,new FieldWildlifeMotion()))break;
      if(i===99)throw Error('exact hare atlas never painted at observed marker');
      await pause(50);
    }
    const pos=new FieldWildlifeMotion(), neg=new FieldWildlifeMotion();
    for(const [k,seq,motion] of [
      ['positive',[[1439,0],[1440,83],[1441,166],[1441,410]],pos],
      ['negative',[[539,0],[540,83],[540,166],[540,520]],neg],
    ] as const){
      for(const [mint,t] of seq){
        const frame=paint(mint,t,motion);
        assert(frame,k+' missing real atlas draw '+mint+':'+t);
        output[k].push(frame);
        captures[k+'-'+mint+'-'+t]=canvas.toDataURL();
      }
    }
    assert(core.saveSnapshotBase64()===finalSave,'painting mutated snapshot');
    output.paintReadOnly=true;
    Object.assign(window,{g07Output:output,g07Captures:captures});
  }finally{core.delete();atlas.dispose();compositor.clear();}
}
go().catch(err=>Object.assign(window,{g07Error:err?.stack??String(err)}));
