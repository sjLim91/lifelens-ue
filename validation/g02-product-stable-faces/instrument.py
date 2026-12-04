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
a='      markerProof:()=> (fieldRenderer as any)?.last?.markers??[],'
assert s.count(a)==1
s=s.replace(a,'''      // Testing only: position the same real camera just inside a chunk seam.
      boundaryPan:(x:number,z:number)=>{ localPanX=x;localPanZ=z;drawWorld(); },
'''+a)
p.write_text(s)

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


q=Path('repo/web/src/runtime/world-session.ts');s=q.read_text()
anchor='      const candidate = adjacent ?? this.core.terrainWindow(this.centerX, this.centerY, queryRadius);'
assert s.count(anchor)==1
s=s.replace(anchor,'''      const trace=(globalThis as any).__qaChunkCost;
      if(trace){
        trace.push({name:adjacent?'terrainWindowStrips':'terrainWindow'});
        trace.push({name:'qaStripPolicy',priorRadius:prior?.radiusChunks??null,radius:queryRadius,
          priorMinute:this.stableTerrainMinute,snapshotMinute:observedMinute,
          used:!!adjacent,tileQueries,dynamicQueries});
      }
'''+anchor)
anchor='      const adjacent = !requireFreshActivity'
assert s.count(anchor)==1
s=s.replace(anchor,'      let tileQueries=0,dynamicQueries=0;\n'+anchor)
old='''            (x, y, r) => this.core.terrainWindow(x, y, r),
            (x, y, r) => this.core.humanTracesWindow(x, y, r))'''
assert s.count(old)==1
s=s.replace(old,'''            (x, y, r) => {tileQueries++;return this.core.terrainWindow(x, y, r);},
            (x, y, r) => {dynamicQueries++;return this.core.humanTracesWindow(x, y, r);})''')
q.write_text(s)

from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts');s=p.read_text()
a='  this.stats.pendingCalls++;this.stats.pendingFaces+=projected.length;this.stats.pendingMs+=performance.now()-t0;'
assert s.count(a)==1
p.write_text(s.replace(a,a+''' 
  const trace=(globalThis as any).__qaStableFaceFallback;
  if(trace){trace.calls++;trace.faces+=projected.length;trace.ms+=performance.now()-t0;}
'''))
