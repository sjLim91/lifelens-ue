"""Read stock projected triangles; do not alter rendering or picking."""
from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
a='  get hasProjectedMesh(){return this.triangles.length>0;}'
assert s.count(a)==1
s=s.replace(a,a+'''
  qaStockFaceOrder(){
    const faces=[];
    for(const face of this.triangles){
      const [a,b,c]=face.points;
      faces.push([face.x,face.y,a.screen.x,a.screen.y,a.u,a.v,b.screen.x,b.screen.y,b.u,b.v,
        c.screen.x,c.screen.y,c.u,c.v]);
    }
    return faces;
  }
''')
p.write_text(s)
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
a='  checkQaPins();'
assert s.count(a)==1
s=s.replace(a,a+'''
  if((globalThis as any).__qaVolumeProof&&terrainPainter){
    (globalThis as any).__qaStockFaceSource=()=>({width,height,tile,
      faces:terrainPainter.qaStockFaceOrder(),
      materials:chunks.map(c=>[c.x,c.y,c.waterKind,Boolean(c.waterFootprintRadiusCells),Boolean(c.waterFootprintLinear)])});
  }
''')
p.write_text(s)
