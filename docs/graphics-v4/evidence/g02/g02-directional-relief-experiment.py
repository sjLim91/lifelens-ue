from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
k='/** One illumination function on both sides of a shared chunk edge. */'
assert s.count(k)==1
s=s.replace(k,"""/** Optional baked shading from observed terrain only; no new elevation or water. */
function directionalReliefMap(chunk:TerrainChunk,lookup:FieldTerrainLookup,elev:GroundElevation){
  if(!dryFieldChunk(chunk)||chunk.elevationSamples?.length!==289)return null;
  const samples=17,pixels=new Float32Array(samples*samples),mixes=new Float32Array(samples*samples);
  const wet:Array<readonly [number,number]>=[];
  const shapes:Array<readonly [number,number,number,number,number]>=[];
  const span=WORLD_GRID_CONTRACT.gridCellsPerChunk;
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
    const c=lookup(chunk.x+i,chunk.y+j);
    if(!c)return null;
    if(!dryFieldChunk(c))wet.push([i,j]);
    const r=Number(c.waterFootprintRadiusCells);
    if(Number.isFinite(r)&&r>0){
      const dx=Number(c.downstreamChunkX)-c.x,dy=Number(c.downstreamChunkY)-c.y;
      if(c.waterFootprintLinear&&c.hasDownstream&&(!Number.isFinite(dx+dy)||Math.max(Math.abs(dx),Math.abs(dy))!==1))return null;
      const line=Boolean(c.waterFootprintLinear&&c.hasDownstream);
      shapes.push([i*span,j*span,line?dx*span:0,line?dy*span:0,r]);
    }
  }
  const height=(x:number,y:number)=>{
    const gx=chunk.x+x-.5,gy=chunk.y+y-.5,cx=Math.floor(gx+.5),cy=Math.floor(gy+.5);
    return elev(cx,cy,gx-cx+.5,gy-cy+.5);
  };
  for(let j=0;j<samples;j++)for(let i=0;i<samples;i++){
    const u=i/16,v=j/16,k=j*samples+i;
    let guard=1;
    for(const [x,y] of wet){
      const dx=x<0?u:x>0?1-u:0,dy=y<0?v:y>0?1-v:0;
      guard=Math.min(guard,smooth((Math.hypot(dx,dy)-.10)/.23));
    }
    for(const [a,b,dx,dy,r] of shapes){
      const x=(u-.5)*span-a,y=(v-.5)*span-b,d=dx*dx+dy*dy;
      const t=d?limit((x*dx+y*dy)/d):0;
      guard=Math.min(guard,smooth((Math.hypot(x-t*dx,y-t*dy)-r-4.5)/2.2));
    }
    mixes[k]=guard;
    if(guard===0)continue;
    const near=1/16,far=3/16;
    const middle=height(u,v);
    const wx=height(u-far,v),ex=height(u+far,v),ny=height(u,v-far),sy=height(u,v+far);
    const nx=height(u-near,v),px=height(u+near,v),nz=height(u,v-near),pz=height(u,v+near);
    if(![middle,wx,ex,ny,sy,nx,px,nz,pz].every(Number.isFinite)){mixes[k]=0;continue;}
    const dx=2.5*((ex-wx)/(2*far)*.70+(px-nx)/(2*near)*.30);
    const dy=2.5*((sy-ny)/(2*far)*.70+(pz-nz)/(2*near)*.30);
    const diffuse=(.60-.66*dx-.44*dy)/Math.hypot(1,dx,dy);
    const curvature=middle-(wx+ex+ny+sy)*.25;
    pixels[k]=limit((diffuse-.60)*83+limit(curvature*205,-13,13),-37,29);
  }
  const interpolate=(table:Float32Array,x:number,y:number)=>{
    const ax=Math.min(15,Math.floor(x)),ay=Math.min(15,Math.floor(y));
    const fx=x-ax,fy=y-ay,k=ay*samples+ax;
    return (table[k]*(1-fx)+table[k+1]*fx)*(1-fy)
      +(table[k+samples]*(1-fx)+table[k+samples+1]*fx)*fy;
  };
  return (u:number,v:number,old:number)=>{
    const guard=interpolate(mixes,u*16,v*16);
    return old+(interpolate(pixels,u*16,v*16)-old)*guard;
  };
}

"""+k)
k="    const revised=this.useV4Terrain&&!water;"
assert s.count(k)==1
s=s.replace(k,k+"""
    const directionalLight=revised&&new URLSearchParams(globalThis.location?.search??'').get('g02landshade')==='1'
      ?directionalReliefMap(chunk,lookup,elev):null;""")
k="      const light=(relief[n]*(1-fx)+relief[n+1]*fx)*(1-fy)\n        +(relief[n+9]*(1-fx)+relief[n+10]*fx)*fy;"
assert s.count(k)==1
s=s.replace(k,k.replace('const light','const oldLight')+"\n      const light=directionalLight?.(u,v,oldLight)??oldLight;")
p.write_text(s)
