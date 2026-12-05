"""Read production canopy scale; don't implement, override or enable the feature."""
from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
a='  const canopyScale=fieldG02CanopyScale(options.fitDistantCanopies===true,view.zoom);'
assert s.count(a)==1
p.write_text(s.replace(a,a+'\n  if((globalThis as any).__qaVolumeProof)(globalThis as any).__qaCanopyFrameRatio=canopyScale;'))
