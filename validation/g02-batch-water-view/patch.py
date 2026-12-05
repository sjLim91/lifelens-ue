from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts');s=p.read_text()
a='export class FieldG02Ground {'
assert s.count(a)==1
s=s.replace(a,'''// QA only: draw all pending faces of one actual terrain tile together,
// with a single aliased triangle covering rule rather than a clip per face.
class PendingTerrainBatch {
 readonly canvas=document.createElement('canvas');
 readonly gl:WebGL2RenderingContext;
 readonly program:WebGLProgram;
 readonly buffer:WebGLBuffer;
 readonly texture:WebGLTexture;
 readonly bounds:WebGLUniformLocation;
 private current?:HTMLCanvasElement;
 private vertices=new Float32Array(0);
 constructor(){
  const gl=this.canvas.getContext('webgl2',{alpha:true,antialias:false,depth:false,stencil:false,premultipliedAlpha:false,preserveDrawingBuffer:true});
  if(!gl)throw Error('WebGL2 is unavailable');
  this.gl=gl;
  const compile=(type:number,src:string)=>{
   const shader=gl.createShader(type);if(!shader)throw Error('No shader');
   gl.shaderSource(shader,src);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader)??'shader');
   return shader;
  };
  const v=compile(gl.VERTEX_SHADER,`#version 300 es
   layout(location=0) in vec4 vertex;
   uniform vec4 bounds;
   out vec2 uv;
   void main(){
    vec2 q=(vertex.xy-bounds.xy)/bounds.zw;
    gl_Position=vec4(q.x*2.0-1.0,1.0-q.y*2.0,0,1);
    uv=vertex.zw;
   }`);
  const f=compile(gl.FRAGMENT_SHADER,`#version 300 es
   precision highp float;
   uniform sampler2D tex;
   in vec2 uv;
   out vec4 color;
   void main(){color=vec4(texture(tex,uv).rgb,1.0);}`);
  const p=gl.createProgram(),b=gl.createBuffer(),im=gl.createTexture();
  if(!p||!b||!im)throw Error('Program resources missing');
  gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);gl.deleteShader(v);gl.deleteShader(f);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p)??'link');
  const loc=gl.getUniformLocation(p,'bounds');if(!loc)throw Error('No bounds');
  this.program=p;this.bounds=loc;this.buffer=b;this.texture=im;
 }
 draw(ctx:CanvasRenderingContext2D,image:HTMLCanvasElement,faces:readonly PixelFace[],x:number,y:number,w:number,h:number){
  const gl=this.gl;
  if(!w||!h||gl.isContextLost())return false;
  // CSS and output buffer are unchanged. The temporary rectangle is copied
  // as-is to the original canvas, without changing the depth or pick passes.
  const CW=ctx.canvas.width,CH=ctx.canvas.height;
  if(this.canvas.width!==CW)this.canvas.width=CW;
  if(this.canvas.height!==CH)this.canvas.height=CH;
  gl.viewport(0,CH-h,w,h);
  gl.enable(gl.SCISSOR_TEST);gl.scissor(0,CH-h,w,h);
  gl.disable(gl.BLEND);gl.disable(gl.DITHER);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(this.program);
  gl.uniform4f(this.bounds,x,y,w,h);
  gl.bindTexture(gl.TEXTURE_2D,this.texture);
  if(this.current!==image){
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
   this.current=image;
  }
  const n=faces.length*12;if(this.vertices.length<n)this.vertices=new Float32Array(n);
  let i=0;
  for(const f of faces)for(let j=0;j<3;j++){
   const p=f.points[j],u=f.world[j];
   this.vertices[i++]=p.x;this.vertices[i++]=p.y;this.vertices[i++]=u.u;this.vertices[i++]=u.v;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
  gl.bufferData(gl.ARRAY_BUFFER,this.vertices.subarray(0,n),gl.STREAM_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);
  gl.drawArrays(gl.TRIANGLES,0,faces.length*3);
  if(gl.isContextLost())return false;
  ctx.drawImage(this.canvas,0,0,w,h,x,y,w,h);
  return true;
 }
}
'''+a)
a=' private scratch?:HTMLCanvasElement;'
assert s.count(a)==1
s=s.replace(a,a+'\n private qaPendingBatch?:PendingTerrainBatch | null;')
a='  const margin=96;'
assert s.count(a)==1
s=s.replace(a,'  const visibleRect=[x0,y0,x1-x0,y1-y0] as const;\n'+a)
a='     this.paintPendingFaces(ctx,image,projected);'
assert s.count(a)==1
s=s.replace(a,'''     let done=false;
     if(typeof location!=='undefined'&&new URLSearchParams(location.search).get('qapendingbatch')==='1'&&(globalThis as any).__qaHasProtectedWater===false&&this.eligibles.get(chunk)?.mask===0){
      const qa=globalThis as any;
      qa.__qaPendingBatch??={calls:0,errors:[]};
      try{
       if(this.qaPendingBatch===undefined)this.qaPendingBatch=new PendingTerrainBatch();
       if(this.qaPendingBatch){
        done=this.qaPendingBatch.draw(ctx,image,projected,...visibleRect);
        if(done){qa.__qaPendingBatch.calls++;qa.__qaPendingMaskRuns=(qa.__qaPendingMaskRuns??0)+1;}
       }
      }catch(e){
       this.qaPendingBatch=null;
       qa.__qaPendingBatch.errors.push(String(e));
      }
     }
     if(!done)this.paintPendingFaces(ctx,image,projected);''')
p.write_text(s)

p=Path('repo/web/src/render/field-observer-renderer.ts');s=p.read_text()
a='  const drawGround=(ctx:CanvasRenderingContext2D)=>{'
assert s.count(a)==1
s=s.replace(a,'''  // A protected tile can be drawn by the existing layer whenever it
  // passes the existing draw cull. Do not mix samplers on that frame.
  if(typeof location!=='undefined'&&new URLSearchParams(location.search).get('qapendingbatch')==='1'){
    const wet=chunks.some(c=>{
      if(c.waterKind==='None'&&!c.waterFootprintLinear&&!(Number(c.waterFootprintRadiusCells)>0))return false;
      const q=screen(c.x,c.y,c.elevation01);
      return visible(q.x,q.y,tile*1.7);
    });
    const qa=globalThis as any;
    qa.__qaHasProtectedWater=wet;
    const tally=qa.__qaWaterGuardTally??={wet:0,dry:0};
    if(wet)tally.wet++;else tally.dry++;
  }
'''+a)
p.write_text(s)
