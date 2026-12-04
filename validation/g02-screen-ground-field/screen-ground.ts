import * as THREE from 'three';
import type {TerrainChunk} from '../runtime/core-types';
type Corner={u:number;v:number;screen:{x:number;y:number}};
type Tri={x:number;y:number;points:readonly [Corner,Corner,Corner]};
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const wet=(c:TerrainChunk|undefined)=>!c||c.waterKind!=='None'||c.waterFootprintLinear||Number(c.waterFootprintRadiusCells)>0;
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
/** QA only. Repaint color over the same projected triangles; leaves the pick
 * index, core terrain, original 80x80 raster and scenery pass untouched. */
export class QAScreenGround {
 private gl:THREE.WebGLRenderer;
 private m=new THREE.ShaderMaterial({vertexShader:vs,fragmentShader:fs,side:THREE.DoubleSide});
 private camera=new THREE.Camera();
 private world=new THREE.Scene();
 constructor(){
   this.gl=new THREE.WebGLRenderer({alpha:true,antialias:false,premultipliedAlpha:false});
   this.gl.setClearColor(0x000000,0);this.gl.setPixelRatio(1);
 }
 paint(ctx:CanvasRenderingContext2D,w:number,h:number,all:readonly Tri[],chunks:readonly TerrainChunk[]){
   const by=new Map(chunks.map(c=>[c.x+':'+c.y,c]));
   const protect=new Map<string,number[][]>(), verts:number[]=[], uv:number[]=[], mask:number[]=[];
   const Y=all[0]?.y??0;
   for(const f of all){
    const id=f.x+':'+f.y;
    let near=protect.get(id);
    if(!near){
     near=[];
     for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)
      if(wet(by.get((f.x+dx)+':'+(f.y+dy))))near.push([dx,dy]);
     protect.set(id,near);
    }
    for(const {u,v,screen} of f.points){
     verts.push(screen.x/w*2-1,1-screen.y/h*2,-Math.max(-.98,Math.min(.98,(f.y+v-Y)*.075)));
     uv.push(f.x+u-.5,f.y+v-.5);
     let clear=1;
     for(const [x,y] of near){
      clear=Math.min(clear,clamp((Math.hypot(u-x-clamp(u-x),v-y-clamp(v-y))-.055)/.14));
     }
     mask.push(clear);
    }
   }
   if(verts.length===0)return;
   const shape=new THREE.BufferGeometry();
   shape.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
   shape.setAttribute('worldUv',new THREE.Float32BufferAttribute(uv,2));
   shape.setAttribute('safeDry',new THREE.Float32BufferAttribute(mask,1));
   if(this.gl.domElement.width!==w||this.gl.domElement.height!==h)this.gl.setSize(w,h,false);
   const mesh=new THREE.Mesh(shape,this.m);mesh.frustumCulled=false;
   this.world.add(mesh);this.gl.render(this.world,this.camera);
   ctx.save();ctx.globalCompositeOperation='source-atop';
   ctx.drawImage(this.gl.domElement,0,0);
   ctx.restore();this.world.remove(mesh);shape.dispose();
 }
}
