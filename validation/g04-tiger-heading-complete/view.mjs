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
 const requested=Number(new URLSearchParams(location.search).get('direction'));
 if(![0,3,5,7].includes(requested))throw Error('Unverified heading');
 const elevation=28,azimuth=45*requested,e=THREE.MathUtils.degToRad(elevation),az=THREE.MathUtils.degToRad(azimuth),d=7;
 camera.position.copy(center).add(new THREE.Vector3(d*Math.cos(e)*Math.sin(az),d*Math.sin(e),d*Math.cos(e)*Math.cos(az)));
 camera.lookAt(center);camera.updateMatrixWorld(true);
 const plane=new THREE.Vector3(0,0,0).project(camera);
 const dx=40-(plane.x+1)*40,dy=59.2-(1-plane.y)*40,k=2*half/80;
 camera.left-=dx*k;camera.right-=dx*k;camera.top+=dy*k;camera.bottom+=dy*k;camera.updateProjectionMatrix();
 const at=new THREE.Vector3(0,0,0).project(camera);
 const pin=[(at.x+1)*40,(1-at.y)*40];
 if(Math.abs(pin[0]-40)>1e-6||Math.abs(pin[1]-59.2)>1e-6)throw Error('field pin not centered');
 const clip=a.animations.find(x=>x.name==='tiger_run');if(!clip)throw Error('native run missing');
 const action=mixer.clipAction(clip);
 for(let i=0;i<4;i++){
  const phase=(i+.5)/4;
  action.reset().play();mixer.setTime(clip.duration*phase);rig.position.copy(base);rig.updateMatrixWorld(true);
  renderer.render(w,camera);g.clearRect(0,0,80,80);g.drawImage(renderer.domElement,0,0);
  const p=g.getImageData(0,0,80,80).data;let aa=0,x0=80,x1=0,y0=80,y1=0;
  for(let y=0;y<80;y++)for(let x=0;x<80;x++)if(p[(y*80+x)*4+3]>10){
   aa++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
  }
  const footPoints=feet.map(b=>{const x=b.getWorldPosition(new THREE.Vector3());return {name:b.name,world:x.toArray()};});
  frames.push({i,alpha:aa,phase,rect:[x0,y0,x1,y1],footPoints,png:verify.toDataURL()});
 }
 return {ok:true,hash,pin,frames};
}
inspect().then(x=>window.__qaTigerSourceResult=x,e=>window.__qaTigerSourceResult={ok:false,error:String(e)});
