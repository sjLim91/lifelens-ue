"""QA only: keep original ordered pending dry faces but retain its exact world vertices on GPU."""
from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
edit('type QaDrawPiece={image:HTMLCanvasElement;faces:readonly PixelFace[];edgeMask:number};','''type QaWorldPiece={key:object;camera:number[];complete:readonly PixelFace[]};
type QaDrawPiece={image:HTMLCanvasElement;faces:readonly PixelFace[];edgeMask:number;world?:QaWorldPiece};''')
edit('''   layout(location=0) in vec4 vertex;
   uniform vec4 bounds;
   out vec2 u;
   void main(){vec2 q=(vertex.xy-bounds.xy)/bounds.zw;gl_Position=vec4(2.*q.x-1.,1.-2.*q.y,0.,1.);u=vertex.zw;}''','''   precision highp float;
   layout(location=0) in vec4 vertex;
   layout(location=1) in vec4 geomLo;
   uniform vec4 bounds,affine,affineLo;
   uniform float elevation,elevationLo;
   uniform bool qaWorld;
   out vec2 u;
 vec2 dAdd(vec2 a,vec2 b){
  float s=a.x+b.x;
  float v=s-a.x;
  float e=((a.x-(s-v))+(b.x-v))+a.y+b.y;
  float q=s+e;
  return vec2(q,e-(q-s));
 }
 vec2 hiLo(float a){
  float u=4097.*a;
  float hi=u-(u-a);
  return vec2(hi,a-hi);
 }
 vec2 dMul(vec2 a,vec2 b){
  float p=a.x*b.x;
  vec2 x=hiLo(a.x),y=hiLo(b.x);
  float e=(((x.x*y.x-p)+x.x*y.y)+x.y*y.x)+x.y*y.y;
  e+=a.x*b.y+a.y*b.x+a.y*b.y;
  float q=p+e;
  return vec2(q,e-(q-p));
 }
   void main(){
    vec2 p=vertex.xy;u=vertex.zw;
    if(qaWorld){
     vec2 x=dAdd(vec2(affine.x,affineLo.x),dMul(vec2(vertex.x,geomLo.x),vec2(affine.z,affineLo.z)));
     vec2 dy=dMul(vec2(vertex.y,geomLo.y),vec2(affine.w,affineLo.w));
     vec2 ht=dMul(dAdd(vec2(vertex.z,geomLo.z),vec2(-.5,0.)),vec2(-elevation,-elevationLo));
     vec2 y=dAdd(dAdd(vec2(affine.y,affineLo.y),dy),ht);
     p=vec2(x.x,y.x);u=vertex.xy;
    }
    vec2 q=(p-bounds.xy)/bounds.zw;gl_Position=vec4(2.*q.x-1.,1.-2.*q.y,0.,1.);
   }''')
edit(' private readonly bounds:WebGLUniformLocation;',''' private readonly bounds:WebGLUniformLocation;
 private qaLiveUniforms:Record<string,WebGLUniformLocation|null>={};
 private readonly qaLiveMeshes=new Map<object,{b:WebGLBuffer;bytes:number;n:number}>();
 private qaLiveBytes=0;
 private paintQaWorld(piece:QaWorldPiece){
  const gl=this.gl,q=(globalThis as any).__qaLiveWorld,u=this.qaLiveUniforms;
  let old=this.qaLiveMeshes.get(piece.key);
  if(!old){
   const bytes=piece.complete.length*3*32;
   if(bytes<=0||bytes>4*1024*1024)return false;
   while(this.qaLiveBytes+bytes>4*1024*1024){
    const k=this.qaLiveMeshes.keys().next().value;if(k===undefined)return false;
    const v=this.qaLiveMeshes.get(k)!;gl.deleteBuffer(v.b);this.qaLiveMeshes.delete(k);this.qaLiveBytes-=v.bytes;
   }
   const data=new Float32Array(bytes/4);
   let i=0;
   for(const f of piece.complete)for(const p of f.world){
    const x=Math.fround(p.u),y=Math.fround(p.v),z=Math.fround(p.h);
    data.set([x,y,z,0,p.u-x,p.v-y,p.h-z,0],i);i+=8;
   }
   const b=gl.createBuffer();if(!b)return false;
   gl.bindBuffer(gl.ARRAY_BUFFER,b);
   gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
   old={b,n:bytes/32,bytes};this.qaLiveBytes+=bytes;
   if(q){q.uploads++;q.worldBytes+=bytes;q.peakBytes=Math.max(q.peakBytes,this.qaLiveBytes);}
  }else{this.qaLiveMeshes.delete(piece.key);if(q)q.hits++;}
  this.qaLiveMeshes.set(piece.key,old);
  if(old.n!==piece.complete.length*3)return false;
  const a=piece.camera,lo=a.map(v=>v-Math.fround(v));
  gl.uniform4f(u.affine,a[0],a[1],a[2],a[3]);gl.uniform4f(u.affineLo,lo[0],lo[1],lo[2],lo[3]);
  gl.uniform1f(u.elevation,a[4]);gl.uniform1f(u.elevationLo,lo[4]);gl.uniform1i(u.qaWorld,1);
  gl.bindBuffer(gl.ARRAY_BUFFER,old.b);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(0,4,gl.FLOAT,false,32,0);gl.vertexAttribPointer(1,4,gl.FLOAT,false,32,16);
  gl.drawArrays(gl.TRIANGLES,0,old.n);
  gl.disableVertexAttribArray(1);
  gl.uniform1i(u.qaWorld,0);
  gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);
  if(q){q.draws++;q.vertices+=old.n;}
  return true;
 }''')
