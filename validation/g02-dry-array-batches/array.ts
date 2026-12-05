// QA only: collapse same-sized native dry terrain materials into one ordered draw.
type Piece={image:HTMLCanvasElement;faces:readonly {points:readonly {x:number;y:number}[];world:readonly {u:number;v:number;h:number}[]}[];edgeMask:number};
type Counts={groups:number;oldExpectedCalls:number;calls:number;uploads:number;bytes:number;fallback:number};
export class DryArrayBatch {
 private texture?:WebGLTexture;
 private buffer?:WebGLBuffer;
 private program?:WebGLProgram;
 private uniform?:WebGLUniformLocation;
 private capacity=0;
 private cpu=new Float32Array(0);
 private layers=new Map<HTMLCanvasElement,number>();
 private mode:GLenum=0;
 constructor(private readonly gl:WebGL2RenderingContext){}
 private open(){
  if(this.texture)return true;
  const g=this.gl,c=Math.min(224,Number(g.getParameter(g.MAX_ARRAY_TEXTURE_LAYERS)));
  if(!Number.isSafeInteger(c)||c<32)return false;
  const shader=(kind:number,source:string)=>{
   const s=g.createShader(kind);if(!s)throw Error('array shader not allocated');
   g.shaderSource(s,source);g.compileShader(s);
   if(!g.getShaderParameter(s,g.COMPILE_STATUS)){g.deleteShader(s);throw Error('array shader compilation');}
   return s;
  };
  let v:WebGLShader|undefined,f:WebGLShader|undefined;
  try{
   v=shader(g.VERTEX_SHADER,`#version 300 es
    layout(location=0) in vec4 vertex;
    layout(location=1) in float material;
    uniform vec4 bounds;
    out vec2 u;flat out float m;
    void main(){vec2 q=(vertex.xy-bounds.xy)/bounds.zw;gl_Position=vec4(2.*q.x-1.,1.-2.*q.y,0.,1.);u=vertex.zw;m=material;}`);
   f=shader(g.FRAGMENT_SHADER,`#version 300 es
    precision highp float;
    uniform highp sampler2DArray tex;
    in vec2 u;flat in float m;
    out vec4 color;
    void main(){color=vec4(texture(tex,vec3(u,m)).rgb,1.);}`);
   this.program=g.createProgram()??undefined;this.buffer=g.createBuffer()??undefined;
   if(!this.program||!this.buffer)throw Error('array resources unavailable');
   g.attachShader(this.program,v);g.attachShader(this.program,f);g.linkProgram(this.program);
   if(!g.getProgramParameter(this.program,g.LINK_STATUS))throw Error('array link failed');
   this.uniform=g.getUniformLocation(this.program,'bounds')??undefined;
   if(!this.uniform)throw Error('array bounds unavailable');
   const texture=g.createTexture();if(!texture)throw Error('array texture unavailable');
   this.texture=texture;this.capacity=c;
   g.bindTexture(g.TEXTURE_2D_ARRAY,texture);
   g.texStorage3D(g.TEXTURE_2D_ARRAY,1,g.RGBA8,80,80,c);
   g.texParameteri(g.TEXTURE_2D_ARRAY,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);
   g.texParameteri(g.TEXTURE_2D_ARRAY,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);
   if(g.getError()!==g.NO_ERROR)throw Error('array allocation error');
   return true;
  }catch{
   this.dispose();return false;
  }finally{if(v)g.deleteShader(v);if(f)g.deleteShader(f);}
 }
 paint<P extends Piece>(pieces:readonly P[],bounds:[number,number,number,number],smooth:boolean,
                     edge:(p:P)=>number[],count?:Counts){
  const gl=this.gl,used=new Set(pieces.map(p=>p.image));
  if(!used.size||[...used].some(i=>i.width!==80||i.height!==80)||!this.open()||used.size>this.capacity)return false;
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY,this.texture!);
  const quality=smooth?gl.LINEAR:gl.NEAREST;
  if(this.mode!==quality){
   gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,quality);
   gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,quality);this.mode=quality;
  }
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
  for(const image of used){
   let slot=this.layers.get(image);
   if(slot===undefined){
    if(this.layers.size>=this.capacity){
     const old=[...this.layers.keys()].find(k=>!used.has(k));
     if(!old)return false;
     slot=this.layers.get(old)!;this.layers.delete(old);
    }else{
     const filled=new Set(this.layers.values());slot=0;while(filled.has(slot))slot++;
    }
    try{gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,slot,80,80,1,gl.RGBA,gl.UNSIGNED_BYTE,image);}
    catch{return false;}
    if(gl.getError()!==gl.NO_ERROR)return false;
    if(count)count.uploads++;
   }else this.layers.delete(image);
   this.layers.set(image,slot);
  }
  const edges=pieces.map(p=>p.edgeMask?edge(p):[]);
  const vertices=pieces.reduce((n,p,i)=>n+p.faces.length*3+edges[i].length/4,0);
  if(!Number.isSafeInteger(vertices)||vertices<1||vertices>96000)return false;
  if(this.cpu.length<vertices*5)this.cpu=new Float32Array(Math.ceil(vertices*5/4096)*4096);
  let at=0;
  const add=(x:number,y:number,u:number,v:number,m:number)=>{const q=this.cpu;q[at++]=x;q[at++]=y;q[at++]=u;q[at++]=v;q[at++]=m;};
  for(const [i,p] of pieces.entries()){
   const data=edges[i],slot=this.layers.get(p.image)!;
   for(let j=0;j<data.length;j+=4)add(data[j],data[j+1],data[j+2],data[j+3],slot);
  }
  for(const p of pieces){
   const slot=this.layers.get(p.image)!;
   for(const f of p.faces)for(let j=0;j<3;j++)add(f.points[j].x,f.points[j].y,f.world[j].u,f.world[j].v,slot);
  }
  gl.useProgram(this.program!);
  gl.uniform4f(this.uniform!,...bounds);
  gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer!);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,20,0);
  gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,1,gl.FLOAT,false,20,16);
  gl.bufferData(gl.ARRAY_BUFFER,this.cpu.subarray(0,at),gl.STREAM_DRAW);
  gl.drawArrays(gl.TRIANGLES,0,vertices);
  gl.disableVertexAttribArray(1);
  if(count){count.groups++;count.calls++;count.oldExpectedCalls+=pieces.length+edges.filter(a=>a.length>0).length;count.bytes=this.capacity*80*80*4;}
  return true;
 }
 dispose(){
  if(this.texture)this.gl.deleteTexture(this.texture);
  if(this.program)this.gl.deleteProgram(this.program);
  if(this.buffer)this.gl.deleteBuffer(this.buffer);
  this.texture=undefined;this.program=undefined;this.buffer=undefined;this.uniform=undefined;
  this.mode=0;this.layers.clear();
 }
}
