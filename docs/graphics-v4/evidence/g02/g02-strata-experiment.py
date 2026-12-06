from pathlib import Path
p=Path('web/src/render/field-terrain-compositor.ts')
s=p.read_text()
k="  private readonly limit=112;"
assert s.count(k)==1
s=s.replace(k,"""  private readonly rockGrain=new URLSearchParams(globalThis.location?.search??'').get('g02stone')==='grain';
"""+k)
k="    const relief=new Float32Array(81);"
assert s.count(k)==1
s=s.replace(k,"""    const rockCoverage=limit(chunk.rockCoverage01??0);
    const exposed=this.rockGrain&&this.hasG02Preview&&chunk.waterKind==='None'&&rockCoverage>.38
      ? dryRockClearance(chunk,lookup):null;
    const gxSlope=exposed?new Float32Array(81):null,gySlope=exposed?new Float32Array(81):null;
    if(gxSlope&&gySlope)for(let y=0;y<=8;y++)for(let x=0;x<=8;x++){
      const u=x/8,v=y/8,r=.0625;
      gxSlope[y*9+x]=(elev(chunk.x,chunk.y,u+r,v)-elev(chunk.x,chunk.y,u-r,v))/(2*r);
      gySlope[y*9+x]=(elev(chunk.x,chunk.y,u,v+r)-elev(chunk.x,chunk.y,u,v-r))/(2*r);
    }
"""+k)
k="      d[k+3]=255;"
assert s.count(k)==1
s=s.replace(k,"""      if(exposed&&gxSlope&&gySlope){
        const dist=exposed(u,v);
        const edge=smooth(Math.min(u,v,1-u,1-v)/.10);
        if(dist>2.75&&edge>0){
          const sx=mixField9(gxSlope,n,fx,fy),sy=mixField9(gySlope,n,fx,fy);
          const slope=Math.hypot(sx,sy);
          const strength=smooth((slope-.052)/.12)*smooth((rockCoverage-.38)/.26)
            *edge*smooth((dist-2.75)/3.25);
          if(strength>0){
            // World-space noise warps the direction locally. All features are
            // fine surface pigment, never extra ridges, rocks or height.
            const tx=-sy/slope,ty=sx/slope;
            const along=gx*tx+gy*ty,across=gx*sx/slope+gy*sy/slope;
            const wobble=terrainPigment(gx*3.7,gy*3.7,salt^1387);
            const long=terrainPigment(along*8.4+wobble*1.4,across*36.0+wobble*2.7,salt^5587);
            const broken=terrainPigment(gx*19.0+wobble,gy*16.0-wobble,salt^992);
            const pores=terrainPigment(gx*53.0,gy*51.0,salt^9829);
            const fracture=smooth((-long-.04)*2.8)*smooth((broken+.30)*2.1);
            const mineral=light*.85+broken*18+long*20+pores*8-fracture*26;
            const bed=[132+mineral,127+mineral*.96,115+mineral*.92];
            for(let c=0;c<3;c++)d[k+c]+=(bed[c]-d[k+c])*strength*.88;
          }
        }
      }
"""+k)
anchor='/** One illumination function on both sides of a shared chunk edge. */'
assert s.count(anchor)==1
s=s.replace(anchor,"""function mixField9(values:Float32Array,n:number,fx:number,fy:number):number {
  return (values[n]*(1-fx)+values[n+1]*fx)*(1-fy)+(values[n+9]*(1-fx)+values[n+10]*fx)*fy;
}
function dryRockClearance(chunk:TerrainChunk,lookup:FieldTerrainLookup){
  const span=WORLD_GRID_CONTRACT.gridCellsPerChunk;
  const shapes:Array<[number,number,number,number,number,number]>=[];
  const blockers:Array<[number,number]>=[];
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    const q=lookup(chunk.x+dx,chunk.y+dy);
    if(!q)return null;
    const r=Number(q.waterFootprintRadiusCells??0);
    if(!Number.isFinite(r)||r>span*.5)return null;
    if(q.waterKind==='None'&&!r&&!q.waterFootprintLinear)continue;
    const flow=q.waterKind==='Stream'||q.waterKind==='Spring'||q.waterKind==='River';
    if(!flow){blockers.push([dx*span,dy*span]);continue;}
    if(!(r>0))return null;
    const line=Boolean(q.waterFootprintLinear&&q.hasDownstream);
    const x=line?Number(q.downstreamChunkX)-q.x:0,y=line?Number(q.downstreamChunkY)-q.y:0;
    if(line&&(!Number.isFinite(x+y)||Math.max(Math.abs(x),Math.abs(y))!==1))return null;
    shapes.push([dx*span,dy*span,x*span,y*span,(x*x+y*y)*span*span,r]);
  }
  return (u:number,v:number)=>{
    const x=(u-.5)*span,y=(v-.5)*span;
    let dist=Infinity;
    for(const [ax,ay,dx,dy,ss,r] of shapes){
      const a=x-ax,b=y-ay,t=ss?limit((a*dx+b*dy)/ss):0;
      dist=Math.min(dist,Math.hypot(a-dx*t,b-dy*t)-r);
    }
    for(const [bx,by] of blockers)
      dist=Math.min(dist,Math.hypot(Math.max(0,Math.abs(x-bx)-span*.5),Math.max(0,Math.abs(y-by)-span*.5)));
    return dist;
  };
}
"""+anchor)
p.write_text(s)
