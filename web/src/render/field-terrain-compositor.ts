import {fieldRadialGroundPigment} from './field-ground-pigment';
import { paintMixedGroundUnderlay } from './field-g02-edge-underlay';
import {FieldG02Ground} from './field-g02-preview';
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

/**
 * Every land pixel is interpolated between the same four authoritative Core
 * chunk centers on both sides of an edge. No rectangle of a single chunk
 * color is allowed. Never interpolate a land pixel into a Core water chunk.
 */
export function fieldWorldGroundColor(
  seed:string,chunkX:number,chunkY:number,u:number,v:number,
  lookup:FieldTerrainLookup,
  palette?:(chunk:TerrainChunk)=>[number,number,number],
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
  const gx=chunkX+u-.5,gy=chunkY+v-.5,phase=code(seed)*17.3;
  const meadow=Math.sin(gx*5.8+phase)*Math.cos(gy*6.3-phase*.7)*.55
    +Math.cos(gx*11.4+gy*8.1+phase)*.22;
  const fiber=Math.sin(gx*84.1+gy*18.3+phase)*Math.cos(gy*79.9-gx*7.4)*.15;
  const amount=water?10:20;
  const variance=(meadow+fiber)*amount;
  // A shoreline is a color transition *on the already authoritative side*
  // of the water/land boundary. It never converts a Core land tile to water.
  const waterNeighbor=[
    {edge:u,found:lookup(chunkX-1,chunkY)},
    {edge:1-u,found:lookup(chunkX+1,chunkY)},
    {edge:v,found:lookup(chunkX,chunkY-1)},
    {edge:1-v,found:lookup(chunkX,chunkY+1)},
  ].filter(e=>e.found&&isWater(e.found)!==water);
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
  const depth=fieldInlandWaterDepth(chunk,u,v);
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
type ProjectedTriangle={x:number;y:number;points:readonly [ProjectedVertex,ProjectedVertex,ProjectedVertex];edgeTexture?:HTMLCanvasElement};

/** Offscreen textures are created once per changed Core snapshot and reused
 * during zoom, pan and animation. Capped for mobile RAM and Canvas2D budget. */
export class FieldTerrainCompositor {
  private meadow?:HTMLImageElement;
  private readonly elevationKeys=new WeakMap<number[],string>();

  private readonly triangles:ProjectedTriangle[]=[];

  private readonly adaptive?:FieldG02Ground;
  private previewDirty=false;
  // Preview only. The released renderer and default review URLs are unchanged.
  readonly stableOffscreenRoots=typeof location!=='undefined'
    &&new URLSearchParams(location.search).get('g02roots')==='1';

  constructor(readonly useV4Terrain=false,adaptivePreview=false,previewCacheChunks=false,
    previewWorker=false,previewBitmap=false,previewQuietMs=0,readonly cacheFlora=false,
    readonly cacheDecor=false,readonly blendMixedEdges=false,readonly radialGround=false,previewStableFaces=false,previewShiftRaster=false,previewDryEdgePrecision=false) {
    if(useV4Terrain&&adaptivePreview)this.adaptive=new FieldG02Ground(previewCacheChunks,previewWorker,previewBitmap,previewQuietMs,previewStableFaces,previewShiftRaster,previewDryEdgePrecision);
  }

  get hasG02Preview(){return !!this.adaptive;}
  previewHeight(chunk:TerrainChunk|undefined,lookup:FieldTerrainLookup,u:number,v:number){
    return this.adaptive?.sample(chunk,lookup,u,v)??null;
  }
  offscreenRootHeight(chunk:TerrainChunk,lookup:FieldTerrainLookup,u:number,v:number){
    return this.stableOffscreenRoots?this.adaptive?.sample(chunk,lookup,u,v,false)??null:null;
  }
  previewOnReady(cb:()=>void){this.adaptive?.onReady(cb);}
  previewStats(){return {enabled:!!this.adaptive,...this.adaptive?.stats,worker:this.adaptive?.workerStats(),faces:this.triangles.length};}
  private decorRevision=0;
  decorationRevision(){return this.decorRevision;}
  requestPreviewRefresh(){this.previewDirty=true;this.decorRevision++;}

  beginFrame(){this.triangles.length=0;this.adaptive?.beginFrame();}

  private projectedLayer?: {
    canvas:HTMLCanvasElement; key:string; chunks:TerrainWindow['chunks']; count:number; view:FieldView;
  };

  paintProjectedLayer(ctx:CanvasRenderingContext2D,view:FieldView,terrain:TerrainWindow,
    draw:(target:CanvasRenderingContext2D)=>number):number {
    const key=JSON.stringify([terrain.worldSeed,view.width,view.height,view.zoom,
      view.centerChunkX,view.centerChunkY,view.panX,view.panZ]);
    this.projectedZoom=view.zoom;
    this.adaptive?.setFrame(key,terrain.chunks);
    const previous=this.projectedLayer;
    if(!this.previewDirty&&previous?.key===key&&previous.chunks===terrain.chunks){
      ctx.drawImage(previous.canvas,0,0);
      return previous.count;
    }
    this.previewDirty=false;
    this.beginFrame();
    this.projectedLayer=undefined;
    if(!this.useV4Terrain||typeof document==='undefined'||typeof ctx.drawImage!=='function')return draw(ctx);
    const canvas=previous?.canvas??document.createElement('canvas');
    canvas.width=view.width;
    canvas.height=view.height;
    const layer=canvas.getContext('2d');
    if(!layer)return draw(ctx);
    const count=draw(layer);
    if(this.blendMixedEdges&&this.adaptive){
      const raster=this.adaptive;
      paintMixedGroundUnderlay(layer,this.triangles,id=>raster.hasRenderedChunk(id));
    }
    this.projectedLayer={canvas,key,chunks:terrain.chunks,count,view:{...view}};
    ctx.drawImage(canvas,0,0);
    return count;
  }

  invalidateProjectedLayer(){
    this.decorRevision++;
    this.beginFrame();
    this.projectedLayer=undefined;
    this.previewDirty=false;
  }

  get hasProjectedMesh(){return this.triangles.length>0;}

  pick(x:number,y:number):GroundScreenPoint|null {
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
      this.triangles.push({x:chunk.x,y:chunk.y,points,edgeTexture:this.blendMixedEdges?image:undefined});
    };
    for(let row=0;row<meshResolution;row++)for(let col=0;col<meshResolution;col++){
      const i=row*(meshResolution+1)+col;
      const a=vertices[i],b=vertices[i+1],d=vertices[i+meshResolution+1],c=vertices[i+meshResolution+2];
      paintTriangle([a,b,c]);
      paintTriangle([a,c,d]);
    }
  }

  warm(onReady:()=>void){
    if(this.useV4Terrain || this.meadow || typeof Image==='undefined')return;
    const image=new Image();
    image.onload=onReady;
    this.meadow=image;
    image.src=new URL('field/meadow-floor.webp',document.baseURI).toString();
  }

  private readonly textures=new Map<string,HTMLCanvasElement>();
  private readonly limit=112;
  private readonly size=80;
  private readonly substrateArtwork=typeof location!=='undefined'
    &&new URLSearchParams(location.search).get('g02substrate')==='1';

  private readonly slopeMaterials=typeof location!=='undefined'
    &&new URLSearchParams(location.search).get('g02slopeMaterials')==='1';
  private slopeMaterialMarks=0;
  private projectedZoom=0;
  private create(seed:string,chunk:TerrainChunk,lookup:FieldTerrainLookup,elev:GroundElevation,radial:boolean){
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
    const shore=bank.some(Boolean);
    const landTiles=shore?offsets.filter((_,index)=>bank[index]):[];
    const salt=Math.floor(code(seed)*2147483647);
    // Preserve stock pigment close to a wet footprint, including a diagonal
    // border. All continuous noise is evaluated in absolute world UVs.
    const artSubstrate=this.hasG02Preview&&revised
      &&chunk.waterKind==='None'&&!chunk.waterFootprintLinear&&!(Number(chunk.waterFootprintRadiusCells)>0)
      &&this.substrateArtwork;
    const artSlope=this.hasG02Preview&&revised&&this.slopeMaterials
      &&chunk.waterKind==='None'&&!chunk.waterFootprintLinear&&!(Number(chunk.waterFootprintRadiusCells)>0);
    const protectedTiles=radial||artSubstrate||artSlope?offsets.filter(([dx,dy])=>{
      const c=lookup(chunk.x+dx,chunk.y+dy);
      return !c||c.waterKind!=='None'||c.waterFootprintLinear||Number(c.waterFootprintRadiusCells)>0;
    }):[];
    // Bilinear across authoritative adjacent observations. A dry corner
    // cannot pull substrate from an ocean or a missing chunk.
    const coverAt=(wx:number,wy:number)=>{
      const x0=Math.floor(wx),y0=Math.floor(wy),u=wx-x0,v=wy-y0;
      const c=(x:number,y:number)=>{const n=lookup(x,y);return n&&n.waterKind==='None'?n:chunk;};
      const[a,b,c0,d]=[c(x0,y0),c(x0+1,y0),c(x0,y0+1),c(x0+1,y0+1)];
      const blend=(k:'rockCoverage01'|'forestCoverage01'|'grassCoverage01')=>
        ((a[k]??0)*(1-u)+(b[k]??0)*u)*(1-v)+((c0[k]??0)*(1-u)+(d[k]??0)*u)*v;
      return [blend('rockCoverage01'),blend('forestCoverage01'),blend('grassCoverage01')];
    };
    const mineral=new Float32Array(81),duff=new Float32Array(81),leaves=new Float32Array(81);
    if(artSubstrate)for(let j=0;j<=8;j++)for(let i=0;i<=8;i++){
      const x=chunk.x+i/8-.5,y=chunk.y+j/8-.5,k=j*9+i;
      const [r,f,g]=coverAt(x,y),surface=terrainPigment(x*3.05,y*3.05,salt^8923);
      mineral[k]=smooth((r+.19*surface-.25)/.36);
      duff[k]=smooth((f+.12*surface-.18)/.32)*(1-mineral[k]*.58);
      leaves[k]=smooth((g-.28)/.50)*(1-duff[k]*.74);
    }
    // Material is an interpretation of observed surface cover and real
    // relief, not an addition to geometry or a new resource patch.
    let surfaceBands:{rock:Float32Array;soil:Float32Array}|undefined;
    if(artSlope){
      surfaceBands={rock:new Float32Array(81),soil:new Float32Array(81)};
      const height=(x:number,y:number)=>{
        const cx=Math.floor(x+.5),cy=Math.floor(y+.5),c=lookup(cx,cy);
        if(!c||c.waterKind!=='None'||c.waterFootprintLinear||Number(c.waterFootprintRadiusCells)>0)return;
        const h=elev(cx,cy,x-cx+.5,y-cy+.5);return Number.isFinite(h)?h:undefined;
      };
      const span=.1875;
      for(let j=0;j<=8;j++)for(let i=0;i<=8;i++){
        const x=chunk.x+i/8-.5,y=chunk.y+j/8-.5,k=j*9+i;
        const h=height(x,y),left=height(x-span,y),right=height(x+span,y);
        const top=height(x,y-span),bottom=height(x,y+span);
        if(h===undefined||left===undefined||right===undefined||top===undefined||bottom===undefined)continue;
        const grade=Math.hypot(right-left,bottom-top)/(2*span);
        const depression=(left+right+top+bottom)*.25-h;
        const [rock,forest,grass]=coverAt(x,y);
        const exposure=smooth((rock-.17)/.43)*smooth((grade-.048)/.15);
        const retention=smooth((depression-.0015)/.012)*smooth((forest+.34*grass-.16)/.47);
        surfaceBands.rock[k]=exposure;
        surfaceBands.soil[k]=retention*(1-exposure*.86);
      }
    }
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
    for(let j=0;j<this.size;j++)for(let i=0;i<this.size;i++){
      const u=(i+.5)/this.size,v=(j+.5)/this.size;
      const [r,g,b]=fieldWorldGroundColor(seed,chunk.x,chunk.y,u,v,lookup,readPalette);
      const k=(j*this.size+i)*4;
      const x=Math.floor(u*8),y=Math.floor(v*8),fx=u*8-x,fy=v*8-y;
      const n=y*9+x;
      const light=(relief[n]*(1-fx)+relief[n+1]*fx)*(1-fy)
        +(relief[n+9]*(1-fx)+relief[n+10]*fx)*fy;
      const gx=chunk.x+u-.5,gy=chunk.y+v-.5;
      const stock=revised
        ? 23*terrainPigment(gx*2.6,gy*2.6,salt)
          +15*terrainPigment(gx*10,gy*10,salt^117)
          +8*terrainPigment(gx*41,gy*41,salt^901)
        : 0;
      let pigment=stock;
      if(radial){
        let exposure=1;
        for(const [dx,dy] of protectedTiles){
          const qx=limit(u-dx)+dx,qy=limit(v-dy)+dy;
          exposure=Math.min(exposure,smooth((Math.hypot(u-qx,v-qy)-.035)/.14));
        }
        if(exposure>0){
          const broad=fieldRadialGroundPigment((gx*.868+gy*.496)*5.2,(gy*.868-gx*.496)*5.2,salt);
          const medium=fieldRadialGroundPigment((gx*.545-gy*.839)*18,(gy*.545+gx*.839)*18,salt^117);
          pigment=stock*(1-exposure)+(32*broad+19*medium+5*terrainPigment(gx*42,gy*42,salt^901))*exposure;
        }
      }
      let artR=0,artG=0,artB=0;
      if(artSubstrate){
        let margin=1;
        for(const [dx,dy] of protectedTiles){
          const qx=limit(u-dx)+dx,qy=limit(v-dy)+dy;
          margin=Math.min(margin,smooth((Math.hypot(u-qx,v-qy)-.16)/.46));
        }
        const read=(v:Float32Array)=>(v[n]*(1-fx)+v[n+1]*fx)*(1-fy)+(v[n+9]*(1-fx)+v[n+10]*fx)*fy;
        const rock=read(mineral),forest=read(duff),grass=read(leaves);
        const twist=terrainPigment(gx*1.1,gy*1.1,salt^567)*.14;
        // Mineral = broken matrix grains. Leaf litter = irregular brush
        // fragments. Grass = narrow directional marks. This is not an
        // extra prop and cannot put a rock/grass silhouette off the mesh.
        const grain=terrainPigment((gx+twist)*21,(gy-twist)*25,salt^8820);
        const cleft=smooth((grain+.085)/.09)-smooth((grain-.14)/.16);
        const darkCell=terrainPigment(gx*6.4+gy*.77,gy*9.1,salt^55);
        const flakes=smooth((terrainPigment(gx*35,gy*26,salt^710)+.11)/.19)-.50;
        const blade=terrainPigment(gx*46+gy*15,gy*15,salt^308);
        const smoke=terrainPigment(gx*9,gy*7,salt^913);
        const stone=rock*(.53+.47*smooth((darkCell+.34)/.50));
        const litter=forest*(.48+.52*smooth((smoke+.27)/.52));
        pigment*=1-margin*Math.max(stone,litter)*.66;
        artR=margin*(stone*(30+28*grain-15*cleft)+litter*(12+23*flakes)+grass*(9*blade));
        artG=margin*(stone*(19+24*grain-12*cleft)+litter*(-5+18*flakes)+grass*(12*blade));
        artB=margin*(stone*(15+17*grain-9*cleft)+litter*(-8+11*flakes)+grass*(5*blade));
      }
      if(surfaceBands){
        let protectedFade=1;
        for(const [dx,dy] of protectedTiles){
          const qx=limit(u-dx)+dx,qy=limit(v-dy)+dy;
          protectedFade=Math.min(protectedFade,smooth((Math.hypot(u-qx,v-qy)-.16)/.33));
        }
        const blend=(f:Float32Array)=>(f[n]*(1-fx)+f[n+1]*fx)*(1-fy)
          +(f[n+9]*(1-fx)+f[n+10]*fx)*fy;
        const stone=blend(surfaceBands.rock)*protectedFade,loam=blend(surfaceBands.soil)*protectedFade;
        if(stone+loam>0){
          // Globally continuous, warped pigment breaks up the surface
          // without a hard contour stripe or a repeating per-chunk stamp.
          const warp=terrainPigment(gx*2.7,gy*2.7,salt^439);
          const grain=terrainPigment((gx+warp*.22)*32,(gy-warp*.17)*25,salt^4037);
          const fleck=terrainPigment((gx*.82+gy*.57)*53,(gy*.82-gx*.57)*43,salt^7105);
          pigment*=1-.38*Math.max(stone,loam);
          artR+=stone*(19+22*grain+11*fleck)+loam*(15+23*grain);
          artG+=stone*(8+21*grain+9*fleck)+loam*(-12+13*grain);
          artB+=stone*(6+26*grain+6*fleck)+loam*(-16+9*grain);
        }
      }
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
      d[k]=(r+light+pigment+artR)*waterWeight+bankR*silt;
      d[k+1]=(g+light+pigment*.87+artG)*waterWeight+bankG*silt;
      d[k+2]=(b+light*.8+pigment*.65+artB)*waterWeight+bankB*silt;
      d[k+3]=255;
    }
    ctx.putImageData(img,0,0);
    if(surfaceBands&&this.slopeMaterialMarks<96){
      const strength=Math.max(...surfaceBands.rock,...surfaceBands.soil);
      if(strength>0){this.slopeMaterialMarks++;performance.mark('g02-observed-substrate',{detail:{strength}});}
    }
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
  paint(
    ctx:CanvasRenderingContext2D,seed:string,chunk:TerrainChunk,
    lookup:FieldTerrainLookup,project:GroundProject,elev:GroundElevation,affineViewport=false,
  ):boolean {
    if(typeof ctx.drawImage!=='function'||typeof document==='undefined')return false;
    if(affineViewport&&typeof ctx.transform==='function'&&
      this.adaptive?.outsideAffineViewport(chunk,lookup,ctx.canvas.width,ctx.canvas.height,project))return true;
    const neighbors=[-1,0,1].flatMap(dy=>[-1,0,1].map(dx=>{
      const c=lookup(chunk.x+dx,chunk.y+dy);
      return c?[
        c.waterKind,c.waterFootprintRadiusCells,c.waterFootprintLinear,c.hasDownstream,c.downstreamChunkX,c.downstreamChunkY,c.elevation01,c.grassCoverage01,c.forestCoverage01,
        c.rockCoverage01,c.wetlandCoverage01,c.shrubCoverage01,
        ...(this.useV4Terrain?[c.biome,c.moisture01,this.elevationKey(c.elevationSamples)]:[]),
      ].join(','):'-';
    }));
    const radial=this.radialGround&&this.hasG02Preview&&this.projectedZoom>=2.3
      &&chunk.waterKind==='None'&&!chunk.waterFootprintLinear&&!(Number(chunk.waterFootprintRadiusCells)>0);
    const key=JSON.stringify([seed,chunk.x,chunk.y,...neighbors,radial]);
    let image=this.textures.get(key);
    if(!image) {
      const created=this.create(seed,chunk,lookup,elev,radial);
      if(!created)return false;
      if(this.textures.size>=this.limit){
        const first=this.textures.keys().next().value;
        if(first)this.textures.delete(first);
      }
      this.textures.set(key,created);image=created;
    }
    if(this.useV4Terrain&&typeof ctx.transform==='function'){
      if(this.adaptive?.paint(ctx,image,chunk,project,lookup,face=>{
        const [a,b,c]=face.world,[x,y,z]=face.points;
        this.triangles.push({x:chunk.x,y:chunk.y,points:[
          {screen:x,u:a.u,v:a.v},{screen:y,u:b.u,v:b.v},{screen:z,u:c.u,v:c.v}]});
      }))return true;
      this.paintMesh(ctx,image,chunk,project,elev);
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

  clear(){this.invalidateProjectedLayer();this.adaptive?.dispose();this.textures.clear();if(this.meadow)this.meadow.onload=null;}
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
