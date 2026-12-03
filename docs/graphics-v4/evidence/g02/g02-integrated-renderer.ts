// 격리 G02 시험: 상품 렌더러에서 연결하지 않습니다.
import { adaptiveMesh } from './g02-adaptive-mesh.mjs';
import { createLandMaterial } from './g02-land-material';
import { createIsometricProjection } from './repo/web/src/render/isometric-projection';
import { terrainColor } from './repo/web/src/render/terrain-presentation';
type P={x:number;y:number};
const tileKey=(x:number,y:number)=>x+':'+y;
const size=48, gutter=2, texSize=size+2*gutter;
const background=[17,29,41,255];
const clamp=(n:number,a=0,b=255)=>Math.max(a,Math.min(b,n));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const rgb=(hex:string)=>[1,3,5].map(k=>parseInt(hex.slice(k,k+2),16));
const isOriginalWater=(c:any)=>['Ocean','Lake','Coast'].includes(c.waterKind);
const edge=(a:P,b:P,c:P)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
const heightFrom=(lookup:any)=>(x:number,y:number,u:number,v:number)=>{
 const p=lookup(x,y)?.elevationSamples;
 if(!p)throw Error('missing observed height');
 const a=clamp(u*16,0,16),b=clamp(v*16,0,16),i=Math.min(15,Math.floor(a)),j=Math.min(15,Math.floor(b));
 return mix(mix(p[j*17+i],p[j*17+i+1],a-i),mix(p[(j+1)*17+i],p[(j+1)*17+i+1],a-i),b-j);
};
export function createTextureCache(limit=64){
 const entries=new Map();
 const stats={build:0,hit:0,evict:0};
 function acquire(key:string,build:()=>any){
   if(entries.has(key)){const old=entries.get(key);entries.delete(key);entries.set(key,old);stats.hit++;return old;}
   const v=build();
   if(v){entries.set(key,v);stats.build++;}
   if(entries.size>limit){const k=entries.keys().next().value, old=entries.get(k);old.canvas.width=old.canvas.height=0;entries.delete(k);stats.evict++;}
   return v;
 }
 return {acquire,limit,stats:()=>({...stats,size:entries.size}),dispose:()=>{for(const v of entries.values()){v.canvas.width=v.canvas.height=0;}entries.clear();}};
}
function makeTexture(c:any,mat:any) {
 const canvas=document.createElement('canvas');canvas.width=canvas.height=texSize;
 const g=canvas.getContext('2d')!,im=g.createImageData(texSize,texSize), fallback=rgb(terrainColor(c));
 for(let y=0;y<texSize;y++)for(let x=0;x<texSize;x++){
  const gx=c.x-.5+(x-gutter+.5)/size,gz=c.y-.5+(y-gutter+.5)/size;
  let out=mat(clamp(gx,c.x-.5+1e-9,c.x+.5-1e-9),clamp(gz,c.y-.5+1e-9,c.y+.5-1e-9));
  if(!out.available)out=mat(clamp(gx,c.x-.5+1e-9,c.x+.5-1e-9),clamp(gz,c.y-.5+1e-9,c.y+.5-1e-9));
  const pixel=out.available?out.rgb:fallback, i=(y*texSize+x)*4;
  im.data[i]=pixel[0];im.data[i+1]=pixel[1];im.data[i+2]=pixel[2];im.data[i+3]=255;
 }
 g.putImageData(im,0,0);return {canvas,pixels:im.data};
}
function sampled(texture:any,uv:P) {
 const u=clamp(uv.x-.5,0,texSize-1),v=clamp(uv.y-.5,0,texSize-1);
 const x=Math.min(texSize-2,Math.floor(u)),y=Math.min(texSize-2,Math.floor(v)),a=u-x,b=v-y;
 const k=(y*texSize+x)*4,p=texture.pixels;
 return [0,1,2].map(j=>mix(mix(p[k+j],p[k+4+j],a),mix(p[k+texSize*4+j],p[k+texSize*4+4+j],a),b));
}
function weights(s:P[], x:number,y:number, area:number) {
 const [a,b,c]=s,p={x,y};
 const w0=edge(p,b,c)/area,w1=edge(a,p,c)/area;
 return [w0,w1,1-w0-w1];
}
function colorAt(t:any,w:number[],textured:boolean){
 if(!textured||!t.texture)return t.baseRGB;
 const tx=t.uv.reduce((s,v,i)=>s+w[i]*v.x,0),ty=t.uv.reduce((s,v,i)=>s+w[i]*v.y,0);
 return sampled(t.texture,{x:tx,y:ty});
}
function affine(g:CanvasRenderingContext2D,tex:CanvasImageSource,s:P[],uv:P[]){
 const [D,E,F]=s,[A,B,C]=uv;
 const ux=B.x-A.x,uy=B.y-A.y,vx=C.x-A.x,vy=C.y-A.y,det=ux*vy-uy*vx;
 if(Math.abs(det)<1e-10)return;
 const sx=E.x-D.x,sy=E.y-D.y,tx=F.x-D.x,ty=F.y-D.y;
 const a=(sx*vy-tx*uy)/det,c=(tx*ux-sx*vx)/det,b=(sy*vy-ty*uy)/det,d=(ty*ux-sy*vx)/det;
 g.save();path(g,s);g.clip();g.transform(a,b,c,d,D.x-a*A.x-c*A.y,D.y-b*A.x-d*A.y);g.drawImage(tex,0,0);g.restore();
}
function path(g:CanvasRenderingContext2D,s:P[]){
 const [a,b,c]=s;g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.lineTo(c.x,c.y);g.closePath();
}
export function createGeometry(seed:string,viewport:any,halo:any,cache:ReturnType<typeof createTextureCache>){
 const source=new Map(halo.chunks.map(c=>[tileKey(c.x,c.y),c])), lookup=(x:number,y:number)=>source.get(tileKey(x,y));
 const mat=createLandMaterial(seed,lookup,heightFrom(lookup)), mesh=adaptiveMesh(viewport.chunks,.0015);
 const chosen=new Map();
 for(const c of viewport.chunks){
   const tag=tileKey(c.x,c.y);
   if(isOriginalWater(c)){chosen.set(tag,{kind:'water',texture:null});continue;}
   const near=[];
   for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)near.push(lookup(c.x+x,c.y+y));
   if(near.some(v=>!v)){chosen.set(tag,{kind:'fallback',texture:null});continue;}
   const key=JSON.stringify([seed,c.x,c.y,size,near]);
   chosen.set(tag,{kind:'textured',texture:cache.acquire(key,()=>makeTexture(c,mat))});
 }
 return {
  mesh,material:mat,chosen,
  makeView(width:number,height:number,zoom:number,panX=0,panZ=0){
   const cx=viewport.centerChunkX,cy=viewport.centerChunkY;
   const proj=createIsometricProjection({width,height,zoom,extent:(viewport.radiusChunks??2)*2+1,centerChunkX:cx,centerChunkY:cy,panX,panZ});
   const faces=mesh.faces.map(({chunk,t})=>{
      const selected=chosen.get(tileKey(chunk.x,chunk.y));
      const xy=t.map(p=>proj.project(p.x/16-cx-.5,p.y/16-cy-.5,p.h));const area=edge(xy[0],xy[1],xy[2]);
      const uv=t.map(p=>({x:(p.x/16-chunk.x)*size+gutter,y:(p.y/16-chunk.y)*size+gutter}));
      return {t,area,xy,uv,chunk,baseRGB:rgb(terrainColor(chunk)),...selected,depth:t.reduce((s,p)=>s+p.x+p.y,0)};
   }).sort((a,b)=>a.depth-b.depth);
   const read=(x:number,y:number)=>{
     for(let i=faces.length-1;i>=0;i--){
       const f=faces[i];if(Math.abs(f.area)<1e-10)continue;
       const w=weights(f.xy,x,y,f.area);
       if(Math.min(...w)>=-1e-8)return {index:i,kind:f.kind,world:{x:f.t.reduce((s,p,j)=>s+w[j]*(p.x/16-.5),0),y:f.t.reduce((s,p,j)=>s+w[j]*(p.y/16-.5),0),h:f.t.reduce((s,p,j)=>s+w[j]*p.h,0)},color:colorAt(f,w,true),inner:Math.min(...w)};
     }
     return null;
   };
   function raster(g:CanvasRenderingContext2D,textured:boolean){
     const im=g.createImageData(width,height),dst=im.data,owner=new Int32Array(width*height);owner.fill(-1);
     for(let i=0;i<dst.length;i+=4){dst[i]=background[0];dst[i+1]=background[1];dst[i+2]=background[2];dst[i+3]=255;}
     for(let i=0;i<faces.length;i++){
       const f=faces[i], [a,b,c]=f.xy;
       if(Math.abs(f.area)<1e-10)continue;
       const x0=clamp(Math.ceil(Math.min(a.x,b.x,c.x)-.5),0,width),x1=clamp(Math.floor(Math.max(a.x,b.x,c.x)-.5),-1,width-1);
       const y0=clamp(Math.ceil(Math.min(a.y,b.y,c.y)-.5),0,height),y1=clamp(Math.floor(Math.max(a.y,b.y,c.y)-.5),-1,height-1);
       for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const w=weights(f.xy,x+.5,y+.5,f.area);if(Math.min(w[0],w[1],w[2])< -1e-8)continue;
        const j=y*width+x,i4=j*4,p=colorAt(f,w,textured);
        owner[j]=i;dst[i4]=p[0];dst[i4+1]=p[1];dst[i4+2]=p[2];
       }
     }
     g.putImageData(im,0,0);return owner;
   }
   function rasterFast(g:CanvasRenderingContext2D){
     const im=g.createImageData(width,height),dst=im.data,owner=new Int32Array(width*height);owner.fill(-1);
     for(let i=0;i<dst.length;i+=4){dst[i]=background[0];dst[i+1]=background[1];dst[i+2]=background[2];dst[i+3]=255;}
     for(let i=0;i<faces.length;i++){
       const f=faces[i], [a,b,c]=f.xy;
       if(Math.abs(f.area)<1e-10)continue;
       const x0=clamp(Math.ceil(Math.min(a.x,b.x,c.x)-.5),0,width),x1=clamp(Math.floor(Math.max(a.x,b.x,c.x)-.5),-1,width-1);
       const y0=clamp(Math.ceil(Math.min(a.y,b.y,c.y)-.5),0,height),y1=clamp(Math.floor(Math.max(a.y,b.y,c.y)-.5),-1,height-1);
       if(x0>x1||y0>y1)continue;
       const dx0=(b.y-c.y)/f.area,dx1=(c.y-a.y)/f.area;
       const tex=f.texture?.pixels,wTex=texSize*4;
       const [u,v,w]=f.uv;
       for(let y=y0;y<=y1;y++){
        const [p0,p1]=weights(f.xy,x0+.5,y+.5,f.area);
        let q0=p0,q1=p1;
        for(let x=x0;x<=x1;x++,q0+=dx0,q1+=dx1){
         const q2=1-q0-q1;if(q0 < -1e-8||q1 < -1e-8||q2 < -1e-8)continue;
         const j=y*width+x,k=j*4;
         owner[j]=i;
         if(!tex){dst[k]=f.baseRGB[0];dst[k+1]=f.baseRGB[1];dst[k+2]=f.baseRGB[2];continue;}
         const aU=clamp(q0*u.x+q1*v.x+q2*w.x-.5,0,texSize-1),aV=clamp(q0*u.y+q1*v.y+q2*w.y-.5,0,texSize-1);
         const xi=Math.min(texSize-2,Math.floor(aU)),yi=Math.min(texSize-2,Math.floor(aV));
         const fu=aU-xi,fv=aV-yi,kt=(yi*texSize+xi)*4;
         for(let channel=0;channel<3;channel++){
          const at=kt+channel;
          dst[k+channel]=mix(mix(tex[at],tex[at+4],fu),mix(tex[at+wTex],tex[at+wTex+4],fu),fv);
         }
        }
       }
     }
     g.putImageData(im,0,0);return owner;
   }
   function vector(g:CanvasRenderingContext2D) {
     g.fillStyle='rgb(17 29 41)';g.fillRect(0,0,width,height);
     for(const f of faces){
      if(f.texture)affine(g,f.texture.canvas,f.xy,f.uv);
      else{g.fillStyle='rgb('+f.baseRGB.join(' ')+')';path(g,f.xy);g.fill();}
     }
   }
   return {faces,read,raster,rasterFast,vector,background};
  }
 };
}
