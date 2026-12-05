"""QA: record only the actual, original complete terrain layer and present one worker bitmap."""
from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s="import {qaCaptureFieldWorld} from './field-g02-worker-tape-qa';\n"+p.read_text()
a='if(!this.previewDirty&&previous?.key===key&&previous.chunks===terrain.chunks){'
assert s.count(a)==1
s=s.replace(a,'if(!(globalThis as any).__qaCaptureWorld&&!this.previewDirty&&previous?.key===key&&previous.chunks===terrain.chunks){')
a='''    const count=draw(layer);
    this.adaptive?.qaFlushDryBatch();
    if(this.blendMixedEdges&&this.adaptive){
      const raster=this.adaptive;
      paintMixedGroundUnderlay(layer,this.triangles,id=>raster.hasRenderedChunk(id));
    }'''
assert s.count(a)==1
s=s.replace(a,'''    const count=qaCaptureFieldWorld(layer,qaLayer=>{
      const count=draw(qaLayer);
      this.adaptive?.qaFlushDryBatch();
      if(this.blendMixedEdges&&this.adaptive){
        const raster=this.adaptive;
        paintMixedGroundUnderlay(qaLayer,this.triangles,id=>raster.hasRenderedChunk(id));
      }
      return count;
    });''')
a='      this.textures.set(key,created);image=created;'
assert s.count(a)==1
s=s.replace(a,'      ((globalThis as any).__qaWorkerImmutable??=new WeakSet()).add(created);\n'+a)
p.write_text(s)
src=Path(__file__).parent
for name in ('field-g02-worker-tape-qa.ts','field-g02-replay.worker.ts','field-g02-replay-shared.ts'):
 Path('repo/web/src/render',name).write_text((src/name).read_text())
