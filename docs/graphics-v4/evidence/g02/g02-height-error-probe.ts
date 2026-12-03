import fs from 'node:fs';
import { createFieldSurfaceMesh } from './repo/web/src/render/field-surface-mesh.mjs';
import { createIsometricProjection } from './repo/web/src/render/isometric-projection';
const input=JSON.parse(fs.readFileSync('results/g01-scene-fixture-local.json','utf8'));
const p95=(a:number[])=>[...a].sort((x,y)=>x-y)[Math.ceil(a.length*.95)-1];
const rows=[];
for(const f of input){
 const chunks=f.terrain.chunks;
 const mesh=createFieldSurfaceMesh(chunks,[f.x,f.y]);
 const xs=[];
 const chunkCases=[];
 for(const c of chunks){
  const own=[];
  for(let iy=0;iy<17;iy++)for(let ix=0;ix<17;ix++){
   const x=c.x-f.x-.5+ix/16,z=c.y-f.y-.5+iy/16;
   const h=c.elevationSamples[iy*17+ix], value=mesh.sample(x,z);
   if(!value)throw Error(JSON.stringify({seed:f.seed,x,z,cx:c.x,cz:c.y,ix,iy}));
   own.push({cx:c.x,cz:c.y,ix,iy,waterKind:c.waterKind,error:Math.abs(h-value.h),h});
  }
  xs.push(...own);chunkCases.push({chunk:[c.x,c.y],waterKind:c.waterKind,max:Math.max(...own.map(r=>r.error)),p95:p95(own.map(r=>r.error))});
 }
 const viewports=[[360,800],[412,915],[915,412],[1440,900]];
 const qa=[];
 for(const [width,height] of viewports)for(const zoom of [.85,1.7,3.2]){
  const projection=createIsometricProjection({width,height,extent:5,zoom,centerChunkX:f.x,centerChunkY:f.y});
  const pixels=xs.flatMap(p=>{
   const point=projection.project(p.cx-f.x-.5+p.ix/16,p.cz-f.y-.5+p.iy/16,p.h);
   return point.x>=0&&point.x<width&&point.y>=0&&point.y<height?[p.error*projection.relief]:[];
  });
  qa.push({width,height,zoom,visible:pixels.length,above1px:pixels.filter(x=>x>1).length,p95Px:p95(pixels),worstPx:Math.max(...pixels)});
 }
 rows.push({seed:f.seed,coreCommit:f.coreCommit,sha:f.sha,samples:xs.length,
  max:Math.max(...xs.map(r=>r.error)),p95:p95(xs.map(r=>r.error)),coarseFaces:mesh.cells.length*2,
  fullFaces:chunks.length*16*16*2,largest:xs.sort((a,b)=>b.error-a.error).slice(0,5),chunkCases,qa});
}
fs.writeFileSync('results/g02-height-error-local.json',JSON.stringify({rows},null,2)+'\n');
console.log(rows.map(r=>[r.seed,r.max,r.p95,r.qa.filter(q=>q.width===412)]));
