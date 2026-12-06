"""검증 전용: 잘라낸 표시 구간을 브라우저 VideoFrame으로 바로 전달한다."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).with_name('cropped-transfer.py')))
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def e(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
e(" private readonly qaCropTransfer=new URLSearchParams(location.search).get('qaCropTransfer')==='1';",""" private readonly qaCropTransfer=new URLSearchParams(location.search).get('qaCropTransfer')==='1';
 private readonly qaMediaFrameCopy=new URLSearchParams(location.search).get('qaMediaFrameCopy')==='1';""")
e("bmp:ImageBitmap;bytes:number;reused:boolean","bmp:ImageBitmap|VideoFrame;bytes:number;reused:boolean")
e("qaCaptureDryPixels(bmp:ImageBitmap|OffscreenCanvas,","qaCaptureDryPixels(bmp:ImageBitmap|VideoFrame|OffscreenCanvas,")
e("let snapshot:ImageBitmap|undefined, failure=false;","let snapshot:ImageBitmap|VideoFrame|undefined, failure=false;")
e("        if(this.qaCropTransfer)snapshot=gpu.qaCroppedSnapshot(w,h);","""        if(this.qaMediaFrameCopy){
         const q=(globalThis as any).__qaMediaFrameStats;
         try{
          if(typeof VideoFrame!=='function')throw Error('VideoFrame unavailable');
          const frame=new VideoFrame(gpu.canvas,{timestamp:Math.floor(t0*1000),alpha:'keep',visibleRect:{x:0,y:0,width:w,height:h},displayWidth:w,displayHeight:h});
          if(frame.displayWidth!==w||frame.displayHeight!==h){
           frame.close();throw Error('incorrect display dimensions');
          }
          snapshot=frame;
          if(q){q.frames++;q.codedBytes+=frame.codedWidth*frame.codedHeight*4;q.visibleBytes+=w*h*4;}
         }catch{if(q)q.fallback++;}
        }
        if(!snapshot&&this.qaCropTransfer)snapshot=gpu.qaCroppedSnapshot(w,h);""")
e("     const bytes=snapshot.width*snapshot.height*4;","""     const bytes='codedWidth' in snapshot
       ?snapshot.codedWidth*snapshot.codedHeight*4:snapshot.width*snapshot.height*4;""")
p.write_text(s)
