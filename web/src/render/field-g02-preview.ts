import {fieldExactRasterPlacement} from './field-g02-exact-raster';
import {FieldG02WorkerQueue} from './field-g02-worker-queue';
import type {TerrainChunk} from '../runtime/core-types';
import {createFieldProjection,type FieldView} from './field-projection';

export function fieldG02Flags(search:string) {
 const q=new URLSearchParams(search);
 const enabled=q.get('terrain')==='adaptive-g02';
 const worker=enabled&&q.get('g02raster')==='worker';
 return {enabled,worker,cacheChunks:enabled&&q.get('g02pan')==='chunks',
   cacheFlora:enabled&&q.get('g02flora')==='cache',
   fitDistantCanopies:enabled&&['fit','dry-fit'].includes(q.get('g02canopy')??''),
   guardCanopyWater:enabled&&q.get('g02canopy')==='dry-fit',
   bitmap:worker&&q.get('g02bitmap')==='1',
   stablePendingFaces:worker&&q.get('g02stable')==='1',
   dryEdgePrecision:enabled&&q.get('g02dryedge')==='1',
   shiftPendingRaster:worker&&q.get('g02stable')==='1'&&q.get('g02shiftraster')==='1',
   quietMs:worker&&q.get('g02debounce')==='1'?100:0};
}
/** Review switches: neither changes the regular Field view. */
export function fieldG02MotionFlags(search:string):{intervalMs:30|100;cacheDecor:boolean} {
 const q=new URLSearchParams(search);
 const enabled=q.get('terrain')==='adaptive-g02';
 return {intervalMs:enabled&&q.get('g02motion')==='fast'?30:100,
   cacheDecor:enabled&&q.get('g02decor')==='cache'};
}
export function fieldG02EdgeUnderlay(search:string):boolean{
 const q=new URLSearchParams(search);
 return q.get('terrain')==='adaptive-g02'&&q.get('g02seam')==='underlay';
}
/** Change the observed tree's draw bounds without changing its root. */
export function fieldG02CanopyScale(enabled:boolean,zoom:number):number{
 return enabled&&Number.isFinite(zoom)
  ?Math.max(.64,Math.min(1,.64+.36*(zoom-.88)/.40)):1;
}
/** Only open a far canopy where standing water, channels and wetlands
 * cannot be uncovered around its original root. World-edge gaps are unknown. */
export function fieldG02DryCanopyWeight(
 x:number,y:number,lookup:(x:number,y:number)=>TerrainChunk|undefined
):number{
 let weight=1;
 for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
  const c=lookup(x+dx,y+dy);
  if(!c||!c.waterKind)return 0;
  if(c.waterKind==='None'&&!((c.waterFootprintRadiusCells??0)>0)&&!((c.wetlandCoverage01??0)>=.35))continue;
  if(Math.max(Math.abs(dx),Math.abs(dy))<=1)return 0;
  weight=.5;
 }
 return weight;
}
export function fieldG02DisplayView(view:FieldView){
 const p=createFieldProjection(view),x=(view.panX??0)/8,z=(view.panZ??0)/8;
 const sx=Math.round(x*p.tile),sy=Math.round(z*p.tile*p.depth);
 return {...view,panX:sx/p.tile*8,panZ:sy/(p.tile*p.depth)*8};
}
type Vertex={u:number;v:number;h:number};
export type FieldPreviewFace=readonly [Vertex,Vertex,Vertex];
type Point={x:number;y:number};
type Project=(x:number,y:number,h:number)=>Point;
type MeshBounds=readonly [minU:number,minV:number,minH:number,maxU:number,maxV:number,maxH:number];

/** Only for the affine field projection. Uncertain or edge-touching meshes
 * fall through to normal drawing, including its hit-testing path. */
export function fieldMeshOutsideViewport(
 bounds:MeshBounds,chunkX:number,chunkY:number,width:number,height:number,project:Project,
):boolean{
 if(![chunkX,chunkY,width,height,...bounds].every(Number.isFinite)||width<=0||height<=0)return false;
 const [u0,v0,h0,u1,v1,h1]=bounds;
 if(u0>u1||v0>v1||h0>h1)return false;
 let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
 for(const u of [u0,u1])for(const v of [v0,v1])for(const h of [h0,h1]){
  const p=project(chunkX+u-.5,chunkY+v-.5,h);
  if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return false;
  left=Math.min(left,p.x);top=Math.min(top,p.y);
  right=Math.max(right,p.x);bottom=Math.max(bottom,p.y);
 }
 return right<-.5||bottom<-.5||left>width+.5||top>height+.5;
}

