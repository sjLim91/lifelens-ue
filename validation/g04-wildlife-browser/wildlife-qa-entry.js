import {FieldSpriteAtlas} from './src/render/field-asset-atlas.ts';
import {FIELD_WILDLIFE_ATLAS as config,FIELD_WILDLIFE_CLIPS as land,FIELD_WILDLIFE_FISH_CLIPS as water} from './src/render/field-wildlife-motion.ts';
const result=document.querySelector('#qa-result');
const atlas=new FieldSpriteAtlas(()=>{});
const buffer=document.createElement('canvas'), b=buffer.getContext('2d',{willReadFrequently:true});
const board=document.createElement('canvas');board.width=500;board.height=316;
const g=board.getContext('2d');g.fillStyle='#758366';g.fillRect(0,0,500,316);
const animals=[['Deer','Female'],['Deer','Male'],['Hare','Female'],['Wolf','Female'],['Tiger','Female'],['FreshwaterFish','Female']];
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let total=0;
async function frame(animal,dir,clip,index,cell){
 buffer.width=cell;buffer.height=cell;
 for(let i=0;i<45;i++){
  b.clearRect(0,0,cell,cell);
  const x=cell*.5,y=(animal.species==='FreshwaterFish'?config.fishAnchor:config.anchor)*cell;
  if(atlas.drawWildlife(b,animal,{direction:dir,clip,phase:(index+.125)/config.frames},x,y,cell)){
   const a=b.getImageData(0,0,cell,cell).data;
   let hash=2166136261,solid=0,edge=0;
   for(let y=0;y<cell;y++)for(let x=0;x<cell;x++){
    const k=(y*cell+x)*4;
    if(a[k+3]>=185){
     solid++;if(x===0||y===0||x===cell-1||y===cell-1)edge++;
    }
    for(let j=0;j<4;j++)hash=Math.imul(hash^a[k+j],16777619);
   }
   if(!solid)throw Error('blank: '+[animal.species,animal.sex,dir,clip,index]);
   total++;
   return {solid,edge,hash:hash>>>0};
  }
  await wait(40);
 }
 throw Error('sheet unresolved: '+[animal.species,animal.sex,dir,clip,index]);
}
try{
 const summary=[];
 for(const [species,sex] of animals){
  const animal={species,sex},fish=species==='FreshwaterFish', cell=species==='Deer'?config.deerCell:config.cell;
  const clips=fish?water:land, groups=[]; let blank=0,edges=0;
  for(const clip of clips)for(let dir=0;dir<config.directions;dir++){
   const sequence=[];
   for(let k=0;k<config.frames;k++){
    const data=await frame(animal,dir,clip,k,cell);
    if(!data.solid)blank++;
    if(data.edge)edges++;
    sequence.push(data.hash);
    if(species==='Tiger'&&dir===2&&['idle','walk','run','rest'].includes(clip)){
     const row=['idle','walk','run','rest'].indexOf(clip);
     g.drawImage(buffer,38+k*112,row*79,80,80);
     g.fillStyle='#28342b';g.font='10px sans-serif';g.fillText(clip,5,row*79+62);
    }
   }
   groups.push({clip,dir,distinct:new Set(sequence).size});
  }
  summary.push({species,sex,cell,blank,edges,frames:groups.length*config.frames,
    movingStatic:groups.filter(x=>['walk','run','swim'].includes(x.clip)&&x.distinct===1),groups:groups.length});
 }
 result.textContent=JSON.stringify({status:'pass',total,summary,board:board.toDataURL('image/png')});
}catch(e){result.textContent=JSON.stringify({status:'fail',total,error:String(e)});}
