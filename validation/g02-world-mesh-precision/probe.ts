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
 layout(location=1) in vec4 geomLo;
 uniform vec2 dimensions;
 uniform vec4 affine,affineLo;
 uniform float elevation,elevationLo;
 uniform int mode;
 out highp vec2 uv;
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
  uv=mode!=0?point.xy:point.zw;
  vec2 p=point.xy;
  if(mode==1)p=affine.xy+vec2(point.x*affine.z,point.y*affine.w-(point.z-.5)*elevation);
  if(mode==2){
   vec2 x=dAdd(vec2(affine.x,affineLo.x),dMul(vec2(point.x,geomLo.x),vec2(affine.z,affineLo.z)));
   vec2 dy=dMul(vec2(point.y,geomLo.y),vec2(affine.w,affineLo.w));
   vec2 ht=dMul(dAdd(vec2(point.z,geomLo.z),vec2(-.5,0.)),vec2(-elevation,-elevationLo));
   vec2 y=dAdd(dAdd(vec2(affine.y,affineLo.y),dy),ht);
   p=vec2(x.x,y.x);
  }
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
 const size=U('dimensions'),camera=U('affine'),cameraLo=U('affineLo'),height=U('elevation'),heightLo=U('elevationLo'),mode=U('mode');
 let meshUploads=0,meshBytes=0,meshReuse=0,materialBytes=0,materialUploads=0,materialReuse=0;
 type Compare={coverage:number;covered:number;changed:number;max:number;someDiff:number[][]};
 const out:{tag:string;ordinary:Compare;compensated:Compare;triangles:number;gpuError:number;viewport:number[]}[]=[];
 try{
  for(const shot of shots.values()){
   const {width:w,height:h,tag}=shot;
   if(!shot.chunks.size)continue;
   canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);
   gl.disable(gl.DITHER);gl.disable(gl.BLEND);gl.useProgram(program);
   gl.uniform2f(size,w,h);gl.uniform1i(U('groundTex'),0);
   gl.enableVertexAttribArray(0);
   const paint=(arm:number)=>{
    let triangles=0;
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.uniform1i(mode,arm);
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
     if(arm!==0){
      let saved=vertexBuf.get(p.key);
      if(!saved){
       const data=new Float32Array(p.cpuCoords.length*2);
       let i=0;
       for(const face of p.points)for(const point of face.world){
        const u=Math.fround(point.u),v=Math.fround(point.v),h=Math.fround(point.h);
        data.set([u,v,h,0,point.u-u,point.v-v,point.h-h,0],i);
        i+=8;
       }
       if(meshBytes+data.byteLength>bytesLimit)throw Error('QA resident mesh budget');
       const b=gl.createBuffer()!;gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
       saved={b,n:data.length/8,bytes:data.byteLength};vertexBuf.set(p.key,saved);
       meshBytes+=data.byteLength;meshUploads++;
      }else meshReuse++;
      if(saved.n!==p.cpuCoords.length/4)throw Error('mesh topology changed behind identity');
      gl.bindBuffer(gl.ARRAY_BUFFER,saved.b);
      gl.uniform4f(camera,p.affine[0],p.affine[1],p.affine[2],p.affine[3]);gl.uniform1f(height,p.affine[4]);
      const lo=p.affine.map(a=>a-Math.fround(a));
      gl.uniform4f(cameraLo,lo[0],lo[1],lo[2],lo[3]);gl.uniform1f(heightLo,lo[4]);
      gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,32,16);
     }else{
      gl.disableVertexAttribArray(1);gl.bindBuffer(gl.ARRAY_BUFFER,cpu);gl.bufferData(gl.ARRAY_BUFFER,p.cpuCoords,gl.STREAM_DRAW);
     }
     gl.vertexAttribPointer(0,4,gl.FLOAT,false,arm===0?0:32,0);gl.drawArrays(gl.TRIANGLES,0,p.cpuCoords.length/4);triangles+=p.cpuCoords.length/12;
    }
    const pixels=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    return {pixels,triangles};
   };
   const a=paint(0),b=paint(1),c=paint(2);
   const diff=(one:Uint8Array,two:Uint8Array)=>{
   let coverage=0,covered=0,changed=0,max=0;
   const someDiff:number[][]=[];
   for(let i=0;i<one.length;i+=4){
    if(one[i+3])covered++;
    if(one[i+3]!==two[i+3])coverage++;
    const d=Math.max(Math.abs(one[i]-two[i]),Math.abs(one[i+1]-two[i+1]),Math.abs(one[i+2]-two[i+2]),Math.abs(one[i+3]-two[i+3]));
    if(d){changed++;max=Math.max(max,d);if(someDiff.length<8)someDiff.push([(i/4)%w,h-1-Math.floor(i/4/w),d]);}
   }
   return {coverage,covered,changed,max,someDiff};
   };
   out.push({tag,ordinary:diff(a.pixels,b.pixels),compensated:diff(a.pixels,c.pixels),triangles:a.triangles,gpuError:gl.getError(),viewport:[w,h]});
  }
  return {poses:out,meshUploads,meshBytes,meshReuse,materialUploads,materialReuse,materialBytes,collected};
 }finally{
  for(const r of vertexBuf.values())gl.deleteBuffer(r.b);
  for(const r of textures.values())gl.deleteTexture(r.tex);
  gl.deleteBuffer(cpu);gl.deleteProgram(program);gl.getExtension('WEBGL_lose_context')?.loseContext();
 }
}
