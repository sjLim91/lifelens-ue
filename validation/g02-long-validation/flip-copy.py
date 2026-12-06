"""검증 전용: 원본 색/경계는 그대로 복사하되 그래픽 버퍼에서 픽셀 행을 뒤집는다."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).with_name('cropped-transfer.py')))
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def e(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
e(' qaCroppedSnapshot(w:number,h:number):ImageBitmap|undefined{',''' private qaFlipFB?:WebGLFramebuffer;
 private qaFlipRB?:WebGLRenderbuffer;
 private qaFlipW=0;
 private qaFlipH=0;
 private qaFlipRead(w:number,h:number,out:Uint8ClampedArray<ArrayBuffer>):boolean{
  const gl=this.gl;
  const fb=this.qaFlipFB??=gl.createFramebuffer()??undefined;
  const rb=this.qaFlipRB??=gl.createRenderbuffer()??undefined;
  if(!fb||!rb)return false;
  try{
   gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,fb);
   if(this.qaFlipW<w||this.qaFlipH<h){
    const width=Math.max(this.qaFlipW,Math.ceil(w/128)*128),height=Math.max(this.qaFlipH,Math.ceil(h/128)*128);
    if(width*height*4>8*1024*1024)return false;
    gl.bindRenderbuffer(gl.RENDERBUFFER,rb);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.RGBA8,width,height);
    gl.framebufferRenderbuffer(gl.DRAW_FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,rb);
    if(gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE||gl.getError()!==gl.NO_ERROR)return false;
    this.qaFlipW=width;this.qaFlipH=height;
   }
   gl.disable(gl.SCISSOR_TEST);
   gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);
   gl.blitFramebuffer(0,this.canvas.height-h,w,this.canvas.height,0,h,w,0,gl.COLOR_BUFFER_BIT,gl.NEAREST);
   gl.bindFramebuffer(gl.READ_FRAMEBUFFER,fb);
   gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(out.buffer,out.byteOffset,out.byteLength));
   return !gl.isContextLost()&&gl.getError()===gl.NO_ERROR;
  }finally{
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);
   gl.bindRenderbuffer(gl.RENDERBUFFER,null);
  }
 }
 qaCroppedSnapshot(w:number,h:number,gpuFlip=false):ImageBitmap|undefined{''')
e('''   if(!this.qaReadRows||this.qaReadRows.byteLength<bytes)this.qaReadRows=new Uint8Array(bytes);
   const rows=this.qaReadRows;
   gl.readPixels(0,this.canvas.height-h,w,h,gl.RGBA,gl.UNSIGNED_BYTE,rows);
   if(gl.isContextLost())return;
   const t1=performance.now();
   let image=this.qaReadImage;
   if(!image||image.width!==w||image.height!==h)this.qaReadImage=image=ctx.createImageData(w,h);
   const stride=w*4;
   for(let y=0;y<h;y++)image.data.set(rows.subarray((h-y-1)*stride,(h-y)*stride),y*stride);
   ctx.putImageData(image,0,0);''','''   let image=this.qaReadImage;
   if(!image||image.width!==w||image.height!==h)this.qaReadImage=image=ctx.createImageData(w,h);
   const flipped=gpuFlip&&this.qaFlipRead(w,h,image.data);
   if(q&&gpuFlip){if(flipped){q.flipped++;q.peakScratch=Math.max(q.peakScratch,this.qaFlipW*this.qaFlipH*4);}else q.fallback++;}
   if(!flipped){
    if(!this.qaReadRows||this.qaReadRows.byteLength<bytes)this.qaReadRows=new Uint8Array(bytes);
    const rows=this.qaReadRows;
    gl.readPixels(0,this.canvas.height-h,w,h,gl.RGBA,gl.UNSIGNED_BYTE,rows);
    if(gl.isContextLost())return;
    const stride=w*4;
    for(let y=0;y<h;y++)image.data.set(rows.subarray((h-y-1)*stride,(h-y)*stride),y*stride);
   }
   const t1=performance.now();
   ctx.putImageData(image,0,0);''')
e('  if(this.qaReadSurface)this.qaReadSurface.width=this.qaReadSurface.height=0;',"""  if(this.qaFlipFB)this.gl.deleteFramebuffer(this.qaFlipFB);
  if(this.qaFlipRB)this.gl.deleteRenderbuffer(this.qaFlipRB);
  this.qaFlipFB=undefined;this.qaFlipRB=undefined;this.qaFlipW=0;this.qaFlipH=0;
  if(this.qaReadSurface)this.qaReadSurface.width=this.qaReadSurface.height=0;""")
e(" private readonly qaCropTransfer=new URLSearchParams(location.search).get('qaCropTransfer')==='1';",""" private readonly qaCropTransfer=new URLSearchParams(location.search).get('qaCropTransfer')==='1';
 private readonly qaFlipCopy=new URLSearchParams(location.search).get('qaFlipCopy')==='1';""")
e("snapshot=gpu.qaCroppedSnapshot(w,h);","snapshot=gpu.qaCroppedSnapshot(w,h,this.qaFlipCopy);")
p.write_text(s)
