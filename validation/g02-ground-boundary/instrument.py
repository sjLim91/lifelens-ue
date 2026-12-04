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
