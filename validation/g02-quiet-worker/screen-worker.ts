import * as THREE from 'three';
const vs=`
attribute vec2 worldUv;
attribute float safeDry;
varying vec2 worldP;
varying float permit;
void main(){gl_Position=vec4(position,1.0);worldP=worldUv;permit=safeDry;}`;
const fs=`
varying vec2 worldP;
varying float permit;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1099,.1187));q+=dot(q,q.yzx+33.30);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p), f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.0),f.x),f.y);}
void main(){
  vec2 q=mat2(.837,.547,-.547,.837)*worldP;
  float footprint=max(length(dFdx(q)),length(dFdy(q)));
  float low=smoothstep(.31,.73,n(q*5.4+n(q*1.6)*.52));
  float m=n(vec2(q.x*25.0,q.y*19.0))-.5;
  float g=(n(vec2(q.x*79.0,q.y*56.0))-.5)*(1.0-smoothstep(.22,.73,footprint*79.0));
  float theme=low-.55+.34*m;
  vec3 color=theme>0.0?vec3(.67,.66,.38):vec3(.21,.35,.16);
  color+=vec3(.22,.23,.13)*g;
  float a=clamp(abs(theme)*.43+(abs(m)*.048),0.0,.28)*smoothstep(.40,.94,permit);
  gl_FragColor=vec4(color,a);
}`;

type Payload={id:number,w:number,h:number,verts:Float32Array,uv:Float32Array,mask:Float32Array};
const worker=globalThis as typeof globalThis&{postMessage:(value:unknown,transfers?:Transferable[])=>void};
let raw:OffscreenCanvas|undefined,renderer:THREE.WebGLRenderer|undefined,m:THREE.ShaderMaterial|undefined;
const s=new THREE.Scene(),c=new THREE.Camera();
worker.addEventListener('message',(e:MessageEvent<Payload>)=>{
 const p=e.data,t=performance.now();
 try{
  if(!raw){
   raw=new OffscreenCanvas(p.w,p.h);
   renderer=new THREE.WebGLRenderer({canvas:raw as unknown as HTMLCanvasElement,alpha:true,antialias:false,premultipliedAlpha:false});
   renderer.setClearColor(0x000000,0);renderer.setPixelRatio(1);
   m=new THREE.ShaderMaterial({vertexShader:vs,fragmentShader:fs,side:THREE.DoubleSide});
  }
  const r=renderer!;
  if(raw.width!==p.w||raw.height!==p.h)r.setSize(p.w,p.h,false);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(p.verts,3));g.setAttribute('worldUv',new THREE.BufferAttribute(p.uv,2));
  g.setAttribute('safeDry',new THREE.BufferAttribute(p.mask,1));
  const mesh=new THREE.Mesh(g,m!);mesh.frustumCulled=false;
  s.add(mesh);r.render(s,c);
  const bitmap=raw.transferToImageBitmap();
  s.remove(mesh);g.dispose();
  worker.postMessage({id:p.id,workerMs:performance.now()-t,bitmap},[bitmap]);
 }catch(error){worker.postMessage({id:p.id,error:String(error)});}
});
