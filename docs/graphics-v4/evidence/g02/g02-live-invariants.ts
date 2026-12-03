import assert from 'node:assert/strict';
import {FieldG02Ground,fieldG02Enabled} from './repo/web/src/render/field-g02-preview';
import {sampleFieldMeshElevation} from './repo/web/src/render/field-terrain-compositor';
import type {TerrainChunk} from './repo/web/src/runtime/core-types';
const ok=(s:unknown)=>assert(s);
const make=(x:number,y:number,waterKind:TerrainChunk['waterKind']='None'):TerrainChunk=>{
 const elevationSamples=[];
 for(let v=0;v<=16;v++)for(let u=0;u<=16;u++){
  const a=x+u/16,b=y+v/16;
  elevationSamples.push(.5+.025*Math.sin(a*7.4+b*12.1)+.01*Math.cos(b*14.4));
 }
 return {x,y,waterKind,elevation01:.5,waterAvailability:0,elevationSamples};
};
const data=new Map();
for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)data.set(x+':'+y,make(x,y));
const lookup=(x:number,y:number)=>data.get(x+':'+y);
const input=data.get('0:0');
const copy=JSON.stringify([...data.values()]);
const preview=new FieldG02Ground();
const sample=(cx:number,cy:number,u:number,v:number)=>data.get(cx+':'+cy).elevationSamples[Math.round(v*16)*17+Math.round(u*16)];
assert.equal(fieldG02Enabled('?view=field'),false);
assert.equal(fieldG02Enabled('?view=field&terrain=legacy'),false);
assert.equal(fieldG02Enabled('?view=field&terrain=adaptive-g02'),true);
let compared=0,interiorImproved=0,maxOuter=0,maxInner=0,maxContinuous=0;
for(let v=0;v<=16;v++)for(let u=0;u<=16;u++){
 const a=preview.sample(input,lookup,u/16,v/16);
 assert.notEqual(a,null);
 const b=sampleFieldMeshElevation(sample,0,0,u/16,v/16);
 if(u===0||u===16||v===0||v===16){
  maxOuter=Math.max(maxOuter,Math.abs(a!-b));assert(Math.abs(a!-b)<1e-12);compared++;
 }else{
  const raw=sample(0,0,u/16,v/16);
  const deviation=Math.abs(a!-raw);
  if(Math.abs(b-raw)>deviation+1e-9)interiorImproved++;
  maxInner=Math.max(maxInner,deviation);
 }
}
for(let i=1;i<16;i++){
 const l=preview.sample(input,lookup,1,i/16),r=preview.sample(data.get('1:0'),lookup,0,i/16);
 assert.notEqual(l,null);assert.notEqual(r,null);
 maxContinuous=Math.max(maxContinuous,Math.abs(l!-r!));
}
ok(maxContinuous<1e-12);ok(interiorImproved>100);
const exchange=(kind:string)=> (x:number,y:number)=>{
 if(x===1&&y===0){
  if(kind==='missing')return undefined;
  return kind==='flow'?{...data.get('1:0'),waterFootprintRadiusCells:2}:make(1,0,kind as TerrainChunk['waterKind']);
 }
 return lookup(x,y);
};
assert.equal(preview.sample(input,exchange('missing'),.4,.4),null);
for(const kind of ['River','Stream','Lake','Ocean','Coast','Wetland','flow']){
 const wetLookup=exchange(kind);
 assert.equal(preview.sample(wetLookup(1,0),wetLookup,.5,.5),null);
 for(let i=0;i<=16;i++)for(let j=12;j<=16;j++){
  const u=j/16,v=i/16;
  assert(Math.abs(preview.sample(input,wetLookup,u,v)!-sampleFieldMeshElevation(sample,0,0,u,v))<1e-12);
 }
}
assert.equal(JSON.stringify([...data.values()]),copy);
console.log({compared,interiorImproved,maxOuter,maxInner,maxContinuous,wetOrUnavailableNeighbors:8});
