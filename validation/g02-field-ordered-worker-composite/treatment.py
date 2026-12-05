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
for name in ('field-g02-worker-tape-qa.ts','field-g02-replay.worker.ts'):
 Path('repo/web/src/render',name).write_text((src/name).read_text())
