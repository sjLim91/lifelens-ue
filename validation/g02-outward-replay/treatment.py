from pathlib import Path
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
a='&&next.zoom>qaZoomBefore&&fieldRenderer?.qaCanUsePriorGround(terrain)'
assert s.count(a)==1
p.write_text(s.replace(a,'''&&(next.zoom>qaZoomBefore||((globalThis as any).__qaOutwardReplay===true&&next.zoom<qaZoomBefore))&&fieldRenderer?.qaCanUsePriorGround(terrain)'''))
