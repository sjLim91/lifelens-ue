import type {TerrainChunk} from '../runtime/core-types';

type Vertex={u:number;v:number;h:number};
export type FieldPreviewFace=readonly [Vertex,Vertex,Vertex];
type Point={x:number;y:number};
type Project=(x:number,y:number,h:number)=>Point;
type PixelFace={world:FieldPreviewFace;points:readonly [Point,Point,Point];area:number};
export type PreviewLookup=(x:number,y:number)=>TerrainChunk|undefined;
export const fieldG02Enabled=(search:string)=>new URLSearchParams(search).get('terrain')==='adaptive-g02';
const stride=4,side=16;
export const fieldG02RasterTable=(search:string)=>fieldG02Enabled(search)&&new URLSearchParams(search).get('g02raster')==='table';
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
const clamp=(x:number,a=0,b=1)=>Math.min(b,Math.max(a,x));
const cross=(a:Point,b:Point,c:Point)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
const key=(a:number,b:number,c:number,d:number)=>[a+':'+b,c+':'+d].sort().join('|');
const sides=(x:number,y:number)=>[[x,y,x+4,y],[x+4,y,x+4,y+4],[x+4,y+4,x,y+4],[x,y+4,x,y]];
function valid(c:TerrainChunk|undefined):c is TerrainChunk&{elevationSamples:number[]}{
 return c?.waterKind==='None'&&!c.waterFootprintLinear&&!(Number(c.waterFootprintRadiusCells)>0)
  &&c.elevationSamples?.length===289&&c.elevationSamples.every(Number.isFinite);
}
export class FieldG02Ground {
 private readonly meshes=new WeakMap<number[],Map<number,{list:FieldPreviewFace[];blocks:FieldPreviewFace[][]}>>();
 private readonly sources=new WeakMap<HTMLCanvasElement,ImageData>();
 private readonly checked=new WeakMap<TerrainChunk,boolean>();
 private readonly eligibles=new WeakMap<TerrainChunk,{lookup:PreviewLookup;mask:number|null}>();
 private scratch?:HTMLCanvasElement;
 private readonly tables=new Map<ImageData,{rgba:Uint32Array;w:number;h:number}>();
 constructor(private readonly useTable=false) {}
 stats={calls:0,triangles:0,pixels:0,rejected:0,tableMs:0,meshMs:0,textureMs:0,projectMs:0,rasterMs:0,commitMs:0};
 beginFrame(){this.stats={calls:0,triangles:0,pixels:0,rejected:0,tableMs:0,meshMs:0,textureMs:0,projectMs:0,rasterMs:0,commitMs:0};}
 private valid(c:TerrainChunk|undefined){
  if(!c)return false;
  const old=this.checked.get(c);if(old!==undefined)return old;
  const ok=valid(c);this.checked.set(c,ok);return ok;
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
   this.eligibles.set(c,{lookup,mask});
  }
  const mask=this.eligibles.get(c)?.mask;
  if(mask==null||!c.elevationSamples)return null;
  const raw=c.elevationSamples;
  const pool=this.meshes.get(raw)??new Map<number,{list:FieldPreviewFace[];blocks:FieldPreviewFace[][]}>();
  const saved=pool.get(mask);if(saved)return saved;
  const at=(x:number,y:number)=>raw[y*17+x];
  // Far edges use the same quarter-span linear geometry as the original
  // field. The display may split those spans but must not open a wet seam.
  const h=(x:number,y:number)=>{
   if(x===0||x===side){const k=Math.min(12,Math.floor(y/stride)*stride);return lerp(at(x,k),at(x,k+4),(y-k)/4);}
   if(y===0||y===side){const k=Math.min(12,Math.floor(x/stride)*stride);return lerp(at(k,y),at(k+4,y),(x-k)/4);}
   return at(x,y);
  };
  const vertex=(x:number,y:number):Vertex=>({u:x/side,v:y/side,h:h(x,y)});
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
  const point=(x:number,y:number):Vertex=>({...vertex(x,y),h:stripHeight(x,y)});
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
  const result={list,blocks};pool.set(mask,result);this.meshes.set(raw,pool);return result;
 }
 sample(c:TerrainChunk|undefined,lookup:PreviewLookup,u:number,v:number):number|null{
  if(!c)return null;
  const m=this.meshFor(c,lookup);if(!m)return null;
  const x=clamp(u),y=clamp(v),i=Math.min(3,Math.floor(x*4)),j=Math.min(3,Math.floor(y*4));
  for(const [a,b,c] of m.blocks[j*4+i]){
   const point={x,y},pa={x:a.u,y:a.v},pb={x:b.u,y:b.v},pc={x:c.u,y:c.v};
   const area=cross(pa,pb,pc),u=cross(point,pb,pc)/area,v=cross(pa,point,pc)/area,w=1-u-v;
   if(Math.min(u,v,w)>=-1e-9)return u*a.h+v*b.h+w*c.h;
  }
  return null;
 }
 private table(texture:ImageData){
  const old=this.tables.get(texture);
  if(old){this.tables.delete(texture);this.tables.set(texture,old);return old;}
  const samples=4,w=1+(texture.width-1)*samples,h=1+(texture.height-1)*samples;
  const im=new Uint8ClampedArray(w*h*4),a=texture.data,n=texture.width,k=texture.height;
  const rgba=new Uint32Array(im.buffer);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const xx=x/samples,yy=y/samples,i=Math.min(n-2,Math.floor(xx)),j=Math.min(k-2,Math.floor(yy));
   const fx=xx-i,fy=yy-j,s=(j*n+i)*4,t=(y*w+x)*4;
   for(let c=0;c<3;c++)im[t+c]=lerp(lerp(a[s+c],a[s+c+4],fx),lerp(a[s+c+n*4],a[s+c+n*4+4],fx),fy);
   im[t+3]=255;
  }
  const entry={rgba,w,h};
  if(this.tables.size>=8){const first=this.tables.keys().next().value;if(first)this.tables.delete(first);}
  this.tables.set(texture,entry);return entry;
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
  const table=this.useTable?this.table(texture):null;
  this.stats.tableMs+=performance.now()-mark;mark=performance.now();
  let x0=ctx.canvas.width,y0=ctx.canvas.height,x1=0,y1=0;
  const projected:PixelFace[]=[];
  for(const world of mesh.list){
   const [a,b,c]=world.map(v=>project(chunk.x+v.u-.5,chunk.y+v.v-.5,v.h)); const area=cross(a,b,c);
   if(![a.x,a.y,b.x,b.y,c.x,c.y].every(Number.isFinite)||Math.abs(area)<1e-5)continue;
   const lowX=Math.ceil(Math.min(a.x,b.x,c.x)-.5),highX=1+Math.floor(Math.max(a.x,b.x,c.x)-.5);
   const lowY=Math.ceil(Math.min(a.y,b.y,c.y)-.5),highY=1+Math.floor(Math.max(a.y,b.y,c.y)-.5);
   if(highX<=0||highY<=0||lowX>=ctx.canvas.width||lowY>=ctx.canvas.height)continue;
   x0=Math.min(x0,Math.max(0,lowX));y0=Math.min(y0,Math.max(0,lowY));
   x1=Math.max(x1,Math.min(ctx.canvas.width,highX));y1=Math.max(y1,Math.min(ctx.canvas.height,highY));
   projected.push({world,points:[a,b,c],area});
  }
  this.stats.projectMs+=performance.now()-mark;
  if(x1<=x0||y1<=y0)return true;
  mark=performance.now();
  const w=x1-x0,h=y1-y0;
  const scratch=this.scratch??=document.createElement('canvas');
  scratch.width=w;scratch.height=h;
  const layer=scratch.getContext('2d');if(!layer)return false;
  const out=layer.createImageData(w,h),pixels=out.data,packed=new Uint32Array(pixels.buffer),src=texture.data,n=texture.width,k=texture.height;
  for(const f of projected){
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
     if(table){
      packed[index]=table.rgba[Math.round(a1*4)*table.w+Math.round(a0*4)];
      continue;
     }
     const ax=Math.min(n-2,Math.floor(a0)),ay=Math.min(k-2,Math.floor(a1)),fx=a0-ax,fy=a1-ay;
     const s=(ay*n+ax)*4,d=index*4;
     for(let c=0;c<3;c++)pixels[d+c]=lerp(lerp(src[s+c],src[s+c+4],fx),lerp(src[s+c+n*4],src[s+c+n*4+4],fx),fy);
     pixels[d+3]=255;
    }
   }
   add(f);
  }
  this.stats.rasterMs+=performance.now()-mark;mark=performance.now();
  layer.putImageData(out,0,0);ctx.drawImage(scratch,x0,y0);
  this.stats.commitMs+=performance.now()-mark;
  this.stats.calls++;this.stats.triangles+=projected.length;this.stats.pixels+=w*h;
  return true;
 }
 dispose(){this.tables.clear();if(this.scratch){this.scratch.width=this.scratch.height=0;this.scratch=undefined;}}
}
