import { createLandMaterial } from './g02-land-material';
const check=(c:unknown,label:string)=>{if(!c)throw Error(label);};
const lerp=(a:number,b:number,t:number)=>a*(1-t)+b*t;
function source(window:any,seed:string){
 const reg=new Map(window.chunks.map(c=>[c.x+':'+c.y,c]));
 const at=(x:number,y:number)=>reg.get(x+':'+y);
 const elev=(x:number,y:number,u:number,v:number)=>{
   const samples=at(x,y)?.elevationSamples;
   if(!samples)throw Error('no source height');
   const U=Math.max(0,Math.min(16,u*16)), V=Math.max(0,Math.min(16,v*16));
   const i=Math.min(15,Math.floor(U)),j=Math.min(15,Math.floor(V));
   return lerp(lerp(samples[j*17+i],samples[j*17+i+1],U-i),lerp(samples[(j+1)*17+i],samples[(j+1)*17+i+1],U-i),V-j);
 };
 return {at,elev,mat:createLandMaterial(seed,at,elev)};
}
(globalThis as any).probe=async()=>{
 const inputs=await fetch('./fixture.json').then(r=>r.json());
 const out=[];
 for(const f of inputs){
  const a=source(f.terrain,f.seed);
  const shifted=[source(f.terrainEast,f.seed),source(f.terrainSouth,f.seed)];
  const reasons:Record<string,number>={};
  let same=0,returnedWet=0,omitted=0,maxBoundaryDelta=0,internalSeams=0;
  const canvas=document.createElement('canvas');canvas.width=192;canvas.height=192;
  const ctx=canvas.getContext('2d')!,data=ctx.createImageData(192,192);
  for(let y=0;y<192;y++)for(let x=0;x<192;x++){
   const t=a.mat(f.x-1.5+(x+.5)/64,f.y-1.5+(y+.5)/64);
   const i=(y*192+x)*4;
   if(t.available){for(let c=0;c<3;c++)data.data[i+c]=Math.round(t.rgb[c]);data.data[i+3]=255;}
  }
  ctx.putImageData(data,0,0);
  check(canvas.toDataURL().length>300,'painted RGB/alpha');
  for(const b of shifted){
   for(let y=-40;y<=40;y++)for(let x=-40;x<=40;x++){
    const gx=f.x+x/16,gz=f.y+y/16,one=a.mat(gx,gz),two=b.mat(gx,gz);
    if(!one.available||!two.available){const reason=(!one.available?one.reason:'available')+'→'+(!two.available?two.reason:'available');reasons[reason]=(reasons[reason]??0)+1;omitted++;if(!one.available&&one.reason==='original-water-path')returnedWet++;continue;}
    check(JSON.stringify(one)===JSON.stringify(two),'shift made product color reappear differently');
    same++;
   }
  }
  for(const c of f.terrain.chunks)for(const [dx,dz] of [[1,0],[0,1]])for(let t=-7;t<=7;t++){
    const x=c.x+(dx?.5:t/16),z=c.y+(dz?.5:t/16),eps=1e-6;
    const l=a.mat(x-eps*dx,z-eps*dz),r=a.mat(x+eps*dx,z+eps*dz);
    if(!l.available||!r.available)continue;
    internalSeams++;
    maxBoundaryDelta=Math.max(maxBoundaryDelta,...l.rgb.map((v,i)=>Math.abs(v-r.rgb[i])));
  }
  check(same>500&&internalSeams>10&&maxBoundaryDelta<1e-2,'land material seam '+JSON.stringify({same,internalSeams,maxBoundaryDelta}));
  const heightsBefore=JSON.stringify(f.terrain);
  const flat=createLandMaterial(f.seed,a.at,()=>.5);
  for(const t of [[f.x,f.y],[f.x-.3,f.y+.2],[f.x+1,f.y+1]]){
   const probe=flat(...t as [number,number]);if(probe.available)check(probe.light===0,'flat terrain must not gain artificial slope lighting');
  }
  check(heightsBefore===JSON.stringify(f.terrain),'mutated input');
  out.push({seed:f.seed,sha:f.sha,same,returnedWet,omitted,reasons,internalSeams,maxBoundaryDelta,materialRaster:192});
 }
 return {out};
};
