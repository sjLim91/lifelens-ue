from pathlib import Path
from subprocess import run
import json
p=Path(__file__).resolve().parent;root=p.parent;bin=root/'candidate/web/node_modules/.bin/esbuild'
mods={'paintFieldWorld':'render/field-observer-renderer','ResidentContinuity':'runtime/resident-continuity','FieldSpriteAtlas':'render/field-asset-atlas','FieldTerrainCompositor':'render/field-terrain-compositor','FieldResidentMotion':'render/field-resident-presentation','FieldWildlifeMotion':'render/field-wildlife-motion','WORLD_GRID_CONTRACT':'runtime/lifelens-contract'}
driver="""export async function snapshot(scene,limits) {
const actor=scene.residents[0];const {worldUnitsPerChunk:unit,gridCellsPerChunk:span}=WORLD_GRID_CONTRACT;
const result={}, marks={};for(const zoom of [1,3.6]){
 const cv=document.createElement('canvas');cv.width=390;cv.height=844;const ctx=cv.getContext('2d',{willReadFrequently:true});
 const atlas=new FieldSpriteAtlas(()=>{},true),painter=new FieldTerrainCompositor(true);atlas.warm();
 const view={width:390,height:844,centerChunkX:scene.centerX,centerChunkY:scene.centerY,panX:(actor.gridX/span-scene.centerX-.5)*unit,panZ:(actor.gridY/span-scene.centerY-.5)*unit,zoom};
 const g=actor.genetics;const variants={actual:g,missing:{...g,faceShape:undefined,eyePigment:undefined},shapeA:{...g,faceShape:limits.faceShape[0].faceShape},shapeB:{...g,faceShape:limits.faceShape[1].faceShape},eyeA:{...g,eyePigment:limits.eyePigment[0].eyePigment},eyeB:{...g,eyePigment:limits.eyePigment[1].eyePigment},actualAgain:g};
 for(const [key,genetics] of Object.entries(variants)){
 const options={...scene,residents:scene.residents.map(r=>r.id===actor.id?{...r,genetics}:key==='missing'?{...r,genetics:{...r.genetics,faceShape:undefined,eyePigment:undefined}}:r),paused:true,pixelRatio:1};
 const motion=new FieldResidentMotion(true),wild=new FieldWildlifeMotion(),ct=new ResidentContinuity();
 const draw=()=>paintFieldWorld(ctx,view,options,ct,atlas,motion,1000,painter,wild);
 if(key==='actual'){for(let j=0;j<12;j++){draw();await new Promise(r=>setTimeout(r,130));}}
 const ret=draw(),mark=ret.markers.find(m=>m.kind==='resident'&&m.id===actor.id);if(!mark)throw Error('resident absent');
 result[zoom+'-'+key]=ctx.getImageData(0,0,390,844).data;marks[zoom+'-'+key]=mark;
 const blob=await new Promise(r=>cv.toBlob(r));await fetch('/write/'+window.lane+'-'+zoom+'-'+key+'.png',{method:'POST',body:blob}).then(r=>{if(!r.ok)throw Error('save failed')});
 }atlas.dispose();
}return {pixels:result,markers:marks};}"""
for lane in ('stock','candidate'):
 src=root/lane/'web/src'
 imports='\n'.join('import {'+k+'} from '+json.dumps(str(src/(v+'.ts')))+';' for k,v in mods.items()); entry=p/(lane+'.ts');entry.write_text(imports+'\n'+driver)
 run([str(bin),str(entry),'--bundle','--format=esm','--target=es2022','--define:process.env.NODE_ENV="production"','--outfile='+str(p/(lane+'.mjs'))],check=True)
