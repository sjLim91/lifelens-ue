from pathlib import Path
def edit(file,pairs):
 p=Path('repo/web/src/render')/file;s=p.read_text()
 for a,b in pairs:
  assert s.count(a)==1,(file,a,s.count(a))
  s=s.replace(a,b)
 p.write_text(s)
edit('field-g02-preview.ts',[
 ('project:Project,lookup:PreviewLookup,add:(face:PixelFace)=>void):boolean{','project:Project,lookup:PreviewLookup,add:(face:PixelFace)=>void,syncOccupied=false):boolean{'),
 ('  if(this.pipe){\n   const requestKey=', '  if(this.pipe&&!syncOccupied){\n   const requestKey='),
])
edit('field-terrain-compositor.ts',[
 ('draw:(target:CanvasRenderingContext2D)=>number):number {','draw:(target:CanvasRenderingContext2D)=>number,occupiedRevision=\'\'):number {'),
 ('view.centerChunkX,view.centerChunkY,view.panX,view.panZ]);','view.centerChunkX,view.centerChunkY,view.panX,view.panZ,occupiedRevision]);'),
 ('lookup:FieldTerrainLookup,project:GroundProject,elev:GroundElevation,\n  ):boolean {','lookup:FieldTerrainLookup,project:GroundProject,elev:GroundElevation,syncOccupied=false,\n  ):boolean {'),
 ('      }))return true;\n      this.paintMesh','      },syncOccupied))return true;\n      this.paintMesh'),
])
edit('field-observer-renderer.ts',[
 ('  const drawGround=(ctx:CanvasRenderingContext2D)=>{',"""  // Test-only: keep the authentic adaptive surface beneath a small visible
  // set of walking residents. Worker queue remains enabled for other tiles.
  const occupied=new Set<string>();
  if(new URLSearchParams(location.search).get('qaPinWalkGround')==='1'){
    const span=WORLD_GRID_CONTRACT.gridCellsPerChunk;
    const observed=options.residents.slice().sort((a,b)=>Number(b.id===options.selectedResidentId)-Number(a.id===options.selectedResidentId));
    for(const r of observed){
      if(occupied.size>=2)break;
      if(!r.presentation?.active||r.presentation.phase!=='Moving')continue;
      const xy=continuity.positionFor(r);
      if(!xy)continue;
      const h=sampleGrid(xy.x,xy.y);
      if(h===null)continue;
      const p=projection.gridPoint(xy.x,xy.y,h);
      if(visible(p.x,p.y,24))occupied.add(Math.floor(xy.x/span)+':'+Math.floor(xy.y/span));
    }
  }
  (globalThis as any).__qaPinnedCount=occupied.size;
  const drawGround=(ctx:CanvasRenderingContext2D)=>{"""),
 ('        terrainLookup,screen,coreSample)===true;','        terrainLookup,screen,coreSample,occupied.has(chunk.x+\':\'+chunk.y))===true;'),
 ('terrainPainter.paintProjectedLayer(ctx,view,terrain,drawGround):drawGround(ctx);','terrainPainter.paintProjectedLayer(ctx,view,terrain,drawGround,[...occupied].sort().join(\'|\')):drawGround(ctx);'),
])
