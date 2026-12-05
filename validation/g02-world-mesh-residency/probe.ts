// QA only, not part of the application render, hit-test, or asset pipelines.
type V={u:number;v:number;h:number};
type Face={world:readonly V[];points:readonly {x:number;y:number}[]};
type Crop={key:object;image:HTMLCanvasElement;points:Face[];affine:number[];cpuCoords:Float32Array};
type Shot={tag:string;width:number;height:number;chunks:Map<string,Crop>};
const shots=new Map<string,Shot>();
const bytesLimit=4*1024*1024;
let collected=0;
export function captureQaResidentWorld(tag:string,id:string,width:number,height:number,key:object,
  points:Face[],image:HTMLCanvasElement,affine:number[]){
 if(!tag||width*height>1650000||!points.length||points.length>800||!affine.every(Number.isFinite))return;
 let shot=shots.get(tag);
 if(!shot){
  if(shots.size>=6)return;
  shot={tag,width,height,chunks:new Map()};
  shots.set(tag,shot);
 }
 if(shot.chunks.has(id)||shot.chunks.size>=9||collected+points.length*48>bytesLimit)return;
 const cpuCoords=new Float32Array(points.length*12);
 let i=0;
 for(const f of points)for(let k=0;k<3;k++){
  const p=f.points[k],u=f.world[k];
  cpuCoords[i++]=p.x;cpuCoords[i++]=p.y;cpuCoords[i++]=u.u;cpuCoords[i++]=u.v;
 }
 collected+=cpuCoords.byteLength;
 shot.chunks.set(id,{key,image,points,affine,cpuCoords});
 const g=globalThis as any;g.__qaWorldMeshFinish??=finish;
}
function finish(){
 const canvas=document.createElement('canvas');
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,depth:false,stencil:false,
  preserveDrawingBuffer:true,premultipliedAlpha:true});
 if(!gl)throw Error('world residency WebGL2 unavailable');
 const vertex=`#version 300 es
 precision highp float;
 layout(location=0) in vec4 point;
 uniform vec2 dimensions;uniform vec4 affine;uniform float elevation;uniform bool resident;
 out highp vec2 uv;
 void main(){
  uv=resident?point.xy:point.zw;
  vec2 p=resident?affine.xy+vec2(point.x*affine.z,point.y*affine.w-(point.z-.5)*elevation):point.xy;
  gl_Position=vec4(2.*p.x/dimensions.x-1.,1.-2.*p.y/dimensions.y,0.,1.);
 }`;
 const frag=`#version 300 es
 precision highp float;uniform sampler2D groundTex;in highp vec2 uv;out vec4 color;
 void main(){color=vec4(texture(groundTex,uv).rgb,1.);}`;
 const shader=(t:number,src:string)=>{
  const a=gl.createShader(t)!;gl.shaderSource(a,src);gl.compileShader(a);
  if(!gl.getShaderParameter(a,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(a)??'shader error');return a;
 };
 const program=gl.createProgram()!,v=shader(gl.VERTEX_SHADER,vertex),f=shader(gl.FRAGMENT_SHADER,frag);
 gl.attachShader(program,v);gl.attachShader(program,f);gl.linkProgram(program);
 gl.deleteShader(v);gl.deleteShader(f);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)??'link error');
 const vertexBuf=new Map<object,{b:WebGLBuffer;n:number;bytes:number}>();
 const textures=new Map<HTMLCanvasElement,{tex:WebGLTexture;bytes:number}>();
 const cpu=gl.createBuffer()!;
 const U=(name:string)=>gl.getUniformLocation(program,name);
 const size=U('dimensions'),camera=U('affine'),height=U('elevation'),mode=U('resident');
 let meshUploads=0,meshBytes=0,meshReuse=0,materialBytes=0,materialUploads=0,materialReuse=0;
 const out:{tag:string;coverage:number;covered:number;changed:number;max:number;triangles:number;gpuError:number;viewport:number[];someDiff:number[][]}[]=[];
 try{
  for(const shot of shots.values()){
   const {width:w,height:h,tag}=shot;
   if(!shot.chunks.size)continue;
   canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);
   gl.disable(gl.DITHER);gl.disable(gl.BLEND);gl.useProgram(program);
   gl.uniform2f(size,w,h);gl.uniform1i(U('groundTex'),0);
   gl.enableVertexAttribArray(0);
   const paint=(resident:boolean)=>{
    let triangles=0;
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.uniform1i(mode,Number(resident));
    for(const p of shot.chunks.values()){
     let tex=textures.get(p.image);
     if(!tex){
      const bytes=p.image.width*p.image.height*4;
      if(materialBytes+bytes>bytesLimit)throw Error('QA material budget');
      const obj=gl.createTexture()!;gl.bindTexture(gl.TEXTURE_2D,obj);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,p.image);
      for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);
      for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
      tex={tex:obj,bytes};textures.set(p.image,tex);materialBytes+=bytes;materialUploads++;
     }else materialReuse++;
     gl.bindTexture(gl.TEXTURE_2D,tex.tex);
     if(resident){
      let saved=vertexBuf.get(p.key);
      if(!saved){
       const data=new Float32Array(p.cpuCoords.length);
       let i=0;
       for(const face of p.points)for(const point of face.world){data[i++]=point.u;data[i++]=point.v;data[i++]=point.h;data[i++]=0;}
       if(meshBytes+data.byteLength>bytesLimit)throw Error('QA resident mesh budget');
       const b=gl.createBuffer()!;gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
       saved={b,n:data.length/4,bytes:data.byteLength};vertexBuf.set(p.key,saved);
       meshBytes+=data.byteLength;meshUploads++;
      }else meshReuse++;
      if(saved.n!==p.cpuCoords.length/4)throw Error('mesh topology changed behind identity');
      gl.bindBuffer(gl.ARRAY_BUFFER,saved.b);
      gl.uniform4f(camera,p.affine[0],p.affine[1],p.affine[2],p.affine[3]);gl.uniform1f(height,p.affine[4]);
     }else{
      gl.bindBuffer(gl.ARRAY_BUFFER,cpu);gl.bufferData(gl.ARRAY_BUFFER,p.cpuCoords,gl.STREAM_DRAW);
     }
     gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);gl.drawArrays(gl.TRIANGLES,0,p.cpuCoords.length/4);triangles+=p.cpuCoords.length/12;
    }
    const pixels=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    return {pixels,triangles};
   };
   const a=paint(false),b=paint(true);
   let coverage=0,covered=0,changed=0,max=0;
   const someDiff:number[][]=[];
   for(let i=0;i<a.pixels.length;i+=4){
    if(a.pixels[i+3])covered++;
    if(a.pixels[i+3]!==b.pixels[i+3])coverage++;
    const d=Math.max(Math.abs(a.pixels[i]-b.pixels[i]),Math.abs(a.pixels[i+1]-b.pixels[i+1]),Math.abs(a.pixels[i+2]-b.pixels[i+2]),Math.abs(a.pixels[i+3]-b.pixels[i+3]));
    if(d){changed++;max=Math.max(max,d);if(someDiff.length<8)someDiff.push([(i/4)%w,h-1-Math.floor(i/4/w),d]);}
   }
   out.push({tag,coverage,covered,changed,max,triangles:a.triangles,gpuError:gl.getError(),viewport:[w,h],someDiff});
  }
  return {poses:out,meshUploads,meshBytes,meshReuse,materialUploads,materialReuse,materialBytes,collected};
 }finally{
  for(const r of vertexBuf.values())gl.deleteBuffer(r.b);
  for(const r of textures.values())gl.deleteTexture(r.tex);
  gl.deleteBuffer(cpu);gl.deleteProgram(program);gl.getExtension('WEBGL_lose_context')?.loseContext();
 }
}
