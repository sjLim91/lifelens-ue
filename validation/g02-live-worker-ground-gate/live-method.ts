 private readonly qaDryWorkerOn=new URLSearchParams(location.search).get('qaLiveDryWorker')==='1';
 private qaLiveGate?:ReturnType<typeof qaFrameQueue>;
 private qaLiveView?:{pose:string;revision:object};
 private qaSelectedWorkerGroup=false;
 private qaNotifyWorkerView?:()=>void;
 private qaLiveRefresh?:number;
 private qaCheckDryView(pose:string,revision:object){
  if(!this.qaDryWorkerOn)return;
  if(this.qaLiveView?.pose===pose&&this.qaLiveView.revision===revision)return;
  this.qaLiveGate?.invalidate();
  this.qaLiveView={pose,revision};
 }
 private qaOpenDryWorker(){
  if(this.qaLiveGate)return this.qaLiveGate;
  try{
   const w=new Worker(new URL('./field-g02-b2-qa.worker.ts',import.meta.url),{type:'module'});
   const q=this.qaLiveGate=qaFrameQueue({
    maxInput:8*1024*1024,maxOutput:8*1024*1024,softDeadline:140,
    send:job=>{
     const tape=job.payload as {pieces:QaDrawPiece[];l:number;t:number;w:number;h:number;smooth:boolean};
     const materials:{width:number;height:number;rgba:ArrayBuffer}[]=[],ids=new Map<HTMLCanvasElement,number>();
     const pieces=tape.pieces.map(p=>{
      let image=ids.get(p.image);
      if(image===undefined){
       const src=this.sources.get(p.image);
       if(!src)throw Error('missing original dry material');
       image=materials.length;ids.set(p.image,image);
       const rgba=src.data.slice().buffer as ArrayBuffer;
       materials.push({width:src.width,height:src.height,rgba});
      }
      return {...p,image,world:p.world&&{...p.world,key:this.identify(p.world.key)}};
     });
     const {payload,payloadBytes,...meta}=job;
     if(!payload||payloadBytes<0)throw Error('invalid dry worker allocation');
     w.postMessage({meta,materials,tape:{...tape,pieces}},materials.map(m=>m.rgba));
    },
    stop:()=>w.terminate()
   });
   w.onmessage=e=>{
    const a=e.data;
    if(!a?.bitmap){q.fail();return;}
    q.receive({...a.meta,bitmap:a.bitmap},performance.now());
    if(q.get(a.meta)===a.bitmap&&this.qaLiveRefresh===undefined){
     this.qaLiveRefresh=requestAnimationFrame(()=>{
      this.qaLiveRefresh=undefined;
      if(q.get(a.meta)===a.bitmap)this.qaNotifyWorkerView?.();
     });
    }
   };
   w.onerror=()=>q.fail();
   w.onmessageerror=()=>q.fail();
   (globalThis as any).__qaWorkerGateSnapshot=()=>({...q.stats(),...((globalThis as any).__qaWorkerGateNative??{})});
   return q;
  }catch{return undefined;}
 }
 private qaTakeDryWorkerGroup(layer:CanvasRenderingContext2D,pieces:QaDrawPiece[],l:number,t:number,w:number,h:number){
  if(!this.qaDryWorkerOn||!this.qaLiveView||this.qaSelectedWorkerGroup||!pieces.length||!pieces.every(p=>p.world))return false;
  const pixels=w*h;
  if(!Number.isSafeInteger(pixels)||pixels<=0||pixels>1150000||pieces.length>12)return false;
  const mem=new Set<HTMLCanvasElement>();
  let payloadBytes=0;
  for(const p of pieces){
   const img=this.sources.get(p.image);
   if(!img)return false;
   if(!mem.has(p.image)){mem.add(p.image);payloadBytes+=img.data.byteLength;}
   payloadBytes+=p.faces.length*144+p.world!.complete.length*144;
  }
  if(payloadBytes>2*1024*1024)return false;
  this.qaSelectedWorkerGroup=true;
  const q=this.qaOpenDryWorker();
  if(!q)return false;
  const now=performance.now();
  // Lost workers stop rather than queue unbounded inputs while the app draws the old path.
  q.expire(now-700);
  const smooth=layer.imageSmoothingEnabled;
  const {pose,revision}=this.qaLiveView;
  const key=JSON.stringify([pose,l,t,w,h,smooth,pieces.map(p=>[
   this.identify(p.image),this.identify(p.world!.key),p.edgeMask,p.faces.length,p.world!.camera])]);
  const meta={key,width:w,height:h,materialVersion:1,geometryVersion:this.identify(revision)};
  const stats=(globalThis as any).__qaWorkerGateNative;
  const bitmap=q.get(meta);
  if(bitmap){
   layer.drawImage(bitmap,l,t);
   if(stats)stats.used++;
   return true;
  }
  if(stats){stats.requests++;stats.fallback++;}
  q.request({...meta,payload:{pieces,l,t,w,h,smooth},payloadBytes},now);
  return false;
 }
