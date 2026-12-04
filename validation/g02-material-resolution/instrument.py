from pathlib import Path
import os
mode=os.environ['QA_SOURCED_MATERIAL']
assert mode in ('authored','dense')
p=Path('repo/web/src/render/field-terrain-compositor.ts');s=p.read_text()
old='''    const tex=document.createElement('canvas');
    tex.width=this.size;tex.height=this.size;'''
assert s.count(old)==1
s=s.replace(old,'''    const textureStart=performance.now();
    const tex=document.createElement('canvas');
    tex.width=this.size;tex.height=this.size;''')
old='''    ctx.putImageData(img,0,0);
    if(revised)return tex;'''
assert s.count(old)==1
s=s.replace(old,'''    ctx.putImageData(img,0,0);
    if(revised){
      const cap=globalThis as any;
      const all=cap.__qaMaterialTimings??(cap.__qaMaterialTimings=[]);
      if(all.length<650)all.push([this.size,performance.now()-textureStart,!!grid]);
      return tex;
    }''')
if mode=='dense':
    old='  private readonly size=80;'
    assert s.count(old)==1
    s=s.replace(old,'  private readonly size=192;')
p.write_text(s)
