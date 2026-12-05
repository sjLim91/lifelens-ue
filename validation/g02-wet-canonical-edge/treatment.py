"""QA: use the actual worker's canonical raster synchronously only for adaptive tiles adjacent to observed water."""
from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
a="import {FieldG02WorkerQueue} from './field-g02-worker-queue';"
edit(a,a+"\nimport {rasterizeGround as qaRasterWet} from './field-g02-raster.worker';")
a='  if(this.pipe){\n   const requestKey=JSON.stringify([id,'
edit(a,'''  if(this.pipe&&(globalThis as any).__qaCanonicalWet===true&&w*h>0&&w*h*4<=8*1024*1024){
   let nearWet=false;
   for(let jj=-1;jj<=1;jj++)for(let ii=-1;ii<=1;ii++){
    const neighbor=lookup(chunk.x+ii,chunk.y+jj);
    if(neighbor&&(neighbor.waterKind!=='None'||neighbor.waterFootprintLinear||Number(neighbor.waterFootprintRadiusCells)>0))nearWet=true;
   }
   if(nearWet){
    this.qaFlushDryBatch();
    const scratch=document.createElement('canvas');scratch.width=w;scratch.height=h;
    const layer=scratch.getContext('2d');
    if(layer){
     const started=performance.now();
     const list=prepareFull?complete:projected,faces=new Float64Array(list.length*12);
     for(let j=0;j<list.length;j++){
      const {points:[a,b,c],world:[A,B,C]}=list[j];
      faces.set([a.x,a.y,b.x,b.y,c.x,c.y,A.u,A.v,B.u,B.v,C.u,C.v],j*12);
     }
     const rgba=qaRasterWet({id:0,w,h,originX:x0,originY:y0,textureW:texture.width,textureH:texture.height,faces,texture:texture.data});
     const frame=layer.createImageData(w,h);frame.data.set(rgba);layer.putImageData(frame,0,0);
     ctx.drawImage(scratch,x0,y0);
     const dt=performance.now()-started;this.stats.rasterMs+=dt;
     if(prepareFull){
      const bytes=w*h*4;
      this.forget(id);
      while(this.bytes+bytes>this.byteLimit){const stale=this.cached.keys().next().value;if(!stale)break;this.forget(stale);}
      this.cached.set(id,{canvas:scratch,x:x0,y:y0,pixel,axes,image,mesh:mesh.list});this.bytes+=bytes;
      this.stats.cachedBytes=this.bytes;this.stats.chunkBuilds++;
     }
     const q=(globalThis as any).__qaEdgeSyncStats;
     if(Array.isArray(q)&&q.length<4000)q.push([id,w*h,dt,mesh.list.length]);
     this.stats.calls++;this.stats.triangles+=projected.length;this.stats.pixels+=w*h;
     present();return true;
    }
   }
  }
'''+a)
p.write_text(s)
