from pathlib import Path
from subprocess import run
import json
p=Path(__file__).resolve().parent;root=p.parent;bin=root/'candidate/web/node_modules/.bin/esbuild'
mods={'paintFieldWorld':'render/field-observer-renderer','ResidentContinuity':'runtime/resident-continuity','FieldSpriteAtlas':'render/field-asset-atlas','FieldTerrainCompositor':'render/field-terrain-compositor','FieldResidentMotion':'render/field-resident-presentation','FieldWildlifeMotion':'render/field-wildlife-motion','WORLD_GRID_CONTRACT':'runtime/lifelens-contract'}
driver="""export async function snapshot(scenes) {
const {worldUnitsPerChunk:u,gridCellsPerChunk:span}=WORLD_GRID_CONTRACT,rows=[],pixels={};
for(const zoom of [1,3.6]){
 const cv=document.createElement('canvas');cv.width=390;cv.height=844;const ctx=cv.getContext('2d',{willReadFrequently:true}),art=new FieldSpriteAtlas(()=>{},true),painter=new FieldTerrainCompositor(true);art.warm();painter.warm(()=>{});
 const center=scenes[1].residents.find(z=>z.id==='2'),view={width:390,height:844,centerChunkX:scenes[1].centerX,centerChunkY:scenes[1].centerY,panX:(center.gridX/span-scenes[1].centerX-.5)*u,panZ:(center.gridY/span-scenes[1].centerY-.5)*u,zoom};
 for(const scenario of ['continuous','restored']){const ct=new ResidentContinuity(),mot=new FieldResidentMotion(true),wild=new FieldWildlifeMotion();let f;const frame=mot.frame.bind(mot);mot.frame=(...args)=>{let r=frame(...args);if(args[0].id==='2')f=r;return r};
 for(const sc of scenes.filter(s=>scenario==='continuous'||s.worldMinute===841)){const a=sc.residents.find(v=>v.id==='2'),p=a.presentation,n=sc.worldMinute;const draw=()=>paintFieldWorld(ctx,view,{...sc,pixelRatio:1,paused:false},ct,art,mot,1250+(n-839)*80,painter,wild);
 if(n===839||scenario==='restored'){for(let i=0;i<10;i++){draw();await new Promise(r=>setTimeout(r,100));}}const r=draw(),marker=r.markers.find(q=>q.kind==='resident'&&q.id==='2');if(!marker||!f)throw Error('no resident');const site=sc.civilization.facilities.find(q=>q.id==='1'),wood=a.civilization.inventory.filter(it=>it.item==='RawMaterial'&&it.material==='Wood').reduce((s,it)=>s+it.quantity,0);
 const k=scenario+'-'+zoom+'-'+n;pixels[k]=ctx.getImageData(0,0,390,844).data;rows.push({k,scenario,zoom,n,token:p?.contextActionToken||'0',pose:f.pose,heading:f.facing,wood,x:a.gridX,y:a.gridY,siteX:site.gridX,siteY:site.gridY,delivered:site.requirements.find(q=>q.material==='Wood').delivered,marker});const resp=await fetch('/write/'+window.lane+'-'+k+'.png',{method:'POST',body:await new Promise(r=>cv.toBlob(r))});if(!resp.ok)throw Error('archive failed');
 }}art.dispose();}return {rows,pixels};}"""
for lane in ('stock','candidate'):
 src=root/lane/'web/src'
 imports='\n'.join('import {'+k+'} from '+json.dumps(str(src/(v+'.ts')))+';' for k,v in mods.items()); entry=p/(lane+'.ts');entry.write_text(imports+'\n'+driver)
 run([str(bin),str(entry),'--bundle','--format=esm','--target=es2022','--define:process.env.NODE_ENV="production"','--outfile='+str(p/(lane+'.mjs'))],check=True)
