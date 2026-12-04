from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
a='       this.stats.shiftCalls++;this.stats.shiftFaces+=projected.length;this.stats.shiftMs+=performance.now()-started;'
assert s.count(a)==1
p.write_text(s.replace(a,a+'''
       const trace=(globalThis as any).__qaFractionalTerrain;
       if(trace){trace.calls++;trace.faces+=projected.length;trace.ms+=performance.now()-started;}
'''))
