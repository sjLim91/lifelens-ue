"""QA: prime one exact, dry off-screen raster after visible work."""
from pathlib import Path
root=Path('repo/web/src/render')
p=root/'field-g02-worker-queue.ts'
s=p.read_text()
a=' take(key:string){'
assert s.count(a)==1
s=s.replace(a,''' idleForFringe(){
  return !!this.current&&!this.stopped&&!this.failed&&!this.busy
    &&this.pending.length===0&&this.ready.size===0;
 }
'''+a)
p.write_text(s)
p=root/'field-g02-preview.ts'
s=p.read_text()
a='image:HTMLCanvasElement;mesh:FieldPreviewFace[]}>();'
assert s.count(a)==1
s=s.replace(a,'image:HTMLCanvasElement;mesh:FieldPreviewFace[];fringe?:boolean}>();')
a=' private bytes=0;'
assert s.count(a)==1
s=s.replace(a,''' private readonly fringeEnabled=typeof location!=='undefined'
   &&new URLSearchParams(location.search).get('qaFringeWarm')==='1';
 private fringeJobs:{distance:number;run:()=>void}[]=[];
 private readonly fringe={submitted:0,stored:0,exactHits:0,bytes:0,candidates:0};
 afterVisibleFringe(){
  if(!this.fringeEnabled)return;
  const work=this.fringeJobs.sort((a,b)=>a.distance-b.distance).shift();
  this.fringeJobs=[];
  if(work&&this.pipe?.idleForFringe())work.run();
  (globalThis as any).__qaFringeWarm={...this.fringe};
 }
'''+a)
a=' beginFrame(){this.rendered.clear();'
assert s.count(a)==1
s=s.replace(a,' beginFrame(){this.fringeJobs=[];this.rendered.clear();')
a='  if(x1<=x0||y1<=y0)return true;'
assert s.count(a)==1
s=s.replace(a,'''  if(x1<=x0||y1<=y0){
    // No visible draw or face registration on this path. Only the exact
    // stock worker raster can be reused, and only through the stock
    // integer-shift geometry, texture and coverage checks.
    const distance=Math.max(0,-fullR,fullL-ctx.canvas.width,-fullB,fullT-ctx.canvas.height);
    const pipe=this.pipe,tex=texture;
    if(this.fringeEnabled&&pipe&&this.cacheChunks&&distance<=64&&complete.length
       &&chunk.waterKind==='None'&&!chunk.waterFootprintLinear&&!(Number(chunk.waterFootprintRadiusCells)>0)){
      const l=Math.max(fullL,-112),t=Math.max(fullT,-112);
      const r=Math.min(fullR,ctx.canvas.width+112),b=Math.min(fullB,ctx.canvas.height+112);
      const w=r-l,h=b-t,bytes=w*h*4;
      const shiftedL=cached?cached.x+Math.round(dx):0,shiftedT=cached?cached.y+Math.round(dy):0;
      const already=!!cached&&cachedHit&&shiftedL<=l&&shiftedT<=t
         &&shiftedL+cached.canvas.width>=r&&shiftedT+cached.canvas.height>=b;
      if(!cached&&!already&&w>0&&h>0&&bytes<=384*1024&&this.bytes+bytes<=24*1024*1024){
        const key=JSON.stringify(['fringe',id,this.identify(image),this.identify(mesh.list),pixel.x,pixel.y,
          ...axes,l,t,w,h]);
        const ready=pipe.take(key);
        if(ready){
          const bitmap=ready.bitmap;
          if(bitmap&&this.bytes+bytes<=Math.min(this.byteLimit,24*1024*1024)){
            // Fringe work does not evict a visible entry.
            this.cached.set(id,{canvas:bitmap,x:l,y:t,pixel,axes,image,mesh:mesh.list,fringe:true});
            this.bytes+=bytes;this.fringe.stored++;this.fringe.bytes+=bytes;
          }else bitmap?.close();
        }else{
          this.fringe.candidates++;
          this.fringeJobs.push({distance,run:()=>pipe.offer(key,w,h,()=>{
            const packed=new Float64Array(complete.length*12);
            for(let i=0;i<complete.length;i++){
              const {points:[a,b,c],world:[A,B,C]}=complete[i];
              packed.set([a.x,a.y,b.x,b.y,c.x,c.y,A.u,A.v,B.u,B.v,C.u,C.v],i*12);
            }
            this.fringe.submitted++;
            return {w,h,originX:l,originY:t,textureW:tex.width,textureH:tex.height,
              faces:packed,texture:new Uint8ClampedArray(tex.data),bitmap:true};
          })});
        }
      }
    }
    return true;
  }''')
a='    ctx.drawImage(cached.canvas,cached.x+Math.round(dx),cached.y+Math.round(dy));'
assert s.count(a)==1
s=s.replace(a,a+'''
    if(cached.fringe){
      this.fringe.exactHits++;
      cached.fringe=false;
    }''')
# A speculative raster should never take the approximate subpixel reuse path.
a='  if(this.shiftPendingRaster&&cached&&cached.image===image&&cached.mesh===mesh.list'
assert s.count(a)==1
s=s.replace(a,'  if(this.shiftPendingRaster&&cached&&!cached.fringe&&cached.image===image&&cached.mesh===mesh.list')
p.write_text(s)
p=root/'field-terrain-compositor.ts'
s=p.read_text()
a='    const count=draw(layer);'
assert s.count(a)==1
s=s.replace(a,a+'\n    this.adaptive?.afterVisibleFringe();')
p.write_text(s)
