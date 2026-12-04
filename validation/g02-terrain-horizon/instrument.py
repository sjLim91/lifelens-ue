from pathlib import Path
root=Path('repo/web/src/render')
def edit(path, pairs):
    p=root/path
    s=p.read_text()
    for a,b in pairs:
        assert s.count(a)==1,(path,a,s.count(a))
        s=s.replace(a,b)
    p.write_text(s)
edit('field-ground-detail-queue.ts', [
 ('   const protect=new Map', '''   const horizonEnabled=new URLSearchParams(location.search).get('qahorizon')==='1';
   const horizons=new Map<string,number>(), shade:number[]=[];
   const sample=(X:number,Y:number):number|null=>{
     const x=Math.floor(X),y=Math.floor(Y),c=by.get(x+':'+y);
     if(!c||wet(c)||c.elevationSamples?.length!==289)return null;
     const u=(X-x)*16,v=(Y-y)*16,i=Math.min(15,Math.floor(u)),j=Math.min(15,Math.floor(v));
     const q=c.elevationSamples,A=q[j*17+i],B=q[j*17+i+1],C=q[(j+1)*17+i],D=q[(j+1)*17+i+1];
     if(![A,B,C,D].every(Number.isFinite))return null;
     const f=u-i,g=v-j;
     return (A+(B-A)*f)*(1-g)+(C+(D-C)*f)*g;
   };
   const shadow=(X:number,Y:number):number=>{
     const key=X.toFixed(7)+':'+Y.toFixed(7),old=horizons.get(key);
     if(old!==undefined)return old;
     const z=sample(X,Y);
     let blocked=0;
     if(z!==null){
       // A shallow, fixed light from the upper left. All occluders are actual terrain heights.
       // Follow the actual height field across seams. Unknown and wet geometry never casts a shadow.
       let peak=0,valid=true;
       for(let step=1;step<=16;step++){
         const range=step*.0625,h=sample(X-.60*range,Y-.80*range);
         if(h===null){valid=false;break;}
         peak=Math.max(peak,h-z-range*.20-.010);
       }
       if(valid){const a=clamp(peak/.075);blocked=a*a*(3-2*a);}
     }
     horizons.set(key,blocked);return blocked;
   };
   const protect=new Map'''),
 ('     mask.push(clear);', '''     mask.push(clear);
     shade.push(horizonEnabled&&clear>.94?shadow(f.x+u,f.y+v):0);'''),
 ('   const id=++this.serial, v=new Float32Array(verts),u=new Float32Array(uv),d=new Float32Array(mask);',
  '''   const id=++this.serial, v=new Float32Array(verts),u=new Float32Array(uv),d=new Float32Array(mask),q=new Float32Array(shade);
   if(horizonEnabled){
     const values=[...horizons.values()],raw=(globalThis as any).__qaG02Horizon??=[];
     raw.push({total:values.length,occluded:values.filter(x=>x>.08).length,max:values.reduce((a,b)=>Math.max(a,b),0)});
     if(raw.length>40)raw.shift();
   }'''),
 ('this.worker.postMessage({id,w,h,verts:v,uv:u,mask:d},[v.buffer,u.buffer,d.buffer])',
  'this.worker.postMessage({id,w,h,verts:v,uv:u,mask:d,shade:q,horizonEnabled},[v.buffer,u.buffer,d.buffer,q.buffer])'),
])
edit('field-ground-detail.worker.ts', [
 ('attribute float safeDry;', 'attribute float safeDry;\nattribute float terrainShadow;\nvarying float shadow;'),
 ('worldP=worldUv;permit=safeDry;', 'worldP=worldUv;permit=safeDry;shadow=terrainShadow;'),
 ('const fs=`\nvarying vec2 worldP;', 'const fs=`\nuniform bool useHorizon;\nvarying float shadow;\nvarying vec2 worldP;'),
 ('void main(){\n  vec2 q=', '''void main(){
  if(useHorizon){
    float a=.23*shadow*smoothstep(.94,.999,permit);
    gl_FragColor=vec4(.12,.18,.15,a);
    return;
  }
  vec2 q='''),  
 ('mask:Float32Array};', 'mask:Float32Array,shade:Float32Array,horizonEnabled:boolean};'),
 ('fragmentShader:fs,side:', 'fragmentShader:fs,uniforms:{useHorizon:{value:false}},side:'),
 ("  const mesh=new THREE.Mesh(g,m!);", "  g.setAttribute('terrainShadow',new THREE.BufferAttribute(p.shade,1));\n  m!.uniforms.useHorizon.value=p.horizonEnabled;\n  const mesh=new THREE.Mesh(g,m!);"),
])
