import { adaptG01Scene } from './repo/web/src/render/g01-scene-draft-local';
import { buildG01TriangleView } from './repo/web/src/render/g01-triangle-adapter-local.mjs';
const ok=(p:unknown,label:string)=>{if(!p)throw Error(label);};
(globalThis as any).probe=async()=>{
 const frozen=await fetch('./fixture.json').then(r=>r.json()),stats=[];
 for(const f of frozen)for(const setup of [[412,915,1.4,0,0],[915,412,2.1,.4,-.6],[1440,900,.8,-.3,.2]]){
   const [width,height,zoom,panX,panZ]=setup;
   const input={...f,centerX:f.x,centerY:f.y};
   const source=adaptG01Scene(input,{zoom,panX,panZ});ok(source.available,'source');
   const view=buildG01TriangleView(source,{width,height});if(!view)throw Error('view');
   const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
   const g=canvas.getContext('2d')!;view.paint(g);
   ok(view.faces.length===3200&&view.vertices===1681&&view.omitted===0,'mesh contract');
   const paths=view.faces.map(t=>{
     const p=new Path2D();p.moveTo(t.screen[0].x,t.screen[0].y);p.lineTo(t.screen[1].x,t.screen[1].y);p.lineTo(t.screen[2].x,t.screen[2].y);p.closePath();return p;
   });
   let boundary=0, visible=0, comparisons=0, maxError=0, overlaps=0;
   for(let i=0;i<view.faces.length;i+=5){
     const t=view.faces[i];const weights=[.2,.3,.5];
     const x=t.screen.reduce((s,v,j)=>s+v.x*weights[j],0),y=t.screen.reduce((s,v,j)=>s+v.y*weights[j],0);
     if(x<0||x>=width||y<0||y>=height)continue;
     let top=-1;
     for(let j=paths.length-1;j>=0;j--)if(g.isPointInPath(paths[j],x,y)){top=j;break;}
     if(top===-1)continue;
     const hit=view.read(x,y);
     ok(hit&&hit.faceIndex===top,'same front face as Canvas path '+ JSON.stringify({seed:f.seed,setup,i,top,hit,x,y}));
     comparisons++;
     if(top!==i){overlaps++;continue;}
     visible++;
     const expectedX=t.face.reduce((s,v,j)=>s+v.x*weights[j],0)*8+(f.x+.5)*8;
     const expectedZ=t.face.reduce((s,v,j)=>s+v.y*weights[j],0)*8+(f.y+.5)*8;
     const h=t.face.reduce((s,v,j)=>s+v.h*weights[j],0);
     const e=Math.hypot(hit.worldX-expectedX,hit.worldZ-expectedZ,hit.elevation-h);
     maxError=Math.max(maxError,e);ok(e<1e-8,'translated coordinate mismatch');
     if(t.face.some(p=>Number.isInteger(p.x+.5)||Number.isInteger(p.y+.5)))boundary++;
   }
   ok(view.read(-1,0)===null&&view.read(width,height)===null,'outside canvas');
   ok(visible>=200&&boundary>=50&&comparisons>=visible,'samples');
   stats.push({seed:f.seed,setup,comparisons,visible,overlaps,boundary,maxError,vertices:view.vertices,triangles:view.faces.length});
 }
 return {stats};
};
