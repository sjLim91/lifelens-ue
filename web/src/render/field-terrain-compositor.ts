import { WORLD_GRID_CONTRACT } from '../runtime/lifelens-contract';
import type {FieldView} from './field-projection';
import type {TerrainChunk, TerrainWindow} from '../runtime/core-types';
import {fieldNaturalFloorColor} from './field-natural-art';

export type FieldTerrainLookup=(x:number,y:number)=>TerrainChunk|undefined;
export interface GroundScreenPoint {x:number;y:number}
export type GroundProject=(x:number,y:number,h:number)=>GroundScreenPoint;
export type GroundElevation=(chunkX:number,chunkY:number,u:number,v:number)=>number;

const limit=(n:number,a=0,b=1)=>Math.max(a,Math.min(b,n));
const smooth=(n:number)=>{const x=limit(n);return x*x*(3-2*x);};
const parse=(str:string):[number,number,number]=>{
  const c=Number.parseInt(str.replace('#',''),16);
  if(!Number.isFinite(c))return [103,147,104];
  return [(c>>16)&255,(c>>8)&255,c&255];
};
const mix=(a:readonly number[],b:readonly number[],f:number):[number,number,number]=>{
  const t=limit(f);return [a[0]*(1-t)+b[0]*t,a[1]*(1-t)+b[1]*t,a[2]*(1-t)+b[2]*t];
};
const isWater=(c:TerrainChunk)=>c.waterKind==='Ocean';
// Core-confirmed narrow springs need the same inscribed water path as rivers.
const isVectorFlow=(c:TerrainChunk)=>
  c.waterKind==='Spring'||c.waterKind==='Stream'||c.waterKind==='River';
// Two lake paintings, a reed-filled wetland and a stony spring. A valid
// downstream segment always uses the flowing-water renderer instead.
export function fieldPoolCell(chunk:TerrainChunk){
  if(chunk.waterKind==='Wetland')return 2;
  if(chunk.waterKind==='Lake')return Math.floor(code('pool:'+chunk.x+':'+chunk.y)*2);
  return 3;
}

const code=(seed:string)=>{
  let h=2166136261>>>0;
  for(let i=0;i<seed.length;i++)h=Math.imul(h^seed.charCodeAt(i),16777619)>>>0;
  return (h>>>0)/4294967296;
};
/** Signed inset from the observed shoreline. Values at water-to-water
 * boundaries agree on both chunks, including around a diagonal land notch. */
export function fieldShoreDistance(
  u:number,v:number,land:readonly boolean[],
):number {
  const sides=[u,1-u,v,1-v];
  let distance=1;
  for(let i=0;i<4;i++)if(land[i])distance=Math.min(distance,sides[i]);
  const radius=.34;
  for(let y=0;y<2;y++)for(let x=0;x<2;x++){
    const h=sides[x],w=sides[2+y];
    if(land[x]&&land[2+y]&&h<radius&&w<radius){
      distance=Math.min(distance,radius-Math.hypot(radius-h,radius-w));
    }else if(land[x]||land[2+y]||land[4+y*2+x]){
      distance=Math.min(distance,Math.hypot(h,w));
    }
  }
  return distance;
}

const grainNeighbors=[
  [-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1],
] as const;
function protectedGrainEdges(lookup:FieldTerrainLookup,x:number,y:number):number{
  let mask=0;
  for(let i=0;i<grainNeighbors.length;i++){
    const [dx,dy]=grainNeighbors[i];
    if(lookup(x+dx,y+dy)?.waterKind!=='None')mask|=1<<i;
  }
  return mask;
}

/**
 * Every land pixel is interpolated between the same four authoritative Core
 * chunk centers on both sides of an edge. No rectangle of a single chunk
 * color is allowed. Never interpolate a land pixel into a Core water chunk.
 */
export function fieldWorldGroundColor(
  seed:string,chunkX:number,chunkY:number,u:number,v:number,
  lookup:FieldTerrainLookup,
  palette?:(chunk:TerrainChunk)=>[number,number,number],
  vectorChannels=false,
  grainEdges?:number,
):[number,number,number] {
  const chunk=lookup(chunkX,chunkY);
  if(!chunk)return [102,145,97];
  const readPalette=palette??((c:TerrainChunk)=>parse(fieldNaturalFloorColor(c)));
  const water=isWater(chunk),self=readPalette(chunk);
  const coord=(i:number,t:number):[number,number,number]=>{
    const global=i+t-.5,low=Math.floor(global);
    return [low,low+1,smooth(global-low)];
  };
  const [ax,bx,tx]=coord(chunkX,u),[ay,by,ty]=coord(chunkY,v);
  const tile=(x:number,y:number)=>{
    const c=lookup(x,y);
    if(c&&isWater(c)===water)return readPalette(c);
    // Missing diagonal samples must use the same world-coordinate fallback
    // from either side of a seam; using the *current chunk* created lines.
    for(const [dx,dy] of [[0,1],[-1,0],[1,0],[0,-1],
      [-1,1],[1,1],[-1,-1],[1,-1]]){
      const near=lookup(x+dx,y+dy);
      if(near&&isWater(near)===water)return readPalette(near);
    }
    return self;
  };
  const row0=mix(tile(ax,ay),tile(bx,ay),tx);
  const row1=mix(tile(ax,by),tile(bx,by),tx);
  const rgb=mix(row0,row1,ty);
  // Continuous, bounded painterly pigment in absolute world coordinates.
  // Low-frequency meadows and small grain are non-interactive decoration.
  const gx=chunkX+u-.5,gy=chunkY+v-.5,seedCode=code(seed),phase=seedCode*17.3;
  const meadow=Math.sin(gx*5.8+phase)*Math.cos(gy*6.3-phase*.7)*.55
    +Math.cos(gx*11.4+gy*8.1+phase)*.22;
  const sides=[
    {edge:u,found:lookup(chunkX-1,chunkY)},
    {edge:1-u,found:lookup(chunkX+1,chunkY)},
    {edge:v,found:lookup(chunkX,chunkY-1)},
    {edge:1-v,found:lookup(chunkX,chunkY+1)},
  ];
  // The crossed periodic strokes read as a repeating checker close up.
  // Only change observed dry land in the modern field path. Keep the
  // stock material at wet or unavailable neighboring edges.
  let grainWeight=0;
  if(vectorChannels&&chunk.waterKind==='None'){
    const mask=grainEdges??protectedGrainEdges(lookup,chunkX,chunkY);
    let inset=1;
    if(mask!==0){
      // A corner protection is evaluated at the same physical position from
      // both adjoining dry chunks, even when only one borders water directly.
      for(let i=0;i<grainNeighbors.length;i++)if(mask&(1<<i)){
        const [dx,dy]=grainNeighbors[i];
        const horizontal=dx<0?u:dx>0?1-u:0;
        const vertical=dy<0?v:dy>0?1-v:0;
        inset=Math.min(inset,Math.max(horizontal,vertical));
      }
    }
    grainWeight=smooth(inset/.12);
  }
  const oldFiber=grainWeight<1
    ?Math.sin(gx*84.1+gy*18.3+phase)*Math.cos(gy*79.9-gx*7.4)*.15:0;
  // Stable world-space noise; no repeated sine checker and no new features.
  const newFiber=grainWeight>0
    ?.37*terrainPigment((gx*.819152-gy*.573576)*25,(gx*.573576+gy*.819152)*25,
      Math.floor(seedCode*2147483647)^631):0;
  const fiber=oldFiber+(newFiber-oldFiber)*grainWeight;
  const amount=water?10:20;
  const variance=(meadow+fiber)*amount;
  // A shoreline is a color transition on the authoritative side.
  const waterNeighbor=sides.filter(e=>e.found&&isWater(e.found)!==water);
  const edge=waterNeighbor.length?Math.min(...waterNeighbor.map(e=>e.edge)):1;
  const ripple=.012*Math.sin((gx+gy)*21+phase)+.009*Math.cos((gx-gy)*31+phase);
  const shallow=limit((.09-edge+ripple)/.09);
  const target=water?[131,181,166]:[157,166,117];
  // Soft, overlapping forest-floor shadows express *observed habitat*
  // without stamping arbitrary extra tree entities. Interpolating forest
  // cover at the same four Core centers avoids rectangular chunk edges.
  const cover=(x:number,y:number)=>{
    const c=lookup(x,y);
    if(c&&isWater(c)===water)return limit(c.forestCoverage01??0);
    // Match the color-palette edge fallback on both sides. Otherwise a
    // missing diagonal neighbor reintroduces a rectangular habitat seam.
    for(const [dx,dy] of [[0,1],[-1,0],[1,0],[0,-1],
      [-1,1],[1,1],[-1,-1],[1,-1]]){
      const neighbor=lookup(x+dx,y+dy);
      if(neighbor&&isWater(neighbor)===water)
        return limit(neighbor.forestCoverage01??0);
    }
    return limit(chunk.forestCoverage01??0);
  };
  const coverage=water?0:
    (cover(ax,ay)*(1-tx)+cover(bx,ay)*tx)*(1-ty)
    +(cover(ax,by)*(1-tx)+cover(bx,by)*tx)*ty;
  const woodland=(Math.sin(gx*7.1+phase)*Math.cos(gy*5.8-phase*.3)
    +Math.sin(gx*3.2-gy*4.6+phase)*.55);
  const canopy=water?0:coverage*(.40+.60*smooth((woodland+.55)/1.4));
  const darkening=canopy*26;
  const warmth=canopy*5;
  const ground:[number,number,number]=[
    limit(rgb[0]+variance-darkening*.83+warmth,0,255)*(1-shallow*.40)+target[0]*shallow*.40,
    limit(rgb[1]+variance*.88-darkening*.58,0,255)*(1-shallow*.40)+target[1]*shallow*.40,
    limit(rgb[2]+variance*.49-darkening*.58,0,255)*(1-shallow*.40)+target[2]*shallow*.40,
  ];
  // Keep the faint Spring raster so adding its sharp owned path never recolors nearby ground.
  const depth=vectorChannels&&(chunk.waterKind==='Stream'||chunk.waterKind==='River')?0:fieldInlandWaterDepth(chunk,u,v);
  return depth>0?mix(ground,[93+variance*.35,151+variance*.35,161+variance*.4],depth):ground;
}