edit('  this.bounds=b;this.program=program;this.buffer=buffer;','  this.bounds=b;this.program=program;this.buffer=buffer;\n  for(const k of ["affine","affineLo","elevation","elevationLo","qaWorld"])this.qaLiveUniforms[k]=gl.getUniformLocation(program,k);')
edit('  this.gl.deleteBuffer(this.buffer);this.gl.deleteProgram(this.program);','''  for(const item of this.qaLiveMeshes.values())this.gl.deleteBuffer(item.b);
  this.qaLiveMeshes.clear();this.qaLiveBytes=0;
  this.gl.deleteBuffer(this.buffer);this.gl.deleteProgram(this.program);''')
edit(' paint(pieces:readonly QaDrawPiece[],l:number,t:number,w:number,h:number,smooth:boolean){',
     ' paint(pieces:readonly QaDrawPiece[],l:number,t:number,w:number,h:number,smooth:boolean,tryResident=true){')
edit('   const n=border?.length??faces.length*12;', '''   if(!border&&tryResident&&piece.world&&this.paintQaWorld(piece.world))continue;
   const n=border?.length??faces.length*12;
   const q=(globalThis as any).__qaLiveWorld;
   if(q)q.streamBytes+=n*4;''')
edit(' private qaBatch:{layer:CanvasRenderingContext2D;',''' private readonly qaWorldLive=new URLSearchParams(location.search).get('qaWorldLive')==='1';
 private qaProofWorld(tapes:{pieces:QaDrawPiece[];l:number;t:number;w:number;h:number;smooth:boolean}[]){
  const target=new QaDryTriangleTarget();
  try{return tapes.map(t=>{
   const paint=(mode:boolean)=>{
    if(!target.paint(t.pieces,t.l,t.t,t.w,t.h,t.smooth,mode))throw Error('world live debug raster');
    const p=new Uint8Array(t.w*t.h*4);
    const gl=target.gl;
    gl.readPixels(0,target.canvas.height-t.h,t.w,t.h,gl.RGBA,gl.UNSIGNED_BYTE,p);
    if(gl.getError()!==gl.NO_ERROR)throw Error('world live debug read');
    return p;
   };
   const a=paint(false),b=paint(true);
   let changed=0,alpha=0,max=0,covered=0;
   for(let i=0;i<a.length;i+=4){
    if(a[i+3])covered++;
    if(a[i+3]!==b[i+3])alpha++;
    const d=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]),Math.abs(a[i+3]-b[i+3]));
    if(d){changed++;max=Math.max(max,d);}
   }
   return {ok:true,changed,alpha,max,covered,area:t.w*t.h};
  });}finally{target.dispose();}
 }
 private qaBatch:{layer:CanvasRenderingContext2D;''')
edit('  const ready=gpu?.paint(pieces,l,t,w,h,layer.imageSmoothingEnabled)??false;','''  const ready=gpu?.paint(pieces,l,t,w,h,layer.imageSmoothingEnabled)??false;
  if(ready&&this.qaWorldLive&&pieces.some(p=>p.world)){
   const g=globalThis as any,tape=g.__qaLiveWorldTape;
   if(Array.isArray(tape)&&tape.length<5&&!tape.some(x=>x.w===w&&x.h===h)){
    tape.push({pieces,l,t,w,h,smooth:layer.imageSmoothingEnabled});
    g.__qaLiveWorldProof??=()=>this.qaProofWorld(g.__qaLiveWorldTape);
   }
  }''')
