from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def add(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
s="import {QaG02GpuFaces} from './qa-g02-gpu-faces';\n"+s
add(' private scratch?:HTMLCanvasElement;',' private scratch?:HTMLCanvasElement;\n private qaGpu?:QaG02GpuFaces;')
add(' clearChunkCache(){',' clearChunkCache(){\n  this.qaGpu?.clear();')
a='  // Keep enough offscreen guard'
add(a,'  const visible=[x0,y0,x1,y1];\n'+a)
a='     this.paintPendingFaces(ctx,image,projected);'
add(a,'''     const gpu=(globalThis as any).__qaGpuFaces;
     const tick=gpu?.enabled?performance.now():0;
     if(gpu?.enabled&&(this.qaGpu??=new QaG02GpuFaces()).paint(ctx,image,projected,visible)){
       gpu.calls++;gpu.faces+=projected.length;gpu.ms+=performance.now()-tick;
     }else{
       if(gpu?.enabled)gpu.misses++;
       this.paintPendingFaces(ctx,image,projected);
     }''')
p.write_text(s)
