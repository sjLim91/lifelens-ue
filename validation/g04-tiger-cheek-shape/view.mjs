import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
async function inspect(){
 const url=new URL('./vendor/wildlife/tiger-mid.glb',location.href);
 const raw=await fetch(url).then(r=>{if(!r.ok)throw Error('exact source HTTP '+r.status);return r.arrayBuffer();});
 const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',raw))].map(x=>x.toString(16).padStart(2,'0')).join('');
 if(hash!=='8cf6b59382cb18fb15f30f06705f560388df19601502578339144a4b23dd732c')throw Error('mid source changed:'+hash);
 const a=await new GLTFLoader().parseAsync(raw,new URL('./',url).href);
 const w=new THREE.Scene(), rig=a.scene;w.add(rig);rig.traverse(o=>{o.frustumCulled=false});
 const lights=[
  [new THREE.HemisphereLight(0xf1ebe4,0x68776b,2.0),[0,2,0]],
  [new THREE.DirectionalLight(0xfff2db,2.35),[2.7,4,3]],
  [new THREE.DirectionalLight(0xcae2ff,1.18),[-2.5,2,-3]],
 ];
 for(const [light,xyz] of lights){light.position.set(...xyz);w.add(light);}
 const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
 renderer.setPixelRatio(1);renderer.setSize(80,80);renderer.setClearColor(0x000000,0);
 renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;
 document.body.append(renderer.domElement);
 const mixer=new THREE.AnimationMixer(rig);
 const camera=new THREE.OrthographicCamera(-1,1,1,-1,.05,50);
 const base=rig.position.clone();const center=new THREE.Vector3(),size=new THREE.Vector3();
 const box=new THREE.Box3().setFromObject(rig,true);box.getCenter(center);box.getSize(size);
 const half=Math.max(size.x,size.y,size.z)*.76;
 if(!Number.isFinite(half)||half<=.05)throw Error('invalid true rig bounds '+JSON.stringify(size));
 camera.left=-half;camera.right=half;camera.top=half;camera.bottom=-half;camera.updateProjectionMatrix();
 const verify=document.createElement('canvas');verify.width=verify.height=80;
 const g=verify.getContext('2d',{willReadFrequently:true});if(!g)throw Error('no pixel analyzer');
 const frames=[];
 const headName=a.parser.json.asset.extras?.lifelensTiger?.head_joint;
 if(typeof headName!=='string'||!headName.startsWith('Bip01_Head'))throw Error('original head contract missing: '+headName);
 const head=rig.getObjectByName(headName);if(!head?.isBone)throw Error('original actual head joint absent: '+headName);
 // Restrict the trial to strongly head-weighted cheek vertices in the
 // native bind pose. Do not change rig joints, UVs, legs, or original files.
 rig.updateMatrixWorld(true);
 const meshes=[];
 rig.traverse(mesh=>{
  if(!mesh.isSkinnedMesh)return;
  const geo=mesh.geometry,pos=geo.getAttribute('position'),bone=geo.getAttribute('skinIndex'),weight=geo.getAttribute('skinWeight');
  if(!pos||!bone||!weight)return;
  const selected=new Set(mesh.skeleton.bones.map((b,i)=>{
   let node=b;while(node){if(node===head)return i;node=node.parent;}return -1;
  }).filter(i=>i>=0));
  const local=new THREE.Vector3(),wp=new THREE.Vector3(),range=new THREE.Box3();
  const points=[];
  for(let i=0;i<pos.count;i++){
   const ix=[bone.getX(i),bone.getY(i),bone.getZ(i),bone.getW(i)];
   const w=[weight.getX(i),weight.getY(i),weight.getZ(i),weight.getW(i)];
   const share=w.reduce((s,n,j)=>s+(selected.has(ix[j])?n:0),0);
   if(share<.75)continue;
   local.fromBufferAttribute(pos,i);wp.copy(local).applyMatrix4(mesh.matrixWorld);
   range.expandByPoint(wp);points.push({i,share,p:wp.clone()});
  }
  if(points.length<10)return;
  const center=range.getCenter(new THREE.Vector3());
  const inverse=mesh.matrixWorld.clone().invert(),arm=range.max.y-range.min.y;
  if(arm<.02)return;
  const edits=[];
  for(const {i,share,p} of points){
   const t=(p.y-range.min.y)/arm;
   if(t<=.12||t>=.76)continue; // leave jaw tip and ears as authored
   const band=Math.sin(Math.PI*(t-.12)/.64)**2;
   const dx=Math.max(-.075,Math.min(.075,(p.x-center.x)*.22*band*share));
   if(Math.abs(dx)<.0001)continue;
   const to=p.clone().add(new THREE.Vector3(dx,0,0)).applyMatrix4(inverse);
   edits.push({i,to,old:new THREE.Vector3().fromBufferAttribute(pos,i),dx});
  }
  if(!edits.length)return;
  const normal=geo.getAttribute('normal');
  const oldNormals=normal?Array.from(normal.array):null;
  meshes.push({geo,pos,normal,oldNormals,edits});
 });
 const edited=meshes.reduce((n,x)=>n+x.edits.length,0);
 if(edited<12)throw Error('not enough native head vertices:'+edited);
 const maxShift=Math.max(...meshes.flatMap(x=>x.edits.map(e=>Math.abs(e.dx))));
 const setShape=enabled=>{
  for(const {geo,pos,normal,oldNormals,edits} of meshes){
   for(const e of edits){const p=enabled?e.to:e.old;pos.setXYZ(e.i,p.x,p.y,p.z);}
   pos.needsUpdate=true;
   // Rebuild only changed vertices' normal vectors, retain all original others.
   if(normal&&oldNormals){
    normal.array.set(oldNormals);normal.needsUpdate=true;
    if(enabled){
     geo.computeVertexNormals();
     const altered=edits.map(({i})=>[i,normal.getX(i),normal.getY(i),normal.getZ(i)]);
     normal.array.set(oldNormals);
     for(const [i,x,y,z] of altered)normal.setXYZ(i,x,y,z);
     normal.needsUpdate=true;
    }
   }
  }
 };
 for(const key of ['idle','run']){
  const clip=a.animations.find(x=>x.name==='tiger_'+key);
  if(!clip)throw Error('missing original clip '+key);
  mixer.stopAllAction();const action=mixer.clipAction(clip);
  for(const phase of [.18,.45,.72])for(const azimuth of [0,45])for(const mode of ['original','cheek'])for(const framing of ['stock','wide']){
   action.reset().play();mixer.setTime(clip.duration*phase);rig.position.copy(base);rig.updateMatrixWorld(true);
   const centerBefore=head.getWorldPosition(new THREE.Vector3());
   setShape(mode==='cheek');rig.updateMatrixWorld(true);
   const offset=centerBefore.distanceTo(head.getWorldPosition(new THREE.Vector3()));
   if(offset>1e-7)throw Error('native bone anchor moved');
   const elevation=55,e=THREE.MathUtils.degToRad(elevation),az=THREE.MathUtils.degToRad(azimuth),d=7;
   camera.position.copy(center).add(new THREE.Vector3(d*Math.cos(e)*Math.sin(az),d*Math.sin(e),d*Math.cos(e)*Math.cos(az)));
   const h=half*(framing==='stock'?1:1.22);
   camera.left=-h;camera.right=h;camera.top=h;camera.bottom=-h;camera.updateProjectionMatrix();
   camera.lookAt(center);renderer.render(w,camera);
   g.clearRect(0,0,80,80);g.drawImage(renderer.domElement,0,0);
   const p=g.getImageData(0,0,80,80).data;let alpha=0,x0=80,x1=0,y0=80,y1=0;
   for(let y=0;y<80;y++)for(let x=0;x<80;x++)if(p[(y*80+x)*4+3]>10){
    alpha++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
   }
   const hp=head.getWorldPosition(new THREE.Vector3()).project(camera);
   frames.push({clip:key,phase,elevation,azimuth,mode,framing,offset,alpha,clips:x0===0||y0===0||x1===79||y1===79,rect:[x0,y0,x1,y1],headPoint:[(hp.x+1)*40,(1-hp.y)*40],png:verify.toDataURL()});
  }
 }
 setShape(false);
 return {ok:true,hash,edited,maxShift,frames,clips:a.animations.map(x=>x.name)};
}
inspect().then(x=>window.__qaTigerSourceResult=x,e=>window.__qaTigerSourceResult={ok:false,error:String(e)});