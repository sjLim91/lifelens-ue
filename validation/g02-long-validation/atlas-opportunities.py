
from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
a='    const count=draw(layer);'
assert s.count(a)==1
s=s.replace(a,"""    const metric=globalThis as any;
    if(metric.__qaAtlasPackRows)metric.__qaAtlasFrame=(metric.__qaAtlasFrame??0)+1;
"""+a)
p.write_text(s)
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
a="   if(q&&!hit)q.push([w*h,pieces.length,t1-t0,qaEnded-t1,!!snapshot,failure,"
assert s.count(a)==1
s=s.replace(a,"""   const pack=(globalThis as any).__qaAtlasPackRows;
   if(pack){
     const m=layer.getTransform();
     const safe=m.isIdentity&&[l,t,w,h].every(Number.isInteger)&&layer.globalAlpha===1&&layer.globalCompositeOperation==='source-over';
     pack.push([(globalThis as any).__qaAtlasFrame,l,t,w,h,layer.imageSmoothingEnabled,!!hit,!!snapshot,safe,gpu.canvas.width,gpu.canvas.height,t1-t0,pieces.length]);
   }
"""+a)
p.write_text(s)
