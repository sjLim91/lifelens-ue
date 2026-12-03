from pathlib import Path
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
k='      runtimeSpeed:(speed:number)=>setSimulationSpeed(speed),'
assert s.count(k)==1
p.write_text(s.replace(k,k+'\n      flora:()=> (window as any).__g02FloraItems,'))
