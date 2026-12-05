"""QA: same B2 raster geometry, shaders, bounds and layer order; isolate the WebGL output handoff."""
from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
edit(" readonly canvas=document.createElement('canvas');"," readonly canvas:HTMLCanvasElement|OffscreenCanvas;")
edit(" constructor(private readonly capacity=24*1024*1024){\n  const gl=this.canvas.getContext",
""" constructor(private readonly capacity=24*1024*1024,background=false){
  this.canvas=background&&typeof OffscreenCanvas==='function'?new OffscreenCanvas(300,150):document.createElement('canvas');
  const gl=this.canvas.getContext""")
edit('new QaDryTriangleTarget(this.qaPoolOn?[4,8,12][band]*1024*1024:undefined)',
     'new QaDryTriangleTarget(this.qaPoolOn?[4,8,12][band]*1024*1024:undefined,this.qaBitmapSurface)')
edit('private readonly qaCoverage={',
"""private readonly qaBitmapSurface=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaBitmapSurface')==='1';
 private readonly qaCoverage={""")
edit('   layer.drawImage(gpu.canvas,0,0,w,h,l,t,w,h);','''   const q=(globalThis as any).__qaBitmapSurface;
   let snapshot:ImageBitmap|undefined, failure=false;
   const t0=performance.now();
   if(this.qaBitmapSurface){
    if(typeof OffscreenCanvas!=='undefined'&&gpu.canvas instanceof OffscreenCanvas){
      try{snapshot=gpu.canvas.transferToImageBitmap();}catch{failure=true;}
    }else failure=true;
   }
   const t1=performance.now();
   try{layer.drawImage(snapshot??gpu.canvas,0,0,w,h,l,t,w,h);}
   finally{snapshot?.close();}
   if(q)q.push([w*h,pieces.length,t1-t0,performance.now()-t1,!!snapshot,failure]);''')
p.write_text(s)
