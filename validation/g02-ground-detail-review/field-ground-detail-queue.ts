import type {TerrainChunk} from '../runtime/core-types';
export type DetailCorner={u:number;v:number;screen:{x:number;y:number}};
export type DetailTriangle={x:number;y:number;points:readonly [DetailCorner,DetailCorner,DetailCorner]};
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const wet=(c:TerrainChunk|undefined)=>!c||c.waterKind!=='None'||c.waterFootprintLinear||Number(c.waterFootprintRadiusCells)>0;

type Ready={bitmap?:ImageBitmap,error?:string,workerMs?:number};
export class FieldGroundDetailQueue {
 private worker?:Worker;
 private pending?:{cb:(r:Ready)=>void,id:number};
 private serial=0;
 dispose(){this.pending=undefined;this.worker?.terminate();this.worker=undefined;}
 request(w:number,h:number,all:readonly DetailTriangle[],chunks:readonly TerrainChunk[],cb:(r:Ready)=>void):boolean{
   if(this.pending)return false;
   if(!this.worker){
     this.worker=new Worker(new URL('./field-ground-detail.worker.ts',import.meta.url),{type:'module'});
     this.worker.onmessage=(e:MessageEvent<Ready&{id:number}>)=>{
       const p=this.pending;
       if(!p||e.data.id!==p.id){e.data.bitmap?.close();return;}
       this.pending=undefined;p.cb(e.data);
     };
     this.worker.onerror=(e:ErrorEvent)=>{
       const p=this.pending;this.pending=undefined;p?.cb({error:e.message||'screen worker error'});
     };
   }
   const by=new Map(chunks.map(c=>[c.x+':'+c.y,c]));
   const protect=new Map<string,number[][]>(), verts:number[]=[], uv:number[]=[], mask:number[]=[];
   const Y=all[0]?.y??0;
   for(const f of all){
    const id=f.x+':'+f.y;
    let near=protect.get(id);
    if(!near){
     near=[];
     for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)
      if(wet(by.get((f.x+dx)+':'+(f.y+dy))))near.push([dx,dy]);
     protect.set(id,near);
    }
    for(const {u,v,screen} of f.points){
     verts.push(screen.x/w*2-1,1-screen.y/h*2,-Math.max(-.98,Math.min(.98,(f.y+v-Y)*.075)));
     uv.push(f.x+u-.5,f.y+v-.5);
     let clear=1;
     for(const [x,y] of near){
      clear=Math.min(clear,clamp((Math.hypot(u-x-clamp(u-x),v-y-clamp(v-y))-.055)/.14));
     }
     mask.push(clear);
    }
   }
   if(verts.length===0)return false;

   const id=++this.serial, v=new Float32Array(verts),u=new Float32Array(uv),d=new Float32Array(mask);
   this.pending={cb,id};
   try{this.worker.postMessage({id,w,h,verts:v,uv:u,mask:d},[v.buffer,u.buffer,d.buffer]);}
   catch(e){this.pending=undefined;throw e;}
   return true;
 }
}
