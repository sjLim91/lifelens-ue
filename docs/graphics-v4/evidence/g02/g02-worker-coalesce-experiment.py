from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
old="  private lastDrawTime=0;"
assert s.count(old)==1
s=s.replace(old,old+"\n  private workerNeedsPresentation=false;")
old="    private readonly continuity:ResidentContinuity,onAssetsReady:()=>void){"
assert s.count(old)==1
s=s.replace(old,"    private readonly continuity:ResidentContinuity,onAssetsReady:()=>void,mayDeferWorkerPresentation?:()=>boolean){")
old="    this.terrainPainter.previewOnReady(()=>{this.terrainPainter.invalidateProjectedLayer();onAssetsReady();});"
assert s.count(old)==1
s=s.replace(old,"""    this.terrainPainter.previewOnReady(()=>{
      if(!mayDeferWorkerPresentation){this.terrainPainter.invalidateProjectedLayer();onAssetsReady();return;}
      // The existing pixels, triangle picks and actor sample contract stay
      // available until the next actual draw. Never invalidate them here.
      this.workerNeedsPresentation=true;
      if(!mayDeferWorkerPresentation())onAssetsReady();
    });""")
old="  draw(options:FieldWorldDrawOptions):void {"
assert s.count(old)==1
s=s.replace(old,old+"""
    if(this.workerNeedsPresentation){
      this.workerNeedsPresentation=false;
      this.terrainPainter.invalidateProjectedLayer();
    }""")
p.write_text(s)
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
old="        fieldRenderer = new FieldObserverRenderer(canvas, residentContinuity, () => drawWorld());"
assert s.count(old)==1
s=s.replace(old,"""        const coalesceWorker=new URLSearchParams(location.search).get('g02coalesce')==='1';
        fieldRenderer = new FieldObserverRenderer(canvas, residentContinuity, () => drawWorld(),
          coalesceWorker?()=>Boolean(worldSession && !fastForwardRunning && !viewNavigationPending
            && document.visibilityState==='visible' && !worldViewOccluded
            && observerStore.getSnapshot().simulationSpeed>0):undefined);""")
p.write_text(s)
