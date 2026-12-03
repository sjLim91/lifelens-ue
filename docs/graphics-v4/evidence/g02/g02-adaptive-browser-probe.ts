import { adaptiveMesh } from './g02-adaptive-mesh.mjs';
import { createFieldSurfaceMesh } from './repo/web/src/render/field-surface-mesh.mjs';
import { createIsometricProjection } from './repo/web/src/render/isometric-projection';
const check=(p:unknown,tag:string)=>{if(!p)throw Error(tag);};
const q=(a:number[],r:number)=>[...a].sort((x,y)=>x-y)[Math.ceil(a.length*r)-1];
const clamp=(n:number)=>Math.max(0,Math.min(255,Math.round(n)));
const edgesKey=(a:any,b:any)=>[a.x+':'+a.y,b.x+':'+b.y].sort().join('|');
(globalThis as any).probe=async()=>{
const inputs=await fetch('./fixture.json').then(r=>r.json()),rows=[];
for(const f of inputs){
 const chunks=f.terrain.chunks,opts={width:412,height:915,extent:5,zoom:3.2,centerChunkX:f.x,centerChunkY:f.y};
 const before=JSON.stringify(chunks),proj=createIsometricProjection(opts);
 const original=createFieldSurfaceMesh(chunks,[f.x,f.y]), cases=[];
 for(const budget of [.0015,.003,.006]){
  const now=performance.now();
  const mesh=adaptiveMesh(chunks,budget);const buildMs=performance.now()-now;
  const edgeCount=new Map();
  for(const {t,chunk} of mesh.faces) for(const [i,j] of [[0,1],[1,2],[2,0]]){
    const k=edgesKey(t[i],t[j]);
    if(!edgeCount.has(k))edgeCount.set(k,[]);
    edgeCount.get(k).push(chunk.x+':'+chunk.y);
  }
  check([...edgeCount.values()].every(x=>x.length===1||x.length===2),'invalid mesh edge count');
  const minX=Math.min(...chunks.map(c=>c.x))*16,maxX=(Math.max(...chunks.map(c=>c.x))+1)*16;
  const minY=Math.min(...chunks.map(c=>c.y))*16,maxY=(Math.max(...chunks.map(c=>c.y))+1)*16;
  let outer=0;
  for(const [k,a] of edgeCount.entries())if(a.length===1){
   const [[x,y],[u,v]]=k.split('|').map(p=>p.split(':').map(Number));
   check(x===u&&(x===minX||x===maxX)||y===v&&(y===minY||y===maxY),'internal one-sided triangle edge');
   outer++;
  }
  check(outer===320,'every span on four 5-chunk outer edges is present');
  let shared=0;
  const cx=new Set(chunks.map(c=>c.x+':'+c.y));
  for(const c of chunks)for(const [dx,dy] of [[1,0],[0,1]]){
    if(!cx.has((c.x+dx)+':'+(c.y+dy)))continue;
    for(let k=0;k<16;k++){
      const x=c.x*16+(dx?16:k),y=c.y*16+(dy?16:k),x1=x+(dy?1:0),y1=y+(dx?1:0);
      const pair=edgeCount.get(edgesKey({x,y},{x:x1,y:y1}));
      check(pair?.length===2&&pair[0]!==pair[1],'hanging cross-chunk vertex'); shared++;
    }
  }
  const all:number[]=[],old:number[]=[],visible:number[]=[],oldVisible:number[]=[];
  for(const c of chunks)for(let j=0;j<17;j++)for(let i=0;i<17;i++){
    const x=c.x*16+i,y=c.y*16+j,h=c.elevationSamples[j*17+i];
    const ref=original.sample(x/16-f.x-.5,y/16-f.y-.5), a=mesh.read(x,y);
    if(a===null||!ref)throw Error('missing observed hit');
    const e=Math.abs(a-h),o=Math.abs(ref.h-h);
    all.push(e);old.push(o);
    const p=proj.project(x/16-f.x-.5,y/16-f.y-.5,h);
    if(p.x>=0&&p.x<opts.width&&p.y>=0&&p.y<opts.height){visible.push(e*proj.relief);oldVisible.push(o*proj.relief);}
  }
  check(Math.max(...all)<=budget+1e-12,'height deviation beyond chosen tolerance');
  check(mesh.faces.length<chunks.length*512,'no gain over full-resolution surfaces');
  const canvas=document.createElement('canvas');canvas.width=opts.width;canvas.height=opts.height;
  const g=canvas.getContext('2d')!;
  const drawMs=[];
  for(let i=0;i<5;i++){
   const start=performance.now();
   g.fillStyle='#172a31';g.fillRect(0,0,opts.width,opts.height);
   for(const {t,chunk} of mesh.faces){
    const tx=t.map(v=>proj.project(v.x/16-f.x-.5,v.y/16-f.y-.5,v.h));
    const relative=(t[1].h-t[0].h)-(t[2].h-t[0].h);
    const light=clamp(114+relative*820);
    g.fillStyle=chunk.waterKind==='Ocean'||chunk.waterKind==='Lake'?'#416f86':`rgb(${light} ${clamp(light+16)} ${clamp(light-32)})`;
    g.beginPath();g.moveTo(tx[0].x,tx[0].y);g.lineTo(tx[1].x,tx[1].y);g.lineTo(tx[2].x,tx[2].y);g.closePath();g.fill();
   }
   g.getImageData(206,450,1,1);
   drawMs.push(performance.now()-start);
  }
  cases.push({budget,shared,outer,constVertices:original.vertices.size,adaptiveVertices:mesh.used,adaptiveTriangles:mesh.faces.length,
   coarseTriangles:original.cells.length*2,fullTriangles:chunks.length*512,maxError:Math.max(...all),p95Error:q(all,.95),originalMaxError:Math.max(...old),
   visible:visible.length,pxMax:Math.max(...visible),pxP95:q(visible,.95),above1px:visible.filter(x=>x>1).length,
   coarsePxMax:Math.max(...oldVisible),coarseAbove1px:oldVisible.filter(x=>x>1).length,buildMs,drawReadbackP95:q(drawMs,.95)});
 }
 check(before===JSON.stringify(chunks),'Core observation mutated');
 rows.push({seed:f.seed,hash:f.sha,caseList:cases});
}
return {rows};
};
