"""검증 전용: GPU 원본 크기는 유지하고 필요한 조각만 Canvas 간에 복사한다."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).with_name('wet-output-buffer.py')))
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def e(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
e(' private qaReadSurface?:OffscreenCanvas;',""" private qaCloneSurface?:OffscreenCanvas;
 private qaCloneCtx?:OffscreenCanvasRenderingContext2D;
 qaCanvasClone(w:number,h:number):ImageBitmap|undefined{
  if(w*h*4<4||w*h*4>8*1024*1024||typeof OffscreenCanvas==='undefined'||this.gl.isContextLost())return;
  const q=(globalThis as any).__qaCloneStats;
  const t0=q?performance.now():0;
  const dest=this.qaCloneSurface??=new OffscreenCanvas(w,h);
  if(dest.width!==w)dest.width=w;
  if(dest.height!==h)dest.height=h;
  const ctx=this.qaCloneCtx??=(dest.getContext('2d',{alpha:true,willReadFrequently:false})??undefined);
  if(!ctx)return;
  ctx.imageSmoothingEnabled=false;
  ctx.globalCompositeOperation='copy';
  ctx.drawImage(this.canvas,0,0,w,h,0,0,w,h);
  const copied=q?performance.now():0;
  const bitmap=dest.transferToImageBitmap();
  if(q){q.transfers++;q.bytes+=w*h*4;q.copyMs+=copied-t0;q.bitmapMs+=performance.now()-copied;}
  return bitmap;
 }
 private qaReadSurface?:OffscreenCanvas;""")
e('  if(this.qaReadSurface)this.qaReadSurface.width=this.qaReadSurface.height=0;',"""  if(this.qaCloneSurface)this.qaCloneSurface.width=this.qaCloneSurface.height=0;
  this.qaCloneSurface=undefined;this.qaCloneCtx=undefined;
  if(this.qaReadSurface)this.qaReadSurface.width=this.qaReadSurface.height=0;""")
e(" private readonly qaCropTransfer=new URLSearchParams(location.search).get('qaCropTransfer')==='1';",""" private readonly qaCropTransfer=new URLSearchParams(location.search).get('qaCropTransfer')==='1';
 private readonly qaCanvasClone=new URLSearchParams(location.search).get('qaCanvasClone')==='1';""")
e('''        if(this.qaCropTransfer)snapshot=gpu.qaCroppedSnapshot(w,h);
        if(!snapshot)snapshot=gpu.canvas.transferToImageBitmap();''','''        if(this.qaCanvasClone){
          const audit=(globalThis as any).__qaCloneProof;
          const reference=audit&&audit.compared<12?gpu.qaCroppedSnapshot(w,h):undefined;
          try{
            snapshot=gpu.qaCanvasClone(w,h);
            if(reference&&snapshot){
              const a=this.qaCaptureDryPixels(reference,w,h),b=this.qaCaptureDryPixels(snapshot,w,h);
              let changed=0;
              for(let i=0;i<a.length;i++)if(a[i]!==b[i])changed++;
              audit.compared++;audit.changed+=changed;audit.pixels+=w*h;
              if(changed){snapshot.close();snapshot=reference;}
            }
          }finally{if(reference&&snapshot!==reference)reference.close();}
        }
        if(!snapshot&&this.qaCropTransfer)snapshot=gpu.qaCroppedSnapshot(w,h);
        if(!snapshot)snapshot=gpu.canvas.transferToImageBitmap();''')
p.write_text(s)