edit('faces:readonly PixelFace[],complete:readonly PixelFace[],expected:number,lookup:PreviewLookup):boolean{',
     'faces:readonly PixelFace[],complete:readonly PixelFace[],expected:number,lookup:PreviewLookup,world?:QaWorldPiece):boolean{')
edit('  q.pieces.push({image,faces,edgeMask});','  q.pieces.push({image,faces,edgeMask,world});')
edit('this.qaPaintCoverage(ctx,image,chunk,projected,complete,mesh.list.length,lookup)', '''this.qaPaintCoverage(ctx,image,chunk,projected,complete,mesh.list.length,lookup,this.qaWorldLive?{
       key:mesh.list,complete,camera:[pixel.x,pixel.y,axes[0],axes[3],2*(pixel.y-project(chunk.x-.5,chunk.y-.5,1).y)]
     }:undefined)''')
p.write_text(s)

# This worker imports only the exact dry-raster implementation for replay.
s=p.read_text()
a=s.index('type QaWorldPiece=')
b=s.index('export class FieldG02Ground',a)
body=s[a:b].replace('HTMLCanvasElement','OffscreenCanvas').replace(
 "this.canvas=background&&typeof OffscreenCanvas==='function'?new OffscreenCanvas(300,150):document.createElement('canvas');",
 "this.canvas=new OffscreenCanvas(300,150);").replace('capacity=24*1024*1024,background=false','capacity=24*1024*1024')
out=Path('repo/web/src/render/field-g02-b2-qa.worker.ts')
out.write_text('type Vertex={u:number;v:number;h:number};\ntype Point={x:number;y:number};\ntype PixelFace={world:readonly Vertex[];points:readonly Point[];area:number};\n'+body+Path(__file__).with_name('worker-suffix.ts').read_text())
a='   g.__qaLiveWorldProof??=()=>this.qaProofWorld(g.__qaLiveWorldTape);'
assert s.count(a)==1
s=s.replace(a,a+'\n    g.__qaWorkerB2Proof??=()=>this.qaWorkerB2Proof(g.__qaLiveWorldTape);')
a=' private qaProofWorld(tapes:'
assert s.count(a)==1
s=s.replace(a,Path(__file__).with_name('main-method.ts').read_text()+a)
p.write_text(s)

p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
p.write_text("import {createFrameQueue as qaFrameQueue} from './field-g02-frame-owner.mjs';\n"+s)
for suffix,name in [('frame-owner.mjs','field-g02-frame-owner.mjs'),('frame-owner.d.mts','field-g02-frame-owner.d.mts')]:
 Path('repo/web/src/render',name).write_text(Path(__file__).with_name(suffix).read_text())

s=p.read_text()
a=' setFrame(pose:string,revision:object){this.pipe?.setFrame(pose,revision);}'
assert s.count(a)==1
s=s.replace(a,' setFrame(pose:string,revision:object){this.qaCheckDryView(pose,revision);this.pipe?.setFrame(pose,revision);}')
a=' onReady(cb:()=>void){this.pipe?.connect(cb);}'
assert s.count(a)==1
s=s.replace(a,' onReady(cb:()=>void){this.qaNotifyWorkerView=cb;this.pipe?.connect(cb);}')
a=' beginFrame(){this.rendered.clear();'
assert s.count(a)==1
s=s.replace(a,' beginFrame(){this.qaSelectedWorkerGroup=false;this.rendered.clear();')
a=' dispose(){for(const target of this.qaTargets.values())'
assert s.count(a)==1
s=s.replace(a,' dispose(){this.qaLiveGate?.close();if(this.qaLiveRefresh!==undefined)cancelAnimationFrame(this.qaLiveRefresh);for(const target of this.qaTargets.values())')
a=' private qaBatch:{layer:CanvasRenderingContext2D;'
assert s.count(a)==1
s=s.replace(a,Path(__file__).with_name('live-method.ts').read_text()+a)
a='  const start=performance.now();\n  const band='
assert s.count(a)==1
s=s.replace(a,'''  const reused=this.qaTakeDryWorkerGroup(layer,pieces,l,t,w,h);
  if(reused){
   st.groups++;st.gpuGroups++;st.maxBatch=Math.max(st.maxBatch,pieces.length);
   st.maxFootprint=Math.max(st.maxFootprint,w*h);
   return;
  }
'''+a)
p.write_text(s)
out=Path('repo/web/src/render/field-g02-b2-qa.worker.ts')
q=out.read_text()
a=q.index('type Raw=')
out.write_text(q[:a]+Path(__file__).with_name('live-worker.ts').read_text())
