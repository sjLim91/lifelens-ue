"""검증 전용: 마른 지면의 실제 폭·높이만 복사해 기존 합성 순서로 전달한다."""
from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def e(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
e(' private bytes=0;\n uploadBytes=0;',""" private bytes=0;
 private qaReadSurface?:OffscreenCanvas;
 private qaReadContext?:OffscreenCanvasRenderingContext2D;
 private qaReadRows?:Uint8Array<ArrayBuffer>;
 private qaReadImage?:ImageData;
 qaCroppedSnapshot(w:number,h:number):ImageBitmap|undefined{
  const bytes=w*h*4,gl=this.gl;
  if(bytes<4||bytes>8*1024*1024||gl.isContextLost()||typeof OffscreenCanvas==='undefined')return;
  const q=(globalThis as any).__qaCroppedTransfer;
  const t0=performance.now();
  try{
   const surface=this.qaReadSurface??=new OffscreenCanvas(w,h);
   if(surface.width!==w)surface.width=w;
   if(surface.height!==h)surface.height=h;
   const ctx=this.qaReadContext??=(surface.getContext('2d')??undefined);
   if(!ctx)return;
   if(!this.qaReadRows||this.qaReadRows.byteLength<bytes)this.qaReadRows=new Uint8Array(bytes);
   const rows=this.qaReadRows;
   gl.readPixels(0,this.canvas.height-h,w,h,gl.RGBA,gl.UNSIGNED_BYTE,rows);
   if(gl.isContextLost())return;
   const t1=performance.now();
   let image=this.qaReadImage;
   if(!image||image.width!==w||image.height!==h)this.qaReadImage=image=ctx.createImageData(w,h);
   const stride=w*4;
   for(let y=0;y<h;y++)image.data.set(rows.subarray((h-y-1)*stride,(h-y)*stride),y*stride);
   ctx.putImageData(image,0,0);
   const bmp=surface.transferToImageBitmap();
   if(q){q.calls++;q.logicalBytes+=bytes;q.backingBytes+=this.canvas.width*this.canvas.height*4;q.readMs+=t1-t0;q.packMs+=performance.now()-t1;}
   return bmp;
  }catch{return;}
 }
 uploadBytes=0;""")
e("  this.canvas.width=this.canvas.height=0;",'''  if(this.qaReadSurface)this.qaReadSurface.width=this.qaReadSurface.height=0;
  this.qaReadSurface=undefined;this.qaReadContext=undefined;this.qaReadRows=undefined;this.qaReadImage=undefined;
  this.canvas.width=this.canvas.height=0;''')
e(' private qaGpu:QaDryTriangleTarget|null|undefined;',""" private readonly qaCropTransfer=new URLSearchParams(location.search).get('qaCropTransfer')==='1';
 private qaGpu:QaDryTriangleTarget|null|undefined;""")
e("      try{snapshot=gpu.canvas.transferToImageBitmap();}catch{failure=true;}","""      try{
        if(this.qaCropTransfer)snapshot=gpu.qaCroppedSnapshot(w,h);
        if(!snapshot)snapshot=gpu.canvas.transferToImageBitmap();
      }catch{failure=true;}""")
p.write_text(s)
