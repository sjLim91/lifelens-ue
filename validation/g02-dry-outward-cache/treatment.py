"""QA only: use exact old, finer dry terrain for a short zoom-out until current bitmap is ready."""
from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def edit(a,b,n=1):
 global s
 assert s.count(a)==n,(a,s.count(a))
 s=s.replace(a,b)
edit('axes:number[];image:HTMLCanvasElement;mesh:FieldPreviewFace[]}', 'axes:number[];image:HTMLCanvasElement;mesh:FieldPreviewFace[];viewW:number;viewH:number}')
edit('canvas:scratch,x:x0,y:y0,pixel,axes,image,mesh:mesh.list}', 'canvas:scratch,x:x0,y:y0,pixel,axes,image,mesh:mesh.list,viewW:ctx.canvas.width,viewH:ctx.canvas.height}',2)
a='     if(!this.qaPaintCoverage(ctx,image,chunk,projected,complete,mesh.list.length,lookup)){'
edit(a,'''     if((globalThis as any).__qaDryOutward===true&&cached&&cached.image===image&&cached.mesh===mesh.list
      &&cached.viewW===ctx.canvas.width&&cached.viewH===ctx.canvas.height
      &&complete.length===mesh.list.length&&complete.every(face=>face.area>1e-5)){
       const scale=axes[0]/cached.axes[0];
       const sameTransform=scale>=.74&&scale<.99999&&axes.every((a,i)=>Math.abs(a-scale*cached.axes[i])<1e-7);
       if(sameTransform){
        const left=pixel.x+(cached.x-cached.pixel.x)*scale,top=pixel.y+(cached.y-cached.pixel.y)*scale;
        const right=left+cached.canvas.width*scale,bottom=top+cached.canvas.height*scale;
        // Restrict to chunks whose exact visible bounds plus the edge filter
        // support are already in the old raster. Uncovered margins do not
        // guess a height or color, they fall through to the original painter.
        const covers=left<=Math.max(0,fullL)-.5&&top<=Math.max(0,fullT)-.5&&
         right>=Math.min(ctx.canvas.width,fullR)+.5&&bottom>=Math.min(ctx.canvas.height,fullB)+.5;
        if(covers){
         let dry=true;
         for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)if(!this.valid(lookup(chunk.x+x,chunk.y+y)))dry=false;
         if(dry){
          this.qaFlushDryBatch();
          const t0=performance.now();
          ctx.drawImage(cached.canvas,left,top,cached.canvas.width*scale,cached.canvas.height*scale);
          this.cached.delete(id);this.cached.set(id,cached);
          const log=(globalThis as any).__qaDryOutwardStats;
          if(Array.isArray(log)&&log.length<12000)log.push([id,scale,performance.now()-t0,projected.length]);
          this.stats.calls++;this.stats.triangles+=projected.length;
          present();return true;
         }
        }
       }
     }
'''+a)
p.write_text(s)
