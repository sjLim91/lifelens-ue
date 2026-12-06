"""검증 전용: 물가 색 배열을 다시 쓰고 보조 ImageData 복사를 생략한다."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).with_name('affine-anchor.py')))
def edit(file,changes):
 p=Path('repo/web/src/render')/file
 s=p.read_text()
 for a,b in changes:
  assert s.count(a)==1,(file,a,s.count(a))
  s=s.replace(a,b)
 p.write_text(s)
edit('field-g02-raster.worker.ts',[
 ("export function qaRasterScalar(job:Job){","export function qaRasterScalar(job:Job,target?:Uint8ClampedArray<ArrayBuffer>){"),
 (" const out=new Uint8ClampedArray(w*h*4),stride=n*4;", """ if(target&&target.length!==w*h*4)throw Error('invalid field raster target');
 const out=target??new Uint8ClampedArray(w*h*4),stride=n*4;
 if(target)target.fill(0);"""),
 ("export function rasterizeGround(job:Job){","export function rasterizeGround(job:Job,target?:Uint8ClampedArray<ArrayBuffer>){"),
 (" const rgba=qaRenderScalar?qaRasterScalar(job):qaRasterReference(job);"," const rgba=qaRenderScalar||target?qaRasterScalar(job,target):qaRasterReference(job);")
])
edit('field-g02-preview.ts',[
 (" private qaGpu:QaDryTriangleTarget|null|undefined;",""" private readonly qaWetOutput=new URLSearchParams(location.search).get('qaWetOutput')==='1';
 private qaWetRows?:Uint8ClampedArray<ArrayBuffer>;
 private qaGpu:QaDryTriangleTarget|null|undefined;"""),
 ("     const rgba=qaRasterWet({id:0,w,h,originX:x0,originY:y0,textureW:texture.width,textureH:texture.height,faces,texture:texture.data});\n     const frame=layer.createImageData(w,h);frame.data.set(rgba);layer.putImageData(frame,0,0);","""     const qout=(globalThis as any).__qaWetOutputStats,bytes=w*h*4;
     let target:Uint8ClampedArray<ArrayBuffer>|undefined;
     if(this.qaWetOutput){
       if(!this.qaWetRows||this.qaWetRows.length<bytes){
         this.qaWetRows=new Uint8ClampedArray(Math.ceil(bytes/65536)*65536);
         if(qout){qout.allocations++;qout.peak=Math.max(qout.peak,this.qaWetRows.length);}
       }else if(qout)qout.reuses++;
       target=this.qaWetRows.subarray(0,bytes);
     }
     const mid=performance.now();
     const rgba=qaRasterWet({id:0,w,h,originX:x0,originY:y0,textureW:texture.width,textureH:texture.height,faces,texture:texture.data},target);
     if(target)layer.putImageData(new ImageData(rgba,w,h),0,0);
     else {const frame=layer.createImageData(w,h);frame.data.set(rgba);layer.putImageData(frame,0,0);}
     if(qout){qout.calls++;qout.logicalBytes+=bytes;qout.drawMs+=performance.now()-mid;}"""),
 ("dispose(){this.qaProbation.clear();","dispose(){this.qaWetRows=undefined;this.qaProbation.clear();")
])
