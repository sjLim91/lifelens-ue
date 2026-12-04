import { FieldSpriteAtlas } from './src/render/field-asset-atlas.ts';

const result=document.querySelector('#qa-result');
const directions=['S','SW','W','NW','N','NE','E','SE'];
const ages=['Baby','Toddler','Child','Teen','Adult','Elderly'];
const actions=['eat','drink','wash','build','craft','tend','work','talk','care','teach'];
const canv=document.createElement('canvas');
canv.width=96;canv.height=112;
const ctx=canv.getContext('2d',{willReadFrequently:true});
const atlas=new FieldSpriteAtlas(()=>{},true);
atlas.warm();
function assert(ok,msg){if(!ok)throw Error(msg);}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let total=0;
async function frame(female,wrapped,facing,pose,phase,age='Adult',material){
 for(let attempt=0;attempt<30;attempt++){
  ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,96,112);
  ctx.translate(48,female?95.4:95);
  if(!atlas.drawRigResident(ctx,female,wrapped,facing,pose,phase,96,112,age,material)){
   await wait(30);continue;
  }
  const rgba=ctx.getImageData(0,0,96,112).data;
  let count=0,edge=0,sum=2166136261;
  for(let y=0;y<112;y++)for(let x=0;x<96;x++){
   const k=(y*96+x)*4,a=rgba[k+3];
   if(a>=185){count++;if(x===0||y===0||x===95||y===111)edge++; }
   for(let i=0;i<4;i++)sum=Math.imul(sum^rgba[k+i],16777619);
  }
  assert(count>20,'blank '+[female,wrapped,facing,pose,phase,age]);
  assert(!edge,'opaque crop edge '+[female,wrapped,facing,pose,phase,age,edge]);
  total++;
  return sum>>>0;
 }
 throw Error('sheet did not render '+[female,wrapped,facing,pose,phase,age,material]);
}
try{
 const sequences=[];
 for(const female of [false,true])for(const wrapped of [false,true])for(const dir of directions){
  const walk=[];
  for(let col=0;col<8;col++)walk.push(await frame(female,wrapped,dir,'walk',col/8+.01));
  await frame(female,wrapped,dir,'idle',0);
  for(const mat of [undefined,'PlantFood','Stone'])for(let col=0;col<4;col++)await frame(female,wrapped,dir,'gather',col/4+.01,'Adult',mat);
  for(const pose of actions)for(let col=0;col<4;col++)await frame(female,wrapped,dir,pose,col/4+.01);
  for(const age of ages)await frame(female,wrapped,dir,'sleep',0,age);
  sequences.push({female,wrapped,dir,distinct:new Set(walk).size});
 }
 const identicalDirections=sequences.filter(x=>x.distinct===1).length;
 assert(identicalDirections===0,'walking loop frozen');
 result.textContent=JSON.stringify({status:'pass',total,sequences,identicalDirections});
}catch(e){
 result.textContent=JSON.stringify({status:'fail',total,error:String(e)});
}
