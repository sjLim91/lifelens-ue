from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
k='/** One illumination function on both sides of a shared chunk edge. */'
assert s.count(k)==1
s=s.replace(k,"""/** A soft shadow can only come from a higher, actually observed surface in the light direction. */
function observedHorizonOcclusion(chunk:TerrainChunk,lookup:FieldTerrainLookup,elev:GroundElevation){
  if(chunk.waterKind!=='None'||Number(chunk.waterFootprintRadiusCells)>0||chunk.elevationSamples?.length!==289)return null;
  const n=13,occ=new Float32Array(n*n);
  const span=WORLD_GRID_CONTRACT.gridCellsPerChunk;
  const capsules:Array<readonly [number,number,number,number,number]>=[];
  const wet:Array<readonly [number,number]>=[];
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
    const c=lookup(chunk.x+i,chunk.y+j);
    if(!c||c.elevationSamples?.length!==289)return null;
    const r=Number(c.waterFootprintRadiusCells);
    if(c.waterKind!=='None')wet.push([i,j]);
    if(Number.isFinite(r)&&r>0){
      const dx=Number(c.downstreamChunkX)-c.x,dy=Number(c.downstreamChunkY)-c.y;
      if(c.waterFootprintLinear&&c.hasDownstream&&(!Number.isFinite(dx+dy)||Math.max(Math.abs(dx),Math.abs(dy))!==1))return null;
      const linear=Boolean(c.waterFootprintLinear&&c.hasDownstream);
      capsules.push([i*span,j*span,linear?dx*span:0,linear?dy*span:0,r]);
    }
  }
  const read=(u:number,v:number)=>{
    const gx=chunk.x+u-.5,gy=chunk.y+v-.5,cx=Math.floor(gx+.5),cy=Math.floor(gy+.5);
    return elev(cx,cy,gx-cx+.5,gy-cy+.5);
  };
  const rays=[.14,.23,.34,.46,.58,.71];
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const u=i/(n-1),v=j/(n-1),st=u*span-span/2,tt=v*span-span/2;
    let guard=1;
    for(const [x,y] of wet){
      const dx=x<0?u:x>0?1-u:0,dy=y<0?v:y>0?1-v:0;
      guard=Math.min(guard,smooth((Math.hypot(dx,dy)-.12)/.21));
    }
    for(const [a,b,dx,dy,r] of capsules){
      const x=st-a,y=tt-b,d=dx*dx+dy*dy;
      const slope=d?limit((x*dx+y*dy)/d):0;
      guard=Math.min(guard,smooth((Math.hypot(x-slope*dx,y-slope*dy)-r-5.35)/2.0));
    }
    if(guard<=0)continue;
    const here=read(u,v);
    if(!Number.isFinite(here))continue;
    let occlusion=0;
    for(const angular of [-.12,0,.12]){
      let block=0;
      for(const range of rays){
        const there=read(u-range*(.80+angular*.54),v-range*(.60-angular*.72));
        if(Number.isFinite(there))block=Math.max(block,there-here-range*.18);
      }
      occlusion+=smooth((block-.005)/.044);
    }
    occ[j*n+i]=guard*occlusion/3;
  }
  return (u:number,v:number)=>{
    const x=u*(n-1),y=v*(n-1),a=Math.floor(x),b=Math.floor(y),f=x-a,g=y-b,k=b*n+a;
    return (occ[k]*(1-f)+occ[k+1]*f)*(1-g)+(occ[k+n]*(1-f)+occ[k+n+1]*f)*g;
  };
}

"""+k)
k='    const revised=this.useV4Terrain&&!water;'
assert s.count(k)==1
s=s.replace(k,k+"\n    const occlusion=revised&&new URLSearchParams(globalThis.location?.search??'').get('g02horizon')==='1'\n      ?observedHorizonOcclusion(chunk,lookup,elev):null;")
k='      const light=(relief[n]*(1-fx)+relief[n+1]*fx)*(1-fy)'
assert s.count(k)==1
s=s.replace(k,'      const ambientOcclusion=occlusion?.(u,v)??0;\n'+k)
s=s.replace('d[k]=(r+light+pigment)*waterWeight+bankR*silt;', 'd[k]=(r+light+pigment-27*ambientOcclusion)*waterWeight+bankR*silt;')
s=s.replace('d[k+1]=(g+light+pigment*.87)*waterWeight+bankG*silt;', 'd[k+1]=(g+light+pigment*.87-23*ambientOcclusion)*waterWeight+bankG*silt;')
s=s.replace('d[k+2]=(b+light*.8+pigment*.65)*waterWeight+bankB*silt;', 'd[k+2]=(b+light*.8+pigment*.65-18*ambientOcclusion)*waterWeight+bankB*silt;')
p.write_text(s)
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
k='      mappedGround:()=>'
assert s.count(k)==1
code=Path('g02-bank-proof-instrument.py').read_text().split('s=s.replace(key,"""',1)[1].split('"""+key)',1)[0]
p.write_text(s.replace(k,code+k))
