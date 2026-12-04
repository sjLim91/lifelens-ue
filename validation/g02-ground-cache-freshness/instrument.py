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
      qaBoundaryAdvance:(minutes:number)=>{worldSession?.runMinutes(minutes);refresh();},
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

# Cache only the two last trustworthy complete windows of this same world
# and minute. Re-entered windows always refresh their dynamic traces in Core.
q=Path('repo/web/src/runtime/world-session.ts'); s=q.read_text()
a='  private stableTerrainCenterKey: string | null = null;'
assert s.count(a)==1
s=s.replace(a,a+"""
  private readonly qaRecentTerrainWindows=new Map<string,TerrainWindow>();
  private qaRecentTerrainRevision:string|null=null;
""")
a='    this.stableTerrainCenterKey = null;'
assert s.count(a)==1
s=s.replace(a,a+"""
    this.qaRecentTerrainWindows.clear();
    this.qaRecentTerrainRevision=null;
""")
a='    let terrainStaticChanged = false;'
assert s.count(a)==1
s=s.replace(a,"""
    const cacheEnabled=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qag02repeat')==='1';
    const revision=typeof overview.worldSeed==='string'&&Number.isFinite(Number(overview.minute))
      ? overview.worldSeed+':'+overview.minute:null;
    if(revision!==this.qaRecentTerrainRevision){
      this.qaRecentTerrainWindows.clear();this.qaRecentTerrainRevision=revision;
    }
    const remember=(key:string,v:TerrainWindow)=>{
      if(!cacheEnabled||revision===null)return;
      this.qaRecentTerrainWindows.delete(key);
      this.qaRecentTerrainWindows.set(key,v);
      if(this.qaRecentTerrainWindows.size>2){
        const oldest=this.qaRecentTerrainWindows.keys().next().value;
        if(oldest!==undefined)this.qaRecentTerrainWindows.delete(oldest);
      }
    };
"""+a)
a="""      const candidate = qaMark('terrainWindow',()=>this.core.terrainWindow(
        this.centerX,
        this.centerY,
        queryRadius,
      ));"""
assert s.count(a)==1
s=s.replace(a,"""
      const cached=cacheEnabled&&revision!==null?this.qaRecentTerrainWindows.get(centerKey):undefined;
      const fresh=cached?qaMark('cachedFreshTraces',()=>this.core.humanTracesWindow(this.centerX,this.centerY,queryRadius)):undefined;
      const cacheUsable=!!cached&&!!fresh&&fresh.available===true&&!!fresh.humanTraces&&fresh.wildlife!==undefined;
      const candidate: TerrainWindow = cacheUsable && cached && fresh?.humanTraces ? { ...cached, humanTraces: fresh.humanTraces, wildlife: fresh.wildlife }
        : qaMark('terrainWindow',()=>this.core.terrainWindow(this.centerX,this.centerY,queryRadius));
""")
a='        this.stableTerrainCenterKey = centerKey;'
assert s.count(a)==1
s=s.replace(a,a+"""
        remember(centerKey,candidate);
        const proof=(globalThis as any).__qaChunkCost;
        if(proof)proof.push({name:cacheUsable?'terrainRepeatHit':'terrainRepeatMiss',ms:0,entries:this.qaRecentTerrainWindows.size});
""")
q.write_text(s)