/** Shade within the Core footprint. A channel's local capsule is clipped
 * by its chunk, so soften that cut on the wet side of the edge. */
export function fieldInlandWaterDepth(chunk:TerrainChunk,u:number,v:number):number {
  const radius=chunk.waterFootprintRadiusCells;
  if(radius===undefined||!Number.isFinite(radius)||radius<=0)return 0;
  const span=WORLD_GRID_CONTRACT.gridCellsPerChunk;
  const x=(u-.5)*span,y=(v-.5)*span;
  const dx=(chunk.downstreamChunkX??chunk.x)-chunk.x;
  const dy=(chunk.downstreamChunkY??chunk.y)-chunk.y;
  const length=Math.hypot(dx,dy);
  if(!chunk.waterFootprintLinear||!chunk.hasDownstream||length===0||Math.max(Math.abs(dx),Math.abs(dy))!==1){
    return smooth((radius-Math.hypot(x,y))/.85);
  }
  const along=(x*dx+y*dy)/length;
  const t=limit(along,0,span*length)/length;
  const distance=Math.hypot(x-t*dx,y-t*dy);
  const edge=Math.min(u,v,1-u,1-v)*span;
  const end=smooth(edge/Math.max(3,radius*2.5));
  return smooth((radius*(.28+.72*end)-distance)/.85)*end;
}

export function fieldInlandWaterClearance(chunk:TerrainChunk,u:number,v:number):number {
  const radius=chunk.waterFootprintRadiusCells;
  if(radius===undefined||!Number.isFinite(radius)||radius<=0||u<0||u>=1||v<0||v>=1)return -Infinity;
  const span=WORLD_GRID_CONTRACT.gridCellsPerChunk;
  const x=(u-.5)*span,y=(v-.5)*span;
  const dx=(chunk.downstreamChunkX??chunk.x)-chunk.x;
  const dy=(chunk.downstreamChunkY??chunk.y)-chunk.y;
  const q=dx*dx+dy*dy;
  const t=chunk.waterFootprintLinear&&chunk.hasDownstream&&q>0
    ? limit((x*dx+y*dy)/(span*q)) : 0;
  return radius-Math.hypot(x-span*t*dx,y-span*t*dy);
}

export function fieldOceanShoreDepth(u:number,v:number,bank:readonly boolean[],variation:number):number {
  const inset=.10+variation*.18;
  return smooth((fieldShoreDistance(u,v,bank)-inset)/.14);
}

/** World-space pigment keeps fine grain and broad ground patches aligned as
 * chunks enter and leave the visible window. No external texture is needed. */
function terrainPigment(x:number,y:number,salt:number):number {
  const ix=Math.floor(x),iy=Math.floor(y),u=smooth(x-ix),v=smooth(y-iy);
  const value=(a:number,b:number)=>{
    let hash=Math.imul(a^salt,0x9e3779b1)^Math.imul(b,0x85ebca77);
    hash=Math.imul(hash^(hash>>>16),0x7feb352d);
    return ((hash^(hash>>>15))>>>0)/4294967295;
  };
  const top=value(ix,iy)*(1-u)+value(ix+1,iy)*u;
  const bottom=value(ix,iy+1)*(1-u)+value(ix+1,iy+1)*u;
  return top*(1-v)+bottom*v-.5;
}

/** One illumination function on both sides of a shared chunk edge. */
export function fieldTerrainRelief(
  x:number,y:number,lookup:FieldTerrainLookup,elev:GroundElevation,
):number {
  const height=(gx:number,gy:number)=>{
    // Centered field chunks cover [x-.5,x+.5]. At an outer edge, select
    // the observed owner if the nominal owner is outside the stream window.
    const cx=Math.floor(gx+.5),cy=Math.floor(gy+.5);
    for(const ox of gx===cx-.5?[0,-1]:[0]) {
      for(const oy of gy===cy-.5?[0,-1]:[0]) {
        if(lookup(cx+ox,cy+oy)) {
          return elev(cx+ox,cy+oy,gx-cx-ox+.5,gy-cy-oy+.5);
        }
      }
    }
    return undefined;
  };
  const middle=height(x,y);
  if(middle===undefined)return 0;
  const r=1/16;
  const west=height(x-r,y),east=height(x+r,y);
  const north=height(x,y-r),south=height(x,y+r);
  const dx=((east??middle)-(west??middle))*((east===undefined||west===undefined)?2:1);
  const dy=((south??middle)-(north??middle))*((south===undefined||north===undefined)?2:1);
  const scale=18;
  const light=(1+scale*(-.54*dx-.67*dy))/Math.hypot(1,scale*dx,scale*dy);
  const curveX=west===undefined||east===undefined?0:west+east-2*middle;
  const curveY=north===undefined||south===undefined?0:north+south-2*middle;
  const curvature=curveX+curveY;
  return limit((light-1)*52-limit(curvature*860,-10,10),-48,31);
}

// Quarter-chunk cells sample actual Core lattice vertices. Both diagonals,
// terrain raster UVs and field grounding use this topology.
const meshResolution=4;

export function sampleFieldMeshElevation(
  sample:GroundElevation,cx:number,cy:number,u:number,v:number,
):number {
  const gx=limit(u)*meshResolution,gy=limit(v)*meshResolution;
  const ix=Math.min(meshResolution-1,Math.floor(gx)),iy=Math.min(meshResolution-1,Math.floor(gy));
  const x=gx-ix,y=gy-iy;
  const a=sample(cx,cy,ix/meshResolution,iy/meshResolution);
  const c=sample(cx,cy,(ix+1)/meshResolution,(iy+1)/meshResolution);
  return x>=y
    ?a*(1-x)+sample(cx,cy,(ix+1)/meshResolution,iy/meshResolution)*(x-y)+c*y
    :a*(1-y)+sample(cx,cy,ix/meshResolution,(iy+1)/meshResolution)*(y-x)+c*x;
}

type ProjectedVertex={screen:GroundScreenPoint;u:number;v:number};
type ProjectedTriangle={x:number;y:number;points:readonly [ProjectedVertex,ProjectedVertex,ProjectedVertex]};

type Uv={u:number;v:number};
const edgeSign=(a:Uv,b:Uv,p:Uv)=>(b.u-a.u)*(p.v-a.v)-(b.v-a.v)*(p.u-a.u);

/** A convex polygon INSCRIBED in the exact Core circle/capsule.
 * Chords never paint beyond the true footprint. */
function waterOutline(cx:number,cy:number,ex:number,ey:number,r:number):Uv[]{
  const points:Uv[]=[];
  const step=Math.PI/16;
  const d=Math.atan2(ey-cy,ex-cx)-Math.PI/2;
  const at=(u:number,v:number,angle:number)=>points.push({u:u+Math.cos(angle)*r,v:v+Math.sin(angle)*r});
  if(ex===cx&&ey===cy){
    for(let i=0;i<32;i++)at(cx,cy,i*step);
  }else{
    for(let i=0;i<=16;i++)at(ex,ey,d+i*step);
    for(let i=16;i<=32;i++)at(cx,cy,d+i*step);
  }
  return points;
}

/** Clip once numerically (in terrain UV), not once at each Canvas edge. */
function clipToTriangle(wet:Uv[], triangle:readonly Uv[]):Uv[]{
  let polygon=wet;
  for(let j=0;j<3&&polygon.length;j++){
    const a=triangle[j],b=triangle[(j+1)%3];
    const out:Uv[]=[];
    let p=polygon[polygon.length-1],fp=edgeSign(a,b,p);
    for(const q of polygon){
      const fq=edgeSign(a,b,q);
      if((fp<0)!==(fq<0)){
        const t=fp/(fp-fq);
        out.push({u:p.u+(q.u-p.u)*t,v:p.v+(q.v-p.v)*t});
      }
      if(fq>=0)out.push(q);
      p=q;fp=fq;
    }
    polygon=out;
  }
  return polygon;
}

// Decorative cover only. Coordinates and species mix stay fixed while the
// camera moves. Keep the whole patch inside the observed dry footprint.
export function fieldUnderstory(seed:string,chunk:TerrainChunk){
  const patches:{u:number;v:number;size:number;cell:number;alpha:number}[]=[];
  const grass=limit(chunk.grassCoverage01??0),forest=limit(chunk.forestCoverage01??0);
  const cover=limit((grass+forest*.78)*(1-limit(chunk.rockCoverage01??0)*.7));
  if(!cover||isWater(chunk)||chunk.waterKind==='Coast')return patches;
  if(chunk.waterKind!=='None'&&(chunk.waterFootprintRadiusCells??0)<=0)return patches;
  let state=Math.floor(code(seed+':'+chunk.x+':'+chunk.y)*4294967296);
  const next=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  const groups=Math.floor(cover*27+next());
  for(let g=0;g<groups;g++){
    const x=next(),y=next(),angle=next()*Math.PI;
    const woodland=next()<forest/(forest+grass);
    const flower=!woodland&&next()<.225;
    const variant=Math.floor(next()*3);
    const scale=.125+next()*.135;
    const count=2+Math.floor(next()*4);
    for(let i=0;i<count;i++){
      const offset=i===0?0:(next()-.5)*.34;
      const u=x+offset*Math.cos(angle),v=y+offset*Math.sin(angle)+(next()-.5)*.08;
      const size=scale*(i===0?1:.34+next()*.48);
      const cell=i===0||i===2?(woodland?6:flower?3:0)+variant:Math.floor(next()*3);
      const alpha=i===0 ? .94:.55+next()*.31;
      const radius=size*.57;
      if(Math.min(u,v,1-u,1-v)<radius)continue;
      if(fieldInlandWaterClearance(chunk,u,v)>-radius*WORLD_GRID_CONTRACT.gridCellsPerChunk)continue;
      patches.push({u,v,size,cell,alpha});
    }
  }
  // Small rushes follow the actual downstream segment. Sample each bank
  // independently, staying on dry soil even for diagonal channels.
  if(isVectorFlow(chunk)&&chunk.waterFootprintLinear&&chunk.hasDownstream&&grass>.1){
    const dx=(chunk.downstreamChunkX??chunk.x)-chunk.x;
    const dy=(chunk.downstreamChunkY??chunk.y)-chunk.y;
    const span=WORLD_GRID_CONTRACT.gridCellsPerChunk;
    const length=Math.hypot(dx,dy);
    const bank=(chunk.waterFootprintRadiusCells??0)/span;
    if(length>0)for(let i=0;i<16;i++){
      const side=i%2?1:-1;
      const t=next()*.5;
      const size=.052+next()*.086;
      const radius=.57*size;
      const offset=side*(bank+radius+next()*.025)/length;
      const u=.5+dx*t-dy*offset,v=.5+dy*t+dx*offset;
      if(Math.min(u,v,1-u,1-v)<radius)continue;
      if(fieldInlandWaterClearance(chunk,u,v)>-radius*span)continue;
      patches.push({u,v,size,cell:Math.floor(next()*3),alpha:.91});
    }
  }
  return patches;
}

