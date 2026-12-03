import {createGeometry,createTextureCache} from './g02-integrated-renderer';
const ok=(p:unknown,label:string)=>{if(!p)throw Error(label);};
const maxRGB=(a:Uint8ClampedArray,b:Uint8ClampedArray,i:number)=>Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));
const sumRGB=(a:Uint8ClampedArray,i:number)=>a[i]+a[i+1]+a[i+2];
const q=(a:number[],t:number)=>[...a].sort((x,y)=>x-y)[Math.ceil(a.length*t)-1];
function window5(source:any){
 const {centerChunkX:x,centerChunkY:y}=source;
 return {...source,radiusChunks:2,chunks:source.chunks.filter(c=>Math.abs(c.x-x)<=2&&Math.abs(c.y-y)<=2)};
}
(globalThis as any).probe=async()=>{
 const f=await fetch('./fixture.json').then(r=>r.json()), rows=[], cacheTests=[];
 for(const input of f){
  const cache=createTextureCache(64), base=window5(input.terrain);
  const geop=createGeometry(input.seed,base,input.terrain,cache), initial=cache.stats();
  const expectLand=base.chunks.filter(c=>!['Ocean','Lake','Coast'].includes(c.waterKind)).length;
  ok(initial.build===expectLand,'initial land texture accounting '+input.seed);
  const miss=createGeometry(input.seed,base,base,createTextureCache());
  ok(Array.from(miss.chosen.values()).some(v=>v.kind==='fallback'),'missing halo must preserve fallback');
  const shifted=createGeometry(input.seed,window5(input.terrainEast),input.terrainEast,cache), moved=cache.stats();
  let shared=0;
  for(const [key,old] of geop.chosen)if(old.kind==='textured'&&shifted.chosen.get(key)?.kind==='textured'){
   ok(old.texture===shifted.chosen.get(key).texture,'same halo and world location did not preserve cached texture');
   shared++;
  }
  ok(moved.hit>=shared&&shared>0,'overlap cache accounting');
  const any=base.chunks.find(c=>geop.chosen.get(c.x+':'+c.y).kind==='textured');
  const modified=structuredClone(input.terrain);
  const neighbor=modified.chunks.find(c=>c.x===any.x&&c.y===any.y+1);
  neighbor.moisture01=(neighbor.moisture01??.5)+.01;
  const invalidated=createGeometry(input.seed,base,modified,cache),changed=cache.stats();
  ok(invalidated.chosen.get(any.x+':'+any.y).texture!==geop.chosen.get(any.x+':'+any.y).texture&&changed.build>moved.build,'observed halo change not invalidated');
  cacheTests.push({seed:input.seed,initial,moved,changed,shared});
  for(const [w,h,z,px,pz] of [[360,800,.85,0,0],[412,915,3.2,.24,-.35],[915,412,1.7,-.4,.3],[1440,900,1.3,0,0]]){
    const vectorCanvas=document.createElement('canvas'),rasterCanvas=document.createElement('canvas'),referenceCanvas=document.createElement('canvas');
    for(const c of [vectorCanvas,rasterCanvas,referenceCanvas]){c.width=w;c.height=h;}
    const vg=vectorCanvas.getContext('2d',{willReadFrequently:true}),rg=rasterCanvas.getContext('2d',{willReadFrequently:true}),bg=referenceCanvas.getContext('2d',{willReadFrequently:true});
    const view=geop.makeView(w,h,z,px,pz);
    const vms=[],rms=[],fms=[];
    const fastCanvas=document.createElement('canvas');fastCanvas.width=w;fastCanvas.height=h;const fg=fastCanvas.getContext('2d',{willReadFrequently:true});let fastId;
    let id;
    for(let i=0;i<4;i++){
      let a=performance.now();view.vector(vg);vg.getImageData(0,0,1,1);vms.push(performance.now()-a);
      a=performance.now();id=view.raster(rg,true);rg.getImageData(0,0,1,1);rms.push(performance.now()-a);
      a=performance.now();fastId=view.rasterFast(fg);fg.getImageData(0,0,1,1);fms.push(performance.now()-a);
    }
    view.raster(bg,false);
    const v=vg.getImageData(0,0,w,h).data,r=rg.getImageData(0,0,w,h).data,b=bg.getImageData(0,0,w,h).data,fast=fg.getImageData(0,0,w,h).data;
    let ownerDiffs=0,fastDelta=0,fastChanged=0;
    let world=0,material=0,readErr=0,water=0,changedWater=0,cracks=0,deepCracks=0,nearEdge=0,changedLand=0,safeCracks=0;
    const deltas=[];
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*w+x,j=i*4,f=view.faces[id[i]];
      if(fastId[i]!==id[i])ownerDiffs++;const d=maxRGB(r,fast,j);if(d)fastChanged++;fastDelta=Math.max(fastDelta,d);
      if(!f)continue;
      if(f.kind==='water'){water++;if(maxRGB(r,b,j))changedWater++;}
      if(f.kind==='textured'&&maxRGB(r,b,j))changedLand++;
      if((x+3*y)%137===0){
        const s=view.read(x+.5,y+.5);
        ok(s&&s.index===id[i],'raster/picking front face mismatch');
        world++;
        if(f.kind==='textured'){
          material++;
          readErr=Math.max(readErr,...s.color.map((c,k)=>Math.abs(r[j+k]-c)));
          if(s.inner>.18)deltas.push(maxRGB(v,r,j));
        }
      }
      if(x===0||y===0||x===w-1||y===h-1||f.kind!=='textured')continue;
      const neighbors=[i+1,i-1,i+w,i-w].map(k=>view.faces[id[k]]);
      if(!neighbors.every(q=>q?.kind==='textured'))continue;
      // Compare only holes/dark underpaint on pixels with textured land on all four sides.
      if(neighbors.some(q=>q!==f)){
       nearEdge++;
       if(sumRGB(r,j)-sumRGB(v,j)>24) cracks++;
       if(sumRGB(r,j)-sumRGB(v,j)>65)deepCracks++;
       if(r[j]===17&&r[j+1]===29&&r[j+2]===41)safeCracks++;
      }
    }
    ok(ownerDiffs===0&&fastDelta<=1,'incremental raster parity '+JSON.stringify({ownerDiffs,fastDelta}));
    ok(world>50&&material>15&&readErr<=.501&&changedWater===0&&changedLand>0&&safeCracks===0,'insufficient integrated pixel proof '+JSON.stringify({seed:input.seed,w,h,z,world,material,readErr,changedWater,changedLand,safeCracks}));
    if(input.seed==='2'&&w===412){
      const c=document.createElement('canvas');c.width=824;c.height=635;
      const a=c.getContext('2d')!;
      a.fillStyle='#111923';a.fillRect(0,0,c.width,c.height);
      a.drawImage(vectorCanvas,0,180,412,600,0,35,412,600);
      a.drawImage(fastCanvas,0,180,412,600,412,35,412,600);
      a.fillStyle='#edf5ef';a.font='16px Noto Sans CJK KR, sans-serif';
      a.fillText('삼각형별로 잘라 그리기',15,24);a.fillText('픽셀마다 앞면 하나만 그리기',427,24);
      (window as any).terrainCapture=c.toDataURL('image/png');
    }
    rows.push({seed:input.seed,viewport:[w,h,z,px,pz],triangles:view.faces.length,world,material,readErr,water,changedWater,nearEdge,cracks,deepCracks,safeCracks,changedLand,
     vectorInnerP95:q(deltas,.95),vectorInnerMax:Math.max(...deltas),vectorMsP95:q(vms,.95),rasterMsP95:q(rms,.95),fastMsP95:q(fms,.95),ownerDiffs,fastDelta,fastChanged});
  }
  cache.dispose();ok(cache.stats().size===0,'owned texture backing not cleared');
 }
 return {rows,cacheTests,classification:'Original isolated land/water classification identical; not deployed renderer'};
};
