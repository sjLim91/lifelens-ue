"""검증 전용: GPU 화면을 실제 조각 규격으로 두고 CPU 픽셀 왕복을 생략한다."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).with_name('wet-output-buffer.py')))
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
edit(' constructor(private readonly capacity=24*1024*1024,background=false){',
 """ constructor(private readonly capacity=24*1024*1024,background=false,private readonly exactBacking=false){""")
edit('''  if(this.canvas.width<w)this.canvas.width=Math.ceil(w/128)*128;
  if(this.canvas.height<h)this.canvas.height=Math.ceil(h/128)*128;''','''  if(this.exactBacking){
   const q=(globalThis as any).__qaExactBackingStats;
   const resized=this.canvas.width!==w||this.canvas.height!==h;
   const t=q?performance.now():0;
   if(this.canvas.width!==w)this.canvas.width=w;
   if(this.canvas.height!==h)this.canvas.height=h;
   if(q){q.resized+=Number(resized);q.sizes++;q.resizeMs+=performance.now()-t;}
  }else{
   if(this.canvas.width<w)this.canvas.width=Math.ceil(w/128)*128;
   if(this.canvas.height<h)this.canvas.height=Math.ceil(h/128)*128;
  }''')
edit(" private readonly qaCropTransfer=new URLSearchParams(location.search).get('qaCropTransfer')==='1';",""" private readonly qaCropTransfer=new URLSearchParams(location.search).get('qaCropTransfer')==='1';
 private readonly qaExactBacking=new URLSearchParams(location.search).get('qaExactBacking')==='1';""")
edit('undefined,this.qaBitmapSurface);}catch{gpu=null;}','undefined,this.qaBitmapSurface,this.qaExactBacking);}catch{gpu=null;}')
edit('''        if(this.qaCropTransfer)snapshot=gpu.qaCroppedSnapshot(w,h);
        if(!snapshot)snapshot=gpu.canvas.transferToImageBitmap();''','''        if(this.qaExactBacking&&gpu.canvas.width===w&&gpu.canvas.height===h){
          const check=(globalThis as any).__qaExactBackingProof;
          const ref=check&&check.compared<12?gpu.qaCroppedSnapshot(w,h):undefined;
          snapshot=gpu.canvas.transferToImageBitmap();
          if(ref)try{
            const a=this.qaCaptureDryPixels(ref,w,h),b=this.qaCaptureDryPixels(snapshot,w,h);
            let diff=0;for(let i=0;i<a.length;i++)if(a[i]!==b[i])diff++;
            check.compared++;check.pixels+=w*h;check.changed+=diff;
            if(diff!==0){check.mismatches++;snapshot.close();snapshot=gpu.qaCroppedSnapshot(w,h)??undefined;}
          }finally{ref.close();}
          const q=(globalThis as any).__qaExactBackingStats;
          if(q){q.transfers++;q.bytes+=w*h*4;}
        }else{
          if(this.qaCropTransfer)snapshot=gpu.qaCroppedSnapshot(w,h);
          if(!snapshot)snapshot=gpu.canvas.transferToImageBitmap();
        }''')
# Keep the old fallback safe even if the optional equality probe detected a mismatch.
# In that case, use the independently generated original crop for the rendered frame.
s=s.replace('snapshot.close();snapshot=gpu.qaCroppedSnapshot(w,h)??undefined;','snapshot.close();snapshot=ref;')
s=s.replace('}finally{ref.close();}\n          const q=', '}finally{if(snapshot!==ref)ref.close();}\n          const q=')
p.write_text(s)