type PixelFace={world:FieldPreviewFace;points:readonly [Point,Point,Point];area:number};
export type PreviewLookup=(x:number,y:number)=>TerrainChunk|undefined;
const stride=4,side=16;
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
const clamp=(x:number,a=0,b=1)=>Math.min(b,Math.max(a,x));
const cross=(a:Point,b:Point,c:Point)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
function sampleFieldFace(point:Point,[a,b,c]:FieldPreviewFace):number|null{
 const pa={x:a.u,y:a.v},pb={x:b.u,y:b.v},pc={x:c.u,y:c.v};
 const area=cross(pa,pb,pc),u=cross(point,pb,pc)/area,v=cross(pa,point,pc)/area,w=1-u-v;
 return Math.min(u,v,w)>=-1e-9?u*a.h+v*b.h+w*c.h:null;
}
const key=(a:number,b:number,c:number,d:number)=>[a+':'+b,c+':'+d].sort().join('|');
const sides=(x:number,y:number)=>[[x,y,x+4,y],[x+4,y,x+4,y+4],[x+4,y+4,x,y+4],[x,y+4,x,y]];
function valid(c:TerrainChunk|undefined):c is TerrainChunk&{elevationSamples:number[]}{
 return c?.waterKind==='None'&&!c.waterFootprintLinear&&!(Number(c.waterFootprintRadiusCells)>0)
  &&c.elevationSamples?.length===289&&c.elevationSamples.every(Number.isFinite);
}
export class FieldG02Ground {
 private readonly meshes=new WeakMap<number[],Map<number,{list:FieldPreviewFace[];blocks:FieldPreviewFace[][]}>>();
 private readonly sources=new WeakMap<HTMLCanvasElement,ImageData>();
 private readonly bounds=new WeakMap<FieldPreviewFace[],MeshBounds>();
 private readonly checked=new WeakMap<TerrainChunk,boolean>();
 private readonly eligibles=new WeakMap<TerrainChunk,{lookup:PreviewLookup;mask:number|null;dryEdges:number}>();
 private scratch?:HTMLCanvasElement;
 private readonly cached=new Map<string,{canvas:HTMLCanvasElement|ImageBitmap;x:number;y:number;pixel:Point;axes:number[];image:HTMLCanvasElement;mesh:FieldPreviewFace[]}>();
 private bytes=0;
 private readonly byteLimit=32*1024*1024;
 // Review only; both entries still share the original 32 MiB LRU.
 private readonly revisitPose=typeof location!=='undefined'
   &&new URLSearchParams(location.search).get('g02revisit')==='1';
 private transientHits=0;
 private readonly pendingPattern=typeof location!=='undefined'
   &&new URLSearchParams(location.search).get('g02pendingpattern')==='edge';
 private readonly patterns=new Map<HTMLCanvasElement,{texture:HTMLCanvasElement;pattern:CanvasPattern;bytes:number}>();
 private patternBytes=0;
 private readonly patternLimit=2*1024*1024;
 private patternCalls=0;
 private readonly pipe?:FieldG02WorkerQueue;
 private readonly rendered=new Set<string>();
 private readonly objects=new WeakMap<object,number>();
 private nextObject=0;
 constructor(private readonly cacheChunks=false,worker=false,private readonly preferBitmap=false,quietMs=0,private readonly stablePendingFaces=false,private readonly shiftPendingRaster=false,private readonly dryEdgePrecision=false) {
   if(worker)this.pipe=new FieldG02WorkerQueue(quietMs);
 }
 setFrame(pose:string,revision:object){this.pipe?.setFrame(pose,revision);}
 onReady(cb:()=>void){this.pipe?.connect(cb);}
 workerStats(){return this.pipe?.stats()??null;}
 hasRenderedChunk(id:string){return this.rendered.has(id);}
 private release(c:HTMLCanvasElement|ImageBitmap){if('close' in c)c.close();else{c.width=c.height=0;}}
 private identify(o:object){let v=this.objects.get(o);if(v===undefined){v=++this.nextObject;this.objects.set(o,v);}return v;}

