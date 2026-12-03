// 격리 시험: 장면 좌표에 붙는 육지 색상. 물 종류·높이는 수정하지 않습니다.
import {terrainColor,presentationHash01} from './repo/web/src/render/terrain-presentation';
import {fieldTerrainRelief} from './repo/web/src/render/field-terrain-compositor';
import type {TerrainChunk} from './repo/web/src/runtime/core-types';
type Lookup=(x:number,y:number)=>TerrainChunk|undefined;
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const smooth=(t:number)=>t*t*(3-2*t);
const clamp=(x:number,min=0,max=255)=>Math.max(min,Math.min(max,x));
const water=(c:TerrainChunk)=>c.waterKind==='Ocean'||c.waterKind==='Lake'||c.waterKind==='Coast';
const rgb=(hex:string)=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
type Height=(x:number,y:number,u:number,v:number)=>number;
export function createLandMaterial(seed:string,at:Lookup,height:Height) {
  const palette=new WeakMap<TerrainChunk,number[]>();
  const readPalette=(c:TerrainChunk)=>{let col=palette.get(c);if(!col){col=rgb(terrainColor(c));palette.set(c,col);}return col;};
  function pigment(x:number,y:number,band:number){
    const u=Math.floor(x),v=Math.floor(y),a=smooth(x-u),b=smooth(y-v);
    const noise=(cx:number,cy:number)=>presentationHash01(seed,cx,cy,band,'g02-land');
    return mix(mix(noise(u,v),noise(u+1,v),a),mix(noise(u,v+1),noise(u+1,v+1),a),b)-.5;
  }
  return (gx:number,gz:number)=>{
    if(!Number.isFinite(gx)||!Number.isFinite(gz))return {available:false as const,reason:'coordinate'};
    const cx=Math.floor(gx+.5),cz=Math.floor(gz+.5),self=at(cx,cz);
    if(!self)return {available:false as const,reason:'ground-missing'};
    if(water(self))return {available:false as const,reason:'original-water-path'};
    // 지형 창이 바뀌어도 동일한 좌표의 색은 같은 이웃을 읽습니다.
    for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)if(!at(cx+x,cz+y))return {available:false as const,reason:'halo-missing'};
    const x=Math.floor(gx),z=Math.floor(gz),u=smooth(gx-x),v=smooth(gz-z);
    const supports=[[x,z,(1-u)*(1-v)],[x+1,z,u*(1-v)],[x,z+1,(1-u)*v],[x+1,z+1,u*v]];
    const acc=[0,0,0];let weight=0;
    for(const [a,b,k] of supports){
      const c=at(a,b);
      if(!c||water(c)||k===0)continue;
      const raw=readPalette(c);weight+=k;
      for(let i=0;i<3;i++)acc[i]+=raw[i]*k;
    }
    if(weight===0)return {available:false as const,reason:'land-support-missing'};
    const light=fieldTerrainRelief(gx,gz,at,height);
    const color=14*pigment(gx*2.6,gz*2.6,1)+8*pigment(gx*10,gz*10,2)+4*pigment(gx*31,gz*31,3);
    return {available:true as const,rgb:acc.map((c,i)=>clamp(c/weight+light+color*[1,.88,.62][i])),
      uvWorld:[gx,gz] as const,light,pigment:color};
  };
}
