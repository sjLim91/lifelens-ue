from pathlib import Path
root=Path('repo/web/src/render')
def edit(path,a,b,count=1):
 p=root/path
 s=p.read_text()
 assert s.count(a)==count,(path,a,s.count(a))
 p.write_text(s.replace(a,b))
queue='field-g02-worker-queue.ts'
edit(queue,'request:FieldRasterRequest;id:number};','request:FieldRasterRequest;id:number;qaBuild?:()=>FieldRasterRequest;qaReserved?:number};')
edit(queue,'const maxFrameBytes=','const qaEmptyFaces=new Float64Array(0),qaEmptyTexture=new Uint8ClampedArray(0);\nconst maxFrameBytes=')
edit(queue,'  this.generation++;this.pending=[];','''  const q=(globalThis as any).__qaLazyRaster;
  if(q)for(const p of this.pending){
    const bytes=p.request.texture.byteLength+p.request.faces.byteLength;
    q.abandoned++;
    if(bytes){q.abandonedBuilt++;q.abandonedAllocatedBytes+=bytes;}
    q.abandonedReservedBytes+=p.qaReserved??bytes;
  }
  this.generation++;this.pending=[];''')
edit(queue,'p.request.texture.byteLength+p.request.faces.byteLength,0)', '(p.qaReserved??(p.request.texture.byteLength+p.request.faces.byteLength)),0)',2)
edit(queue,'build:()=>FieldRasterRequest){','build:()=>FieldRasterRequest,qaReserve?:{bytes:number;textureW:number;textureH:number}){')
edit(queue,'''  const request=build();
  if(this.qaWide&&bytes+request.texture.byteLength+request.faces.byteLength+this.queuedBytes()>maxQueueBytes){this.totals.skipped++;return;}
  const pending={key,generation:this.generation,id:++this.next,request};''','''  const q=(globalThis as any).__qaLazyRaster;
  if(qaReserve&&bytes+qaReserve.bytes+this.queuedBytes()>maxQueueBytes){this.totals.skipped++;return;}
  const request:FieldRasterRequest=qaReserve?{w,h,originX:0,originY:0,textureW:qaReserve.textureW,textureH:qaReserve.textureH,faces:qaEmptyFaces,texture:qaEmptyTexture}:build();
  if(q&&!qaReserve){q.built++;q.bytes+=request.texture.byteLength+request.faces.byteLength;}
  if(!qaReserve&&this.qaWide&&bytes+request.texture.byteLength+request.faces.byteLength+this.queuedBytes()>maxQueueBytes){this.totals.skipped++;return;}
  const pending:Job={key,generation:this.generation,id:++this.next,request,qaBuild:qaReserve?build:undefined,qaReserved:qaReserve?.bytes};''')
edit(queue,'''  const j=this.pending.shift()!;this.busy=j;this.totals.submitted++;''','''  const j=this.pending.shift()!;
  if(j.generation!==this.generation){this.pump();return;}
  const info=(globalThis as any).__qaLazyRaster;
  if(j.qaBuild){
    const q=j.qaBuild(),actual=q.texture.byteLength+q.faces.byteLength;
    if(actual!==j.qaReserved||q.w!==j.request.w||q.h!==j.request.h){this.disable();return;}
    j.request=q;j.qaBuild=undefined;j.qaReserved=undefined;
    if(info){info.lateBuild++;info.built++;info.bytes+=actual;}
  }
  this.busy=j;
  if(info)info.submitted++;
  this.totals.submitted++;''')
preview='field-g02-preview.ts'
edit(preview,' stats={calls:',' private readonly qaLazyGeometry=typeof location!==\'undefined\'&&new URLSearchParams(location.search).get(\'qaLazyGeometry\')===\'1\';\n stats={calls:')
edit(preview,'''       faces:packed,texture:new Uint8ClampedArray(texture.data),bitmap:this.preferBitmap};
     });''','''       faces:packed,texture:new Uint8ClampedArray(texture.data),bitmap:this.preferBitmap};
     },this.qaLazyGeometry?{bytes:(prepareFull?complete.length:projected.length)*12*8+texture.data.byteLength,textureW:texture.width,textureH:texture.height}:undefined);''')
