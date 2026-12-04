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

# Rendering-only replacement for fetching a previously unseen neighboring ring.
p=Path('repo/web/src/runtime/world-session.ts');s=p.read_text()
a="import type { LifeLensCoreBridge } from './core-bridge';"
assert s.count(a)==1
s=s.replace(a,a+"\nimport { readAdjacentFieldTerrain } from './field-terrain-rebase';")
a='  private stableTerrainCenterKey: string | null = null;'
assert s.count(a)==1
s=s.replace(a,a+'\n  private fieldStableTerrainMinute: number|null=null;')
a='    this.stableTerrainCenterKey = null;'
assert s.count(a)==1
s=s.replace(a,a+'\n    this.fieldStableTerrainMinute=null;')
a="""      const candidate = qaMark('terrainWindow',()=>this.core.terrainWindow(
        this.centerX,
        this.centerY,
        queryRadius,
      ));"""
assert s.count(a)==1
s=s.replace(a,"""
      const splitAllowed=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qag02strips')==='1'
        && this.fieldStableTerrainMinute!==null&&this.fieldStableTerrainMinute===Number(overview.minute);
      const stripped=splitAllowed&&this.stableTerrain?qaMark('terrainWindowStrips',()=>readAdjacentFieldTerrain(
        this.stableTerrain!, this.centerX, this.centerY, queryRadius, String(overview.worldSeed),
        (x,y,r)=>this.core.terrainWindow(x,y,r),(x,y,r)=>this.core.humanTracesWindow(x,y,r),
      )):null;
      const candidate = stripped ?? qaMark('terrainWindow',()=>this.core.terrainWindow(this.centerX,this.centerY,queryRadius));
""")
a='        this.stableTerrainCenterKey = centerKey;'
assert s.count(a)==1
s=s.replace(a,a+'\n        this.fieldStableTerrainMinute=Number.isFinite(Number(overview.minute))?Number(overview.minute):null;')
p.write_text(s)
p=Path('repo/web/src/observer-engine.ts');s=p.read_text()
a='boundaryPan:(x:number,z:number)=>{ localPanX=x;localPanZ=z;drawWorld(); },'
assert s.count(a)==1
s=s.replace(a,a+'\n      qaBoundaryAdvance:(minutes:number)=>{worldSession?.runMinutes(minutes);refresh();},')
p.write_text(s)

p=Path('repo/web/src/observer-engine.ts');s=p.read_text()
a='      qaBoundaryAdvance:(minutes:number)=>{worldSession?.runMinutes(minutes);refresh();},'
assert s.count(a)==1
s=s.replace(a,a+'\n      qaBoundaryPanBy:(dx:number,dz:number)=>applyCameraPan({x:dx,z:dz}),')
p.write_text(s)

p=Path('repo/web/src/runtime/world-session.ts');s=p.read_text()
a="""      const stripped=splitAllowed&&this.stableTerrain?qaMark('terrainWindowStrips',()=>readAdjacentFieldTerrain(
        this.stableTerrain!, this.centerX, this.centerY, queryRadius, String(overview.worldSeed),
        (x,y,r)=>this.core.terrainWindow(x,y,r),(x,y,r)=>this.core.humanTracesWindow(x,y,r),
      )):null;"""
assert s.count(a)==1
s=s.replace(a,"""
      const prior=this.stableTerrain;
      let tileQueries=0,dynamicQueries=0;
      const stripped=splitAllowed&&prior?qaMark('terrainWindowStrips',()=>readAdjacentFieldTerrain(
        prior, this.centerX, this.centerY, queryRadius, String(overview.worldSeed),
        (x,y,r)=>{tileQueries++;return this.core.terrainWindow(x,y,r);},
        (x,y,r)=>{dynamicQueries++;return this.core.humanTracesWindow(x,y,r);},
      )):null;
      const trace=(globalThis as any).__qaChunkCost;
      if(trace)trace.push({name:'qaStripPolicy',priorRadius:prior?.radiusChunks??null,radius:queryRadius,
        priorCenter:prior?[prior.centerChunkX,prior.centerChunkY]:null,center:[this.centerX,this.centerY],
        snapshotMinute:overview.minute,priorMinute:this.fieldStableTerrainMinute,
        splitAllowed,used:!!stripped,tileQueries,dynamicQueries});
""");p.write_text(s)
