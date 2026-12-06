
from pathlib import Path
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
a='        // Old wall timestamps only order saves; never imply skipped Core minutes.'
assert s.count(a)==1
s=s.replace(a,"""        (window as any).__qaTransitionBoot={seed:overview.worldSeed,minute:Number(overview.minute),committedMinute:saved.minute,savedBase64:saved.snapshotBase64};
"""+a)
a="      observerStore.setRuntime('ready');\n      startSimulationClock();"
assert s.count(a)==1
s=s.replace(a,"""      (window as any).__qaTransitionResume=()=>{if(observerStore.getSnapshot().simulationSpeed===0)setSimulationSpeed(1);};
      (window as any).__qaTransitionState=()=>{
        const snap=observerStore.getSnapshot();
        return {seed:snap.world.worldSeed,minute:snap.world.minute,runtime:snap.runtime.status,mode:readRenderMode()};
      };
"""+a.replace("mode:readRenderMode()", "mode:readRenderMode()"))
s=s.replace(",mode:readRenderMode()",",mode:new URLSearchParams(location.search).get('view')")
p.write_text(s)
