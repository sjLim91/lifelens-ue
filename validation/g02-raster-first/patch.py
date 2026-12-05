"""QA only: rasterize contiguous original dry triangles into one persistent GPU target."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).resolve().parents[1]/'g02-ordered-dry-batches/instrument.py'))
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
a=s.index(' private qaCoverageTile?')
b=s.index(' private qaBatch:',a)
s=s[:a]+''' private qaGpu:QaDryTriangleTarget|null|undefined;
 private readonly qaCoverageOn=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaCoverageSumOn')==='1';
 private readonly qaCoverage={calls:0,tooLarge:0,wet:0,folds:0,faceCount:0,maxFootprint:0,groups:0,maxBatch:0,
     gpuGroups:0,gpuFallback:0,uploadBytes:0,textures:0,ms:[] as number[],paintMs:[] as number[],presentMs:[] as number[]};
'''+s[b:]
a=s.index('  const tile=this.qaCoverageTile')
b=s.index('  const end=performance.now();',a)
s=s[:a]+'''  let gpu=this.qaGpu;
  if(gpu===undefined){try{gpu=this.qaGpu=new QaDryTriangleTarget();}catch{gpu=this.qaGpu=null;}}
  const ready=gpu?.paint(pieces,l,t,w,h,layer.imageSmoothingEnabled)??false;
  const staged=performance.now();
  if(ready&&gpu){
   layer.drawImage(gpu.canvas,0,0,w,h,l,t,w,h);
   st.gpuGroups++;
   st.uploadBytes=gpu.uploadBytes;st.textures=gpu.textures.size;
  }else{
   for(const piece of pieces)this.paintPendingFaces(layer,piece.image,piece.faces);
   st.gpuFallback++;
  }
'''+s[b:]
s=s.replace('if(this.qaCoverageTile){this.qaCoverageTile.width=this.qaCoverageTile.height=0;this.qaCoverageTile=undefined;}', 'this.qaGpu?.dispose();this.qaGpu=undefined;')
cls='''type QaDrawPiece={image:HTMLCanvasElement;faces:readonly PixelFace[]};
class QaDryTriangleTarget {
 readonly canvas=document.createElement('canvas');
 readonly gl:WebGL2RenderingContext;
 private readonly program:WebGLProgram;
 private readonly buffer:WebGLBuffer;
 private readonly bounds:WebGLUniformLocation;
 readonly textures=new Map<HTMLCanvasElement,{texture:WebGLTexture;bytes:number}>();
 private bytes=0;
 uploadBytes=0;
 private cpu=new Float32Array(4096);
 constructor(){
  const gl=this.canvas.getContext('webgl2',{alpha:true,antialias:false,depth:false,stencil:false,
     premultipliedAlpha:true,preserveDrawingBuffer:true});
  if(!gl)throw Error('QA: WebGL2 unavailable');
  this.gl=gl;
  const compile=(type:number,src:string)=>{
   const sh=gl.createShader(type);if(!sh)throw Error('QA shader unavailable');
   gl.shaderSource(sh,src);gl.compileShader(sh);
   if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh)??'QA shader');
   return sh;
  };
  const v=compile(gl.VERTEX_SHADER,`#version 300 es
   layout(location=0) in vec4 vertex;
   uniform vec4 bounds;
   out vec2 u;
   void main(){vec2 q=(vertex.xy-bounds.xy)/bounds.zw;gl_Position=vec4(2.*q.x-1.,1.-2.*q.y,0.,1.);u=vertex.zw;}`);
  const f=compile(gl.FRAGMENT_SHADER,`#version 300 es
   precision highp float;
   uniform sampler2D tex;
   in vec2 u;
   out vec4 color;
   void main(){color=vec4(texture(tex,u).rgb,1.);}`);
  const program=gl.createProgram(),buffer=gl.createBuffer();
  if(!program||!buffer)throw Error('QA resources unavailable');
  gl.attachShader(program,v);gl.attachShader(program,f);gl.linkProgram(program);
  gl.deleteShader(v);gl.deleteShader(f);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('QA program link');
  const b=gl.getUniformLocation(program,'bounds');if(!b)throw Error('QA bounds unavailable');
  this.bounds=b;this.program=program;this.buffer=buffer;
 }
 dispose(){
  for(const t of this.textures.values())this.gl.deleteTexture(t.texture);
  this.textures.clear();this.bytes=0;
  this.gl.deleteBuffer(this.buffer);this.gl.deleteProgram(this.program);
  this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  this.canvas.width=this.canvas.height=0;
 }
 paint(pieces:readonly QaDrawPiece[],l:number,t:number,w:number,h:number,smooth:boolean){
  const gl=this.gl;
  if(gl.isContextLost()||w>2048||h>2048||pieces.some(p=>p.image.width*p.image.height>4*1024*1024))return false;
  if(this.canvas.width<w)this.canvas.width=Math.ceil(w/128)*128;
  if(this.canvas.height<h)this.canvas.height=Math.ceil(h/128)*128;
  gl.viewport(0,this.canvas.height-h,w,h);
  gl.enable(gl.SCISSOR_TEST);gl.scissor(0,this.canvas.height-h,w,h);
  gl.disable(gl.BLEND);gl.disable(gl.DITHER);
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(this.program);gl.uniform4f(this.bounds,l,t,w,h);
  gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
  for(const {image,faces} of pieces){
   let tex=this.textures.get(image);
   if(!tex){
    const bytes=image.width*image.height*4;
    while(this.bytes+bytes>24*1024*1024){
     const key=this.textures.keys().next().value;
     if(!key)return false;
     const old=this.textures.get(key)!;
     gl.deleteTexture(old.texture);this.textures.delete(key);this.bytes-=old.bytes;
    }
    const texture=gl.createTexture();if(!texture)return false;
    gl.bindTexture(gl.TEXTURE_2D,texture);
    try{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);}
    catch{gl.deleteTexture(texture);return false;}
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    tex={texture,bytes};this.bytes+=bytes;this.uploadBytes+=bytes;
   }else gl.bindTexture(gl.TEXTURE_2D,tex.texture);
   this.textures.delete(image);this.textures.set(image,tex);
   const quality=smooth?gl.LINEAR:gl.NEAREST;
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,quality);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,quality);
   const n=faces.length*12;if(this.cpu.length<n)this.cpu=new Float32Array(Math.ceil(n/4096)*4096);
   let i=0;
   for(const face of faces)for(let j=0;j<3;j++){
    const xy=face.points[j],uv=face.world[j];
    this.cpu[i++]=xy.x;this.cpu[i++]=xy.y;this.cpu[i++]=uv.u;this.cpu[i++]=uv.v;
   }
   gl.bufferData(gl.ARRAY_BUFFER,this.cpu.subarray(0,n),gl.STREAM_DRAW);
   gl.drawArrays(gl.TRIANGLES,0,faces.length*3);
  }
  return !gl.isContextLost();
 }
}
'''
a=s.index('export class FieldG02Ground')
s=s[:a]+cls+s[a:]
p.write_text(s)
