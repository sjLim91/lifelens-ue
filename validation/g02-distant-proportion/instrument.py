"""QA-only distant canopy proportions, same authored sprite/identity/root."""
from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
a='    const size=p.scale??1;'
assert s.count(a)==1
s=s.replace(a,'''    const artFit=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaCanopySize')==='1'
      &&(name==='pine'||name==='cedar'||name==='oak')
        ? Math.max(.64,Math.min(1,.64+.36*(view.zoom-.88)/(.40))):1;
    const size=(p.scale??1)*artFit;''')
p.write_text(s)
