"""QA-only distant canopy proportions, same authored sprite/identity/root."""
from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
a='  const items:DrawItem[]=[];'
assert s.count(a)==1
s=s.replace(a,'''  const qaFit=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaCanopySize')==='1'
    ? Math.max(.64,Math.min(1,.64+.36*(view.zoom-.88)/(.40))):1;
  if((globalThis as any).__qaVolumeProof)(globalThis as any).__qaCanopyFrameRatio=qaFit;
'''+a)
a='    const size=p.scale??1;'
assert s.count(a)==1
s=s.replace(a,'''    const artFit=name==='pine'||name==='cedar'||name==='oak'?qaFit:1;
    const size=(p.scale??1)*artFit;''')
p.write_text(s)
