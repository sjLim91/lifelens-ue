"""Read-only audit of exact worker translation eligibility; no queue/cache behavior change."""
from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
a='     this.pipe.offer(requestKey,w,h,()=>{'
assert s.count(a)==1
s=s.replace(a,'''     const qaStatus=(globalThis as any).__qaTranslation;
     let dry=!!qaStatus?.active;
     if(dry)for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){
      const tile=lookup(chunk.x+ox,chunk.y+oy);
      if(!tile||tile.waterKind!=='None'||tile.waterFootprintLinear||Number(tile.waterFootprintRadiusCells)>0)dry=false;
     }
     this.pipe.offer(requestKey,w,h,()=>{''')
a='faces:packed,texture:new Uint8ClampedArray(texture.data),bitmap:this.preferBitmap};\n     });'
assert s.count(a)==1
p.write_text(s.replace(a,a[:-3]+'},dry);'))
p=Path('repo/web/src/render/field-g02-worker-queue.ts')
s="import {rasterizeGround} from './field-g02-raster.worker';\n"+p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
edit('type Job={key:string;generation:number;request:FieldRasterRequest;id:number};','''type Job={key:string;generation:number;request:FieldRasterRequest;id:number;qaDry?:boolean};
type QaTrace={id:number;generation:number;shape:string;done:boolean;request:FieldRasterRequest};''')
edit(' offer(key:string,w:number,h:number,build:()=>FieldRasterRequest){',' offer(key:string,w:number,h:number,build:()=>FieldRasterRequest,qaDry=false){')
edit('  const pending={key,generation:this.generation,id:++this.next,request};','  const pending={key,generation:this.generation,id:++this.next,request,qaDry};')
edit(' private pump(){',''' private qaTrail=new Map<string,QaTrace>();
 private qaBytes=0;
 private qaPumping(j:Job){
  const a=(globalThis as any).__qaTranslation;if(!a?.active)return;
  a.pumps++;if(!j.qaDry)return;a.dry++;
  const [chunk,material,mesh,,,ax,ay,bx,by,,,,]=JSON.parse(j.key);
  const q=j.request,key=String(chunk),shape=JSON.stringify([material,mesh,ax,ay,bx,by,q.w,q.h]);
  const old=this.qaTrail.get(key);
  if(old&&old.generation!==j.generation&&old.shape===shape){
   a.adjacent++;
   const prev=old.request,dx=q.originX-prev.originX,dy=q.originY-prev.originY;
   if((dx||dy)&&Number.isInteger(dx)&&Number.isInteger(dy)){
    a.integer++;
    let exact=q.faces.length===prev.faces.length;
    for(let i=0;exact&&i<q.faces.length;i++){
     const k=i%12,ax=k<6?(k%2?q.originY:q.originX):0,bx=k<6?(k%2?prev.originY:prev.originX):0;
     if(!Object.is(q.faces[i]-ax,prev.faces[i]-bx))exact=false;
    }
    if(exact){
     a.geometryExact++;if(old.done)a.alreadyDone++;
     if(a.pairs.length<3&&q.w*q.h<=200000)a.pairs.push({left:prev,right:{...q,faces:q.faces.slice(),texture:q.texture.slice()},dx,dy,wasDone:old.done});
    }
   }
  }
  const bytes=q.faces.byteLength+q.texture.byteLength;
  const size=(r:QaTrace)=>r.request.faces.byteLength+r.request.texture.byteLength;
  if(bytes>150000)return;
  if(old){this.qaBytes-=size(old);this.qaTrail.delete(key);}
  while(this.qaTrail.size>=96||this.qaBytes+bytes>3*1024*1024){
   const k=this.qaTrail.keys().next().value;if(k===undefined)break;
   this.qaBytes-=size(this.qaTrail.get(k)!);this.qaTrail.delete(k);a.evicts++;
  }
  this.qaTrail.set(key,{id:j.id,generation:j.generation,shape,done:false,request:{...q,faces:q.faces.slice(),texture:q.texture.slice()}});
  this.qaBytes+=bytes;a.peakBytes=Math.max(a.peakBytes,this.qaBytes);
  (globalThis as any).__qaTranslationProof??=((pairs:{left:FieldRasterRequest;right:FieldRasterRequest;dx:number;dy:number;wasDone:boolean}[])=>pairs.map(p=>{
   const a=rasterizeGround({id:1,...p.left}),b=rasterizeGround({id:2,...p.right});
   let changed=0,alpha=0,max=0,pixels=0;
   for(let i=0;i<a.length;i+=4){
    if(a[i+3])pixels++;
    if(a[i+3]!==b[i+3])alpha++;
    const d=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]),Math.abs(a[i+3]-b[i+3]));
    if(d){changed++;max=Math.max(max,d);}
   }
   return {dx:p.dx,dy:p.dy,wasDone:p.wasDone,changed,alpha,max,pixels};
  }));
 }
 private pump(){''')
edit('  const q=j.request;\n  try{this.worker.postMessage', '  const q=j.request;this.qaPumping(j);\n  try{this.worker.postMessage')
edit('  this.busy=undefined;\n  if(j.generation!==this.generation)', '''  this.busy=undefined;
  const qa=(globalThis as any).__qaTranslation;
  if(qa?.active&&j.qaDry){
   const entry=this.qaTrail.get(String(JSON.parse(j.key)[0]));
   if(entry?.id===j.id&&(r.bitmap?.width===entry.request.w&&r.bitmap.height===entry.request.h||r.rgba?.length===entry.request.w*entry.request.h*4))entry.done=true;
  }
  if(j.generation!==this.generation)''')
p.write_text(s)
