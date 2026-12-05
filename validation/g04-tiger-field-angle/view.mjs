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
 const extras=a.parser.json.asset.extras?.lifelensTiger;
 const feet=extras.paws.map(p=>rig.getObjectByName(p.name));
 if(feet.length!==4||feet.some(p=>!p?.isBone))throw Error('native source paw bones missing');
 const h=half*1.22;
 camera.left=-h;camera.right=h;camera.top=h;camera.bottom=-h;camera.updateProjectionMatrix();
 const framesheet=[];
 for(const key of ['idle','run']){
  const clip=a.animations.find(x=>x.name==='tiger_'+key);
  if(!clip)throw Error('missing original clip '+key);
  mixer.stopAllAction();const action=mixer.clipAction(clip);
  for(const phase of [.18,.45,.72]){
   action.reset().play();mixer.setTime(clip.duration*phase);rig.position.copy(base);rig.updateMatrixWorld(true);
   const anchor=[head,...feet].map(b=>b.getWorldPosition(new THREE.Vector3()));
   for(const elevation of [28,35,55])for(const azimuth of [0,45,90]){
    const e=THREE.MathUtils.degToRad(elevation),az=THREE.MathUtils.degToRad(azimuth),d=7;
    camera.position.copy(center).add(new THREE.Vector3(d*Math.cos(e)*Math.sin(az),d*Math.sin(e),d*Math.cos(e)*Math.cos(az)));
    camera.lookAt(center);renderer.render(w,camera);
    const now=[head,...feet].map(b=>b.getWorldPosition(new THREE.Vector3()));
    if(now.some((p,i)=>p.distanceTo(anchor[i])>1e-7))throw Error('native animal pose changed');
    g.clearRect(0,0,80,80);g.drawImage(renderer.domElement,0,0);
    const pixels=g.getImageData(0,0,80,80).data;let alpha=0,x0=80,x1=0,y0=80,y1=0;
    for(let y=0;y<80;y++)for(let x=0;x<80;x++)if(pixels[(y*80+x)*4+3]>10){
     alpha++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
    }
    const xy=p=>{const q=p.clone().project(camera);return [(q.x+1)*40,(1-q.y)*40];};
    const headDx=xy(anchor[0]);
    const footPoints=anchor.slice(1).map(p=>({world:p.toArray(),screen:xy(p),floorAtSameXZ:xy(new THREE.Vector3(p.x,0,p.z))}));
    framesheet.push({clip:key,phase,elevation,azimuth,alpha,rect:[x0,y0,x1,y1],
       clips:x0===0||y0===0||x1===79||y1===79,headPoint:headDx,headWorld:anchor[0].toArray(),footPoints,png:verify.toDataURL()});
   }
  }
 }
 return {ok:true,hash,frames:framesheet,clips:a.animations.map(x=>x.name)};
}
inspect().then(x=>window.__qaTigerSourceResult=x,e=>window.__qaTigerSourceResult={ok:false,error:String(e)});