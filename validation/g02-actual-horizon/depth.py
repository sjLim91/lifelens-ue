from pathlib import Path
import os
variant=os.environ['QA_STRIPE']
assert variant in ('stock','broad')
if variant=='stock':
    raise SystemExit(0)
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
mark='// Quarter-chunk cells sample actual Core lattice vertices.'
assert s.count(mark)==1
impl='''/** QA only: broad normal estimates on the unchanged elevations. */
function fieldTerrainBroadSlope(x:number,y:number,lookup:FieldTerrainLookup,elev:GroundElevation):number|null{
  let safe=1;
  const ix=Math.floor(x+.5),iy=Math.floor(y+.5);
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    const c=lookup(ix+dx,iy+dy);
    if(c&&c.waterKind==='None'&&!c.waterFootprintLinear&&!(Number(c.waterFootprintRadiusCells)>0))continue;
    const X=ix+dx,Y=iy+dy;
    const d=Math.hypot(x-limit(x,X-.5,X+.5),y-limit(y,Y-.5,Y+.5));
    safe=Math.min(safe,smooth((d-.43)/.38));
  }
  if(safe<=0)return null;
  const H=(a:number,b:number)=>{
    const cx=Math.floor(a+.5),cy=Math.floor(b+.5);
    return elev(cx,cy,a-cx+.5,b-cy+.5);
  };
  let nx=0,ny=0;
  for(const [r,w] of [[.125,.24],[.25,.46],[.375,.30]]){
    const dx=(H(x+r,y)-H(x-r,y))/(2*r),dy=(H(x,y+r)-H(x,y-r))/(2*r);
    if(!Number.isFinite(dx+dy))return null;
    nx+=dx*w;ny+=dy*w;
  }
  const sx=nx*2.25,sy=ny*2.25,length=Math.hypot(1,sx,sy);
  // Exposure response uses only a broad normal. No concentrated curvature line.
  const base=(1-.54*sx-.67*sy)/length,line=limit((base-1)*52,-43,29);
  const old=fieldTerrainRelief(x,y,lookup,elev);
  // Directional light only reaches the sample if the real uphill terrain
  // is below the incoming ray. No new topography, material or palette.
  let cast=0;
  if((globalThis as any).__qaActualHorizon===true){
    const ground=H(x,y);
    if(!Number.isFinite(ground))return null;
    let obstruction=-Infinity;
    for(const r of [.125,.25,.42,.61,.85,1.12,1.44]){
      const X=x-r*.55,Y=y-r*.835,c=lookup(Math.floor(X+.5),Math.floor(Y+.5));
      if(!c||c.waterKind!=='None'||c.waterFootprintLinear||Number(c.waterFootprintRadiusCells)>0)continue;
      const z=H(X,Y);
      if(Number.isFinite(z))obstruction=Math.max(obstruction,(z-ground)/r);
    }
    // A broad, continuous penumbra avoids an invented contour.
    cast=smooth((obstruction-.036)/.072);
    let coast=1;
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
      const X=ix+dx,Y=iy+dy,c=lookup(X,Y);
      if(c&&c.waterKind==='None'&&!c.waterFootprintLinear&&!(Number(c.waterFootprintRadiusCells)>0))continue;
      const d=Math.hypot(x-limit(x,X-.5,X+.5),y-limit(y,Y-.5,Y+.5));
      coast=Math.min(coast,smooth((d-.70)/.36));
    }
    cast*=coast;
  }
  return old+(line-old)*safe-cast*24;
}

'''
s=s.replace(mark,impl+mark)
needle='        relief[y*9+x]=fieldTerrainRelief(chunk.x+u-.5,chunk.y+v-.5,lookup,elev);'
assert s.count(needle)==1
s=s.replace(needle,'''        const gx=chunk.x+u-.5,gy=chunk.y+v-.5;
        relief[y*9+x]=fieldTerrainBroadSlope(gx,gy,lookup,elev)??fieldTerrainRelief(gx,gy,lookup,elev);''')
p.write_text(s)
