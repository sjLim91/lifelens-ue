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
    if((globalThis as any).__RigWorldActive&&frame&&visible(p.x,p.y,24)){
      const rows=(globalThis as any).__RigWorldRows;
      if(rows.length<24000)rows.push([resident.id,performance.now(),nowMs,options.worldMinute??null,
        pos.x,pos.y,resident.presentation?.phase??null,resident.presentation?.active===true,frame.pose,frame.facing,frame.step,resident.presentation?.hasTargetGrid===true]);
    }
"""
assert s.count(a)==1
p.write_text(s.replace(a,b,1))


p=Path('repo/web/src/render/field-resident-presentation.ts')
s=p.read_text()
def exact(a,b):
  global s
  assert s.count(a)==1,a
  s=s.replace(a,b,1)

a='  private readonly positions=new Map<string,MotionMemory>();'
exact(a,a+'\n  constructor(private readonly bridgeObservedWalk=false){}')
a="    let facing=prev?.facing??goal??'S';"
exact(a,"""    // Rendering only: one fresh interval between observed positions may
    // span the snapshot cadence. Do not bridge an arrived or unobserved target.
    const walkingWindow=this.bridgeObservedWalk&&goal!==null&&p?.active===true
      &&p.phase==='Moving'&&Math.hypot(p.targetGridX!-x,p.targetGridY!-y)>.05?550:330;
"""+a)
exact("          if(nowMs-movementAt>330)walkStarted=nowMs;","          if(nowMs-movementAt>walkingWindow)walkStarted=nowMs;")
exact("      &&nowMs-movementAt>=0&&nowMs-movementAt<=330;","      &&nowMs-movementAt>=0&&nowMs-movementAt<=walkingWindow;")
p.write_text(s)
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
a="  private readonly motion=new FieldResidentMotion();"
b="""  private readonly motion=new FieldResidentMotion(
    new URLSearchParams(globalThis.location?.search??'').get('g04walk')==='bridge');"""
assert s.count(a)==1
p.write_text(s.replace(a,b,1))