 clearChunkCache(){
  for(const v of this.cached.values())this.release(v.canvas);
  this.cached.clear();this.bytes=0;this.patterns.clear();this.patternBytes=0;
 }
 private forget(k:string){
  const a=this.cached.get(k);if(!a)return;
  this.bytes-=a.canvas.width*a.canvas.height*4;this.release(a.canvas);this.cached.delete(k);
 }
 stats={calls:0,triangles:0,pixels:0,rejected:0,chunkHits:0,chunkBuilds:0,cachedBytes:0,meshMs:0,textureMs:0,projectMs:0,rasterMs:0,commitMs:0,pendingCalls:0,pendingFaces:0,pendingMs:0,shiftCalls:0,shiftFaces:0,shiftMs:0};
 beginFrame(){this.rendered.clear();this.stats={calls:0,triangles:0,pixels:0,rejected:0,chunkHits:0,chunkBuilds:0,cachedBytes:0,meshMs:0,textureMs:0,projectMs:0,rasterMs:0,commitMs:0,pendingCalls:0,pendingFaces:0,pendingMs:0,shiftCalls:0,shiftFaces:0,shiftMs:0};}
 private valid(c:TerrainChunk|undefined){
  if(!c)return false;
  const old=this.checked.get(c);if(old!==undefined)return old;
  const ok=valid(c);this.checked.set(c,ok);return ok;
 }
 // Keep the four-sample baseline on wet, incomplete or disagreeing
 // borders. A more detailed border is allowed only if both mesh owners can
 // independently build exactly the same border from real Core heights.
 private resolveDryEdges(c:TerrainChunk,lookup:PreviewLookup):number{
  const raw=c.elevationSamples;
  if(!raw)return 0;
  let flags=0;
  for(const [dx,dy,bit] of [[-1,0,1],[1,0,2],[0,-1,4],[0,1,8]] as const){
   const neighbor=lookup(c.x+dx,c.y+dy),other=neighbor?.elevationSamples;
   if(!neighbor||!this.valid(neighbor)||!other)continue;
   let allDry=true;
   for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
    if(!this.valid(lookup(neighbor.x+x,neighbor.y+y)))allDry=false;
   }
   if(!allDry)continue;
   let agree=true;
   for(let i=0;i<=16;i++){
    const a=dx?i*17+(dx>0?16:0):(dy>0?272:0)+i;
    const b=dx?i*17+(dx>0?0:16):(dy>0?0:272)+i;
    if(raw[a]!==other[b]){agree=false;break;}
   }
   if(agree)flags|=bit;
  }
  return flags;
 }
 private meshFor(c:TerrainChunk,lookup:PreviewLookup){
  const prev=this.eligibles.get(c);
  if(prev?.lookup!==lookup){
   let mask:number|null=this.valid(c)?0:null;
   for(let j=0;j<3;j++)for(let i=0;i<3;i++){
    const q=lookup(c.x+i-1,c.y+j-1);
    if(!q||q.elevationSamples?.length!==289)mask=null;
    else if(mask!==null&&!this.valid(q))mask|=1<<(j*3+i);
   }
   const dryEdges=this.dryEdgePrecision&&mask===0?this.resolveDryEdges(c,lookup):0;
   this.eligibles.set(c,{lookup,mask,dryEdges});
  }
  const eligibility=this.eligibles.get(c);
  const mask=eligibility?.mask,dryEdges=eligibility?.dryEdges??0;
  if(mask==null||!c.elevationSamples)return null;
  const raw=c.elevationSamples;
  const pool=this.meshes.get(raw)??new Map<number,{list:FieldPreviewFace[];blocks:FieldPreviewFace[][]}>();
  const meshKey=mask|(dryEdges<<9);
  const saved=pool.get(meshKey);if(saved)return saved;
  const at=(x:number,y:number)=>raw[y*17+x];
  // Far edges use the same quarter-span linear geometry as the original
  // field. The display may split those spans but must not open a wet seam.
  const h=(x:number,y:number)=>{
   if(x===0||x===side){if(dryEdges&(x===0?1:2))return at(x,y);const k=Math.min(12,Math.floor(y/stride)*stride);return lerp(at(x,k),at(x,k+4),(y-k)/4);}
   if(y===0||y===side){if(dryEdges&(y===0?4:8))return at(x,y);const k=Math.min(12,Math.floor(x/stride)*stride);return lerp(at(k,y),at(k+4,y),(x-k)/4);}
   return at(x,y);
  };
  const tasks:{x:number;y:number;refine:boolean}[]=[], edges=new Set<string>();
  for(let y=0;y<side;y+=4)for(let x=0;x<side;x+=4){
   const [a,b,c,d]=[h(x,y),h(x+4,y),h(x+4,y+4),h(x,y+4)];
   let refine=false;
   for(let j=0;j<=4;j++)for(let i=0;i<=4;i++){
    const u=i/4,v=j/4,q=u>=v?a*(1-u)+b*(u-v)+c*v:a*(1-v)+d*(v-u)+c*u;
    if(Math.abs(h(x+i,y+j)-q)>.0015)refine=true;
   }
   // Wet neighbors get the original geometry for the entire adjacent
   // quarter; preserve both shore and existing water-layer order.
   if((x===0&&(mask&8))||(x===12&&(mask&32))||(y===0&&(mask&2))||(y===12&&(mask&128))||
      (x===0&&y===0&&(mask&1))||(x===12&&y===0&&(mask&4))||
      (x===0&&y===12&&(mask&64))||(x===12&&y===12&&(mask&256)))
     refine=false;
   if((x===0&&(dryEdges&1))||(x===12&&(dryEdges&2))||
      (y===0&&(dryEdges&4))||(y===12&&(dryEdges&8)))refine=true;
   if(refine)for(const [a,b,c,d] of sides(x,y))edges.add(key(a,b,c,d));
   tasks.push({x,y,refine});
  }
  const protectedCell=(x:number,y:number)=>Boolean((x===0&&(mask&8))||(x===12&&(mask&32))
    ||(y===0&&(mask&2))||(y===12&&(mask&128))||(x===0&&y===0&&(mask&1))||
      (x===12&&y===0&&(mask&4))||(x===0&&y===12&&(mask&64))||(x===12&&y===12&&(mask&256)));
  const stripHeight=(x:number,y:number)=>{
   // A border vertex used by both a protected and an adaptive cell uses the
   // common quarter plane. Interior points not touching that strip use Core.
   for(const cy of [Math.min(12,Math.floor(y/4)*4),Math.floor((y-1)/4)*4])
    for(const cx of [Math.min(12,Math.floor(x/4)*4),Math.floor((x-1)/4)*4]){
    if(cx<0||cy<0||cx>12||cy>12||x<cx||x>cx+4||y<cy||y>cy+4||!protectedCell(cx,cy))continue;
    const u=(x-cx)/4,v=(y-cy)/4,a=h(cx,cy),b=h(cx+4,cy),c=h(cx+4,cy+4),d=h(cx,cy+4);
    return u>=v?a*(1-u)+b*(u-v)+c*v:a*(1-v)+d*(v-u)+c*u;
   }
   return h(x,y);
  };
  // Shared read-only lattice points: adjacent faces used to reconstruct the
  // same protected elevation independently up to six times on a cold mesh.
  const points: (Vertex|undefined)[]=new Array((side+1)*(side+1));
  const point=(x:number,y:number):Vertex=>{
   const index=y*(side+1)+x;
   return points[index]??={u:x/side,v:y/side,h:stripHeight(x,y)};
  };
  const list:FieldPreviewFace[]=[],blocks:FieldPreviewFace[][]=[];
  for(const {x,y,refine} of tasks){
   const faces:FieldPreviewFace[]=[];
   function square(x:number,y:number,n:number){
    const a=point(x,y),b=point(x+n,y),c=point(x+n,y+n),d=point(x,y+n);
    faces.push([a,b,c],[a,c,d]);
   }
   if(refine)for(let j=0;j<4;j++)for(let i=0;i<4;i++)square(x+i,y+j,1);
   else if(sides(x,y).some(([a,b,c,d])=>edges.has(key(a,b,c,d)))){
    const rim:Vertex[]=[];
    for(const [a,b,c,d] of sides(x,y)){
     rim.push(point(a,b));
     if(edges.has(key(a,b,c,d)))for(let i=1;i<4;i++)rim.push(point(lerp(a,c,i/4),lerp(b,d,i/4)));
    }
    const middle=point(x+2,y+2);
    for(let i=0;i<rim.length;i++)faces.push([middle,rim[i],rim[(i+1)%rim.length]]);
   }else square(x,y,4);
   blocks.push(faces);list.push(...faces);
  }
  const result={list,blocks};pool.set(meshKey,result);this.meshes.set(raw,pool);return result;
 }
 sample(c:TerrainChunk|undefined,lookup:PreviewLookup,u:number,v:number,requirePaint=true):number|null{
  // The positions depend on what the current frame actually drew, not on
  // whether a Worker or the synchronous raster was used to prepare it.
  if(!c||(requirePaint&&!this.rendered.has(c.x+':'+c.y)))return null;
  const m=this.meshFor(c,lookup);if(!m)return null;
  const x=clamp(u),y=clamp(v),i=Math.min(3,Math.floor(x*4)),j=Math.min(3,Math.floor(y*4));
  const faces=m.blocks[j*4+i];
  const point={x,y};
  // Only a fully refined quarter has sixteen cells emitted row first,
  // each with its two triangles in square() order. Keep the original scan
  // in the edge/diagonal tolerance band and for every mixed or coarse mesh.
  if(faces.length===32){
   const fx=x*side-i*4,fy=y*side-j*4;
   const col=Math.floor(fx),row=Math.floor(fy),s=fx-col,t=fy-row;
   const safe=1e-6;
   if(col>=0&&col<4&&row>=0&&row<4&&s>safe&&t>safe&&s<1-safe&&t<1-safe&&Math.abs(s-t)>safe){
    const h=sampleFieldFace(point,faces[(row*4+col)*2+(s>t?0:1)]);
    if(h!==null)return h;
   }
  }
  for(const face of faces){
   const h=sampleFieldFace(point,face);
   if(h!==null)return h;
  }
  return null;
 }
 outsideAffineViewport(chunk:TerrainChunk,lookup:PreviewLookup,width:number,height:number,project:Project){
  const mesh=this.meshFor(chunk,lookup);
  if(!mesh?.list.length)return false;
  let bounds=this.bounds.get(mesh.list);
  if(!bounds){
   let u0=Infinity,v0=Infinity,h0=Infinity,u1=-Infinity,v1=-Infinity,h1=-Infinity;
   for(const face of mesh.list)for(const {u,v,h} of face){
    u0=Math.min(u0,u);v0=Math.min(v0,v);h0=Math.min(h0,h);
    u1=Math.max(u1,u);v1=Math.max(v1,v);h1=Math.max(h1,h);
   }
   bounds=[u0,v0,h0,u1,v1,h1];
   this.bounds.set(mesh.list,bounds);
  }
  return fieldMeshOutsideViewport(bounds,chunk.x,chunk.y,width,height,project);
 }
 private paddedTerrainPattern(ctx:CanvasRenderingContext2D,image:HTMLCanvasElement){
  const existing=this.patterns.get(image);
  if(existing){this.patterns.delete(image);this.patterns.set(image,existing);return existing.pattern;}
  const w=image.width,h=image.height,p=2,bytes=(w+2*p)*(h+2*p)*4;
  if(bytes>this.patternLimit)return;
  const texture=document.createElement('canvas');texture.width=w+2*p;texture.height=h+2*p;
  const g=texture.getContext('2d');if(!g)return;
  g.imageSmoothingEnabled=false;
  g.drawImage(image,p,p);
  for(const [x,s] of [[0,0],[p+w,w-1]]){
   g.drawImage(image,s,0,1,h,x,p,p,h);
   for(const [y,v] of [[0,0],[p+h,h-1]])g.drawImage(image,s,v,1,1,x,y,p,p);
  }
  g.drawImage(image,0,0,w,1,p,0,w,p);
  g.drawImage(image,0,h-1,w,1,p,p+h,w,p);
  const pattern=ctx.createPattern(texture,'no-repeat');if(!pattern)return;
  while(this.patterns.size>=64||this.patternBytes+bytes>this.patternLimit){
   const first=this.patterns.keys().next().value;if(!first)break;
   const old=this.patterns.get(first)!;
   this.patterns.delete(first);this.patternBytes-=old.bytes;
  }
  this.patterns.set(image,{texture,pattern,bytes});this.patternBytes+=bytes;
  return pattern;
 }
 private paintPendingFaces(ctx:CanvasRenderingContext2D,image:HTMLCanvasElement,projected:readonly PixelFace[],dry=false) {
  const t0=performance.now();
  const pattern=dry&&this.pendingPattern&&typeof DOMMatrix!=='undefined'&&image.width>0&&image.height>0
   ?this.paddedTerrainPattern(ctx,image):undefined;
  const oldFill=pattern?ctx.fillStyle:null;
  const matrix=pattern?new DOMMatrix():null;
  if(pattern)ctx.fillStyle=pattern;
  let drawnByPattern=0;
  for(const f of projected){
   const [A,B,C]=f.world,[a,b,c]=f.points;
   const u=B.u-A.u,v=B.v-A.v,U=C.u-A.u,V=C.v-A.v;
   const det=u*V-v*U;
   if(!Number.isFinite(det)||Math.abs(det)<1e-9)continue;
   const x=b.x-a.x,y=b.y-a.y,X=c.x-a.x,Y=c.y-a.y;
   const ax=(x*V-X*v)/det,ay=(y*V-Y*v)/det,bx=(X*u-x*U)/det,by=(Y*u-y*U)/det;
   const tx=a.x-ax*A.u-bx*A.v,ty=a.y-ay*A.u-by*A.v;
   if(!pattern)ctx.save();
   ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);ctx.closePath();
   if(pattern&&matrix){
    matrix.a=ax/image.width;matrix.b=ay/image.width;matrix.c=bx/image.height;matrix.d=by/image.height;
    matrix.e=tx-2*(matrix.a+matrix.c);matrix.f=ty-2*(matrix.b+matrix.d);
    pattern.setTransform(matrix);ctx.fill();drawnByPattern++;
   }else{
    ctx.clip();ctx.transform(ax,ay,bx,by,tx,ty);
    ctx.drawImage(image,0,0,1,1);ctx.restore();
   }
  }
  if(oldFill!==null)ctx.fillStyle=oldFill;
  if(drawnByPattern&&this.patternCalls++<128)performance.mark('g02-pending-pattern',{detail:{textures:this.patterns.size,bytes:this.patternBytes}});
  this.stats.pendingCalls++;this.stats.pendingFaces+=projected.length;this.stats.pendingMs+=performance.now()-t0;
 }
 paint(ctx:CanvasRenderingContext2D,image:HTMLCanvasElement,chunk:TerrainChunk,
    project:Project,lookup:PreviewLookup,add:(face:PixelFace)=>void):boolean{
  let mark=performance.now();
  const mesh=this.meshFor(chunk,lookup);
  this.stats.meshMs+=performance.now()-mark;
  if(!mesh){this.stats.rejected++;return false;}
  mark=performance.now();
  let texture=this.sources.get(image);
  if(!texture){
   const c=image.getContext('2d');
   if(!c)return false;
   try{texture=c.getImageData(0,0,image.width,image.height);}
   catch{return false;}
   this.sources.set(image,texture);
  }
  this.stats.textureMs+=performance.now()-mark;mark=performance.now();
  const canCache=this.cacheChunks||!!this.pipe;
  const id=chunk.x+':'+chunk.y;
  const pixel=project(chunk.x-.5,chunk.y-.5,.5),px=project(chunk.x+.5,chunk.y-.5,.5),py=project(chunk.x-.5,chunk.y+.5,.5);
  const axes=[px.x-pixel.x,px.y-pixel.y,py.x-pixel.x,py.y-pixel.y];
  const cached=canCache?this.cached.get(id):undefined;
  const dx=cached?pixel.x-cached.pixel.x:0,dy=cached?pixel.y-cached.pixel.y:0;
  const cachedHit=!!cached&&cached.image===image&&cached.mesh===mesh.list&&axes.every((a,i)=>Math.abs(a-cached.axes[i])<1e-7)
    &&Math.abs(dx-Math.round(dx))<1e-7&&Math.abs(dy-Math.round(dy))<1e-7;
  let x0=ctx.canvas.width,y0=ctx.canvas.height,x1=0,y1=0;
  let fullL=Infinity,fullT=Infinity,fullR=-Infinity,fullB=-Infinity;
  const complete:PixelFace[]=[];
  const projected:PixelFace[]=[];
  for(const world of mesh.list){
   const [a,b,c]=world.map(v=>project(chunk.x+v.u-.5,chunk.y+v.v-.5,v.h)); const area=cross(a,b,c);
   if(![a.x,a.y,b.x,b.y,c.x,c.y].every(Number.isFinite)||Math.abs(area)<1e-5)continue;
   const lowX=Math.ceil(Math.min(a.x,b.x,c.x)-.5),highX=1+Math.floor(Math.max(a.x,b.x,c.x)-.5);
   const lowY=Math.ceil(Math.min(a.y,b.y,c.y)-.5),highY=1+Math.floor(Math.max(a.y,b.y,c.y)-.5);
   const f:PixelFace={world,points:[a,b,c],area};
   complete.push(f);
   fullL=Math.min(fullL,lowX);fullT=Math.min(fullT,lowY);fullR=Math.max(fullR,highX);fullB=Math.max(fullB,highY);
   if(highX<=0||highY<=0||lowX>=ctx.canvas.width||lowY>=ctx.canvas.height)continue;
   x0=Math.min(x0,Math.max(0,lowX));y0=Math.min(y0,Math.max(0,lowY));
   x1=Math.max(x1,Math.min(ctx.canvas.width,highX));y1=Math.max(y1,Math.min(ctx.canvas.height,highY));
   projected.push(f);
  }
  this.stats.projectMs+=performance.now()-mark;
  const present=()=>{for(const f of projected)add(f);this.rendered.add(id);};
  if(x1<=x0||y1<=y0)return true;
  this.stats.cachedBytes=this.bytes;
  const hitLeft=cached?cached.x+Math.round(dx):0,hitTop=cached?cached.y+Math.round(dy):0;
  if(cachedHit&&cached&&hitLeft<=x0&&hitTop<=y0&&hitLeft+cached.canvas.width>=x1&&hitTop+cached.canvas.height>=y1){
    this.cached.delete(id);this.cached.set(id,cached);
    ctx.drawImage(cached.canvas,cached.x+Math.round(dx),cached.y+Math.round(dy));
    this.stats.calls++;this.stats.triangles+=projected.length;this.stats.chunkHits++;
    present();return true;
  }
  const alternateKey=id+':prior';
  if(this.revisitPose&&this.pipe){
   const alternate=this.cached.get(alternateKey);
   const at=alternate&&fieldExactRasterPlacement(alternate,image,mesh.list,axes,pixel,[x0,y0,x1,y1]);
   if(alternate&&at){
    this.cached.delete(alternateKey);this.cached.set(alternateKey,alternate);
    ctx.drawImage(alternate.canvas,at.x,at.y);
    this.stats.calls++;this.stats.triangles+=projected.length;this.stats.chunkHits++;
    if(this.transientHits++<64)performance.mark('g02-exact-prior-zoom');
    present();return true;
   }
  }
  let reusePending=false;
  if(this.shiftPendingRaster&&cached&&cached.image===image&&cached.mesh===mesh.list
     &&axes.every((a,i)=>Math.abs(a-cached.axes[i])<1e-7)
     &&Math.abs(dx)<96&&Math.abs(dy)<96&&(!Number.isInteger(dx)||!Number.isInteger(dy))){
    const l=cached.x+dx,t=cached.y+dy,r=l+cached.canvas.width,b=t+cached.canvas.height;
    // A complete mesh needs no margin beyond its actual edge. Cropped sides
    // need spare coverage so texture filtering never pulls from a blank edge.
    reusePending=(l<=fullL+1||l<=x0-2)&&(t<=fullT+1||t<=y0-2)
      &&(r>=fullR-1||r>=x1+2)&&(b>=fullB-1||b>=y1+2);
  }
  // Keep enough offscreen guard to survive ordinary drag, but do not
  // rasterize a whole far edge of a magnified chunk just to fill the cache.
  const margin=96;
  const coverL=Math.max(fullL,-margin),coverT=Math.max(fullT,-margin);
  const coverR=Math.min(fullR,ctx.canvas.width+margin),coverB=Math.min(fullB,ctx.canvas.height+margin);
  const nBytes=(coverR-coverL)*(coverB-coverT)*4;
  const prepareFull=canCache&&Number.isFinite(nBytes)&&nBytes>0&&nBytes<=Math.min(this.byteLimit,8*1024*1024);
  if(prepareFull){
    // The worker keeps its own bounded queue; keep the prior exact image
    // available until the new worker result replaces it through the 32 MiB LRU.
    if(!this.shiftPendingRaster){
      this.forget(id);
      while(this.bytes+nBytes>this.byteLimit){const stale=this.cached.keys().next().value;if(!stale)break;this.forget(stale);}
    }
    x0=coverL;y0=coverT;x1=coverR;y1=coverB;
  }
  mark=performance.now();
  const w=x1-x0,h=y1-y0;
  if(this.pipe){
   const requestKey=JSON.stringify([id,this.identify(image),this.identify(mesh.list),pixel.x,pixel.y,...axes,x0,y0,w,h]);
   const ready=this.pipe.take(requestKey);
   if(!ready){
     this.pipe.offer(requestKey,w,h,()=>{
      const list=prepareFull?complete:projected, packed=new Float64Array(list.length*12);
      for(let i=0;i<list.length;i++){
       const {points:[a,b,c],world:[A,B,C]}=list[i];
       packed.set([a.x,a.y,b.x,b.y,c.x,c.y,A.u,A.v,B.u,B.v,C.u,C.v],i*12);
      }
      return {w,h,originX:x0,originY:y0,textureW:texture.width,textureH:texture.height,
       faces:packed,texture:new Uint8ClampedArray(texture.data),bitmap:this.preferBitmap};
     });
     if(!this.stablePendingFaces)return false;
     if(reusePending&&cached){
       const started=performance.now();
       ctx.drawImage(cached.canvas,cached.x+dx,cached.y+dy);
       this.cached.delete(id);this.cached.set(id,cached);
       this.stats.shiftCalls++;this.stats.shiftFaces+=projected.length;this.stats.shiftMs+=performance.now()-started;
       this.stats.calls++;this.stats.triangles+=projected.length;
       present();return true;
     }
     // Keep the painted surface and ground hit testing on the same mesh;
     // only the texture sampler changes when the worker finishes.
     this.paintPendingFaces(ctx,image,projected,this.eligibles.get(chunk)?.mask===0);
     this.stats.calls++;this.stats.triangles+=projected.length;
     present();return true;
   }
   let scratch:HTMLCanvasElement|ImageBitmap;
   if(ready.bitmap)scratch=ready.bitmap;
   else{
    const c=document.createElement('canvas');c.width=w;c.height=h;
    const g=c.getContext('2d');if(!g||!ready.rgba)return false;
    const converted=g.createImageData(w,h);converted.data.set(ready.rgba);g.putImageData(converted,0,0);scratch=c;
   }
   ctx.drawImage(scratch,x0,y0);
   const actualBytes=w*h*4;
   const previous=this.cached.get(id);
   if(this.revisitPose&&previous&&previous.image===image&&previous.mesh===mesh.list
       &&axes.some((a,i)=>Math.abs(a-previous.axes[i])>=1e-7)){
    this.forget(alternateKey);
    this.cached.delete(id);
    this.cached.set(alternateKey,previous);
   }else{
    this.forget(id);
    if(this.revisitPose){
     const prior=this.cached.get(alternateKey);
     if(prior&&(prior.image!==image||prior.mesh!==mesh.list))this.forget(alternateKey);
    }
   }
   while(this.bytes+actualBytes>this.byteLimit){const stale=this.cached.keys().next().value;if(!stale)break;this.forget(stale);}
   this.cached.set(id,{canvas:scratch,x:x0,y:y0,pixel,axes,image,mesh:mesh.list});this.bytes+=actualBytes;
   this.stats.cachedBytes=this.bytes;this.stats.chunkBuilds++;this.stats.commitMs+=performance.now()-mark;
   this.stats.calls++;this.stats.triangles+=projected.length;this.stats.pixels+=w*h;
   present();return true;
  }
  const scratch=prepareFull?document.createElement('canvas'):(this.scratch??=document.createElement('canvas'));
  scratch.width=w;scratch.height=h;
  const layer=scratch.getContext('2d');if(!layer)return false;
  const out=layer.createImageData(w,h),pixels=out.data,src=texture.data,n=texture.width,k=texture.height;
  for(const f of prepareFull?complete:projected){
   const [a,b,c]=f.points, [A,B,C]=f.world;
   const X=Math.max(x0,Math.ceil(Math.min(a.x,b.x,c.x)-.5)),XX=Math.min(x1-1,Math.floor(Math.max(a.x,b.x,c.x)-.5));
   const Y=Math.max(y0,Math.ceil(Math.min(a.y,b.y,c.y)-.5)),YY=Math.min(y1-1,Math.floor(Math.max(a.y,b.y,c.y)-.5));
   const du=(b.y-c.y)/f.area,dv=(c.y-a.y)/f.area;
   for(let y=Y;y<=YY;y++){
    const p={x:X+.5,y:y+.5};
    let u=cross(p,b,c)/f.area,v=cross(a,p,c)/f.area;
    for(let x=X;x<=XX;x++,u+=du,v+=dv){
     const ww=1-u-v;
     if(u< -1e-8||v< -1e-8||ww< -1e-8)continue;
     const a0=clamp((A.u*u+B.u*v+C.u*ww)*n-.5,0,n-1),a1=clamp((A.v*u+B.v*v+C.v*ww)*k-.5,0,k-1);
     const index=(y-y0)*w+x-x0;
     const ax=Math.min(n-2,Math.floor(a0)),ay=Math.min(k-2,Math.floor(a1)),fx=a0-ax,fy=a1-ay;
     const s=(ay*n+ax)*4,d=index*4;
     for(let c=0;c<3;c++)pixels[d+c]=lerp(lerp(src[s+c],src[s+c+4],fx),lerp(src[s+c+n*4],src[s+c+n*4+4],fx),fy);
     pixels[d+3]=255;
    }
   }
  }
  this.stats.rasterMs+=performance.now()-mark;mark=performance.now();
  layer.putImageData(out,0,0);ctx.drawImage(scratch,x0,y0);present();
  this.stats.commitMs+=performance.now()-mark;
  if(prepareFull){
   this.cached.set(id,{canvas:scratch,x:x0,y:y0,pixel,axes,image,mesh:mesh.list});
   this.bytes+=w*h*4;this.stats.cachedBytes=this.bytes;this.stats.chunkBuilds++;
  }
  this.stats.calls++;this.stats.triangles+=projected.length;this.stats.pixels+=w*h;
  return true;
 }
 dispose(){this.pipe?.dispose();this.clearChunkCache();if(this.scratch){this.scratch.width=this.scratch.height=0;this.scratch=undefined;}}
}
