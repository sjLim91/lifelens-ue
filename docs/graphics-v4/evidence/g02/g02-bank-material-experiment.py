from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
k='/** One illumination function on both sides of a shared chunk edge. */'
assert s.count(k)==1
s=s.replace(k,"""const flowBankKind=(c:TerrainChunk)=>c.waterKind==='Spring'||c.waterKind==='Stream'||c.waterKind==='River';
type FootprintShape=readonly [x:number,y:number,dx:number,dy:number,size:number,r:number];
function fieldMixedBankPigment(chunk:TerrainChunk,lookup:FieldTerrainLookup){
  if(chunk.waterKind!=='None'&&!(flowBankKind(chunk)&&Number(chunk.waterFootprintRadiusCells)>0))return null;
  const margin=1.75; // Core grid cells, including original texture filtering allowance.
  const span=WORLD_GRID_CONTRACT.gridCellsPerChunk;
  const shapes:FootprintShape[]=[],blockers:Array<readonly [number,number]>=[];
  for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
    const c=lookup(chunk.x+x,chunk.y+y);
    if(!c)return null;
    const r=Number(c.waterFootprintRadiusCells);
    if(c.waterKind==='None'&&!(r>0))continue;
    if(!flowBankKind(c)){
      blockers.push([x,y]);continue;
    }
    if(!(Number.isFinite(r)&&r>0))return null;
    const dx=Number(c.downstreamChunkX)-c.x,dy=Number(c.downstreamChunkY)-c.y;
    if(c.waterFootprintLinear&&c.hasDownstream&&(!Number.isFinite(dx+dy)||Math.max(Math.abs(dx),Math.abs(dy))!==1))return null;
    const line=Boolean(c.waterFootprintLinear&&c.hasDownstream);
    shapes.push([x*span,y*span,line?dx*span:0,line?dy*span:0,line?(dx*dx+dy*dy)*span*span:0,r]);
  }
  if(shapes.length===0)return null;
  return (u:number,v:number,gx:number,gy:number,salt:number):readonly [number,number,number]=>{
    const px=(u-.5)*span,py=(v-.5)*span;
    let fromWater=Infinity;
    for(const [x,y,dx,dy,size,r] of shapes){
      const a=px-x,b=py-y,t=size?limit((a*dx+b*dy)/size):0;
      fromWater=Math.min(fromWater,Math.hypot(a-t*dx,b-t*dy)-r);
    }
    const band=1-smooth((fromWater-5.5)/4.5);
    if(band===0)return [0,0,0];
    for(const [x,y] of blockers){
      const a=Math.max(0,Math.abs(px-x*span)-span/2),b=Math.max(0,Math.abs(py-y*span)-span/2);
      fromWater=Math.min(fromWater,Math.hypot(a,b));
    }
    if(fromWater<margin)return [0,0,0];
    const guard=band*smooth((fromWater-margin)/1.85);
    const mixSediment=.16+.84*smooth((terrainPigment(gx*9+gy*2,gy*11-gx*3,salt^8992)+.27)*1.50);
    const thin=terrainPigment(gx*21+gy*4,gy*30-gx*3,salt^1638);
    const value=(13*mixSediment+thin*6)*guard;
    return [value,value*.23,-value*.41];
  };
}
"""+k)
k="    const detailMode=new URLSearchParams(globalThis.location?.search??'').get('g02substrate');"
assert s.count(k)==1
s=s.replace(k,k+"""
    const bankPigment=this.useV4Terrain&&detailMode==='4'?fieldMixedBankPigment(chunk,lookup):null;""")
k="      const detail=drySubstrate?.(u,v,gx,gy,salt,light);"
assert s.count(k)==1
s=s.replace(k,"      const detail=bankPigment?.(u,v,gx,gy,salt)??drySubstrate?.(u,v,gx,gy,salt,light);")
p.write_text(s)
