"""Separate and quantify existing foreground tree occlusion; not a visual candidate."""
from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
a='  const visible=(x:number,y:number,r=tile)=>'
assert s.count(a)==1
s=s.replace(a,'''  const q=globalThis as any;
  const audit=q.__qaCurvedAuditInput;
  if(audit){
   q.__qaCurvedAuditOutput={zoom:view.zoom,points:(audit as Array<[number,number,number]>).map(([x,y,h])=>({
      world:[x,y,h],screen:screen(x,y,h)
   })),width,height};
  }
'''+a)
a='    if(!item.name)continue;'
assert s.count(a)==1
s=s.replace(a,'''    if(item.name==='pine'||item.name==='cedar'||item.name==='oak'){
      if(q.__qaCurvedAuditOutput){
       q.__qaCurvedAuditOutput.trees=(q.__qaCurvedAuditOutput.trees??0)+1;
       if(q.__qaCurvedAuditMuteTrees===true&&view.zoom<1.1) continue;
      }
    }
'''+a)
p.write_text(s)
