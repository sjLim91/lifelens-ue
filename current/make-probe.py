from pathlib import Path
from subprocess import run
import json
p=Path(__file__).resolve().parent;root=p.parent;bin=root/'candidate/web/node_modules/.bin/esbuild'
mods={'paintFieldWorld':'render/field-observer-renderer','ResidentContinuity':'runtime/resident-continuity','FieldSpriteAtlas':'render/field-asset-atlas','FieldTerrainCompositor':'render/field-terrain-compositor','FieldResidentMotion':'render/field-resident-presentation','FieldWildlifeMotion':'render/field-wildlife-motion','WORLD_GRID_CONTRACT':'runtime/lifelens-contract'}
driver="""export async function snapshot(scenes) {
const {worldUnitsPerChunk:u,gridCellsPerChunk:span}=WORLD_GRID_CONTRACT, rows=[], pixels={}, control=[4905,4906,4907,4908,4918,4930,4931,4932];
for(const zoom of [1,3.6]){const cv=document.createElement('canvas');cv.width=390;cv.height=844;const ctx=cv.getContext('2d',{willReadFrequently:true}),art=new FieldSpriteAtlas(()=>{},true),painter=new FieldTerrainCompositor(true),motion=new FieldResidentMotion(true),wild=new FieldWildlifeMotion(),ct=new ResidentContinuity();art.warm();
let frame,grips=[],leaves=[];const oldFrame=motion.frame.bind(motion);motion.frame=(...args)=>{let f=oldFrame(...args);if(args[0].id==='1')frame=f;return f};
const oldRig=art.drawRigResident.bind(art);art.drawRigResident=(...args)=>{let opt=args.at(-1);if(args[0]===ctx&&opt?.carry&&opt.grip){const m=ctx.getTransform(),cb=opt.grip;args[args.length-1]={...opt,grip:uv=>{const s=m.transformPoint(new DOMPoint(...uv));grips.push([s.x,s.y]);cb(uv);}}}return oldRig(...args)};
const oldCurve=ctx.quadraticCurveTo.bind(ctx);ctx.quadraticCurveTo=(...v)=>{if(v.join(',')==='-12,1,-13,-6'){const m=ctx.getTransform();leaves.push([m.e,m.f]);}return oldCurve(...v)};
for(const scene of scenes){const a=scene.residents.find(x=>x.id==='1'),n=scene.worldMinute,view={width:390,height:844,centerChunkX:scene.centerX,centerChunkY:scene.centerY,panX:(a.gridX/span-scene.centerX-.5)*u,panZ:(a.gridY/span-scene.centerY-.5)*u,zoom};const draw=()=>{grips=[];leaves=[];return paintFieldWorld(ctx,view,{...scene,pixelRatio:1,paused:false},ct,art,motion,1000+(n-4905)*80,painter,wild);};
if(n===4905)for(let i=0;i<12;i++){draw();await new Promise(r=>setTimeout(r,130))};const report=draw(),marker=report.markers.find(m=>m.kind==='resident'&&m.id==='1');if(!marker)throw Error('actor not visible '+n);
const units=a=>a.filter(e=>e.item==='RawMaterial'&&e.material==='PlantFood').reduce((s,e)=>s+e.quantity,0),dep=scene.civilization.storages.find(s=>s.id==='1');
const d=leaves.length?Math.max(...leaves.map(q=>Math.min(...grips.map(p=>Math.hypot(q[0]-p[0],q[1]-p[1]))))):null;
rows.push({zoom,n,owned:units(a.civilization.inventory),depot:units(dep.inventory),token:a.presentation.contextActionToken,cargo:frame?.plantFoodCargo===true,pose:frame?.pose,grips,leaves,maxGap:d,marker});
if(control.includes(n)){pixels[zoom+'-'+n]=ctx.getImageData(0,0,390,844).data;await fetch('/write/'+window.lane+'-'+zoom+'-'+n+'.png',{method:'POST',body:await new Promise(r=>cv.toBlob(r))}).then(r=>{if(!r.ok)throw Error('save failed')});}
}art.dispose();}return {rows,pixels};}"""
for lane in ('stock','candidate'):
 src=root/lane/'web/src'
 imports='\n'.join('import {'+k+'} from '+json.dumps(str(src/(v+'.ts')))+';' for k,v in mods.items()); entry=p/(lane+'.ts');entry.write_text(imports+'\n'+driver)
 run([str(bin),str(entry),'--bundle','--format=esm','--target=es2022','--define:process.env.NODE_ENV="production"','--outfile='+str(p/(lane+'.mjs'))],check=True)
