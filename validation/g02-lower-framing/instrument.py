"""QA framing only. Original native world height map and inverse are unchanged except projection angle."""
from pathlib import Path
f=Path('repo/web/src/render/field-projection.ts')
s=f.read_text();a='  const depth = .77;'
assert s.count(a)==1
s=s.replace(a,'''  const lowered=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaLowerFraming')==='1';
  const depth = !lowered||zoom>=1.45?.77:.77-.15*Math.min(1,Math.max(0,(1.45-zoom)/.57));''')
f.write_text(s)
