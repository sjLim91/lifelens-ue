"""Record real wash target and render footprint without changing the art/water."""
from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
needle='FieldTerrainCompositor, paintFieldShore, sampleFieldMeshElevation'
assert s.count(needle)==1
s=s.replace(needle,'FieldTerrainCompositor, fieldInlandWaterDepth, paintFieldShore, sampleFieldMeshElevation')

a='''        (globalThis as any).__qaFieldNativePaint=stamp;'''
assert s.count(a)==1
s=s.replace(a,'''        if(item.frame!.pose==='wash'&&liveState?.directNaturalWaterSource&&!liveState.designatedSanitationSite){
          const gx=liveState.targetGridX,gy=liveState.targetGridY;
          if(typeof gx==='number'&&typeof gy==='number'){
            const span=WORLD_GRID_CONTRACT.gridCellsPerChunk,x=Math.floor(gx/span),y=Math.floor(gy/span);
            const c=terrainLookup(x,y),h=sampleGrid(gx,gy);
            const sky=h===null?null:projection.gridPoint(gx,gy,h);
            const receiptKey=[gx,gy,view.zoom,sky?.x,sky?.y].join(':');
            let waterProof=(globalThis as any).__qaWashRaster;
            if(waterProof?.receiptKey!==receiptKey){
              const layer=(terrainPainter as any)?.projectedLayer?.canvas as HTMLCanvasElement|undefined;
              const pixels=layer?.getContext('2d');
              const samples=[];
              for(let iy=-12;iy<=12;iy++)for(let ix=-12;ix<=12;ix++){
                const qx=gx+ix/4,qy=gy+iy/4,cx=Math.floor(qx/span),cy=Math.floor(qy/span);
                const tile=terrainLookup(cx,cy),z=sampleGrid(qx,qy);
                if(!tile||z===null)continue;
                const depth=fieldInlandWaterDepth(tile,qx/span-cx,qy/span-cy);
                if(depth<=.05)continue;
                const p=projection.gridPoint(qx,qy,z),distance=Math.hypot(ix,iy)/4;
                if(!layer||p.x<0||p.y<0||p.x>=layer.width||p.y>=layer.height)continue;
                samples.push({grid:[qx,qy],kind:tile.waterKind,depth,distance,point:[p.x,p.y]});
              }
              samples.sort((a,b)=>a.distance-b.distance||b.depth-a.depth);
              const nearest=samples[0]??null,strong=samples.find(s=>s.depth>=.15)??null;
              const sourceRGBA=sky&&layer&&sky.x>=0&&sky.y>=0&&sky.x<layer.width&&sky.y<layer.height
                ?Array.from(pixels?.getImageData(Math.floor(sky.x),Math.floor(sky.y),1,1).data??[]):null;
              const nearbyRGBA=nearest&&pixels
                ?Array.from(pixels.getImageData(Math.floor(nearest.point[0]),Math.floor(nearest.point[1]),1,1).data):null;
              waterProof={receiptKey,sourceDepth:c?fieldInlandWaterDepth(c,gx/span-x,gy/span-y):null,
                sourceRGBA,nearbyRGBA,nearest,strong,count:samples.length,extent:samples.filter(p=>p.depth>=.08)};
              (globalThis as any).__qaWashRaster=waterProof;
            }
            (globalThis as any).__qaWashPoint={
              grid:[gx,gy],waterProof,waterKind:c?.waterKind??null,footprintRadius:c?.waterFootprintRadiusCells??null,
              waterFootprintLinear:c?.waterFootprintLinear??null,groundPoint:sky,h,
              facing:item.frame!.facing,stage:item.resident!.lifeStage,sex:item.resident!.sex,
              nativeCalls:calls
            };
          }
        }
'''+a)
p.write_text(s)
