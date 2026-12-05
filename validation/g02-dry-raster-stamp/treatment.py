"""QA-only resident GPU target for consecutive dry operations; preserve exact order and barriers."""
from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(s.count(a),a)
 s=s.replace(a,b)
edit(' paint(pieces:readonly QaDrawPiece[],l:number,t:number,w:number,h:number,smooth:boolean){',''' paint(pieces:readonly QaDrawPiece[],l:number,t:number,w:number,h:number,smooth:boolean,
    region?:{x:number;y:number;w:number;h:number;first:boolean;sw:number;sh:number}){''')
edit('''  if(this.canvas.width<w)this.canvas.width=Math.ceil(w/128)*128;
  if(this.canvas.height<h)this.canvas.height=Math.ceil(h/128)*128;
  gl.viewport(0,this.canvas.height-h,w,h);
  gl.enable(gl.SCISSOR_TEST);gl.scissor(0,this.canvas.height-h,w,h);
  gl.disable(gl.BLEND);gl.disable(gl.DITHER);
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);''','''  const requiredW=region?.w??w,requiredH=region?.h??h;
  if(this.canvas.width<requiredW)this.canvas.width=Math.ceil(requiredW/128)*128;
  if(this.canvas.height<requiredH)this.canvas.height=Math.ceil(requiredH/128)*128;
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.enable(gl.SCISSOR_TEST);
  gl.disable(gl.BLEND);gl.disable(gl.DITHER);
  gl.clearColor(0,0,0,0);
  if(!region||region.first){
   gl.scissor(0,this.canvas.height-requiredH,requiredW,requiredH);
   gl.clear(gl.COLOR_BUFFER_BIT);
  }
  const y=(region?.sh??this.canvas.height)-h;
  if(region){
   if(!this.qaGetScratch(region.sw,region.sh))return false;
   gl.bindFramebuffer(gl.FRAMEBUFFER,this.qaScratchFbo!);
   gl.scissor(0,y,w,h);gl.clear(gl.COLOR_BUFFER_BIT);
  }
  gl.viewport(0,y,w,h);gl.scissor(0,y,w,h);''')
edit(' paint(pieces:readonly QaDrawPiece[],l:number,t:number,w:number,h:number,smooth:boolean,',''' private qaScratchFbo?:WebGLFramebuffer;
 private qaScratchTexture?:WebGLTexture;
 private qaStampProgram?:WebGLProgram;
 private qaScratchW=0;
 private qaScratchH=0;
 qaScratchBytes(){return this.qaScratchW*this.qaScratchH*4;}
 private qaGetScratch(w:number,h:number){
  const gl=this.gl;
  if(w*h*4>8*1024*1024)return false;
  if(!this.qaScratchFbo||!this.qaScratchTexture){
   this.qaScratchFbo=gl.createFramebuffer()??undefined;
   this.qaScratchTexture=gl.createTexture()??undefined;
   if(!this.qaScratchFbo||!this.qaScratchTexture)return false;
  }
  if(this.qaScratchW===w&&this.qaScratchH===h)return true;
  gl.bindFramebuffer(gl.FRAMEBUFFER,this.qaScratchFbo);
  gl.bindTexture(gl.TEXTURE_2D,this.qaScratchTexture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.qaScratchTexture,0);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)return false;
  this.qaScratchW=w;this.qaScratchH=h;
  return true;
 }
 private qaStamp(w:number,h:number,sx:number,dx:number,dy:number){
  const gl=this.gl;
  if(!this.qaStampProgram){
   const make=(type:number,code:string)=>{
    const a=gl.createShader(type);if(!a)throw Error('stamp shader');
    gl.shaderSource(a,code);gl.compileShader(a);
    if(!gl.getShaderParameter(a,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(a)??'stamp shader compile');
    return a;
   };
   const vs=make(gl.VERTEX_SHADER,`#version 300 es
     void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}`);
   const fs=make(gl.FRAGMENT_SHADER,`#version 300 es
     precision highp float;
     uniform highp ivec2 offset;uniform highp sampler2D stamp;out vec4 pixel;
     void main(){vec4 q=texelFetch(stamp,ivec2(gl_FragCoord.xy)+offset,0);if(q.a==0.)discard;pixel=q;}`);
   const p=gl.createProgram();if(!p)return false;
   gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);gl.deleteShader(vs);gl.deleteShader(fs);
   if(!gl.getProgramParameter(p,gl.LINK_STATUS)){gl.deleteProgram(p);return false;}
   this.qaStampProgram=p;
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.viewport(dx,dy,w,h);gl.scissor(dx,dy,w,h);
  gl.useProgram(this.qaStampProgram);
  gl.disableVertexAttribArray(0);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.qaScratchTexture!);
  gl.uniform2i(gl.getUniformLocation(this.qaStampProgram,'offset'),-dx,sx-dy);
  gl.drawArrays(gl.TRIANGLES,0,3);
  return gl.isContextLost()===false;
 }
 paint(pieces:readonly QaDrawPiece[],l:number,t:number,w:number,h:number,smooth:boolean,''')