// Small non-interactive groups, anchored just outside the centerline.
// Space them in world coordinates so a zoom cannot change their order.
export function fieldBankStones(chunk:TerrainChunk){
  const stones:{u:number;v:number;size:number;cell:number}[]=[];
  if(!isVectorFlow(chunk)||!chunk.waterFootprintLinear||!chunk.hasDownstream)return stones;
  const dx=(chunk.downstreamChunkX??chunk.x)-chunk.x;
  const dy=(chunk.downstreamChunkY??chunk.y)-chunk.y;
  const radius=(chunk.waterFootprintRadiusCells??0)/WORLD_GRID_CONTRACT.gridCellsPerChunk;
  if(!(radius>0)||Math.max(Math.abs(dx),Math.abs(dy))!==1)return stones;
  const rock=limit(chunk.rockCoverage01??0);
  if(rock<=0)return stones;
  const n=Math.hypot(dx,dy);
  let state=Math.floor(code('banks:'+chunk.x+':'+chunk.y)*4294967296);
  const next=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<5+rock*11;i++){
    const sign=i%2?-1:1;
    const t=i<2 ? .49:i<4?0:next()*.46;
    const across=sign*radius*(i<2 ? .40:.75+next()*.22)/n;
    const u=.5+t*dx-dy*across,v=.5+t*dy+dx*across;
    if(u<=0||v<=0||u>=1||v>=1)continue;
    const size=Math.min(.125,radius*(i<4?1.35+next(): .56+next()*.84));
    const cell=(chunk.grassCoverage01??0)>.12?Math.floor(next()*4):3;
    stones.push({u,v,size,cell});
  }
  return stones;
}

/** Offscreen textures are created once per changed Core snapshot and reused
 * during zoom, pan and animation. Capped for mobile RAM and Canvas2D budget. */
export class FieldTerrainCompositor {
  private stones?:HTMLImageElement;
  private ponds?:HTMLImageElement;
  private sea?:HTMLImageElement;
  private brook?:HTMLImageElement;
  private earth?:HTMLImageElement;
  private readonly reaches:{path:Path2D;a:GroundScreenPoint;b:GroundScreenPoint;width:number;phase:number;pool?:boolean}[]=[];
  private readonly channels:Path2D[]=[];
  private readonly streamFishMasks=new Map<string,Path2D>();
  private readonly springFishMasks=new Map<string,Path2D>();
  private plants?:HTMLImageElement;
  private meadow?:HTMLImageElement;
  private readonly elevationKeys=new WeakMap<number[],string>();

  private readonly triangles:ProjectedTriangle[]=[];

  constructor(readonly useV4Terrain=false) {}

  // Translation of the *displayed* triangle buffer. Keep it until the next
  // draw even when a late texture load invalidates the cached bitmap.
  private offsetX=0;
  private offsetY=0;
  beginFrame(){this.reaches.length=0;this.channels.length=0;this.springFishMasks.clear();this.streamFishMasks.clear();this.triangles.length=0;this.offsetX=0;this.offsetY=0;}

  private projectedLayer?: {
    canvas:HTMLCanvasElement; key:string; chunks:TerrainWindow['chunks']; count:number;
    origin?:GroundScreenPoint; margin:number;
  };

  paintProjectedLayer(ctx:CanvasRenderingContext2D,view:FieldView,terrain:TerrainWindow,
    draw:(target:CanvasRenderingContext2D,margin:number)=>number,origin?:GroundScreenPoint):number {
    // Only translation-invariant painters supply the projected world origin.
    // Zoom, dimensions, world and observed chunks must still match exactly.
    const key=JSON.stringify([terrain.worldSeed,view.width,view.height,view.zoom,
      view.centerChunkX,view.centerChunkY,origin?null:[view.panX,view.panZ]]);
    const previous=this.projectedLayer;
    if(previous?.key===key&&previous.chunks===terrain.chunks){
      const dx=origin&&previous.origin?origin.x-previous.origin.x:0;
      const dy=origin&&previous.origin?origin.y-previous.origin.y:0;
      if(Math.max(Math.abs(dx),Math.abs(dy))<=previous.margin){
        this.offsetX=dx-previous.margin;
        this.offsetY=dy-previous.margin;
        ctx.drawImage(previous.canvas,this.offsetX,this.offsetY);
        return previous.count;
      }
    }
    this.beginFrame();
    this.projectedLayer=undefined;
    if(!this.useV4Terrain||typeof document==='undefined'||typeof ctx.drawImage!=='function')return draw(ctx,0);
    const canvas=previous?.canvas??document.createElement('canvas');
    // Cap extra backing memory at about 4 MiB and avoid oversized textures.
    const margin=origin?Math.max(0,Math.floor(Math.min(160,view.width*.20,view.height*.20,
      500000/(view.width+view.height+320),(4096-Math.max(view.width,view.height))/2))):0;
    canvas.width=view.width+2*margin;
    canvas.height=view.height+2*margin;
    const layer=canvas.getContext('2d');
    if(!layer)return draw(ctx,0);
    const count=draw(layer,margin);
    this.projectedLayer={canvas,key,chunks:terrain.chunks,count,origin,margin};
    this.offsetX=this.offsetY=-margin;
    ctx.drawImage(canvas,-margin,-margin);
    return count;
  }

  invalidateProjectedLayer(){
    this.beginFrame();
    this.projectedLayer=undefined;
  }

  get hasProjectedMesh(){return this.triangles.length>0;}

  pick(x:number,y:number):GroundScreenPoint|null {
    x-=this.offsetX;y-=this.offsetY;
    for(let i=this.triangles.length-1;i>=0;i--){
      const face=this.triangles[i], [a,b,c]=face.points;
      const dx=x-a.screen.x,dy=y-a.screen.y;
      const bx=b.screen.x-a.screen.x,by=b.screen.y-a.screen.y;
      const cx=c.screen.x-a.screen.x,cy=c.screen.y-a.screen.y;
      const area=bx*cy-by*cx;
      const wb=(dx*cy-dy*cx)/area,wc=(bx*dy-by*dx)/area,wa=1-wb-wc;
      if(Math.min(wa,wb,wc)<-1e-8)continue;
      return {x:face.x-.5+wa*a.u+wb*b.u+wc*c.u,
        y:face.y-.5+wa*a.v+wb*b.v+wc*c.v};
    }
    return null;
  }

