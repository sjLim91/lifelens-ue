from pathlib import Path
from subprocess import run
import json
p=Path(__file__).resolve().parent;root=p.parent;bin=root/'candidate/web/node_modules/.bin/esbuild'
mods={'paintFieldWorld':'render/field-observer-renderer','ResidentContinuity':'runtime/resident-continuity','FieldSpriteAtlas':'render/field-asset-atlas','FieldTerrainCompositor':'render/field-terrain-compositor','FieldResidentMotion':'render/field-resident-presentation','FieldWildlifeMotion':'render/field-wildlife-motion','fieldLightAndWeather':'render/field-weather-presentation'}
driver="""export async function measure(frames) {
 const c=document.createElement('canvas');c.width=390;c.height=844;const ctx=c.getContext('2d',{willReadFrequently:true});
 const atlas=new FieldSpriteAtlas(()=>{},true),painter=new FieldTerrainCompositor(true),motion=new FieldResidentMotion(true),wild=new FieldWildlifeMotion(),ct=new ResidentContinuity();atlas.warm();
 const view={width:390,height:844,centerChunkX:-11,centerChunkY:35,zoom:1.65};const out={},pixels={};
 for(const scene of frames){const minute=scene.environment.simulationMinute;
 const opts={...scene,worldMinute:minute,centerX:-11,centerY:35,zoom:1.65,paused:true,pixelRatio:1};
 const draw=()=>paintFieldWorld(ctx,view,opts,ct,atlas,motion,1000,painter,wild);
 if(!Object.keys(out).length){for(let j=0;j<12;j++){draw();await new Promise(r=>setTimeout(r,125));}}
 const d=draw(),l=fieldLightAndWeather(opts);if(!d.chunks||!d.markers.some(m=>m.kind==='resident'))throw Error('no scene');
 let endpoints;const old=ctx.createLinearGradient.bind(ctx);ctx.createLinearGradient=(...p)=>{endpoints=p;return old(...p)};const {paintFieldAtmosphere}=await import(ATMO);paintFieldAtmosphere(ctx,390,844,opts);ctx.createLinearGradient=old;draw();
 out[minute]={actual:scene.environment.calendar,direction:l.direction,daylight:l.daylight,cloud:l.cloud,axis:endpoints,markers:d.markers.map(({kind,id,x,y})=>[kind,id,x,y]),sprites:d.sprites,chunks:d.chunks};
 pixels[minute]=ctx.getImageData(0,0,390,844).data;const blob=await new Promise(r=>c.toBlob(r));const res=await fetch('/write/'+window.lane+'-'+minute+'.png',{method:'POST',body:blob});if(!res.ok)throw Error('image write');
 }atlas.dispose();return {out,pixels};}"""
for lane in ('stock','candidate'):
 src=root/lane/'web/src'
 imports='\n'.join('import {'+k+'} from '+json.dumps(str(src/(v+'.ts')))+';' for k,v in mods.items()); entry=p/(lane+'.ts');entry.write_text(imports+'\n'+driver.replace('ATMO',json.dumps(str(src/'render/field-weather-presentation.ts'))))
 run([str(bin),str(entry),'--bundle','--format=esm','--target=es2022','--define:process.env.NODE_ENV="production"','--outfile='+str(p/(lane+'.mjs'))],check=True)