edit('  return !gl.isContextLost();', '  return region?this.qaStamp(w,h,y,region.x,this.canvas.height-h-region.y):!gl.isContextLost();')
edit('  this.gl.deleteBuffer(this.buffer);this.gl.deleteProgram(this.program);','''  this.gl.deleteBuffer(this.buffer);this.gl.deleteProgram(this.program);
  if(this.qaScratchFbo)this.gl.deleteFramebuffer(this.qaScratchFbo);
  if(this.qaScratchTexture)this.gl.deleteTexture(this.qaScratchTexture);
  if(this.qaStampProgram)this.gl.deleteProgram(this.qaStampProgram);''')
edit(' qaFlushDryBatch(){\n  const group=this.qaBatch;', ''' private readonly qaResidentDry=new URLSearchParams(location.search).get('qaResidentDry')==='1';
 private qaResidentTarget?:QaDryTriangleTarget;
 private qaDryShape={w:300,h:150};
 private qaGrowDry(p:NonNullable<FieldG02Ground['qaBatch']>,size:{w:number;h:number}){
  if(size.w<p.r-p.l)size.w=Math.ceil((p.r-p.l)/128)*128;
  if(size.h<p.b-p.t)size.h=Math.ceil((p.b-p.t)/128)*128;
  return size;
 }
 private qaResidentQueue:NonNullable<FieldG02Ground['qaBatch']>[]=[];
 private qaSealResident(){
  if(!this.qaBatch)return;
  this.qaResidentQueue.push(this.qaBatch);this.qaBatch=null;
  if(this.qaResidentQueue.length>=3)this.qaFlushDryBatch();
 }
 qaFlushDryBatch(){
  if(!this.qaResidentDry||!this.qaResidentQueue.length){this.qaRasterOneDry();return;}
  const a=this.qaResidentQueue;this.qaResidentQueue=[];
  if(this.qaBatch){a.push(this.qaBatch);this.qaBatch=null;}
  if(a.length>=2&&this.qaPaintResident(a))return;
  for(const part of a){this.qaBatch=part;this.qaRasterOneDry();}
 }
 private qaResidentProof(a:NonNullable<FieldG02Ground['qaBatch']>[],w:number,h:number,smooth:boolean){
  const target=()=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d',{willReadFrequently:true})!;};
  const direct=target(),resident=target();
  direct.imageSmoothingEnabled=resident.imageSmoothingEnabled=smooth;
  const gpu=new QaDryTriangleTarget(24*1024*1024,true);
  try{
   if(!(gpu.canvas instanceof OffscreenCanvas))return {ok:false,error:'no direct offscreen'};
   for(const p of a){
    const w=p.r-p.l,h=p.b-p.t;
    if(!gpu.paint(p.pieces,p.l,p.t,w,h,direct.imageSmoothingEnabled))return {ok:false,error:'direct paint'};
    const bitmap=gpu.canvas.transferToImageBitmap();
    try{direct.drawImage(bitmap,0,0,w,h,p.l,p.t,w,h);}finally{bitmap.close();}
   }
   if(!this.qaPaintResident(a.map(p=>({...p,layer:resident})),true))return {ok:false,error:'resident paint'};
   const x=direct.getImageData(0,0,w,h).data,y=resident.getImageData(0,0,w,h).data;
   let changed=0,alpha=0,max=0,covered=0;
   const sample:number[][]=[];
   for(let i=0;i<x.length;i+=4){
    if(x[i+3])covered++;
    if(x[i+3]!==y[i+3])alpha++;
    const d=Math.max(Math.abs(x[i]-y[i]),Math.abs(x[i+1]-y[i+1]),Math.abs(x[i+2]-y[i+2]),Math.abs(x[i+3]-y[i+3]));
    if(d){changed++;max=Math.max(max,d);if(sample.length<12)sample.push([(i/4)%w,Math.floor(i/4/w),d]);}
   }
   return {ok:true,groups:a.length,changed,alpha,max,covered,sample,canvas:[w,h]};
  }finally{gpu.dispose();}
 }
 private qaPaintResident(a:NonNullable<FieldG02Ground['qaBatch']>[],proof=false):boolean{
  const {layer}=a[0], tr=layer.getTransform();
  if(!tr.isIdentity||layer.globalAlpha!==1||layer.globalCompositeOperation!=='source-over'||layer.filter!=='none'||
     a.some(p=>p.layer!==layer))return false;
  const l=Math.min(...a.map(p=>p.l)),t=Math.min(...a.map(p=>p.t)),
    w=Math.max(...a.map(p=>p.r))-l,h=Math.max(...a.map(p=>p.b))-t;
  if(w<1||h<1||w>2048||h>2048||w*h>1650000||typeof OffscreenCanvas!=='function')return false;
  const bill=8*1024*1024, old=this.qaResidentTarget?.canvas;
  const rw=Math.max(old?.width??300,Math.ceil(w/128)*128), rh=Math.max(old?.height??150,Math.ceil(h/128)*128);
  if(rw*rh*4>bill){this.qaResidentTarget?.dispose();this.qaResidentTarget=undefined;return false;}
  const c=(globalThis as any).__qaResidentDry,s=this.qaCoverage,start=performance.now();
  let gpu:QaDryTriangleTarget,snapshot:ImageBitmap;
  try{
   gpu=this.qaResidentTarget??=new QaDryTriangleTarget(6*1024*1024,true);
   if(!(gpu.canvas instanceof OffscreenCanvas))return false;
   const v=proof?{w:300,h:150}:{...this.qaDryShape};
   for(let i=0;i<a.length;i++){
    const p=a[i],size=this.qaGrowDry(p,v);
    if(!gpu.paint(p.pieces,p.l,p.t,p.r-p.l,p.b-p.t,layer.imageSmoothingEnabled,
             {x:p.l-l,y:p.t-t,w,h,first:i===0,sw:size.w,sh:size.h})){if(c)c.fallback++;return false;}
   }
   snapshot=gpu.canvas.transferToImageBitmap();
   if(!proof)this.qaDryShape=v;
  }catch{if(c)c.fallback++;return false;}
  const staged=performance.now(), pieceCount=a.reduce((n,p)=>n+p.pieces.length,0);
  try{layer.drawImage(snapshot,0,0,w,h,l,t,w,h);}
  finally{snapshot.close();}
  const end=performance.now(), q=(globalThis as any).__qaBitmapSurface;
  if(q)q.push([w*h,pieceCount,staged-start,end-staged,true,false]);
  if(c){c.runs++;c.groups+=a.length;c.pixels+=w*h;c.transferMs+=end-staged;c.peakBytes=Math.max(c.peakBytes,gpu.canvas.width*gpu.canvas.height*4);c.peakScratch=Math.max(c.peakScratch,gpu.qaScratchBytes());}
  // Continue exporting the native handoff metric; this run used exactly one Canvas call.
  s.groups++;s.gpuGroups++;s.maxBatch=Math.max(s.maxBatch,pieceCount);
  s.maxFootprint=Math.max(s.maxFootprint,w*h);s.totalPatchMs+=end-start;s.totalPresentMs+=end-staged;
  for(const [data,v] of [[s.ms,end-start],[s.paintMs,staged-start],[s.presentMs,end-staged]] as [number[],number][]){
   data.push(v);if(data.length>256)data.shift();
  }
  const test=globalThis as any;
  if(!test.__qaDryResidentProof){
   const {width,height}=layer.canvas,smooth=layer.imageSmoothingEnabled;
   test.__qaDryResidentProof=()=>this.qaResidentProof(a,width,height,smooth);
  }
  return true;
 }
 private qaRasterOneDry(){
  const group=this.qaBatch;''')
edit('  this.qaBatch=null;\n  const {layer,l,t,r,b,pieces}=group,w=r-l,h=b-t,st=this.qaCoverage;', '''  this.qaBatch=null;
  this.qaGrowDry(group,this.qaDryShape);
  const {layer,l,t,r,b,pieces}=group,w=r-l,h=b-t,st=this.qaCoverage;''')
edit('''  if(old&&(old.layer!==ctx||old.pieces.length>=12||
       (Math.max(old.r,r)-Math.min(old.l,l))*(Math.max(old.b,b)-Math.min(old.t,t))>1150000))this.qaFlushDryBatch();''','''  if(old&&(old.layer!==ctx||old.pieces.length>=12||
       (Math.max(old.r,r)-Math.min(old.l,l))*(Math.max(old.b,b)-Math.min(old.t,t))>1150000)){
    if(this.qaResidentDry&&old.layer===ctx)this.qaSealResident();else this.qaFlushDryBatch();
  }''')
edit(' dispose(){for(const target of this.qaTargets.values())',' dispose(){this.qaResidentQueue=[];this.qaResidentTarget?.dispose();this.qaResidentTarget=undefined;for(const target of this.qaTargets.values())')
p.write_text(s)
