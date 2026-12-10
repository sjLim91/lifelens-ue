from pathlib import Path
p=Path('web/src/observer-engine.ts')
s=p.read_text()
needle='  const unbindActions = observerActions.bind({'
assert s.count(needle)==1
insert='''  // scratch-only controlled camera, identical in both test arms.
  Object.assign(window,{__b07Review:{
    state:()=>observerStore.getSnapshot(),
    target:(requestedZoom:number)=>{
      setSimulationSpeed(0);
      followResidents=false;
      worldSession?.moveObserver(25-centerX,32-centerY);
      zoom=requestedZoom;localPanX=-2.25;localPanZ=.9;
      refresh();drawWorld();
    },
    draw:()=>drawWorld(),
  }});
'''
p.write_text(s.replace(needle,insert+needle))
p=Path('web/src/runtime/lifelens-contract.ts')
s=p.read_text()
needle='defaultSpeed: SIMULATION_SPEED_MODES[1].speed'
assert s.count(needle)==1
p.write_text(s.replace(needle,'defaultSpeed: SIMULATION_SPEED_MODES[0].speed'))
