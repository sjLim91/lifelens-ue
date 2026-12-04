from pathlib import Path
def edit(file,pairs):
 p=Path('repo/web/src/render')/file;s=p.read_text()
 for a,b in pairs:
  assert s.count(a)==1,(file,a,s.count(a))
  s=s.replace(a,b)
 p.write_text(s)
edit('field-g02-preview.ts',[
 ('project:Project,lookup:PreviewLookup,add:(face:PixelFace)=>void):boolean{','project:Project,lookup:PreviewLookup,add:(face:PixelFace)=>void,syncOccupied=0):boolean{'),
 ('  if(this.pipe){\n   const requestKey=', '  if(this.pipe&&syncOccupied!==1){\n   const requestKey='),
])
edit('field-terrain-compositor.ts',[
 ('draw:(target:CanvasRenderingContext2D)=>number):number {','draw:(target:CanvasRenderingContext2D)=>number,occupiedRevision=\'\'):number {'),
 ('view.centerChunkX,view.centerChunkY,view.panX,view.panZ]);','view.centerChunkX,view.centerChunkY,view.panX,view.panZ,occupiedRevision]);'),
 ('lookup:FieldTerrainLookup,project:GroundProject,elev:GroundElevation,\n  ):boolean {','lookup:FieldTerrainLookup,project:GroundProject,elev:GroundElevation,syncOccupied=0,\n  ):boolean {'),
 ('      }))return true;\n      this.paintMesh','      },syncOccupied))return true;\n      this.paintMesh'),
])
edit('field-observer-renderer.ts',[
 ('  const drawGround=(ctx:CanvasRenderingContext2D)=>{',"""  // Test-only: keep the authentic adaptive surface beneath a small visible
  // set of walking residents. Worker queue remains enabled for other tiles.
  const occupied=new Set<string>();
  const pinMode=Number(new URLSearchParams(location.search).get('qaPinWalkGround'))||0;
  (globalThis as any).__qaPinWarpUses??=0;
  if(pinMode===1||pinMode===2||pinMode===3||pinMode===4||pinMode===5||pinMode===6){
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
  if(occupied.size)(globalThis as any).__qaPinnedTotal=((globalThis as any).__qaPinnedTotal??0)+1;
  const drawGround=(ctx:CanvasRenderingContext2D)=>{"""),
 ('        terrainLookup,screen,coreSample)===true;','        terrainLookup,screen,coreSample,occupied.has(chunk.x+\':\'+chunk.y)?pinMode:0)===true;'),
 ('terrainPainter.paintProjectedLayer(ctx,view,terrain,drawGround):drawGround(ctx);','terrainPainter.paintProjectedLayer(ctx,view,terrain,drawGround,[...occupied].sort().join(\'|\')):drawGround(ctx);'),
])

edit('field-g02-preview.ts',[
 ('    this.forget(id);\n    while(this.bytes+nBytes>this.byteLimit){const stale=this.cached.keys().next().value;if(!stale)break;this.forget(stale);}', ''),
 ('  if(this.pipe&&syncOccupied!==1){', '  if(this.pipe&&syncOccupied!==1){'),
 ('     return false;\n   }\n   let scratch:HTMLCanvasElement|ImageBitmap;',"""     if(syncOccupied===2||syncOccupied===3||syncOccupied===4||syncOccupied===5){
      const protectedSite=this.eligibles.get(chunk)?.mask!==0;
      const metrics=((globalThis as any).__qaPinWarpReasons??={noSource:0,scale:0,bounds:0,hit:0,exactWorker:0,exactCache:0,protectedEdge:0});
      if(protectedSite)metrics.protectedEdge=(metrics.protectedEdge??0)+1;
      else if(cached?.image!==image||cached?.mesh!==mesh.list)metrics.noSource++;
      else{
      const s=axes[0]/cached.axes[0];
      const fits=s>=.95&&s<=1.05&&axes.every((v,i)=>Math.abs(v-cached.axes[i]*s)<1e-6);
      const tx=pixel.x+(cached.x-cached.pixel.x)*s,ty=pixel.y+(cached.y-cached.pixel.y)*s;
      if(fits&&tx<=x0+2&&ty<=y0+2&&tx+cached.canvas.width*s>=x1-2&&ty+cached.canvas.height*s>=y1-2){
       ctx.drawImage(cached.canvas,tx,ty,cached.canvas.width*s,cached.canvas.height*s);
       (globalThis as any).__qaPinWarpUses=((globalThis as any).__qaPinWarpUses??0)+1;
       metrics.hit++;
       this.stats.calls++;this.stats.triangles+=projected.length;present();return true;
      }else metrics.bounds++;
      }
     }
     if(!syncOccupied)return false;
   }else{
   let scratch:HTMLCanvasElement|ImageBitmap;"""),
 ('   present();return true;\n  }\n  const scratch=prepareFull?', '   present();return true;\n   }\n  }\n  const scratch=prepareFull?'),
 ('  if(prepareFull){\n   this.cached.set(id,{canvas:scratch,x:x0,y:y0,pixel,axes,image,mesh:mesh.list});', '  if(prepareFull){\n   this.forget(id);\n   while(this.bytes+w*h*4>this.byteLimit){const stale=this.cached.keys().next().value;if(!stale)break;this.forget(stale);}\n   this.cached.set(id,{canvas:scratch,x:x0,y:y0,pixel,axes,image,mesh:mesh.list});'),
])

