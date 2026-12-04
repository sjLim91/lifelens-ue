import { FieldSpriteAtlas } from './src/render/field-asset-atlas';
import { deriveResidentLifeVisualState, type LifeVisualStage } from './src/render/resident-life-presentation';
import { fieldLifeStageScale } from './src/render/field-resident-actions';
import type { Resident } from './src/runtime/core-types';
const stages:LifeVisualStage[]=['Baby','Toddler','Child','Teen','Adult','Elderly'];
const labels=['아기','유아','어린이','청소년','성인','노년'];
const directions=['S','SW','W','NW','N','NE','E','SE'];
const poses=['idle','walk','gather','wash','sleep'] as const;
const label=['대기','걷기','채집','씻기','수면'];
const atlas=new FieldSpriteAtlas(()=>{},true);atlas.warm();
const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
const ctx=canvas.getContext('2d',{willReadFrequently:true})!;
const plate=(document.querySelector('#plate') as HTMLCanvasElement).getContext('2d')!;
const hashes=(bytes:ArrayLike<number>)=>{let h=2166136261;for(let i=0;i<bytes.length;i++)h=Math.imul((h^bytes[i])>>>0,16777619);return (h>>>0).toString(16).padStart(8,'0');};
const test=(female:boolean,wrapped:boolean,s:LifeVisualStage,p:typeof poses[number],f:string)=>{
 ctx.clearRect(0,0,128,128);ctx.save();ctx.translate(64,100);
 const drawn=atlas.drawRigResident(ctx,female,wrapped,f,p,.38,95,112,s,p==='gather'?'Forage':undefined);
 ctx.restore();return drawn;
};
const meta=stages.map((stage,i)=>{
 const r={lifeStage:stage,ageYears:[0,3,8,15,30,78][i],alive:true} as Resident;
 return {stage,observed:deriveResidentLifeVisualState(r).stage,scale:fieldLifeStageScale(r)};
});
const tasks=[false,true].flatMap(female=>[false,true].flatMap(wrapped=>stages.flatMap(stage=>poses.flatMap(pose=>directions.map(facing=>({female,wrapped,stage,pose,facing}))))));
const until=performance.now()+18000;
let ready=0;
for(;;){
 ready=tasks.reduce((n,t)=>n+Number(test(t.female,t.wrapped,t.stage,t.pose,t.facing)),0);
 if(ready===tasks.length||performance.now()>until)break;
 await new Promise(r=>setTimeout(r,130));
}
const records=tasks.map(t=>{
 const painted=test(t.female,t.wrapped,t.stage,t.pose,t.facing);
 const pixels=ctx.getImageData(0,0,128,128).data;
 let shown=0,box=[128,128,-1,-1];
 for(let n=3;n<pixels.length;n+=4)if(pixels[n]>32){
   const q=(n-3)/4,x=q%128,y=(q-x)/128;
   shown++;box=[Math.min(x,box[0]),Math.min(y,box[1]),Math.max(x,box[2]),Math.max(y,box[3])];
 }
 return {...t,painted,shown,box,normalizedPixelKey:hashes(pixels)};
});
plate.fillStyle='#172821';plate.fillRect(0,0,950,730);
plate.fillStyle='#f0f4df';plate.font='14px system-ui';
for(let i=0;i<5;i++){plate.fillText(label[i]+'·여',100+i*81,28);plate.fillText(label[i]+'·남',527+i*81,28);}
for(let row=0;row<stages.length;row++){
 const top=46+row*109;
 plate.fillStyle='#f0f4df';plate.fillText(labels[row],12,top+58);
 for(const female of [true,false])for(let col=0;col<poses.length;col++){
   test(female,false,stages[row],poses[col],'SE');
   const x=(female?76:503)+col*81;
   plate.fillStyle='#294336';plate.fillRect(x+2,top+2,77,100);
   plate.drawImage(canvas,x,top,81,100);
 }
}
const assets=await Promise.all(performance.getEntriesByType('resource').map(e=>e.name).filter(s=>/\/(sleep-rig|walk-rig|action-rig|gather-rig)-/.test(s)).map(async src=>{
 const res=await fetch(src),bytes=await res.arrayBuffer();
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return {file:new URL(src).pathname,bytes:bytes.byteLength,http:res.status,sha256:Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')};
}));
const receipt={ready,total:tasks.length,meta,records,assets,condition:'atlas only, synthetic visual stage values, no Core'};
Object.assign(window,{__ageAtlasReceipt:receipt,__ageAtlasPlate:plate.canvas.toDataURL('image/png')});
