from pathlib import Path
p=Path('web/src/render/field-g02-preview.ts')
s=p.read_text()
a=s.index(' canPredictBaseAt(')
b=s.index(' workerStats()',a)
s=s[:a]+''' canPredictWorkerZoom():boolean {
  // A changed pose discards worker replies. The synchronous mode is excluded.
  return !!this.pipe && this.quietMs>0;
 }
 potentialCachedZoomPick(chunk:TerrainChunk,project:Project,x:number,y:number):Point|null|undefined {
  // Undefined means the retained raster cannot be selected for this pose.
  // A mesh/texture mismatch would also force the base surface, but deliberately
  // leave that check to paint(): here we overestimate the alternate surface.
  const entry=this.cached.get(chunk.x+':'+chunk.y);
  if(!entry)return undefined;
  const p=project(chunk.x-.5,chunk.y-.5,.5);
  const px=project(chunk.x+.5,chunk.y-.5,.5);
  const py=project(chunk.x-.5,chunk.y+.5,.5);
  const axes=[px.x-p.x,px.y-p.y,py.x-p.x,py.y-p.y];
  const dx=p.x-entry.pixel.x,dy=p.y-entry.pixel.y;
  if(!axes.every((n,i)=>Math.abs(n-entry.axes[i])<1e-7)
    ||Math.abs(dx-Math.round(dx))>=1e-7||Math.abs(dy-Math.round(dy))>=1e-7)return undefined;
  for(let i=entry.mesh.length-1;i>=0;i--){
   const [A,B,C]=entry.mesh[i];
   const a=project(chunk.x+A.u-.5,chunk.y+A.v-.5,A.h);
   const b=project(chunk.x+B.u-.5,chunk.y+B.v-.5,B.h);
   const c=project(chunk.x+C.u-.5,chunk.y+C.v-.5,C.h);
   const ax=x-a.x,ay=y-a.y,bx=b.x-a.x,by=b.y-a.y,cx=c.x-a.x,cy=c.y-a.y;
   const area=bx*cy-by*cx;
   if(!Number.isFinite(area)||Math.abs(area)<1e-5)continue;
   const wb=(ax*cy-ay*cx)/area,wc=(bx*ay-by*ax)/area,wa=1-wb-wc;
   if(Math.min(wa,wb,wc)<-1e-8)continue;
   return {x:chunk.x-.5+wa*A.u+wb*B.u+wc*C.u,y:chunk.y-.5+wa*A.v+wb*B.v+wc*C.v};
  }
  return null;
 }
'''+s[b:]
p.write_text(s)
p=Path('web/src/render/field-terrain-compositor.ts')
s=p.read_text().replace('!this.adaptive?.canPredictBaseAt(projection.tile)','!this.adaptive?.canPredictWorkerZoom()')
old='      if(pick)return pick;'
assert s.count(old)==1
s=s.replace(old,'''      const alternate=this.adaptive.potentialCachedZoomPick(chunk,project,x,y);
      if(alternate!==undefined&&(
        Boolean(alternate)!==Boolean(pick)||
        (alternate&&pick&&(alternate.x!==pick.x||alternate.y!==pick.y))
      ))return null;
      if(pick)return pick;''')
p.write_text(s)
