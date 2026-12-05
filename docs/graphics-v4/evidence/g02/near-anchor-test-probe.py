from pathlib import Path
import sys
p=Path(sys.argv[1]+'/web/src/observer-engine.ts');s=p.read_text()
k='      if(sample){sample.ms=performance.now()-sample.start;'
assert s.count(k)==1
s=s.replace(k,'''      if(sample&&zoomAnchor&&before){
        const finalPoint=groundPointAtClient(zoomAnchor.x,zoomAnchor.y);
        const U=WORLD_GRID_CONTRACT.worldUnitsPerChunk;
        if(finalPoint)Object.assign(sample,{anchorResidualCells:
          Math.max(Math.abs(finalPoint.x-before.x),Math.abs(finalPoint.z-before.z))
          *WORLD_GRID_CONTRACT.gridCellsPerChunk/U});
      }
'''+k)
p.write_text(s)
