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
for name in ('field-g02-worker-tape-qa.ts','field-g02-replay.worker.ts','field-g02-replay-shared.ts','atlas-layout.mjs','atlas-layout.d.mts'):
 Path('repo/web/src/render',name).write_text((src/name).read_text())

# Reuse the exact WebGL raster implementation already validated on the B2 worker.
import runpy
runpy.run_path(str(src.parent/'g02-live-worker-ground-gate'/'treatment.py'))
q=Path('repo/web/src/render')
b=(q/'field-g02-b2-qa.worker.ts').read_text()
boundary=b.index('type Raw=')
assert 'class QaDryTriangleTarget' in b[:boundary]
(q/'field-g02-b2-shared-qa.ts').write_text(b[:boundary].replace('class QaDryTriangleTarget','export class QaDryTriangleTarget'))
p=q/'field-g02-preview.ts'
s=p.read_text()
a='   try{layer.drawImage(snapshot??gpu.canvas,0,0,w,h,l,t,w,h);}'
assert s.count(a)==1
s=s.replace(a,'''   if((globalThis as any).__qaGroundRecipeCapture)
    ((globalThis as any).__qaGroundNativeRecipes??=new WeakMap()).set(snapshot??gpu.canvas,{pieces,l,t,w,h,bw:gpu.canvas.width,bh:gpu.canvas.height,smooth:layer.imageSmoothingEnabled});
'''+a)
# Two lanes: untouched warm replay and ordinary native pending lane at the same actual pose.
# The override is active only during the requested QA capture and never the measured production path.
for a,b in [
 ('const cached=canCache?this.cached.get(id):undefined;',
  'const forcePending=Boolean((globalThis as any).__qaGroundRecipeCapture&&(globalThis as any).__qaForcePendingGround);\n  const cached=canCache&&!forcePending?this.cached.get(id):undefined;'),
 ('const ready=this.pipe.take(requestKey);',
  'const ready=forcePending?undefined:this.pipe.take(requestKey);'),
 ('     this.pipe.offer(requestKey,w,h,()=>{',
  '     if(!forcePending)this.pipe.offer(requestKey,w,h,()=>{'),
]:
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
p.write_text(s)
