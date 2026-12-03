// G02 격리 비교용 높이 메시. 모든 정점은 관측된 높이 표본입니다.
const S=16, epsilon=1e-6;
const sides=(x,y)=>[[x,y,x+2,y],[x+2,y,x+2,y+2],[x+2,y+2,x,y+2],[x,y+2,x,y]];
const key=(a,b,c,d)=>[a+':'+b,c+':'+d].sort().join('|');
const area=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
export function adaptiveMesh(chunks,budget){
 const observed=new Map(),divide=new Set(),cells=[];
 function add(x,y,h){
  const k=x+':'+y,p=observed.get(k);
  if(!Number.isFinite(h)||p&&Math.abs(p.h-h)>epsilon)throw Error('actual seam mismatch');
  if(!p)observed.set(k,{x,y,h});
 }
 const p=(x,y)=>observed.get(x+':'+y);
 for(const c of chunks)for(let j=0;j<=S;j++)for(let i=0;i<=S;i++)add(c.x*S+i,c.y*S+j,c.elevationSamples[j*(S+1)+i]);
 for(const c of chunks)for(let j=0;j<S;j+=2)for(let i=0;i<S;i+=2){
  const x=c.x*S+i,y=c.y*S+j,coords=sides(x,y);
  const a=p(x,y).h,b=p(x+2,y).h,d=p(x,y+2).h,e=p(x+2,y+2).h;
  const detailed=Math.max(Math.abs(p(x+1,y).h-(a+b)*.5),Math.abs(p(x+2,y+1).h-(b+e)*.5),
   Math.abs(p(x+1,y+2).h-(d+e)*.5),Math.abs(p(x,y+1).h-(a+d)*.5),Math.abs(p(x+1,y+1).h-(a+e)*.5))>budget;
  for(let k=0;k<4;k++)if(detailed||(k===0&&j===0)||(k===1&&i===S-2)||(k===2&&j===S-2)||(k===3&&i===0))
    divide.add(key(...coords[k]));
  cells.push({x,y,coords,detailed,chunk:c});
 }
 const patches=new Map(),faces=[],used=new Set();
 const rect=(x,y,k,out)=>{
  const a=p(x,y),b=p(x+k,y),c=p(x+k,y+k),d=p(x,y+k);
  out.push([a,b,c],[a,c,d]);
 };
 for(const cell of cells){
  const {x,y,coords,detailed,chunk}=cell, patch=[];
  if(detailed){for(let j=0;j<2;j++)for(let i=0;i<2;i++)rect(x+i,y+j,1,patch);}
  else if(coords.some(t=>divide.has(key(...t)))){
   const rim=[];
   for(const [x0,y0,x1,y1] of coords){
    rim.push(p(x0,y0)); if(divide.has(key(x0,y0,x1,y1)))rim.push(p((x0+x1)*.5,(y0+y1)*.5));
   }
   const pivot=p(x+1,y+1);
   for(let j=0;j<rim.length;j++)patch.push([pivot,rim[j],rim[(j+1)%rim.length]]);
  }else rect(x,y,2,patch);
  patches.set(x+':'+y,patch);
  for(const t of patch){faces.push({chunk,t});for(const v of t)used.add(v);}
 }
 function read(x,y){
  const bx=Math.floor(x/2)*2,by=Math.floor(y/2)*2;
  for(const [dx,dy] of [[0,0],[-2,0],[0,-2],[-2,-2]])for(const [a,b,c] of patches.get((bx+dx)+':'+(by+dy))??[]){
   const u=area({x,y},b,c)/area(a,b,c),v=area(a,{x,y},c)/area(a,b,c),w=1-u-v;
   if(Math.min(u,v,w)>=-1e-10)return u*a.h+v*b.h+w*c.h;
  }
  return null;
 }
 return {faces,used:used.size,read,observed:observed.size};
}
