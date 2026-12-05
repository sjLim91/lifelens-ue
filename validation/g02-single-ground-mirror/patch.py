"""QA only: compare exact submitted draw packets in the same browser frame."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).resolve().parents[1]/'g02-single-ground-surface/patch.py'))
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def change(a,b,n=1):
 global s
 assert s.count(a)==n,(a,s.count(a))
 s=s.replace(a,b)
change(' private qaFrame:', ''' private qaMirrorGpu?:QaDryTriangleTarget;
 private qaNewMirror(canvas:HTMLCanvasElement){
   const el=document.createElement('canvas');el.width=canvas.width;el.height=canvas.height;
   const layer=el.getContext('2d',{willReadFrequently:true});if(!layer)throw Error('QA mirror Canvas2D unavailable');
   layer.imageSmoothingEnabled=false;
   return {layer,groups:0,stocks:0,ops:{} as Record<string,number>,edges:[] as number[][]};
 }
 private qaFrame:''')
change('dirty:boolean;gpu:QaDryTriangleTarget|null}',"dirty:boolean;gpu:QaDryTriangleTarget|null;mirror?:ReturnType<FieldG02Preview['qaNewMirror']>}",2)
change('this.qaFrame=state;', '''const qa=globalThis as any;
  if((qa.__qaMirrorArmed??0)>0){qa.__qaMirrorArmed--;state.mirror=this.qaNewMirror(ctx.canvas);}
  this.qaFrame=state;''')
change('state.dirty=true;return fn.apply(ctx,args);','''state.dirty=true;
    if(state.mirror){
      const key=k+':'+ctx.globalCompositeOperation+':'+ctx.globalAlpha;
      state.mirror.ops[key]=(state.mirror.ops[key]??0)+1;
    }
    return fn.apply(ctx,args);''')
change('const start=performance.now();gpu.stock(layer.canvas);', '''const start=performance.now();
   if(f.mirror){f.mirror.layer.drawImage(layer.canvas,0,0);f.mirror.stocks++;}
   gpu.stock(layer.canvas);''')
change('  if(unified&&!ready)throw Error', '''  if(unified&&ready&&frame?.mirror){
    const m=frame.mirror,g=this.qaMirrorGpu??=new QaDryTriangleTarget();
    if(!g.paint(pieces,l,t,w,h,layer.imageSmoothingEnabled))throw Error('QA mirror dry group unavailable');
    m.layer.drawImage(g.canvas,0,0,w,h,l,t,w,h);
    m.groups++;m.edges.push([l,t,w,h,pieces.length]);
  }
  if(unified&&!ready)throw Error''')
change('      frame.ctx.drawImage(frame.gpu.canvas,0,0);', '''      frame.ctx.drawImage(frame.gpu.canvas,0,0);
      if(frame.mirror){
        const {layer,groups,stocks,ops,edges}=frame.mirror,w=layer.canvas.width,h=layer.canvas.height;
        const a=layer.getImageData(0,0,w,h).data,b=frame.ctx.getImageData(0,0,w,h).data;
        let exact=0,tiny=0,changed=0,lost=0,gained=0,opaque=0,alphaPeak=0,rgbPeak=0;
        const sample:number[][]=[];
        for(let n=0;n<a.length;n+=4){
          const da=Math.abs(a[n+3]-b[n+3]),dc=Math.max(Math.abs(a[n]-b[n]),Math.abs(a[n+1]-b[n+1]),Math.abs(a[n+2]-b[n+2]));
          const d=Math.max(da,dc);
          if(!d){exact++;continue;}
          if(d<=1){tiny++;continue;}
          changed++;if(a[n+3]&& !b[n+3])lost++;if(!a[n+3]&&b[n+3])gained++;
          if(a[n+3]===255&&b[n+3]===255)opaque++;
          alphaPeak=Math.max(alphaPeak,da);rgbPeak=Math.max(rgbPeak,dc);
          if(sample.length<32&&d>4)sample.push([(n/4)%w,Math.floor(n/4/w),a[n],a[n+1],a[n+2],a[n+3],b[n],b[n+1],b[n+2],b[n+3]]);
        }
        const q=globalThis as any;
        const qf=q.__qaMirrorFrames??=[];
        qf.push({w,h,groups,stocks,ops,edges,exact,tiny,changed,lost,gained,opaque,alphaPeak,rgbPeak,sample,finalOp:frame.ctx.globalCompositeOperation});
      }''')
# Look up the exact class rather than duplicating a class name in the type annotation.
import re
klass=re.search(r'class\s+(\w+)[^{]*\{(?:(?!\n(?:export\s+)?class\s).)*private qaMirrorGpu',s,re.S)
assert klass
s=s.replace("ReturnType<FieldG02Preview['qaNewMirror']>",f"ReturnType<{klass[1]}['qaNewMirror']>")
p.write_text(s)
