from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts');s=p.read_text()
a='  this.stats.pendingCalls++;this.stats.pendingFaces+=projected.length;this.stats.pendingMs+=performance.now()-t0;'
assert s.count(a)==1
p.write_text(s.replace(a,a+''' 
  const trace=(globalThis as any).__qaStableFaceFallback;
  if(trace){trace.calls++;trace.faces+=projected.length;trace.ms+=performance.now()-t0;}
'''))
