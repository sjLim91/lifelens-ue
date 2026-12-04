from pathlib import Path
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
a="      reset:(x:number,y:number)=>{setSimulationSpeed(0);move(x-centerX,y-centerY);},"
b=a+"""
      startResidentTrace:()=>{
        zoom=1.25;
        recenterObserver();
        (window as any).__RigWorldRows=[];
        (window as any).__RigWorldActive=true;
        (window as any).__RigWorldStart=observerStore.getSnapshot().world.minute;
        setSimulationSpeed(1);
      },
      stopResidentTrace:()=>{
        (window as any).__RigWorldActive=false;
        setSimulationSpeed(0);
        return {start:(window as any).__RigWorldStart,end:observerStore.getSnapshot().world.minute,
          rows:(window as any).__RigWorldRows};
      },
"""
assert s.count(a)==1
p.write_text(s.replace(a,b,1))
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
a='    const frame=motion?.frame(resident,pos.x,pos.y,nowMs,target?continuity.positionFor(target)??undefined:undefined);'
b=a+"""
    if((globalThis as any).__RigWorldActive&&frame){
      const rows=(globalThis as any).__RigWorldRows;
      if(rows.length<24000)rows.push([resident.id,performance.now(),nowMs,options.worldMinute??null,
        pos.x,pos.y,resident.presentation?.phase??null,resident.presentation?.active===true,frame.pose,frame.facing,frame.step,resident.presentation?.hasTargetGrid===true,visible(p.x,p.y,24)]);
    }
"""
assert s.count(a)==1
p.write_text(s.replace(a,b,1))

