from pathlib import Path
p=Path('repo/web/src/observer-engine.ts');s=p.read_text()
a='      activeZoom=sample;'
assert s.count(a)==1
s=s.replace(a,a+'\n      const qaBeforeCenter={x:centerX,y:centerY};')
a='if(finalPoint)Object.assign(sample,{anchorResidualCells:'
assert s.count(a)==1
s=s.replace(a,'''if(finalPoint)Object.assign(sample,{
          centerBefore:[qaBeforeCenter.x,qaBeforeCenter.y],centerAfter:[centerX,centerY],
          localBefore:[before.x,before.z],localAfter:[finalPoint.x,finalPoint.z],
          anchorWorldResidualCells:Math.max(Math.abs(finalPoint.x-before.x+(centerX-qaBeforeCenter.x)*U),
            Math.abs(finalPoint.z-before.z+(centerY-qaBeforeCenter.y)*U))*WORLD_GRID_CONTRACT.gridCellsPerChunk/U,
          anchorResidualCells:''')
a='      groundDetailProof:()=> (fieldRenderer as any)?.terrainPainter?.groundDetail?.metrics?.()??null,'
assert s.count(a)==1
s=s.replace(a,'''      // Testing only: position the same real camera just inside a chunk seam.
      boundaryPan:(x:number,z:number)=>{ localPanX=x;localPanZ=z;drawWorld(); },
'''+a)
p.write_text(s)

# Attribute the real snap at a chunk boundary without changing latch, timing,
# terrain fetch count, observer queries or gameplay behavior.
q=Path('repo/web/src/runtime/world-session.ts');s=q.read_text()
scope=s.index('  refresh(requireFreshActivity')
h,t=s[:scope],s[scope:]
a='    if (requireFreshActivity) this.forceWorldActivityRefresh();'
assert t.count(a)==1
t=t.replace(a,a+"""
    const qaMark=<T>(name:string, fn:()=>T):T=>{
      const trace=(globalThis as any).__qaChunkCost;
      if(!trace)return fn();
      const start=performance.now();try{return fn();}
      finally{trace.push({name,ms:performance.now()-start});}
    };
""")
for a,b in [
("""const candidate = this.core.terrainWindow(
        this.centerX,
        this.centerY,
        queryRadius,
      );""","""const candidate = qaMark('terrainWindow',()=>this.core.terrainWindow(
        this.centerX,
        this.centerY,
        queryRadius,
      ));"""),
("""const traces = this.core.humanTracesWindow(
        this.centerX,
        this.centerY,
        queryRadius,
      );""","""const traces = qaMark('humanTracesWindow',()=>this.core.humanTracesWindow(
        this.centerX,
        this.centerY,
        queryRadius,
      ));"""),
("""this.civilizationSnapshot = this.core.civilizationWorldWindow(
        16,
        this.centerX,
        this.centerY,
        queryRadius,
      );""","""this.civilizationSnapshot = qaMark('civilizationWorldWindow',()=>this.core.civilizationWorldWindow(
        16,
        this.centerX,
        this.centerY,
        queryRadius,
      ));"""),
("this.worldObjectsSnapshot = this.core.worldObjects();","this.worldObjectsSnapshot = qaMark('worldObjects',()=>this.core.worldObjects());"),
]:
 assert t.count(a)==1,(a,t.count(a))
 t=t.replace(a,b)
q.write_text(h+t)
p=Path('repo/web/src/observer-engine.ts');s=p.read_text()
idx=s.index('  function refresh(requireFreshActivity')
end=s.index('  function createWorld(',idx)
h,t,z=s[:idx],s[idx:end],s[end:]
for a,b in [
('const snapshot = worldSession.refresh(requireFreshActivity);','const snapshot = measureCameraStage("qaSessionRefresh",()=>worldSession!.refresh(requireFreshActivity));'),
('    drawWorld();','    measureCameraStage("qaRefreshDraw",()=>drawWorld());'),
]:
 assert t.count(a)==1
 t=t.replace(a,b)
p.write_text(h+t+z)
