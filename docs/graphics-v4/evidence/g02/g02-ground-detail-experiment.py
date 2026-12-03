from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
key="/** One illumination function on both sides of a shared chunk edge. */"
assert s.count(key)==1
s=s.replace(key,"""const dryFieldChunk=(c:TerrainChunk|undefined):c is TerrainChunk=>Boolean(c&&c.waterKind==='None'
  && !(Number(c.waterFootprintRadiusCells)>0) && !c.waterFootprintLinear);

type GroundCover=readonly [grass:number,forest:number,rock:number,moisture:number];
function fieldDrySubstrate(chunk:TerrainChunk,lookup:FieldTerrainLookup){
  if(!dryFieldChunk(chunk))return null;
  const ring=Array.from({length:9},(_,i)=>lookup(chunk.x+i%3-1,chunk.y+Math.floor(i/3)-1));
  const grass=(c:TerrainChunk)=>limit(c.grassCoverage01??0);
  const asCover=(c:TerrainChunk):GroundCover=>[grass(c),limit(c.forestCoverage01??0),limit(c.rockCoverage01??0),limit(c.moisture01??0)];
  const coverage=ring.map(c=>dryFieldChunk(c)?asCover(c):asCover(chunk));
  const uncertain=ring.flatMap((c,i)=>dryFieldChunk(c)?[]:[i]);
  return (u:number,v:number,gx:number,gy:number,salt:number,shade:number):readonly [number,number,number]=>{
    let guard=1;
    for(const i of uncertain){
      const a=i%3-1,b=Math.floor(i/3)-1;
      const dx=a<0?u:a>0?1-u:0,dy=b<0?v:b>0?1-v:0;
      guard=Math.min(guard,smooth((Math.hypot(dx,dy)-.07)/.34));
    }
    if(guard===0)return [0,0,0];
    const x=u+.5,y=v+.5,a=Math.floor(x),b=Math.floor(y),fx=smooth(x-a),fy=smooth(y-b);
    const idx=b*3+a;
    const c0=coverage[idx],c1=coverage[idx+1],c2=coverage[idx+3],c3=coverage[idx+4];
    const cover=(i:number)=>(c0[i]*(1-fx)+c1[i]*fx)*(1-fy)+(c2[i]*(1-fx)+c3[i]*fx)*fy;
    const g=cover(0),f=cover(1),r=cover(2),m=cover(3);
    const islands=terrainPigment(gx*7.2+gy*1.7,gy*9.4-gx*1.1,salt^78643);
    const grit=terrainPigment(gx*33+gy*4.9,gy*27-gx*9.7,salt^113754);
    const shortFiber=terrainPigment(gx*44+gy*5.6,gy*19-gx*12,salt^9362);
    const litter=smooth((islands+.12+f*.22+r*.16-g*.10)*2.6);
    const warm=litter*(.31+f*.34+r*.30)*(1-m*.38);
    const woven=grit*(6+8*r+4*f)+shortFiber*(8+12*g);
    const realShape=.52*shade;
    return [guard*(realShape+23*warm+woven),guard*(realShape-7*warm+woven*.92),
      guard*(realShape*.86-21*warm+woven*.68)];
  };
}

"""+key)
key="    const revised=this.useV4Terrain&&!water;"
assert s.count(key)==1
s=s.replace(key,key+"""
    const drySubstrate=revised&&new URLSearchParams(globalThis.location?.search??'').get('g02substrate')==='1'
      ?fieldDrySubstrate(chunk,lookup):null;""")
key="      d[k]=(r+light+pigment)*waterWeight+bankR*silt;"
assert s.count(key)==1
s=s.replace(key,"""      const detail=drySubstrate?.(u,v,gx,gy,salt,light);
      d[k]=(r+light+pigment+(detail?.[0]??0))*waterWeight+bankR*silt;""")
s=s.replace("(g+light+pigment*.87)*waterWeight","(g+light+pigment*.87+(detail?.[1]??0))*waterWeight")
s=s.replace("(b+light*.8+pigment*.65)*waterWeight","(b+light*.8+pigment*.65+(detail?.[2]??0))*waterWeight")
p.write_text(s)
