"""QA: original order and B2 raster geometry, single draw using a texture array."""
from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
d=p.parent
src=Path(__file__).parent
(d/'field-g02-array-qa.ts').write_text((src/'array.ts').read_text())
s="import {DryArrayBatch} from './field-g02-array-qa';\n"+p.read_text()
def change(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
change(' readonly gl:WebGL2RenderingContext;', ''' readonly gl:WebGL2RenderingContext;
 private qaArray?:DryArrayBatch;
 private readonly qaArrayOn=new URLSearchParams(typeof location==='undefined'?'':location.search).get('qaNativeArray')==='1';''')
change('  for(const t of this.textures.values())this.gl.deleteTexture(t.texture);','  this.qaArray?.dispose();\n  for(const t of this.textures.values())this.gl.deleteTexture(t.texture);')
change('smooth:boolean,tryResident=true){','smooth:boolean,tryResident=true,allowArray=true){')
change('  gl.useProgram(this.program);gl.uniform4f(this.bounds,l,t,w,h);','''  if(this.qaArrayOn&&allowArray){
   this.qaArray??=new DryArrayBatch(gl);
   const g=globalThis as any,st=g.__qaArrayCounts??={groups:0,oldExpectedCalls:0,calls:0,uploads:0,bytes:0,fallback:0};
   if(this.qaArray.paint(pieces,[l,t,w,h],smooth,qaBoundaryRaster,st))return !gl.isContextLost();
   st.fallback++;
  }
  gl.useProgram(this.program);gl.uniform4f(this.bounds,l,t,w,h);''')
change("const paint=(mode:boolean)=>{\n    if(!target.paint(t.pieces,t.l,t.t,t.w,t.h,t.smooth,mode))", "const paint=(mode:boolean)=>{\n    if(!target.paint(t.pieces,t.l,t.t,t.w,t.h,t.smooth,mode,mode))")
p.write_text(s)
