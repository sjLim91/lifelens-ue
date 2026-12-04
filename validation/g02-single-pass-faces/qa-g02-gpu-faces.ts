type Face={world:readonly {u:number;v:number}[];points:readonly {x:number;y:number}[]};
export class QaG02GpuFaces {
 private readonly canvas=document.createElement('canvas');
 private gl:WebGLRenderingContext|null=null;
 private program:WebGLProgram|null=null;
 private vertices:WebGLBuffer|null=null;
 private cpu=new Float32Array(2048);
 private textures=new Map<HTMLCanvasElement,WebGLTexture>();
 private readonly side=512;
 constructor(){
  this.canvas.width=this.canvas.height=this.side;
  const gl=this.canvas.getContext('webgl',{alpha:true,antialias:false,depth:false,stencil:false,
   premultipliedAlpha:false,preserveDrawingBuffer:true,failIfMajorPerformanceCaveat:false});
  if(!gl)return;
  const compile=(type:number,source:string)=>{
   const shader=gl.createShader(type);if(!shader)return null;
   gl.shaderSource(shader,source);gl.compileShader(shader);
   if(gl.getShaderParameter(shader,gl.COMPILE_STATUS))return shader;
   gl.deleteShader(shader);return null;
  };
  const vs=compile(gl.VERTEX_SHADER,'attribute vec4 xyuv;varying vec2 uv;void main(){gl_Position=vec4(xyuv.xy,0.,1.);uv=xyuv.zw;}');
  const fs=compile(gl.FRAGMENT_SHADER,'precision highp float;varying vec2 uv;uniform sampler2D imageTexture;void main(){gl_FragColor=vec4(texture2D(imageTexture,uv).rgb,1.);}');
  const program=gl.createProgram();
  if(!vs||!fs||!program)return;
  gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
  gl.deleteShader(vs);gl.deleteShader(fs);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){gl.deleteProgram(program);return;}
  const v=gl.createBuffer();if(!v){gl.deleteProgram(program);return;}
  const input=gl.getAttribLocation(program,'xyuv');if(input<0)return;
  gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,v);gl.vertexAttribPointer(input,4,gl.FLOAT,false,0,0);
  gl.enableVertexAttribArray(input);gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
  gl.uniform1i(gl.getUniformLocation(program,'imageTexture'),0);
  this.gl=gl;this.program=program;this.vertices=v;
 }
 clear(){
  const g=this.gl;
  if(g)for(const t of this.textures.values())g.deleteTexture(t);
  this.textures.clear();
 }
 paint(ctx:CanvasRenderingContext2D,source:HTMLCanvasElement,faces:readonly Face[],box:readonly number[]){
  const gl=this.gl;if(!gl||gl.isContextLost()||!this.program||!this.vertices||!faces.length)return false;
  const [left,top,right,bottom]=box,w=right-left,h=bottom-top;
  if(w<1||h<1||w>this.side||h>this.side)return false;
  let image=this.textures.get(source);
  if(!image){
   const tex=gl.createTexture();if(!tex)return false;
   gl.bindTexture(gl.TEXTURE_2D,tex);
   try{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);}
   catch{gl.deleteTexture(tex);return false;}
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   if(this.textures.size>=24){
    const oldest=this.textures.keys().next().value;
    if(oldest){gl.deleteTexture(this.textures.get(oldest)!);this.textures.delete(oldest);}
   }
   image=tex;
  }
  this.textures.delete(source);this.textures.set(source,image);gl.bindTexture(gl.TEXTURE_2D,image);
  const need=faces.length*12;if(this.cpu.length<need)this.cpu=new Float32Array(Math.max(need*2,this.cpu.length*2));
  let i=0;for(const f of faces)for(let j=0;j<3;j++){
   this.cpu[i++]=2*(f.points[j].x-left)/w-1;this.cpu[i++]=1-2*(f.points[j].y-top)/h;
   this.cpu[i++]=f.world[j].u;this.cpu[i++]=f.world[j].v;
  }
  gl.viewport(0,this.side-h,w,h);gl.enable(gl.SCISSOR_TEST);gl.scissor(0,this.side-h,w,h);
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
  gl.bufferData(gl.ARRAY_BUFFER,this.cpu.subarray(0,need),gl.DYNAMIC_DRAW);
  gl.drawArrays(gl.TRIANGLES,0,faces.length*3);
  ctx.drawImage(this.canvas,0,0,w,h,left,top,w,h);
  return true;
 }
}
