from pathlib import Path
import os
value=os.environ['QA_DEPTH']
assert value in {'0.77','0.98'}
p=Path('repo/web/src/render/field-projection.ts')
s=p.read_text()
old='  const depth = .77;'
assert s.count(old)==1
new='  const depth = '+value+';'
p.write_text(s.replace(old,new))
# Only the isolated verification checkout is modified. Same scalar in projection,
# mesh raster, worker and pick inverse; no runtime, height or terrain data edit.
