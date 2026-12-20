import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
export const ORIGINAL_COORDS=Object.freeze({"Hare-near-start":[[342,239,[87,155,181,255],[87,155,182,255]],[383,240,[87,157,182,255],[87,157,183,255]],[249,241,[86,155,179,255],[86,155,180,255]],[368,241,[87,157,182,255],[87,157,183,255]],[224,242,[87,155,180,255],[87,155,181,255]],[173,243,[85,153,179,255],[85,153,180,255]],[301,243,[86,155,180,255],[86,155,181,255]],[118,245,[85,155,179,255],[85,155,180,255]],[229,245,[85,155,179,255],[85,155,180,255]]],"Deer-mid-finish":[[292,383,[84,156,182,255],[84,157,182,255]],[295,393,[83,157,184,255],[83,158,184,255]]]});
export function decodeMeasuredRGBA(encoded,{width,height,sha}){
 assert(width===390&&height===784,'wrong measured canvas dimensions');
 const rgba=Buffer.from(encoded,'base64');
 assert.equal(rgba.length,width*height*4,'incomplete WebGL RGBA sample');
 assert.equal(createHash('sha256').update(rgba).digest('hex'),sha,'raw RGBA disagrees with Chromium WebGL hash');
 return rgba;
}
export function compareAARaster(A,B,width,height,sourcePoints=[]){
 assert.equal(A.length,width*height*4);assert.equal(B.length,A.length);
 const top=(i)=>[i%width,height-1-Math.floor(i/width)];
 const pixel=(rgba,x,y)=>{
  assert(Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<width&&y>=0&&y<height,'invalid witness coordinate');
  const off=4*((height-1-y)*width+x);
  return [...rgba.subarray(off,off+4)];
 };
 const same=(x,y)=>x.every((v,i)=>v===y[i]);
 const witnesses=sourcePoints.map(([x,y,oldA,oldB])=>{
  const a=pixel(A,x,y),b=pixel(B,x,y);
  return {x,y,oldA,oldB,a,b,changed:!same(a,b),
   reproducedABTuple:(same(a,oldA)&&same(b,oldB))||(same(a,oldB)&&same(b,oldA))};
 });
 let count=0,other=0,maxDelta=0,bbox=[width,height,0,0];
 const witnessSet=new Set(witnesses.map(w=>w.x+':'+w.y));
 for(let offset=0;offset<A.length;offset+=4){
  const d=Math.max(Math.abs(A[offset]-B[offset]),Math.abs(A[offset+1]-B[offset+1]),
   Math.abs(A[offset+2]-B[offset+2]),Math.abs(A[offset+3]-B[offset+3]));
  if(!d)continue;
  count++;maxDelta=Math.max(d,maxDelta);
  const [x,y]=top(offset/4);
  if(!witnessSet.has(x+':'+y))other++;
  bbox=[Math.min(bbox[0],x),Math.min(bbox[1],y),Math.max(bbox[2],x+1),Math.max(bbox[3],y+1)];
 }
 const changedOld=witnesses.filter(w=>w.changed).length;
 assert.equal(count,changedOld+other);
 return {rasterExact:count===0,differingPixels:count,differingKnownCoordinates:changedOld,
  differingOtherPixels:other,originalDynamicTupleCount:witnesses.filter(w=>w.reproducedABTuple).length,
  bboxHalfOpenTopLeft:count?bbox:null,maxAbsChannelDelta:maxDelta,witnesses};
}
