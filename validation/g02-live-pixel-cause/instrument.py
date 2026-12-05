"""Read provenance and geometry without changing any canvas operations."""
from pathlib import Path
repo=Path('repo/web/src/render')
p=repo/'field-g02-preview.ts'
s=p.read_text()
site='    if(reusePending&&cached){'
assert s.count(site)==1
s=s.replace(site,site+'''
       (globalThis as any).__qaGeomRoutes?.set(id,'shift');
''')
site='     this.paintPendingFaces(ctx,image,projected);'
assert s.count(site)==1
s=s.replace(site,'''     (globalThis as any).__qaGeomRoutes?.set(id,'pending');
'''+site)
p.write_text(s)
p=repo/'field-terrain-compositor.ts'
s=p.read_text()
site='    const count=draw(layer);'
assert s.count(site)==1
s=s.replace(site,'''    const qa=globalThis as any;
    qa.__qaGeomRoutes=new Map<string,string>();
'''+site)
site='    this.projectedLayer={canvas,key,chunks:terrain.chunks,count,view:{...view}};'
assert s.count(site)==1
s=s.replace(site,'''    qa.__qaGeomFrame={key,width:canvas.width,height:canvas.height,
      routes:Object.fromEntries(qa.__qaGeomRoutes),triangles:this.triangles.map(t=>[
        t.x,t.y,...t.points.flatMap(p=>[p.screen.x,p.screen.y])
      ])};
'''+site)
p.write_text(s)
