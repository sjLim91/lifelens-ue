"""QA-only ordered ground composition: upload original Canvas packets and present once."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).resolve().parents[1]/'g02-shared-edge-raster/patch.py'))
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
edit(' private readonly bounds:WebGLUniformLocation;',
''' private readonly bounds:WebGLUniformLocation;
 private readonly stockMode:WebGLUniformLocation;
 private transfer?:WebGLTexture;''')
edit('   uniform sampler2D tex;', '   uniform sampler2D tex;\n   uniform bool stockMode;')
edit('   void main(){color=vec4(texture(tex,u).rgb,1.);}',
     '   void main(){vec4 p=texture(tex,u);color=stockMode?p:vec4(p.rgb,1.);}')
edit('  this.bounds=b;this.program=program;this.buffer=buffer;',
"""  const mode=gl.getUniformLocation(program,'stockMode');if(!mode)throw Error('QA stock mode');
  this.stockMode=mode;this.bounds=b;this.program=program;this.buffer=buffer;""")
edit('  this.gl.deleteBuffer(this.buffer);this.gl.deleteProgram(this.program);',
     '  if(this.transfer)this.gl.deleteTexture(this.transfer);\n  this.gl.deleteBuffer(this.buffer);this.gl.deleteProgram(this.program);')
edit(' paint(pieces:readonly QaDrawPiece[],l:number,t:number,w:number,h:number,smooth:boolean){',
''' private prime(w:number,h:number){
   const gl=this.gl;gl.viewport(0,0,w,h);
   gl.useProgram(this.program);gl.uniform4f(this.bounds,0,0,w,h);
   gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
   gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);
 }
 begin(w:number,h:number){
   const gl=this.gl;
   if(gl.isContextLost()||w>2048||h>2048||w*h>1650000)return false;
   if(this.canvas.width!==w)this.canvas.width=w;
   if(this.canvas.height!==h)this.canvas.height=h;
   gl.disable(gl.SCISSOR_TEST);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
   return !gl.isContextLost();
 }
 stock(layer:HTMLCanvasElement){
  const gl=this.gl;
  if(gl.isContextLost())throw Error('QA unified stock context lost');
  const w=this.canvas.width,h=this.canvas.height;
  const tex=this.transfer??=gl.createTexture()??undefined;
  if(!tex)throw Error('QA unified transfer texture unavailable');
  this.prime(w,h);gl.uniform1i(this.stockMode,1);
  gl.disable(gl.DITHER);gl.disable(gl.SCISSOR_TEST);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,1);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,layer);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  const v=new Float32Array([0,0,0,0,w,0,1,0,w,h,1,1,0,0,0,0,w,h,1,1,0,h,0,1]);
  gl.bufferData(gl.ARRAY_BUFFER,v,gl.STREAM_DRAW);gl.drawArrays(gl.TRIANGLES,0,6);
 }
 paint(pieces:readonly QaDrawPiece[],l:number,t:number,w:number,h:number,smooth:boolean,unified=false){''')
edit('''  if(this.canvas.width<w)this.canvas.width=Math.ceil(w/128)*128;
  if(this.canvas.height<h)this.canvas.height=Math.ceil(h/128)*128;
  gl.viewport(0,this.canvas.height-h,w,h);
  gl.enable(gl.SCISSOR_TEST);gl.scissor(0,this.canvas.height-h,w,h);
  gl.disable(gl.BLEND);gl.disable(gl.DITHER);
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(this.program);gl.uniform4f(this.bounds,l,t,w,h);''',
'''  if(!unified){
   if(this.canvas.width<w)this.canvas.width=Math.ceil(w/128)*128;
   if(this.canvas.height<h)this.canvas.height=Math.ceil(h/128)*128;
  }
  gl.viewport(0,unified?0:this.canvas.height-h,unified?this.canvas.width:w,unified?this.canvas.height:h);
  gl.enable(gl.SCISSOR_TEST);gl.scissor(unified?l:0,this.canvas.height-h-(unified?t:0),w,h);
  gl.disable(gl.BLEND);gl.disable(gl.DITHER);
  if(!unified){gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);}
  gl.useProgram(this.program);gl.uniform1i(this.stockMode,0);
  if(unified)gl.uniform4f(this.bounds,0,0,this.canvas.width,this.canvas.height);
  else gl.uniform4f(this.bounds,l,t,w,h);''')
edit("['1','2'].includes(new URLSearchParams(location.search).get('qaCoverageSumOn')??'');",
     "['1','2','6'].includes(new URLSearchParams(location.search).get('qaCoverageSumOn')??'');")
edit("new URLSearchParams(location.search).get('qaCoverageSumOn')==='2';",
     """['2','6'].includes(new URLSearchParams(location.search).get('qaCoverageSumOn')??'');
 private readonly qaUnified=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaCoverageSumOn')==='6';
 private qaFrame:{ctx:CanvasRenderingContext2D;restore:()=>void;dirty:boolean;gpu:QaDryTriangleTarget|null}|null=null;
 qaStartGround(ctx:CanvasRenderingContext2D){
  if(!this.qaUnified)return;
  if(this.qaFrame)throw Error('QA unified nested ground');
  const methods=['drawImage','fill','stroke','fillRect','putImageData'];
  const target=ctx as any;
  const prior=methods.map(k=>[k,Object.getOwnPropertyDescriptor(ctx,k),target[k]] as const);
  const state:{ctx:CanvasRenderingContext2D;restore:()=>void;dirty:boolean;gpu:QaDryTriangleTarget|null}={ctx,restore:()=>{
    for(const [k,desc] of prior){if(desc)Object.defineProperty(ctx,k,desc);else delete target[k];}
  },dirty:false,gpu:null};
  this.qaFrame=state;
  for(const [k,,fn] of prior)target[k]=(...args:any[])=>{state.dirty=true;return fn.apply(ctx,args);};
 }
 private qaUploadStock(layer:CanvasRenderingContext2D,gpu:QaDryTriangleTarget){
   const f=this.qaFrame;
   if(!f?.dirty)return;
   const start=performance.now();gpu.stock(layer.canvas);
   this.qaCoverage.stockUploads++;this.qaCoverage.stockPixels+=layer.canvas.width*layer.canvas.height;
   this.qaCoverage.stockMs+=performance.now()-start;
   layer.save();layer.setTransform(1,0,0,1,0,0);layer.clearRect(0,0,layer.canvas.width,layer.canvas.height);layer.restore();
   f.dirty=false;
 }
 qaFinishGround(){
   const frame=this.qaFrame;if(!frame)return;
   try{
    if(frame.gpu){
      const start=performance.now();
      this.qaUploadStock(frame.ctx,frame.gpu);
      frame.ctx.drawImage(frame.gpu.canvas,0,0);
      this.qaCoverage.singlePresents++;this.qaCoverage.finalMs+=performance.now()-start;
    }
   }finally{frame.restore();this.qaFrame=null;}
 }""")
edit('guardSegments:0,ms:', 'guardSegments:0,stockUploads:0,stockPixels:0,stockMs:0,singlePresents:0,finalMs:0,ms:')
edit('  const ready=gpu?.paint(pieces,l,t,w,h,layer.imageSmoothingEnabled)??false;',
'''  const frame=this.qaFrame;
  let unified=false;
  if(frame&&gpu&&layer===frame.ctx){
   if(!frame.gpu){
    if(!gpu.begin(layer.canvas.width,layer.canvas.height))throw Error('QA allocation for one ground surface failed');
    frame.gpu=gpu;
   }
   this.qaUploadStock(layer,gpu);unified=true;
  }
  const ready=gpu?.paint(pieces,l,t,w,h,layer.imageSmoothingEnabled,unified)??false;
  if(unified&&!ready)throw Error('QA lost unified frame before its final present');''')
edit('   layer.drawImage(gpu.canvas,0,0,w,h,l,t,w,h);',
     '   if(!unified)layer.drawImage(gpu.canvas,0,0,w,h,l,t,w,h);')
p.write_text(s)
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
edit('    const count=draw(layer);\n    this.adaptive?.qaFlushDryBatch();',
'''    this.adaptive?.qaStartGround(layer);
    const count=draw(layer);
    this.adaptive?.qaFlushDryBatch();
    this.adaptive?.qaFinishGround();''')
p.write_text(s)
