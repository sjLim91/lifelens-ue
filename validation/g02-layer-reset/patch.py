"""QA only. Restore default state and empty buffer without resetting width/height at equal size."""
from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
flag='  private projectedZoom=0;'
assert s.count(flag)==1
s=s.replace(flag,'''  private readonly qaLayerReset=new URLSearchParams(globalThis.location?.search??'').get('qaLayerReset')==='1';
'''+flag)
a='''    canvas.width=view.width;
    canvas.height=view.height;
    const layer=canvas.getContext('2d');
    if(!layer)return draw(ctx);'''
b='''    const qaSameSize=previous?.canvas===canvas&&canvas.width===view.width&&canvas.height===view.height
      &&this.qaLayerReset;
    if(!qaSameSize){canvas.width=view.width;canvas.height=view.height;}
    const layer=canvas.getContext('2d');
    if(!layer)return draw(ctx);
    if(qaSameSize){
      const optional=layer as CanvasRenderingContext2D&{reset?:()=>void};
      const q=globalThis as any;
      if(typeof optional.reset==='function'){
        optional.reset();
        q.__qaLayerResets=(q.__qaLayerResets??0)+1;
      }else{
        canvas.width=view.width;canvas.height=view.height;
        q.__qaLayerResizeFallbacks=(q.__qaLayerResizeFallbacks??0)+1;
      }
    }'''
assert s.count(a)==1,(a,s.count(a))
p.write_text(s.replace(a,b))
