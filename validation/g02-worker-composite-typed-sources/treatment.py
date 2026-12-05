"""QA isolated split: record one original ordered Canvas stage to verify the worker can replay it."""
from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
s="import {qaCaptureFieldWorld} from './field-g02-worker-tape-qa';\n"+s
a='const stats=paintFieldWorld(this.ctx,view,'
assert s.count(a)==1
s=s.replace(a,'const stats=qaCaptureFieldWorld(this.ctx,qaCtx=>paintFieldWorld(qaCtx,view,')
a='      options.residentCloseup?undefined:this.sceneryContact);'
assert s.count(a)==1
p.write_text(s.replace(a,'      options.residentCloseup?undefined:this.sceneryContact));'))
src=Path(__file__).parent
for name in ('field-g02-worker-tape-qa.ts','field-g02-replay.worker.ts','field-g02-replay-shared.ts'):
 Path('repo/web/src/render',name).write_text((src/name).read_text())

# These Canvas objects are immutable once inserted into the original atlas caches.
for name,marks in {
 'field-asset-atlas.ts': [('        this.plantVariants.set(name+\':\'+index,tile);','tile'),
                          ('    this.rockForms.set(index,src);','src')],
 'field-scenery-contact.ts': [('    return this.stamp=tex;','tex')]
}.items():
 p=Path('repo/web/src/render',name)
 s=p.read_text()
 for anchor,obj in marks:
  assert s.count(anchor)==1
  s=s.replace(anchor,'    ((globalThis as any).__qaWorkerImmutable??=new WeakSet()).add('+obj+');\n'+anchor)
 p.write_text(s)
