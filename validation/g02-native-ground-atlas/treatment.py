"""QA only: compare timed native synchronous atlas vs current renderer on the same route."""
from pathlib import Path
src=Path(__file__).parent
d=Path('repo/web/src/render')
(d/'field-g02-native-atlas-qa.ts').write_text((src/'native.ts').read_text())
p=d/'field-terrain-compositor.ts'
s="import {nativeTerrainAtlas} from './field-g02-native-atlas-qa';\n"+p.read_text()
a='''    const count=draw(layer);
    this.adaptive?.qaFlushDryBatch();
    if(this.blendMixedEdges&&this.adaptive){
      const raster=this.adaptive;
      paintMixedGroundUnderlay(layer,this.triangles,id=>raster.hasRenderedChunk(id));
    }'''
assert s.count(a)==1
s=s.replace(a,'''    const count=nativeTerrainAtlas(layer,staged=>{
      const count=draw(staged);
      this.adaptive?.qaFlushDryBatch();
      if(this.blendMixedEdges&&this.adaptive){
        const raster=this.adaptive;
        paintMixedGroundUnderlay(staged,this.triangles,id=>raster.hasRenderedChunk(id));
      }
      return count;
    });''')
a='      this.textures.set(key,created);image=created;'
assert s.count(a)==1
s=s.replace(a,'''      if(location.search.includes('qaNativeTerrainAtlas=1'))
        ((globalThis as any).__qaNativeTerrainImmutable??=new WeakSet()).add(created);
'''+a)
p.write_text(s)
p=d/'field-g02-preview.ts'
s="import {stageNativeTerrainGroup} from './field-g02-native-atlas-qa';\n"+p.read_text()
a='''   const t0=performance.now();
   if(this.qaBitmapSurface){'''
assert s.count(a)==1
s=s.replace(a,'''   const packed=stageNativeTerrainGroup(gpu,l,t,w,h);
   const t0=performance.now();
   if(this.qaBitmapSurface&&!packed){''')
a='   try{layer.drawImage(snapshot??gpu.canvas,0,0,w,h,l,t,w,h);}'
assert s.count(a)==1
s=s.replace(a,'   try{if(!packed)layer.drawImage(snapshot??gpu.canvas,0,0,w,h,l,t,w,h);}')
p.write_text(s)
