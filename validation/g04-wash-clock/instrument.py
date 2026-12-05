"""Record real wash target and render footprint without changing the art/water."""
from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
a='''        (globalThis as any).__qaFieldNativePaint=stamp;'''
assert s.count(a)==1
s=s.replace(a,'''        if(item.frame!.pose==='wash'&&liveState?.directNaturalWaterSource&&!liveState.designatedSanitationSite){
          const gx=liveState.targetGridX,gy=liveState.targetGridY;
          if(typeof gx==='number'&&typeof gy==='number'){
            const span=WORLD_GRID_CONTRACT.gridCellsPerChunk,x=Math.floor(gx/span),y=Math.floor(gy/span);
            const c=terrainLookup(x,y),h=sampleGrid(gx,gy);
            const sky=h===null?null:projection.gridPoint(gx,gy,h);
            (globalThis as any).__qaWashPoint={
              grid:[gx,gy],waterKind:c?.waterKind??null,footprintRadius:c?.waterFootprintRadiusCells??null,
              waterFootprintLinear:c?.waterFootprintLinear??null,groundPoint:sky,h,
              facing:item.frame!.facing,stage:item.resident!.lifeStage,sex:item.resident!.sex,
              nativeCalls:calls
            };
          }
        }
'''+a)
p.write_text(s)
