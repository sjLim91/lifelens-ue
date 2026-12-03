from pathlib import Path
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b)
edit('  // Interpolate presentation between authoritative half-second Core reads.', '''  const g02CadenceChoice=new URLSearchParams(window.location.search).get('g02TestCadence');
  const g02TestPeriod=g02CadenceChoice==='fast'?30:g02CadenceChoice==='off'?0:100;
  const g02CadenceStats={motion:0,refresh:0};
  (window as any).__g02CadenceStats=g02CadenceStats;
  // Interpolate presentation between authoritative half-second Core reads.''')
edit('  const fieldMotionTimer=window.setInterval(()=>{', '  const fieldMotionTimer=g02TestPeriod===0?null:window.setInterval(()=>{')
edit('      && observerStore.getSnapshot().simulationSpeed>0)drawWorld();\n  },100);','      && observerStore.getSnapshot().simulationSpeed>0&&!document.hidden&&!worldViewOccluded){g02CadenceStats.motion++;drawWorld();}\n  },g02TestPeriod);')
edit('    window.clearInterval(fieldMotionTimer);','    if(fieldMotionTimer!==null)window.clearInterval(fieldMotionTimer);')
edit('    const queryStartedAt = performance.now();\n    const snapshot = worldSession.refresh(requireFreshActivity);','    g02CadenceStats.refresh++;\n    const queryStartedAt = performance.now();\n    const snapshot = worldSession.refresh(requireFreshActivity);')
p.write_text(s)
