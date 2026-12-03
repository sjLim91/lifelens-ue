from pathlib import Path
def patch(path,a,b):
 p=Path(path)
 s=p.read_text()
 assert s.count(a)==1,(path,a)
 p.write_text(s.replace(a,b,1))
patch('repo/web/src/render/field-observer-renderer.ts',
 'if(perf)perf.draw.push(elapsed);',
 'if(perf){perf.draw.push(elapsed);perf.drawStamps.push(performance.now());}')
patch('repo/web/src/observer-engine.ts',
 'raf:[],draw:[],long:[]',
 'raf:[],draw:[],drawStamps:[],long:[]')
patch('repo/web/src/observer-engine.ts',
 'raf:run.raf,draw:run.draw,long:run.long',
 'raf:run.raf,draw:run.draw,drawStamps:run.drawStamps,long:run.long')