  private paintMesh(ctx:CanvasRenderingContext2D,image:HTMLCanvasElement,
    chunk:TerrainChunk,project:GroundProject,elev:GroundElevation){
    const vertices:ProjectedVertex[]=[];
    for(let row=0;row<=meshResolution;row++)for(let col=0;col<=meshResolution;col++){
      const u=col/meshResolution,v=row/meshResolution;
      vertices.push({u,v,screen:project(chunk.x+u-.5,chunk.y+v-.5,elev(chunk.x,chunk.y,u,v))});
    }
    const span=WORLD_GRID_CONTRACT.gridCellsPerChunk;
    const width=chunk.waterFootprintRadiusCells??0;
    const dx=(chunk.downstreamChunkX??chunk.x)-chunk.x,dy=(chunk.downstreamChunkY??chunk.y)-chunk.y;
    const isLinear=chunk.waterFootprintLinear&&chunk.hasDownstream&&(dx!==0||dy!==0);
    const r=width/span,cx=.5,cy=.5,ex=isLinear?cx+dx:cx,ey=isLinear?cy+dy:cy;
    const lowU=Math.min(cx,ex)-r,highU=Math.max(cx,ex)+r,lowV=Math.min(cy,ey)-r,highV=Math.max(cy,ey)+r;
    const pool=(chunk.waterKind==='Lake'||chunk.waterKind==='Wetland')&&this.ponds?.naturalWidth;
    const hasShape=(isVectorFlow(chunk)||pool)&&width>0&&Number.isFinite(width)&&typeof Path2D==='function';
    const polygon=hasShape?waterOutline(cx,cy,ex,ey,r):null;
    const joined=polygon?new Path2D():null;
    let joinedCount=0;
    const paintTriangle=(points:ProjectedTriangle['points'])=>{
      const [a,b,c]=points;
      const sx=b.screen.x-a.screen.x,sy=b.screen.y-a.screen.y;
      const tx=c.screen.x-a.screen.x,ty=c.screen.y-a.screen.y;
      if(Math.abs(sx*ty-sy*tx)<1e-4)return;
      if(points.every(p=>p.screen.x<0)||points.every(p=>p.screen.x>ctx.canvas.width)
        ||points.every(p=>p.screen.y<0)||points.every(p=>p.screen.y>ctx.canvas.height))return;
      const bu=b.u-a.u,bv=b.v-a.v,cu=c.u-a.u,cv=c.v-a.v;
      const determinant=bu*cv-bv*cu;
      const xx=(sx*cv-tx*bv)/determinant,xy=(sy*cv-ty*bv)/determinant;
      const yx=(tx*bu-sx*cu)/determinant,yy=(ty*bu-sy*cu)/determinant;
      const centerX=(a.screen.x+b.screen.x+c.screen.x)/3;
      const centerY=(a.screen.y+b.screen.y+c.screen.y)/3;
      ctx.save();
      ctx.beginPath();
      // Subpixel overlap hides Canvas antialias cracks along shared edges.
      points.forEach(({screen},index)=>{
        const dx=screen.x-centerX,dy=screen.y-centerY;
        const expand=.65/Math.max(1,Math.hypot(dx,dy));
        const x=screen.x+dx*expand,y=screen.y+dy*expand;
        if(index===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
      });
      ctx.closePath();
      ctx.clip();
      ctx.transform(xx,xy,yx,yy,a.screen.x-xx*a.u-yx*a.v,a.screen.y-xy*a.u-yy*a.v);
      // Bleed the cached raster slightly beyond its outer UV edges.
      ctx.drawImage(image,-.004,-.004,1.008,1.008);
      ctx.restore();
      if(joined&&polygon&&!points.every(p=>p.u<lowU)&&!points.every(p=>p.u>highU)
        &&!points.every(p=>p.v<lowV)&&!points.every(p=>p.v>highV)){
        const clipped=clipToTriangle(polygon,points);
        // Positive winding removes internal sub-pixel antialias cracks.
        if(clipped.length>=3){
          if(xx*yy-xy*yx<0)clipped.reverse();
          for(const [i,p] of clipped.entries()){
            const x=a.screen.x+xx*(p.u-a.u)+yx*(p.v-a.v);
            const y=a.screen.y+xy*(p.u-a.u)+yy*(p.v-a.v);
            if(i===0)joined.moveTo(x,y);else joined.lineTo(x,y);
          }
          joined.closePath();joinedCount++;
        }
      }
      this.triangles.push({x:chunk.x,y:chunk.y,points});
    };
    for(let row=0;row<meshResolution;row++)for(let col=0;col<meshResolution;col++){
      const i=row*(meshResolution+1)+col;
      const a=vertices[i],b=vertices[i+1],d=vertices[i+meshResolution+1],c=vertices[i+meshResolution+2];
      paintTriangle([a,b,c]);
      paintTriangle([a,c,d]);
    }
    if(joined&&joinedCount>0){
      this.channels.push(joined);
      if(chunk.waterKind==='Spring')this.springFishMasks.set(chunk.x+':'+chunk.y,joined);
      if(chunk.waterKind==='Stream'&&typeof joined.rect==='function'&&typeof joined.addPath==='function'){
        // Keep the real wet surface and everything outside this chunk. A tile
        // edge is not a shoreline: a fish can span two connected streams.
        const allowed=new Path2D(),n=meshResolution,side=n+1;
        allowed.rect(0,0,ctx.canvas.width,ctx.canvas.height);
        const first=vertices[0].screen;allowed.moveTo(first.x,first.y);
        const line=(index:number)=>{const p=vertices[index].screen;allowed.lineTo(p.x,p.y);};
        for(let col=1;col<=n;col++)line(col);
        for(let row=1;row<=n;row++)line(row*side+n);
        for(let col=n-1;col>=0;col--)line(n*side+col);
        for(let row=n-1;row>0;row--)line(row*side);
        allowed.closePath();
        allowed.addPath(joined);
        this.streamFishMasks.set(chunk.x+':'+chunk.y,allowed);
      }
      if(!isLinear&&this.ponds?.naturalWidth){
        // Fit the painted pool to the projected water diameter. The triangle
        // union is authoritative even if a steep bank tilts the artwork.
        const point=(u:number,v:number)=>project(chunk.x+u-.5,chunk.y+v-.5,
          sampleFieldMeshElevation(elev,chunk.x,chunk.y,u,v));
        const extent=Math.min(.5,r);
        const left=point(.5-extent,.5),right=point(.5+extent,.5);
        const top=point(.5,.5-extent),bottom=point(.5,.5+extent);
        const center=point(.5,.5),w=right.x-left.x,h=bottom.y-top.y;
        const phase=code('pool:'+chunk.x+':'+chunk.y);
        const cell=fieldPoolCell(chunk);
        const half=this.ponds.naturalWidth/2;
        ctx.save();
        ctx.clip(joined);
        ctx.transform(w,right.y-left.y,0,h,center.x,center.y);
        ctx.drawImage(this.ponds,(cell%2)*half,Math.floor(cell/2)*half,
          half,half,-.5,-.5,1,1);
        ctx.restore();
        this.reaches.push({path:joined,a:left,b:right,width:w,phase,pool:true});
        return;
      }
      // Map the painted reach onto the projected downstream axis and its
      // perpendicular. The same clipped union used by the fallback owns
      // every pixel, including diagonal reaches and their rounded heads.
      if(isLinear&&this.brook?.naturalWidth&&Math.max(Math.abs(dx),Math.abs(dy))===1){
        const at=(u:number,v:number)=>project(chunk.x+u-.5,chunk.y+v-.5,
          sampleFieldMeshElevation(elev,chunk.x,chunk.y,u,v));
        const norm=Math.hypot(dx,dy),extra=Math.min(r*.84,.18);
        const a=at(.5-extra*dx/norm,.5-extra*dy/norm);
        const b=at(.5+.5*dx,.5+.5*dy);
        const u=.5+dx*.22,v=.5+dy*.22;
        const c=at(u+dy*r/norm,v-dx*r/norm),d=at(u-dy*r/norm,v+dx*r/norm);
        this.reaches.push({path:joined,a,b,width:Math.hypot(d.x-c.x,d.y-c.y),
          phase:code('glint:'+chunk.x+':'+chunk.y)});
        const row=chunk.waterKind==='River'?2:Math.abs(chunk.x*13+chunk.y*7)%3;
        // Original sheet row bounds, normalized before WebP downsampling.
        const top=[144,516,897][row],height=[268,263,280][row];
        ctx.save();
        ctx.clip(joined);
        ctx.transform(b.x-a.x,b.y-a.y,d.x-c.x,d.y-c.y,a.x,a.y);
        ctx.drawImage(this.brook,0,top/1254*900,900,height/1254*900,0,-.67,1,1.34);
        ctx.restore();
        return;
      }
      // Break a flat stripe with a quiet reach-scale, world-anchored
      // pigment variation. Original ground grain remains underneath.
      const midpoint=vertices[2*(meshResolution+1)+2].screen;
      const reach=Math.max(1,Math.hypot(vertices[0].screen.x-vertices[vertices.length-1].screen.x,
        vertices[0].screen.y-vertices[vertices.length-1].screen.y)*.46);
      const angle=Math.atan2(midpoint.y-vertices[0].screen.y,midpoint.x-vertices[0].screen.x)-.19;
      const x=Math.cos(angle)*reach,y=Math.sin(angle)*reach;
      const tint=ctx.createLinearGradient(midpoint.x-x,midpoint.y-y,midpoint.x+x,midpoint.y+y);
      tint.addColorStop(0,'rgba(72,123,138,.53)');
      tint.addColorStop(.36,'rgba(82,147,154,.62)');
      tint.addColorStop(.58,'rgba(91,158,165,.66)');
      tint.addColorStop(.80,'rgba(79,140,151,.59)');
      tint.addColorStop(1,'rgba(72,125,141,.54)');
      ctx.fillStyle=isLinear&&typeof ctx.stroke==='function'?'rgba(75,146,136,.19)':tint;
      ctx.fill(joined);
      if(typeof ctx.stroke==='function'){
        // Clip all water accents to the same union as the observed flow.
        // Stroking the joined triangles would expose their internal edges.
        ctx.save();
        ctx.clip(joined);
        const side=vertices[meshResolution].screen.x-vertices[0].screen.x;
        const radius=side*r;
        const shade=ctx.createLinearGradient(midpoint.x,midpoint.y-radius,midpoint.x,midpoint.y+radius*2);
        shade.addColorStop(0,'rgba(25,94,111,.58)');
        shade.addColorStop(.42,'rgba(50,151,155,.61)');
        shade.addColorStop(1,'rgba(36,120,142,.64)');
        if(!isLinear){
          ctx.fillStyle=shade;
          ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);
        }
        const point=(u:number,v:number)=>project(chunk.x+u-.5,chunk.y+v-.5,
          sampleFieldMeshElevation(elev,chunk.x,chunk.y,u,v));
        let state=(Math.imul(chunk.x,73856093)^Math.imul(chunk.y,19349663))>>>0;
        const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
        const length=isLinear?Math.hypot(dx,dy):0;
        if(length){
          // Nest three translucent bands inside the observed reach. Vary the
          // offset in terrain space so highlights stay put during a pan.
          const phase=rand()*Math.PI*2;
          const reachEnd=.5/Math.max(Math.abs(dx),Math.abs(dy));
          for(const scale of [1.14,.95,.72]){
            ctx.beginPath();
            for(const sign of [1,-1]){
              for(let step=0;step<=48;step++){
                const t=sign===1?step/48:1-step/48;
                const bend=.22*Math.sin(phase+9*t)+.09*Math.sin(phase+21*t);
                const taper=Math.sqrt(Math.min(1,t*9,(1-t)*10));
                const half=(.75+.12*Math.sin(phase+16*t)+.048*Math.cos(phase+63*t))*scale*taper;
                const offset=(bend+sign*half)*r/length;
                const along=t*reachEnd;
                const u=.5+dx*along-dy*offset,v=.5+dy*along+dx*offset;
                const p=point(Math.min(1,Math.max(0,u)),Math.min(1,Math.max(0,v)));
                if(sign===1&&!step)ctx.moveTo(p.x,p.y);
                else ctx.lineTo(p.x,p.y);
              }
            }
            ctx.fillStyle=scale>1?'rgba(91,158,142,.52)':scale>.8?'rgba(66,150,153,.82)':shade;
            ctx.fill();
          }
        }
        // Broken shallows and small stones interrupt the geometric bank.
        // All marks are clipped, including the downstream end of the reach.
        const dab=(x:number,y:number,w:number,h:number,color:string)=>{
          ctx.fillStyle=color;
          ctx.beginPath();ctx.ellipse(x,y,w,h,0,0,Math.PI*2);ctx.fill();
        };
        const count=Math.ceil((length+Math.PI*r*2)*80);
        const fringe:GroundScreenPoint[]=[];
        for(let i=0;i<count;i++){
          const t=(i+rand())/count;
          const angle=length&&t<.72?Math.atan2(dy,dx)+(i%2?1:-1)*Math.PI/2
            :length?Math.atan2(dy,dx)+Math.PI*(.5+(t-.72)/.28):t*Math.PI*2;
          const travel=length&&t<.72?t/.72*.5:0;
          const distance=r*(.70+rand()*.44);
          const u=.5+dx*travel+Math.cos(angle)*distance;
          const v=.5+dy*travel+Math.sin(angle)*distance;
          if(u<0||u>1||v<0||v>1)continue;
          const p=point(u,v),size=Math.min(radius,side*.04)*(.06+.29*rand()**2);
          if(distance>r&&rand()<.59)fringe.push(p);
          dab(p.x,p.y,size*2.1,size*1.34,'rgba(150,201,154,.13)');
          if(rand()<.68)continue;
          dab(p.x,p.y+size*.25,size,size*.71,'rgba(40,63,51,.58)');
          dab(p.x,p.y,size*.92,size*.66,rand()<.5?'#998c6a':'#827f67');
          dab(p.x-size*.16,p.y-size*.28,size*.68,size*.33,'rgba(230,216,162,.7)');
        }
        ctx.lineCap='round';
        for(let i=0;i<Math.min(100,Math.ceil(width*24));i++){
          const t=length?rand()*.5:0;
          const u=.5+t*dx+(rand()-.5)*r*2,v=.5+t*dy+(rand()-.5)*r*2;
          if(fieldInlandWaterClearance(chunk,u,v)<=0)continue;
          const p=point(u,v),w=side*(.002+rand()*.009);
          ctx.strokeStyle=rand()<.7?'rgba(217,248,222,.60)':'rgba(13,84,98,.38)';
          ctx.lineWidth=Math.max(.7,side*.002);
          ctx.beginPath();ctx.moveTo(p.x-w,p.y);ctx.lineTo(p.x+w,p.y-w*.23);ctx.stroke();
        }
        // Taper the hard cut where Core's owned half-channel ends.
        if(length){
          const p=point(.5+dx*.5,.5+dy*.5);
          const edge=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,radius*1.8);
          edge.addColorStop(0,'rgba(124,137,81,.57)');
          edge.addColorStop(.46,'rgba(127,139,84,.24)');
          edge.addColorStop(1,'rgba(137,150,105,0)');
          ctx.fillStyle=edge;
          ctx.fillRect(p.x-radius*2,p.y-radius*2,4*radius,4*radius);
        }
        ctx.restore();
        // Tufts are rooted on the dry side and only occur in grass habitat.
        if((chunk.grassCoverage01??0)>.15&&side>140){
          for(const p of fringe){
            const tuft=side*(.009+rand()*.019);
            for(let i=-3;i<=3;i++){
              const tip=tuft*(.5+rand()*.6);
              ctx.fillStyle=i%2?'#617638':'#a5ae58';
              ctx.beginPath();
              ctx.moveTo(p.x,p.y);
              ctx.lineTo(p.x+i*tuft*.28,p.y-tip);
              ctx.lineTo(p.x+i*tuft*.12+tuft*.16,p.y);
              ctx.fill();
            }
          }
        }
      }
    }
  }

  paintUnderstory(ctx:CanvasRenderingContext2D,seed:string,chunks:TerrainChunk[],
    project:GroundProject,sample:GroundElevation,tile:number){
    const image=this.plants;
    const stones=this.stones;
    if(tile<80||(!image?.naturalWidth&&!stones?.naturalWidth))return;
    const stamps=[];
    for(const chunk of chunks){
      const radius=(chunk.waterFootprintRadiusCells??0)/WORLD_GRID_CONTRACT.gridCellsPerChunk;
      if(radius>0&&this.ponds?.naturalWidth&&(chunk.waterKind==='Lake'||chunk.waterKind==='Wetland')){
        const wetland=chunk.waterKind==='Wetland';
        const key=seed+':bank:'+chunk.x+':'+chunk.y;
        for(let i=0;i<19;i++){
          const a=code((i>>2)+':arc'+key)*Math.PI*2+(i%4)*.21;
          const r=radius*(.95+code(i+':r'+key)*.19);
          const u=.5+r*Math.cos(a),v=.5+r*Math.sin(a);
          if(u<=0||u>=1||v<=0||v>=1)continue;
          const grass=code(i+':g'+key)<(wetland ? .82 : .48);
          const art=grass?image:stones;
          const w=tile*radius*(.21+.36*code(i+':w'+key));
          if(!art?.naturalWidth||w<6)continue;
          const {x,y}=project(chunk.x+u-.5,chunk.y+v-.5,sample(chunk.x,chunk.y,u,v));
          stamps.push({x,y,w,cell:i%(grass?3:4),alpha:1,art,cols:grass?3:2});
        }
      }
      if(stones?.naturalWidth)for(const {u,v,size,cell} of fieldBankStones(chunk)){
        const w=tile*size;
        if(w<6)continue;
        const {x,y}=project(chunk.x+u-.5,chunk.y+v-.5,sample(chunk.x,chunk.y,u,v));
        if(x+w<0||x-w>ctx.canvas.width||y+w<0||y-w>ctx.canvas.height)continue;
        stamps.push({x,y,w,cell,alpha:1,art:stones,cols:2});
      }
      if(!image?.naturalWidth)continue;
      for(const mark of fieldUnderstory(seed,chunk)){
        const {u,v}=mark;
        const w=tile*mark.size;
        if(w<7)continue;
        const {x,y}=project(chunk.x+u-.5,chunk.y+v-.5,sample(chunk.x,chunk.y,u,v));
        if(x+w<0||x-w>ctx.canvas.width||y+w<0||y-w>ctx.canvas.height)continue;
        stamps.push({x,y,w,cell:mark.cell,alpha:mark.alpha,art:image,cols:3});
      }
    }

    const shade=ctx.createRadialGradient(0,0,0,0,0,1);
    shade.addColorStop(0,'rgba(21,45,25,.68)');
    shade.addColorStop(.55,'rgba(29,62,35,.32)');
    shade.addColorStop(1,'rgba(33,56,29,0)');
    ctx.save();
    for(const {x,y,w,cell,alpha,art,cols} of stamps.sort((a,b)=>a.y-b.y)){
      ctx.globalAlpha=alpha;
      if(w>18){
        ctx.save();
        ctx.translate(x,y-w*.047);
        ctx.scale(w*.62,w*.21);
        ctx.fillStyle=shade;
        ctx.fillRect(-1,-1,2,2);
        ctx.restore();
      }
      const side=art.naturalWidth/cols,row=Math.floor(cell/cols);
      // Ground contact lies about 72% down the transparent source square.
      ctx.drawImage(art,(cell%cols)*side,row*side,side,side,x-w*.5,y-w*.74,w,w);
    }
    ctx.restore();
  }

  hasSpringFishMask(x:number,y:number):boolean {
    return this.springFishMasks.has(x+':'+y);
  }

  // Reuse the displayed, owner-specific projected water mesh. The clip is
  // fixed in Canvas coordinates before returning to the sprite's own transform.
  paintSpringFish(ctx:CanvasRenderingContext2D,x:number,y:number,paint:()=>boolean):boolean {
    const mask=this.springFishMasks.get(x+':'+y);
    if(!mask)return false;
    return this.paintMaskedFish(ctx,mask,'nonzero',paint);
  }

  // No projected mesh means keep the pre-existing fallback artwork.
  paintStreamFish(ctx:CanvasRenderingContext2D,x:number,y:number,paint:()=>boolean):boolean {
    const mask=this.streamFishMasks.get(x+':'+y);
    return mask ? this.paintMaskedFish(ctx,mask,'evenodd',paint) : paint();
  }

  private paintMaskedFish(ctx:CanvasRenderingContext2D,mask:Path2D,rule:CanvasFillRule,paint:()=>boolean){
    const ox=this.offsetX,oy=this.offsetY;
    ctx.save();
    try {
      ctx.translate(ox,oy);
      ctx.clip(mask,rule);
      ctx.translate(-ox,-oy);
      return paint();
    } finally {
      ctx.restore();
    }
  }

  // Reuse the projected channel and pause-aware motion clock. No per-frame
  // mesh work, and no animated highlights outside the observed stream.
  paintGlints(ctx:CanvasRenderingContext2D,time:number,sun:number){
    if(sun<=.06||!this.reaches.length)return;
    ctx.save();
    ctx.translate(this.offsetX,this.offsetY);
    ctx.fillStyle='#edfff0';
    for(const {path,a,b,width,phase,pool} of this.reaches){
      if(width<6)continue;
      ctx.save();
      ctx.clip(path);
      const w=Math.min(9,width*.16);
      for(let i=0;i<9;i++){
        const tick=time*.00031+phase+i*.618034;
        const progress=tick-Math.floor(tick);
        const t=pool ? .5+.23*Math.sin(i*23+phase*7)+.035*(progress-.5):.12+.76*progress;
        const x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t
          +(pool?width*.19*Math.cos(i*15+phase*11):0);
        ctx.globalAlpha=sun*.86*Math.sin(progress*Math.PI)**2;
        ctx.beginPath();
        ctx.ellipse(x,y,w*(.6+.35*Math.sin(i*7+tick*12)),w*.14,-.13,0,Math.PI*2);
        ctx.ellipse(x-w*.63,y+w*.3,w*.32,w*.09,-.13,0,Math.PI*2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  // Apply only beneath completed, observed buildings. Clip against the
  // displayed channel geometry with the same pan offset used for picking.
  paintYard(ctx:CanvasRenderingContext2D,x:number,y:number,width:number,stone:boolean){
    if(!this.earth?.naturalWidth||width<12)return;
    ctx.save();
    const w=width*1.45;
    ctx.translate(this.offsetX,this.offsetY);
    x-=this.offsetX;y-=this.offsetY;
    if(this.channels.length){
      const dry=new Path2D();
      dry.rect(x-w,y-w,w*2,w*2);
      for(const channel of this.channels)dry.addPath(channel);
      ctx.clip(dry,'evenodd');
    }
    ctx.globalAlpha*=.69;
    ctx.drawImage(this.earth,0,stone?320:0,640,320,x-w*.5,y-w*.25,w,w*.42);
    ctx.restore();
  }

  warm(onReady:()=>void){
    if(this.meadow || typeof Image==='undefined')return;
    const image=new Image();
    image.onload=()=>{
      if(this.useV4Terrain){
        // Keep picking on the displayed mesh until the next paint.
        this.projectedLayer=undefined;
      }
      onReady();
    };
    if(this.useV4Terrain){
      const detail=(name:string)=>{
        const art=new Image();
        art.fetchPriority='low';
        art.onload=image.onload;
        art.src=new URL('field/'+name,document.baseURI).toString();
        return art;
      };
      this.plants=detail('meadow-plants.webp');
      this.brook=detail('brook.webp');
      this.ponds=detail('ponds.webp');
      this.sea=detail('open-sea.webp');
      this.stones=detail('bank-stones.webp');
      this.earth=detail('packed-earth.webp');
    }
    this.meadow=image;
    // Preserve the legacy floor separately; V4 pigment is authored from a reproducible project source.
    image.src=new URL(this.useV4Terrain?'field/v4-dry-floor-pigment.webp':'field/meadow-floor.webp',document.baseURI).toString();
  }

  private readonly pending=new WeakMap<HTMLCanvasElement,{img:ImageData;alpha:Uint8ClampedArray}>();
  private composeMeadow(tex:HTMLCanvasElement,chunk:TerrainChunk,salt:number,marine=isWater(chunk)){
    const meadow=marine?this.sea:this.meadow;
    if(!meadow?.naturalWidth)return tex;
    const layer=document.createElement('canvas');
    layer.width=layer.height=256;
    const brush=layer.getContext('2d');
    if(!brush)return tex;
    // Reflect every second pair at the edge of the original artwork so
    // tile boundaries share the same texels, including negative chunks.
    const x=chunk.x+(salt&3),y=chunk.y+((salt>>>2)&3);
    const flipX=(x>>1)&1,flipY=(y>>1)&1;
    const half=meadow.naturalWidth/2;
    brush.save();
    brush.translate(flipX*256,flipY*256);
    brush.scale(flipX?-1:1,flipY?-1:1);
    brush.drawImage(meadow,((x&1)^flipX)*half,((y&1)^flipY)*half,half,half,0,0,256,256);
    brush.restore();
    brush.globalCompositeOperation='soft-light';
    brush.fillStyle=marine?'#699aaa':'#60ad87';
    brush.fillRect(0,0,256,256);
    brush.globalCompositeOperation='source-over';
    brush.drawImage(tex,0,0,256,256);
    return layer;
  }

  private readonly textures=new Map<string,HTMLCanvasElement>();
  // At most 28 MiB of RGBA ground tiles at full detail.
  private readonly limit=112;
  private readonly size=80;
  private create(seed:string,chunk:TerrainChunk,lookup:FieldTerrainLookup,elev:GroundElevation){
    if(typeof document==='undefined')return null;
    const tex=document.createElement('canvas');
    tex.width=this.size;tex.height=this.size;
    const ctx=tex.getContext('2d');
    if(!ctx||typeof ctx.createImageData!=='function')return null;
    const img=ctx.createImageData(this.size,this.size),d=img.data;
    // Each chunk's Core palette is stable for this texture snapshot. Reusing
    // its nine neighbors avoids millions of repeated color/biome conversions.
    const colors=new WeakMap<TerrainChunk,[number,number,number]>();
    const readPalette=(c:TerrainChunk):[number,number,number]=>{
      let rgb=colors.get(c);
      if(!rgb){rgb=parse(fieldNaturalFloorColor(c));colors.set(c,rgb);}
      return rgb;
    };
    // Interpolate illumination from the observed elevation surface. Sample
    // at a coarse spacing so a high zoom cannot amplify tiny height noise.
    const water=isWater(chunk);
    const revised=this.useV4Terrain&&!water;
    const offsets=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
    const bank=this.useV4Terrain&&water?offsets.map(([dx,dy])=>{
      const neighbor=lookup(chunk.x+dx,chunk.y+dy);
      return Boolean(neighbor&&!isWater(neighbor));
    }):[];
    const marine=water&&this.useV4Terrain&&this.sea?.naturalWidth;
    const shore=bank.some(Boolean);
    const landTiles=shore?offsets.filter((_,index)=>bank[index]):[];
    const salt=Math.floor(code(seed)*2147483647);
    const relief=new Float32Array(81);
    if(!isWater(chunk))for(let y=0;y<=8;y++)for(let x=0;x<=8;x++){
      const u=x/8,v=y/8,r=.0625;
      if(revised){
        relief[y*9+x]=fieldTerrainRelief(chunk.x+u-.5,chunk.y+v-.5,lookup,elev);
        continue;
      }
      const dx=elev(chunk.x,chunk.y,Math.max(0,u-r),v)-elev(chunk.x,chunk.y,Math.min(1,u+r),v);
      const dy=elev(chunk.x,chunk.y,u,Math.max(0,v-r))-elev(chunk.x,chunk.y,u,Math.min(1,v+r));
      relief[y*9+x]=limit((dx*.8+dy)*480,-30,30);
    }
    const detailed=revised && this.meadow && (!this.meadow.complete||this.meadow.naturalWidth>0);
    const cover=(x:number,y:number)=>{
      const c=lookup(chunk.x+x,chunk.y+y)??chunk;
      return isWater(c)?0:limit((c.grassCoverage01??0)*1.3+(c.forestCoverage01??0)*.65);
    };
    const fringe=marine&&shore&&this.meadow?.naturalWidth?ctx.createImageData(this.size,this.size):null;
    const habitat=detailed||fringe?[-1,0,1].flatMap(y=>[-1,0,1].map(x=>cover(x,y))):[];
    const vectorChannels=this.useV4Terrain&&typeof Path2D==='function';
    const grainEdges=vectorChannels&&chunk.waterKind==='None'
      ?protectedGrainEdges(lookup,chunk.x,chunk.y):undefined;
    for(let j=0;j<this.size;j++)for(let i=0;i<this.size;i++){
      const u=(i+.5)/this.size,v=(j+.5)/this.size;
      const [r,g,b]=fieldWorldGroundColor(seed,chunk.x,chunk.y,u,v,lookup,readPalette,
        vectorChannels,grainEdges);
      const k=(j*this.size+i)*4;
      const x=Math.floor(u*8),y=Math.floor(v*8),fx=u*8-x,fy=v*8-y;
      const n=y*9+x;
      const light=(relief[n]*(1-fx)+relief[n+1]*fx)*(1-fy)
        +(relief[n+9]*(1-fx)+relief[n+10]*fx)*fy;
      const gx=chunk.x+u-.5,gy=chunk.y+v-.5;
      const pigment=revised||(marine&&shore)
        ? 23*terrainPigment(gx*2.6,gy*2.6,salt)
          +15*terrainPigment(gx*10,gy*10,salt^117)
          +8*terrainPigment(gx*41,gy*41,salt^901)
        : 0;
      // Recede open-water pigment inside known water and leave a softly
      // colored bank. Cache this with the terrain texture and its neighbors.
      const depth=shore?fieldOceanShoreDepth(u,v,bank,terrainPigment(gx*3,gy*3,salt^791)):1;
      let bankR=0,bankG=0,bankB=0,bankWeight=0;
      if(depth<1)for(const [dx,dy] of landTiles){
        const localU=limit(u-dx),localV=limit(v-dy);
        const distance=Math.hypot(u-dx-localU,v-dy-localV);
        const weight=smooth((.52-distance)/.52);
        if(weight===0)continue;
        const [red,green,blue]=fieldWorldGroundColor(
          seed,chunk.x+dx,chunk.y+dy,localU,localV,lookup,readPalette,
        );
        bankR+=red*weight;bankG+=green*weight;bankB+=blue*weight;bankWeight+=weight;
      }
      const silt=bankWeight>0?(1-depth)/bankWeight:0;
      const waterWeight=bankWeight>0?depth:1;
      d[k]=(r+light+pigment)*waterWeight+bankR*silt;
      d[k+1]=(g+light+pigment*.87)*waterWeight+bankG*silt;
      d[k+2]=(b+light*.8+pigment*.65)*waterWeight+bankB*silt;
      d[k+3]=255;
      if(marine){
        // Use the existing coast-distance field for the beach, broken
        // foam bands, shallow shelf and the open-water texture mask.
        const fleck=terrainPigment(gx*42,gy*42,salt^37);
        const sand=terrainPigment(gx*15,gy*15,salt^3)*26+fleck*34;
        const coast=fieldShoreDistance(u,v,bank);
        const beach=smooth((coast+fleck*.08)/.115)*(1-smooth(depth/.58));
        const foam=limit(1-Math.abs(depth-.45+fleck*.4)*5)*(.68+fleck*.55);
        const shelf=depth*(1-smooth((depth-.79)/.21));
        const sea=[51,186,180],ochre=[201,179,123];
        for(let c=0;c<3;c++){
          // Carry the adjacent dry tile's world-space grain through the
          // grassy edge. Fade in sand detail away from the tile boundary.
          const grain=depth===0?pigment*(c===2 ? .65 : 1):0;
          let value=(d[k+c]+grain-10*(1-depth))*(1-beach)+(ochre[c]+sand)*beach;
          value=value*(1-shelf)+(sea[c]+sand)*shelf;
          d[k+c]=value*(1-foam)+235*foam;
        }
        if(fringe&&coast<.115){
          const a=u<.5?0:1,b=v<.5?0:1,idx=a+3*b;
          const f=smooth(u+.5-a),gMix=smooth(v+.5-b);
          const coverage=(habitat[idx]*(1-f)+habitat[idx+1]*f)*(1-gMix)
            +(habitat[idx+3]*(1-f)+habitat[idx+4]*f)*gMix;
          const warmth=limit((pigment+8)/17);
          fringe.data[k]=d[k]+10+coverage*(warmth*65-49);
          fringe.data[k+1]=d[k+1]+10+coverage*(warmth*52-24);
          fringe.data[k+2]=d[k+2]+10+coverage*(warmth*12-5);
          fringe.data[k+3]=255*(1-coverage*.62);
        }
        d[k+3]=255*(1-.88*smooth((depth-.58)/.42));
      }
      if(detailed){
        // Interpolate cover at chunk centres. Keep wet pixels free of grass.
        const a=u<.5?0:1,b=v<.5?0:1,idx=a+3*b;
        const f=smooth(u+.5-a),gMix=smooth(v+.5-b);
        const meadow=(habitat[idx]*(1-f)+habitat[idx+1]*f)*(1-gMix)
          +(habitat[idx+3]*(1-f)+habitat[idx+4]*f)*gMix;
        const inset=fieldInlandWaterClearance(chunk,u,v);
        const bankShade=Number.isFinite(inset)?1-smooth((Math.abs(inset)-.25)/1.2):0;
        const dry=Number.isFinite(inset)?smooth((-inset-.15)/.65):1;
        if(bankShade>0 && inset<0){
          const soil=bankShade*(chunk.waterFootprintLinear ? .24:.35);
          d[k]=d[k]*(1-soil)+(156+pigment)*soil;
          d[k+1]=d[k+1]*(1-soil)+(126+pigment)*soil;
          d[k+2]=d[k+2]*(1-soil)+(82+pigment)*soil;
        }
        // Multi-scale variation in the dry pigment breaks up flat clearings
        // without inventing slopes or altering the observed water mask.
        const cover=meadow*dry;
        const warmth=limit((pigment+8)/17);
        d[k]+=cover*(warmth*65-49);
        d[k+1]+=cover*(warmth*52-24);
        d[k+2]+=cover*(warmth*12-5);
        if(inset>=0&&vectorChannels&&this.ponds?.naturalWidth&&!chunk.waterFootprintLinear
          &&(isVectorFlow(chunk)||chunk.waterKind==='Lake'||chunk.waterKind==='Wetland')){
          const grain=terrainPigment(gx*53,gy*53,salt^247)*53+pigment;
          d[k]=103+grain;
          d[k+1]=116+grain;
          d[k+2]=67+grain;
        }
        if(inset>=0&&chunk.waterFootprintLinear&&isVectorFlow(chunk)){
          // A shallow, pebbly shelf between the hand-painted edge and
          // Core boundary. Recede into the terrain at the downstream cut.
          const grain=terrainPigment(gx*53,gy*53,salt^247);
          const edge=Math.min(u,v,1-u,1-v)*WORLD_GRID_CONTRACT.gridCellsPerChunk;
          const wet=smooth((inset+grain*.38)/.83)*smooth(edge/1.45);
          const glint=grain*47+pigment*.67;
          d[k]=d[k]*(1-wet)+(93+glint)*wet;
          d[k+1]=d[k+1]*(1-wet)+(123+glint)*wet;
          d[k+2]=d[k+2]*(1-wet)+(98+glint)*wet;
        }
        d[k+3]=255*(1-cover*.62);
      }
    }
    if(detailed&&!this.meadow?.naturalWidth){
      // The first draw may beat image decoding. Retain the cover mask so
      // completion never forces another pass through the elevation sampler.
      const alpha=new Uint8ClampedArray(this.size*this.size);
      for(let i=0;i<alpha.length;i++){alpha[i]=d[4*i+3];d[4*i+3]=255;}
      this.pending.set(tex,{img,alpha});
    }
    ctx.putImageData(img,0,0);
    if(marine&&shore){
      const layer=this.composeMeadow(tex,chunk,salt);
      const brush=layer.getContext('2d');
      if(!brush)return layer;
      if(fringe){
        // Continue the same mirrored meadow across the land tile seam.
        ctx.putImageData(fringe,0,0);
        const grass=this.composeMeadow(tex,chunk,salt,false);
        for(let j=0;j<this.size;j++)for(let i=0;i<this.size;i++){
          const u=(i+.5)/this.size,v=(j+.5)/this.size;
          fringe.data[(j*this.size+i)*4+3]=255*(1-smooth(fieldShoreDistance(u,v,bank)/.105));
        }
        ctx.putImageData(fringe,0,0);
        const mask=grass.getContext('2d')!;
        mask.globalCompositeOperation='destination-in';
        mask.drawImage(tex,0,0,256,256);
        brush.drawImage(grass,0,0);
      }
      // Fine sand and broken wave crests on the cached high-resolution
      // layer, registered to the same depth field as the shelf.
      let state=(salt^Math.imul(chunk.x,73856093)^Math.imul(chunk.y,19349663))>>>0;
      const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
      for(let i=0;i<11000;i++){
        const u=rand(),v=rand();
        const coast=fieldShoreDistance(u,v,bank);
        if(coast>.32||coast<rand()*.10)continue;
        const gx=chunk.x+u-.5,gy=chunk.y+v-.5;
        const depth=fieldOceanShoreDepth(u,v,bank,terrainPigment(gx*3,gy*3,salt^791));
        if(depth>.9)continue;
        const crest=Math.abs(depth-.47+terrainPigment(gx*26,gy*26,salt)*.37)<.14;
        brush.fillStyle=crest?'rgba(244,255,238,.76)':rand()<.5?'rgba(73,62,43,.21)':'rgba(255,242,197,.32)';
        brush.fillRect(u*256,v*256,.4+rand()*(crest?2.8:1.3),.45+rand());
      }
      return layer;
    }
    if(marine||(detailed&&this.meadow?.naturalWidth))return this.composeMeadow(tex,chunk,salt);
    if(revised)return tex;
    // Authored brushwork stays inside the cached texture, never 80 repeated
    // V-shaped marks floating above the scene. These are purely pigment.
    let randomSeed=Math.floor(code(seed+':ground:'+chunk.x+':'+chunk.y)*4294967295)||1;
    const rand=()=>{randomSeed^=randomSeed<<13;randomSeed^=randomSeed>>>17;
      randomSeed^=randomSeed<<5;return (randomSeed>>>0)/4294967296;};
    const grass=limit(chunk.grassCoverage01??0);
    const forest=limit(chunk.forestCoverage01??0);
    const rock=limit(chunk.rockCoverage01??0);
    if(water){
      const count=10+Math.floor(rand()*7);
      for(let i=0;i<count;i++){
        const x=rand()*this.size,y=rand()*this.size,w=2+rand()*9;
        const gx=chunk.x+x/this.size-.5,gy=chunk.y+y/this.size-.5;
        if(shore&&fieldOceanShoreDepth(x/this.size,y/this.size,bank,
          terrainPigment(gx*3,gy*3,salt^791))<.6)continue;
        ctx.strokeStyle=`rgba(216, 234, 208, ${(.12+rand()*.15).toFixed(3)})`;
        ctx.lineWidth=.65+rand()*.45;
        ctx.beginPath();ctx.moveTo(x-w*.5,y);
        ctx.quadraticCurveTo(x,y-1.2,x+w*.5,y-.3);ctx.stroke();
      }
    }else{
      // Diffuse meadow patches, with smaller muted plant and earth gestures.
      const patchCount=Math.round(grass*6+forest*6+rock*2);
      for(let i=0;i<patchCount;i++){
        const x=rand()*this.size,y=rand()*this.size,r=4+rand()*11;
        const g=ctx.createRadialGradient(x,y,0,x,y,r);
        const soil=rand()<(rock*.34+.12);
        g.addColorStop(0,soil?'rgba(109,109,80,.12)':'rgba(172,186,109,.18)');
        g.addColorStop(1,'rgba(100,125,80,0)');
        ctx.fillStyle=g;ctx.beginPath();
        ctx.ellipse(x,y,r,r*(.52+rand()*.43),rand()-.5,0,Math.PI*2);
        ctx.fill();
      }
      const clusters=Math.floor(grass*26+forest*19+rock*7);
      for(let i=0;i<clusters;i++){
        const x=2+rand()*(this.size-4),y=2+rand()*(this.size-4);
        const localGrass=rand()<(grass+forest*.20);
        if(localGrass){
          const blades=2+Math.floor(rand()*3);
          const len=1.2+rand()*3.1;
          ctx.fillStyle=rand()<.5?'rgba(190,203,129,.37)':'rgba(48,101,60,.24)';
          for(let n=0;n<blades;n++){
            const dx=(n-(blades-1)/2)*1.7;
            ctx.beginPath();ctx.moveTo(x+dx,y+.8);
            ctx.quadraticCurveTo(x+dx-1,y-len*.65,x+dx+.2,y-len);
            ctx.lineTo(x+dx+.8,y+.7);ctx.closePath();ctx.fill();
          }
        }else if(rock>.17){
          ctx.fillStyle=rand()<.5?'rgba(183,178,143,.34)':'rgba(79,91,76,.28)';
          ctx.beginPath();ctx.moveTo(x-2,y+1);
          ctx.lineTo(x-1,y-1.8);ctx.lineTo(x+2.1,y-1.1);
          ctx.lineTo(x+2.7,y+1);ctx.closePath();ctx.fill();
        }else {
          ctx.strokeStyle='rgba(105,93,64,.22)';ctx.lineWidth=.7;
          ctx.beginPath();ctx.moveTo(x-2,y);
          ctx.quadraticCurveTo(x,y-1.2,x+3,y+.3);ctx.stroke();
        }
      }
      // Leaf litter only where Core records actual forest habitat.
      const litter=Math.floor(forest*27);
      for(let i=0;i<litter;i++){
        const x=rand()*this.size,y=rand()*this.size;
        ctx.fillStyle=rand()<.55?'rgba(169,139,80,.31)':'rgba(114,145,74,.39)';
        ctx.beginPath();ctx.ellipse(x,y,.8+rand()*1.6,.35+rand()*.8,
          rand()*Math.PI,0,Math.PI*2);ctx.fill();
      }
    }
    return tex;
  }
  private textureKeySource?:TerrainWindow['chunks'];
  private textureKeySeed?:string;
  private textureKeys=new WeakMap<TerrainChunk,string>();

  private textureKey(seed:string,chunk:TerrainChunk,lookup:FieldTerrainLookup):string {
    const neighbors=[-1,0,1].flatMap(dy=>[-1,0,1].map(dx=>{
      const c=lookup(chunk.x+dx,chunk.y+dy);
      return c?[
        c.waterKind,c.waterFootprintRadiusCells,c.waterFootprintLinear,c.hasDownstream,c.downstreamChunkX,c.downstreamChunkY,c.elevation01,c.grassCoverage01,c.forestCoverage01,
        c.rockCoverage01,c.wetlandCoverage01,c.shrubCoverage01,
        ...(this.useV4Terrain?[c.biome,c.moisture01,this.elevationKey(c.elevationSamples)]:[]),
      ].join(','):'-';
    }));
    return JSON.stringify([seed,chunk.x,chunk.y,...neighbors]);
  }

  paint(
    ctx:CanvasRenderingContext2D,seed:string,chunk:TerrainChunk,
    lookup:FieldTerrainLookup,project:GroundProject,elev:GroundElevation,
    sourceChunks?:TerrainWindow['chunks'],
  ):boolean {
    if(typeof ctx.drawImage!=='function'||typeof document==='undefined')return false;
    // Do not bake an expensive detailed texture when every mesh vertex
    // lies above or below the viewport. Affine triangles stay inside these bounds.
    if(this.useV4Terrain && ctx.canvas && typeof ctx.transform==='function'){
      let above=true,below=true;
      for(let row=0;row<=meshResolution&&(above||below);row++){
        for(let col=0;col<=meshResolution;col++){
          const u=col/meshResolution,v=row/meshResolution;
          const y=project(chunk.x+u-.5,chunk.y+v-.5,elev(chunk.x,chunk.y,u,v)).y;
          above=above&&y<0;below=below&&y>ctx.canvas.height;
        }
      }
      if(above||below)return true;
    }
    // WorldSession replaces the static array when the observed land changes.
    // Only the field's immutable observation may memoize neighbor signatures.
    let key:string;
    if(sourceChunks){
      if(this.textureKeySource!==sourceChunks||this.textureKeySeed!==seed){
        this.textureKeySource=sourceChunks;
        this.textureKeySeed=seed;
        this.textureKeys=new WeakMap();
      }
      const known=this.textureKeys.get(chunk);
      key=known??this.textureKey(seed,chunk,lookup);
      if(known===undefined)this.textureKeys.set(chunk,key);
    }else key=this.textureKey(seed,chunk,lookup);
    // A decoded sea tile replaces its low-detail fallback on the next draw.
    if(isWater(chunk)&&this.sea?.naturalWidth)key+=this.meadow?.naturalWidth?':sea-grass':':sea';
    if(this.ponds?.naturalWidth&&!chunk.waterFootprintLinear&&chunk.waterFootprintRadiusCells)key+=':pool';
    let image=this.textures.get(key);
    if(image&&this.meadow?.naturalWidth){
      const pending=this.pending.get(image);
      if(pending){
        const {img,alpha}=pending;
        for(let i=0;i<alpha.length;i++)img.data[i*4+3]=alpha[i];
        image.getContext('2d')!.putImageData(img,0,0);
        this.pending.delete(image);
        image=this.composeMeadow(image,chunk,Math.floor(code(seed)*2147483647));
        this.textures.set(key,image);
      }
    }
    if(!image) {
      const created=this.create(seed,chunk,lookup,elev);
      if(!created)return false;
      if(this.textures.size>=this.limit){
        const first=this.textures.keys().next().value;
        if(first)this.textures.delete(first);
      }
      this.textures.set(key,created);image=created;
    }
    if(this.useV4Terrain&&typeof ctx.transform==='function'){
      this.paintMesh(ctx,image,chunk,project,elev);
      if(isWater(chunk)&&this.sea?.naturalWidth&&typeof Path2D==='function'){
        const bank=grainNeighbors.map(([dx,dy])=>{
          const neighbor=lookup(chunk.x+dx,chunk.y+dy);
          return Boolean(neighbor&&!isWater(neighbor));
        });
        const point=(u:number,v:number)=>project(chunk.x+u-.5,chunk.y+v-.5,
          sampleFieldMeshElevation(elev,chunk.x,chunk.y,u,v));
        const key=seed+':surf:'+chunk.x+':'+chunk.y;
        const a=point(.36,.5),b=point(.64,.5),width=b.x-a.x;
        if(width>20){
          // The central patch is beyond even the widest observed shelf.
          const path=new Path2D();
          path.rect(a.x,a.y-width*.24,width,width*.48);
          this.reaches.push({path,a,b,width,phase:code(key),pool:true});
        }
        const stones=this.stones;
        if(stones?.naturalWidth&&width>24&&bank.some(Boolean)){
          for(let i=0;i<128;i++){
            const u=code(key+':u'+(i*391)),v=code(key+':v'+(i*739));
            const d=fieldShoreDistance(u,v,bank);
            if(d<.053||d>.21||Math.min(u,v,1-u,1-v)<.05)continue;
            const {x,y}=point(u,v);
            const w=width*(.07+.24*code(i+':w'+key)),side=stones.naturalWidth/2;
            ctx.drawImage(stones,i%2*side,((i>>1)%2)*side,side,side,x-w*.5,y-w*.72,w,w);
          }
        }
      }
      return true;
    }
    // The ground atlas is one continuous illustrated surface. Previously
    // drawing 16 elevation-shifted rectangles exposed large horizontal
    // gaps between slices. Keep source images contiguous and express real
    // Core relief in a separate, subtle shading layer.
    const p=project(chunk.x-.5,chunk.y-.5,.5);
    const q=project(chunk.x+.5,chunk.y+.5,.5);
    const x0=Math.min(p.x,q.x),y0=Math.min(p.y,q.y);
    const width=Math.abs(q.x-p.x),height=Math.abs(q.y-p.y);
    if(width<.1||height<.1)return false;
    ctx.drawImage(image,x0-.25,y0-.25,width+.5,height+.5);
    if(!this.useV4Terrain&&!isWater(chunk)){
      const meadow=this.meadow;
      if(meadow?.complete && meadow.naturalWidth){
        // Four chunks share one swatch. Reflect adjacent swatches so their
        // edge texels match, including at negative world coordinates.
        const quadrant=(n:number)=>((n%2)+2)%2;
        const flipX=quadrant(Math.floor(chunk.x/2))===1;
        const flipY=quadrant(Math.floor(chunk.y/2))===1;
        const sx=quadrant(chunk.x)^(flipX?1:0);
        const sy=quadrant(chunk.y)^(flipY?1:0);
        const half=meadow.naturalWidth/2;
        ctx.save();
        ctx.translate(x0+(flipX?width:0),y0+(flipY?height:0));
        ctx.scale(flipX?-1:1,flipY?-1:1);
        ctx.globalAlpha=.60;
        ctx.drawImage(meadow,sx*half,sy*half,half,half,0,0,width+.25,height+.25);
        ctx.restore();
      }
      // Only steep, actually observed topography gets a muted ledge cue.
      // These do not create collision, terrain faces or imaginary cliffs.
      for(let y=0;y<4;y++)for(let x=0;x<4;x++){
        const u=x/4,v=y/4,step=.25;
        const a=elev(chunk.x,chunk.y,u,v);
        const b=elev(chunk.x,chunk.y,u+step,v);
        const d=elev(chunk.x,chunk.y,u,v+step);
        const rise=Math.max(Math.abs(a-b),Math.abs(a-d));
        if(rise<=.065)continue;
        const t=Math.min(1,(rise-.065)*6);
        const from=project(chunk.x+u-.5,chunk.y+v+step-.5,.5);
        const to=project(chunk.x+u+step-.5,chunk.y+v+step-.5,.5);
        ctx.beginPath();ctx.moveTo(from.x,from.y);
        ctx.lineTo(to.x,to.y);
        ctx.lineWidth=1+t*2;
        ctx.strokeStyle=`rgba(46, 69, 53, ${(.08+t*.23).toFixed(3)})`;
        ctx.stroke();
      }
    }
    return true;
  }
  private elevationKey(samples:number[]|undefined):string {
    if(!samples)return '';
    const cached=this.elevationKeys.get(samples);
    if(cached!==undefined)return cached;
    const key=samples.join(',');
    this.elevationKeys.set(samples,key);
    return key;
  }

  clear(){this.invalidateProjectedLayer();this.textures.clear();this.textureKeySource=undefined;this.textureKeys=new WeakMap();
    for(const art of [this.meadow,this.plants,this.earth,this.brook,this.stones,this.ponds,this.sea])if(art)art.onload=null;
  }
}

/**
 * Only a Core-observed land/water boundary gets a soft shore highlight.
 * Slight bends stay on the exact boundary; no river, lake or coast is created.
 */
export function paintFieldShore(
 ctx:CanvasRenderingContext2D,chunk:TerrainChunk,lookup:FieldTerrainLookup,
 project:GroundProject,elev:GroundElevation,seed:string,
):void {
  if(!isWater(chunk))return;
  const same=(x:number,y:number)=>{
    const other=lookup(x,y);return other&&isWater(other);
  };
  const sides=[
    {dx:0,dy:-1,from:[0,0],to:[1,0]},
    {dx:1,dy:0,from:[1,0],to:[1,1]},
    {dx:0,dy:1,from:[0,1],to:[1,1]},
    {dx:-1,dy:0,from:[0,0],to:[0,1]},
  ];
  const phase=code(seed+chunk.x+':'+chunk.y)*6.28;
  for(const side of sides){
    const other=lookup(chunk.x+side.dx,chunk.y+side.dy);
    if(!other||same(chunk.x+side.dx,chunk.y+side.dy))continue;
    ctx.beginPath();
    for(let k=0;k<=12;k++){
      const t=k/12;
      const u=side.from[0]*(1-t)+side.to[0]*t;
      const v=side.from[1]*(1-t)+side.to[1]*t;
      const h=elev(chunk.x,chunk.y,u,v);
      const p=project(chunk.x+u-.5,chunk.y+v-.5,h+.002);
      const d=Math.sin(t*11+phase)*.0055;
      if(k===0)ctx.moveTo(p.x,p.y);
      else ctx.lineTo(p.x+(side.dx!==0?d:0),p.y+(side.dy!==0?d:0));
    }
    ctx.strokeStyle='rgba(225,225,181,.46)';ctx.lineWidth=2;
    ctx.stroke();
  }
}
