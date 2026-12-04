from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
a="    runtimeDiagnostics.recordRender(performance.now()-started);"
b="""    const ended=performance.now();
    const run=(globalThis as any).__g02RidgeLive;
    if(run){run.draw.push(ended-started);run.drawStamps.push(ended);}
    runtimeDiagnostics.recordRender(ended-started);"""
s=p.read_text()
assert s.count(a)==1
p.write_text(s.replace(a,b))
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
for a,b in [
  ('raf:[],draw:[],long:[]','raf:[],draw:[],drawStamps:[],long:[]'),
  ('raf:run.raf,draw:run.draw,long:run.long','raf:run.raf,draw:run.draw,drawStamps:run.drawStamps,long:run.long')
]:
  assert s.count(a)==1,a
  s=s.replace(a,b)
p.write_text(s)