edit('field-g02-preview.ts',[
 ('  const margin=96;', '  const visibleL=x0,visibleT=y0,visibleR=x1,visibleB=y1;\n  const margin=syncOccupied===3&&this.eligibles.get(chunk)?.mask!==0?32:96;'),
 ('tx<=x0+2&&ty<=y0+2&&tx+cached.canvas.width*s>=x1-2&&ty+cached.canvas.height*s>=y1-2',
  'tx<=visibleL+.5&&ty<=visibleT+.5&&tx+cached.canvas.width*s>=visibleR-.5&&ty+cached.canvas.height*s>=visibleB-.5'),
])

edit('field-g02-preview.ts',[
 ('  const scratch=prepareFull?document.createElement(\'canvas\'):',"""  if(syncOccupied){
   const counters=((globalThis as any).__qaProtectedPrepared??={pixels:0,draws:0});
   counters.pixels+=w*h;counters.draws++;
  }
  const scratch=prepareFull?document.createElement('canvas'):"""),
])

edit('field-g02-preview.ts',[
 (' private scratch?:HTMLCanvasElement;', ''' private scratch?:HTMLCanvasElement;
 private exactScratch?:ImageData;'''),
 ('  const scratch=prepareFull?document.createElement(\'canvas\'):(this.scratch??=document.createElement(\'canvas\'));',"""  const scratch=prepareFull?document.createElement('canvas'):(this.scratch??=document.createElement('canvas'));"""),
 ('  const out=layer.createImageData(w,h),pixels=out.data,src=texture.data,n=texture.width,k=texture.height;',"""  const testCPU=syncOccupied===4||syncOccupied===6||(syncOccupied===5&&this.eligibles.get(chunk)?.mask!==0);
  const keep=testCPU&&w*h<=2*1024*1024;
  const old=keep&&this.exactScratch?.width===w&&this.exactScratch.height===h?this.exactScratch:undefined;
  const out=old??layer.createImageData(w,h);
  if(old)old.data.fill(0);
  if(keep)this.exactScratch=out;
  const pixels=out.data,src=texture.data,n=texture.width,k=texture.height;"""),
 ('     for(let c=0;c<3;c++)pixels[d+c]=lerp(lerp(src[s+c],src[s+c+4],fx),lerp(src[s+c+n*4],src[s+c+n*4+4],fx),fy);',"""     if(testCPU){
      // Same interpolation and round-to-even Uint8ClampedArray store. Only
      // hoist common indices and unroll the three color channels.
      const r=s+n*4,z=r+4,b=s+4;
      pixels[d]=lerp(lerp(src[s],src[b],fx),lerp(src[r],src[z],fx),fy);
      pixels[d+1]=lerp(lerp(src[s+1],src[b+1],fx),lerp(src[r+1],src[z+1],fx),fy);
      pixels[d+2]=lerp(lerp(src[s+2],src[b+2],fx),lerp(src[r+2],src[z+2],fx),fy);
     }else for(let c=0;c<3;c++)pixels[d+c]=lerp(lerp(src[s+c],src[s+c+4],fx),lerp(src[s+c+n*4],src[s+c+n*4+4],fx),fy);"""),
 (' dispose(){this.pipe?.dispose();this.clearChunkCache();', ' dispose(){this.pipe?.dispose();this.clearChunkCache();this.exactScratch=undefined;'),
])
