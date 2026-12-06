"""검증 전용: 실제로 덜 읽는 양이 큰 영역에만 영역 복사 방식 사용."""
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
 private readonly qaSelectiveCopy=new URLSearchParams(location.search).get('qaSelectiveCopy')==='1';""")
e("        if(this.qaCropTransfer)snapshot=gpu.qaCroppedSnapshot(w,h);\n        if(!snapshot)snapshot=gpu.canvas.transferToImageBitmap();","""        const padding=(gpu.canvas.width*gpu.canvas.height-w*h)*4;
        const short=this.qaSelectiveCopy&&padding<2000000;
        if(this.qaCropTransfer&&!short)snapshot=gpu.qaCroppedSnapshot(w,h);
        if(!snapshot){
         snapshot=gpu.canvas.transferToImageBitmap();
         const copy=(globalThis as any).__qaCroppedTransfer;
         if(copy){copy.native++;if(short)copy.small++;}
        }""")
p.write_text(s)
