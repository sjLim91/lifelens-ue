"""Isolate material capacity with renderer and other bitmap budgets unchanged."""
from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b)
edit('  private readonly limit=112;','''  private readonly limit=112;
  private qaMaterialFrame?:{chunks:number;creates:number;retained:number;bytes:number;capacity:number;viewKey:string};''')
a='    this.previewDirty=false;\n    this.beginFrame();'
edit(a,'''    const q=globalThis as any;
    const qaRows=q.__qaMaterialWindows;
    const qaCapacity=q.__qaStableMaterialWindow===true?224:this.limit;
    const qaFrame={chunks:0,creates:0,retained:this.textures.size,bytes:this.textures.size*this.size*this.size*4,capacity:qaCapacity,viewKey:key};
    this.qaMaterialFrame=Array.isArray(qaRows)?qaFrame:undefined;
    if(this.qaMaterialFrame&&qaRows.length<3000)qaRows.push(qaFrame);
'''+a)
a='    let image=this.textures.get(key);'
edit(a,'''    if(this.qaMaterialFrame)this.qaMaterialFrame.chunks++;
    const cap=(globalThis as any).__qaStableMaterialWindow===true?224:this.limit;
'''+a)
edit('      if(this.textures.size>=this.limit){','''      if(this.qaMaterialFrame)this.qaMaterialFrame.creates++;
      while(this.textures.size>=cap){''')
edit('        if(first)this.textures.delete(first);','''        if(first)this.textures.delete(first);else break;''')
a='    if(this.useV4Terrain&&typeof ctx.transform==='
edit(a,'''    if(this.qaMaterialFrame){
      this.qaMaterialFrame.retained=this.textures.size;
      this.qaMaterialFrame.bytes=this.textures.size*this.size*this.size*4;
    }
'''+a)
p.write_text(s)
