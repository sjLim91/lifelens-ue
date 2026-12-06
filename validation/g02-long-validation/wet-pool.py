from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def e(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
e(" private release(c:HTMLCanvasElement|ImageBitmap){if('close' in c)",''' private readonly qaPoolWet=new URLSearchParams(location.search).get('qaWetPool')==='1';
 private readonly qaWetCanvases:HTMLCanvasElement[]=[];
 private readonly qaWetOwned=new WeakSet<HTMLCanvasElement>();
 private readonly qaWetFrames=new WeakMap<HTMLCanvasElement,ImageData>();
 private qaWetPoolBytes=0;
 private qaNewWetCanvas(w:number,h:number){
   const q=(globalThis as any).__qaWetPoolStats;
   if(q)q.rents++;
   if(this.qaPoolWet){
     const at=this.qaWetCanvases.findIndex(c=>c.width===w&&c.height===h);
     if(at!==-1){
       const [c]=this.qaWetCanvases.splice(at,1);this.qaWetPoolBytes-=w*h*8;
       if(q)q.canvasHits++;
       return c;
     }
   }
   const c=document.createElement('canvas');c.width=w;c.height=h;
   if(this.qaPoolWet)this.qaWetOwned.add(c);
   if(q)q.newCanvas++;
   return c;
 }
 private qaWetFrame(c:HTMLCanvasElement,g:CanvasRenderingContext2D,w:number,h:number){
   const q=(globalThis as any).__qaWetPoolStats,f=this.qaWetFrames.get(c);
   if(f){if(q)q.frameHits++;return f;}
   const frame=g.createImageData(w,h);
   if(q){q.newFrames++;q.auxBytes+=frame.data.byteLength;}
   if(this.qaPoolWet)this.qaWetFrames.set(c,frame);
   return frame;
 }
 private qaRestWetCanvas(c:HTMLCanvasElement|ImageBitmap){
   if(!this.qaPoolWet||!(c instanceof HTMLCanvasElement)||!this.qaWetOwned.has(c))return false;
   const bytes=c.width*c.height*8;
   if(bytes<8||bytes>4*1024*1024)return false;
   while(this.qaWetCanvases.length>=12||this.qaWetPoolBytes+bytes>4*1024*1024){
     const old=this.qaWetCanvases.shift();
     if(!old)return false;
     this.qaWetPoolBytes-=old.width*old.height*8;this.qaWetFrames.delete(old);old.width=old.height=0;
   }
   this.qaWetCanvases.push(c);this.qaWetPoolBytes+=bytes;
   const q=(globalThis as any).__qaWetPoolStats;
   if(q){q.returned++;q.peakBytes=Math.max(q.peakBytes,this.qaWetPoolBytes);}
   return true;
 }
 private release(c:HTMLCanvasElement|ImageBitmap){if(this.qaRestWetCanvas(c))return;if('close' in c)''')
e("    const scratch=document.createElement('canvas');scratch.width=w;scratch.height=h;\n    const layer=scratch.getContext('2d');","    const scratch=this.qaNewWetCanvas(w,h);\n    const layer=scratch.getContext('2d');")
e("     const frame=layer.createImageData(w,h);frame.data.set(rgba);layer.putImageData(frame,0,0);","     const frame=this.qaWetFrame(scratch,layer,w,h);frame.data.set(rgba);layer.putImageData(frame,0,0);")
e("     const q=(globalThis as any).__qaEdgeSyncStats;","     if(!prepareFull&&this.qaPoolWet)this.release(scratch);\n     const q=(globalThis as any).__qaEdgeSyncStats;")
e("this.pipe?.dispose();this.clearChunkCache();if(this.scratch)","this.pipe?.dispose();this.clearChunkCache();for(const c of this.qaWetCanvases.splice(0)){this.qaWetFrames.delete(c);c.width=c.height=0;}this.qaWetPoolBytes=0;if(this.scratch)")
p.write_text(s)
