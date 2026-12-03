import { adaptG01Scene } from './repo/web/src/render/g01-scene-draft-local';
import { buildG01TriangleView } from './repo/web/src/render/g01-triangle-adapter-local.mjs';
const ok=(p:unknown,label:string)=>{if(!p)throw Error(label);};
const mean=(a:number,b:number)=>(a+b)*.5;
const p95=(samples:number[])=>[...samples].sort((a,b)=>a-b)[Math.ceil(samples.length*.95)-1]??null;
(globalThis as any).probe=async()=>{
 const inputs=await fetch('./fixture.json').then(r=>r.json()),stats=[];
 for(const f of inputs){
  const input={...f,centerX:f.x,centerY:f.y};
  const base=adaptG01Scene(input,{zoom:1.4,panX:.3,panZ:-.2});
  ok(base.available,'adapter');
  const canvas=document.createElement('canvas'); document.body.append(canvas);
  const ctx=canvas.getContext('2d')!;
  let checks=0,mismatches=0,occluded=0,notVisible=0,edgeCount=0,seamErrors=0,maxError=0,missingSize=0,renderedSizes=0;
  const buildMs:number[]=[],paintMs:number[]=[],picksMs:number[]=[];
  for(const [width,height] of [[412,915],[915,412],[360,800],[1440,900],[412,915]]){
   const start=performance.now(),view=buildG01TriangleView(base,{width,height});buildMs.push(performance.now()-start);
   if(!view)throw Error('view');
   canvas.width=width;canvas.height=height;
   const render=performance.now();view.paint(ctx);ctx.getImageData(Math.round(width*.5),Math.round(height*.5),1,1);paintMs.push(performance.now()-render);
   renderedSizes++;
   const edges=new Map<string,any>();
   for(const {face,screen,chunk} of view.faces)for(const [i,j] of [[0,1],[1,2],[2,0]]){
     const a=face[i],b=face[j],p=screen[i],q=screen[j];
     const acrossX=a.x===b.x&&Number.isInteger(a.x+.5);
     const acrossY=a.y===b.y&&Number.isInteger(a.y+.5);
     if(!acrossX&&!acrossY)continue;
     const key=[a.index,b.index].sort((x,y)=>x-y).join(':');
     const pair=edges.get(key);
     if(!pair){edges.set(key,{a,b,p,q,chunks:new Set([chunk.x+':'+chunk.y])});continue;}
     pair.chunks.add(chunk.x+':'+chunk.y);
   }
   let selected=0;
   for(const {a,b,p,q,chunks} of edges.values()){
     if(chunks.size!==2||selected++%3)continue;
     const x=mean(p.x,q.x),y=mean(p.y,q.y);
     if(x<0||x>=width||y<0||y>=height){notVisible++;continue;}
     edgeCount++;
     const t=performance.now(),r=view.read(x,y);picksMs.push(performance.now()-t);
     if(!r){mismatches++;continue;}
     const reference=view.faces[r.faceIndex].face.map(v=>v.index);
     if(!reference.includes(a.index)||!reference.includes(b.index)){occluded++;continue;}
     const actual=Math.hypot(r.worldX-(mean(a.x,b.x)+f.x+.5)*8,r.worldZ-(mean(a.y,b.y)+f.y+.5)*8,r.elevation-mean(a.h,b.h));
     maxError=Math.max(maxError,actual);if(actual>1e-8)seamErrors++; checks++;
   }
   const withoutCenter=adaptG01Scene({...input,terrain:{...input.terrain,chunks:input.terrain.chunks.filter(c=>c.x!==f.x||c.y!==f.y)}},{zoom:1.4,panX:.3,panZ:-.2});
   const missing=buildG01TriangleView(withoutCenter,{width,height});
   ok(missing&&missing.faces.length===3072&&!missing.faces.some(t=>t.chunk.x===f.x&&t.chunk.y===f.y),'missing chunk must not draw substitute ground');
   missingSize++;
  }
  ok(checks>100&&seamErrors===0&&mismatches===0,'exact shared seams '+JSON.stringify({checks,seamErrors,mismatches}));
  canvas.width=0;canvas.height=0;canvas.remove();
  stats.push({seed:f.seed,checks,occluded,notVisible,edgeCount,seamErrors,mismatches,maxError,renderedSizes,missingSize,disposed:!canvas.isConnected&&canvas.width===0,
   buildMsP95:p95(buildMs),paintReadbackMsP95:p95(paintMs),pickMsP95:p95(picksMs)});
 }
 return {stats,summary:{device:'software Chromium',timing:'small 5-size sweep; draw plus forced pixel readback'}};
};
