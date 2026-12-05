import type {TerrainChunk} from '../runtime/core-types';
import type {FieldTerrainLookup,GroundElevation,GroundScreenPoint} from './field-terrain-compositor';

type V={screen:GroundScreenPoint;u:number;v:number};
type F={points:readonly [V,V,V]};
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const smooth=(x:number)=>{const z=clamp(x);return z*z*(3-2*z);};
const dxy=[[-1,0],[1,0],[0,-1],[0,1]] as const;
const dry=(c:TerrainChunk|undefined):c is TerrainChunk=>!!c&&c.waterKind==='None'
  &&!c.waterFootprintLinear&&!(Number(c.waterFootprintRadiusCells)>0);
const rock=(c:TerrainChunk):number=>{const v=c.rockCoverage01??0;return Number.isFinite(v)?v:0;};

/** Returns only exact source rock habitat with neighboring rock support.
 * Skip the actual water chunk and its one-cell dry margin; no new rock prop,
 * geometry, height, shoreline, or picking surface is recorded here. */
function band(c:TerrainChunk,lookup:FieldTerrainLookup){
  if(!dry(c)||rock(c)<.28)return 0;
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)if(!dry(lookup(c.x+i,c.y+j)))return 0;
  const neighboring=dxy.map(([x,y])=>lookup(c.x+x,c.y+y)).filter(dry);
  if(neighboring.filter(p=>rock(p)>=.25).length<2)return 0;
  return smooth((rock(c)+neighboring.reduce((v,p)=>v+rock(p),0)/neighboring.length-.52)/.39);
}
function sourceAt(point:V,c:TerrainChunk,elev:GroundElevation){
  return elev(c.x,c.y,point.u,point.v);
}
/** Paint existing adaptive mesh faces only. Group similarly oriented sections
 * in wide tones so a slope has a coherent face, not one fake object per tile. */
export function paintQaDryLandform(ctx:CanvasRenderingContext2D,faces:readonly F[],
  c:TerrainChunk,lookup:FieldTerrainLookup,elev:GroundElevation){
  const habitat=band(c,lookup);
  if(habitat<.04||!faces.length)return null;
  const packs:Array<{path:Path2D;count:number;area:number}>=[];
  for(const face of faces){
    const [a,b,d]=face.points;
    const uv=[b.u-a.u,b.v-a.v,d.u-a.u,d.v-a.v] as const;
    const det=uv[0]*uv[3]-uv[1]*uv[2];
    if(Math.abs(det)<1e-9)continue;
    const h0=sourceAt(a,c,elev),h1=sourceAt(b,c,elev),h2=sourceAt(d,c,elev);
    const gx=((h1-h0)*uv[3]-(h2-h0)*uv[1])/det;
    const gy=(uv[0]*(h2-h0)-uv[2]*(h1-h0))/det;
    const g=Math.hypot(gx,gy);
    const weight=habitat*smooth((g-.009)/.022);
    if(weight<.09)continue;
    const light=.55+.45*(-.61*gx-.79*gy)/g;
    const i=Math.min(3,Math.floor(light*4)),j=Math.min(2,Math.floor(weight*3));
    const x=a.screen,y=b.screen,z=d.screen;
    const area=Math.abs((y.x-x.x)*(z.y-x.y)-(y.y-x.y)*(z.x-x.x))*.5;
    if(area<.05)continue;
    const bucket=packs[i*3+j]??={path:new Path2D(),count:0,area:0};
    bucket.path.moveTo(x.x,x.y);bucket.path.lineTo(y.x,y.y);bucket.path.lineTo(z.x,z.y);
    bucket.path.closePath();bucket.count++;bucket.area+=area;
  }
  let count=0,area=0;
  ctx.save();
  for(let i=0;i<packs.length;i++){
    const p=packs[i];if(!p)continue;
    const tone=[[68,61,55],[104,99,86],[147,138,118],[183,168,138]][Math.floor(i/3)];
    ctx.fillStyle=`rgba(${tone.join(',')},${[.11,.22,.33][i%3]})`;
    ctx.fill(p.path);
    count+=p.count;area+=p.area;
  }
  ctx.restore();
  return count?{x:c.x,y:c.y,count,area}:null;
}
