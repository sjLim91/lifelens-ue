import * as THREE from 'three';
import { AssetMeshBuilder, assetRandom } from '/src/render/procedural-asset-kit';
export function buildCedar(seed:string) {
 const rng=assetRandom('cedrus field preview:'+seed);
 const bark=new AssetMeshBuilder(),foliage=new AssetMeshBuilder();
 const wood=new THREE.Color(0x665442),shade=new THREE.Color(0x172e22);
 const sunlit=new THREE.Color(0x536c4e),root=new THREE.Vector3(0,0,0);
 const length=1.09,lean=.035*(rng()-.5),axis=(y:number)=>new THREE.Vector3(lean*y,y,Math.sin(y*3)*.016);
 const points=Array.from({length:9},(_,i)=>axis(i*length/8));points[0]=root;
 bark.tube(points,[.041,.038,.032,.027,.022,.018,.012,.009,.004],9,wood);
 for(let rootId=0;rootId<6;rootId++){
   const w=rootId*Math.PI/3+rng()*.29,d=.063+.026*rng();
   bark.tube([new THREE.Vector3(Math.cos(w)*d,.003,Math.sin(w)*d),axis(.07)],[.008,.025],6,wood);
 }
 // This is original visual authoring, not new dynamic ecology. Each branch
 // has rising local twigs and a softly drooping terminal leaf plane.
 for(let layer=0;layer<7;layer++){
   const t=layer/7,y=.24+.76*t;
   for(let j=0;j<5;j++){
     const theta=j*Math.PI*2/5+layer*.81+(rng()-.5)*.21;
     const radius=(.34*(1-t)**.83+.026)*(0.82+rng()*.20);
     const radial=(r:number,h:number)=>axis(y).add(new THREE.Vector3(Math.cos(theta)*r,h,Math.sin(theta)*r));
     const a=radial(0,0),b=radial(radius*.63,-radius*.07),c=radial(radius,-radius*.19);
     bark.tube([a,b,c],[.014*(1-t)+.002,.007*(1-t)+.001,.0018],5,wood);
     for(let k=0;k<5;k++){
       const f=.32+k*.155;
       for(const sign of [-1,1]){
         const side=theta+sign*(.8+rng()*.28);
         const from=b.clone().lerp(k<=1?a:c,k<=1?1-f:Math.max(0,(f-.63)/.37));
         const ll=radius*(.23+.18*rng())*(1-.65*k/6);
         const to=from.clone().add(new THREE.Vector3(Math.cos(side)*ll,ll*.22,Math.sin(side)*ll));
         bark.tube([from,to],[.0036,.0014],4,wood);
         for(let i=0;i<16;i++){
           const r=rng(),pin=from.clone().lerp(to,r);
           const az=side+(rng()-.5)*1.3;
           const color=shade.clone().lerp(sunlit,.22+.58*rng()+.12*t);
           pin.x+=Math.cos(az)*.023*(rng()-.5);pin.y+=(rng()-.5)*.018;pin.z+=Math.sin(az)*.023*(rng()-.5);
           foliage.leaf(pin,.039*(.7+rng()*.5),.018*(.68+rng()*.40),az,(rng()-.5)*.52,color,rng());
         }
       }
     }
   }
 }
 for(let k=0;k<45;k++){
   const a=rng()*Math.PI*2,r=.038*Math.sqrt(rng());
   foliage.leaf(axis(1.02+.098*rng()).add(new THREE.Vector3(r*Math.cos(a),0,r*Math.sin(a))),
      .046,.015,a,.1+.1*rng(),sunlit.clone().lerp(shade,rng()*.4),rng());
 }
 return {geometry:{bark:bark.geometry(),foliage:foliage.geometry()},release(){}};
}
