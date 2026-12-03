from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts');s=p.read_text()
k=' private readonly rendered=new Set<string>();'
assert s.count(k)==1
s=s.replace(k,k+"""
 private readonly pixelBudget=new URLSearchParams(globalThis.location?.search??'').get('g02lod')==='3'?3:0;
 private readonly coarseError=new WeakMap<number[],number>();
 private maximumCoarseError(raw:number[]){
  const cached=this.coarseError.get(raw);
  if(cached!==undefined)return cached;
  let max=0;
  const at=(x:number,y:number)=>raw[y*17+x];
  for(let j=0;j<=16;j++)for(let i=0;i<=16;i++){
   const x=Math.min(12,Math.floor(i/4)*4),y=Math.min(12,Math.floor(j/4)*4);
   const u=(i-x)/4,v=(j-y)/4,a=at(x,y),b=at(x+4,y),c=at(x+4,y+4),d=at(x,y+4);
   const plane=u>=v?a*(1-u)+b*(u-v)+c*v:a*(1-v)+d*(v-u)+c*u;
   max=Math.max(max,Math.abs(at(i,j)-plane));
  }
  this.coarseError.set(raw,max);
  return max;
 }
""")
k='  const mesh=this.meshFor(chunk,lookup);'
assert s.count(k)==1
s=s.replace(k,"""  const raw=chunk.elevationSamples;
  if(this.pixelBudget&&raw?.length===289){
    const y0=project(chunk.x,chunk.y,0).y,y1=project(chunk.x,chunk.y,1).y;
    const screenError=this.maximumCoarseError(raw)*Math.abs(y1-y0);
    // Below this screen-space bound, keep the same coarse mesh, pixels and
    // anchors. No worker job or scratch raster is necessary for this tile.
    if(Number.isFinite(screenError)&&screenError<=this.pixelBudget){
      this.stats.lodSkipped++;
      this.stats.maxSkippedPx=Math.max(this.stats.maxSkippedPx,screenError);
      return false;
    }
  }
"""+k)
k='tableMs:0,meshMs:0,textureMs:0,projectMs:0,rasterMs:0,commitMs:0'
assert s.count(k)==2
s=s.replace(k,k+',lodSkipped:0,maxSkippedPx:0')
p.write_text(s)
p=Path('repo/web/src/observer-engine.ts');s=p.read_text()
k='      workerStats:()=>'
assert s.count(k)==1
s=s.replace(k,"      ridgeLodStats:()=> (fieldRenderer as any)?.terrainPainter.previewStats(),\n"+k)
p.write_text(s)
