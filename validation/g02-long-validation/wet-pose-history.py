"""검증 전용: 동일 물가 렌더 상태에서 과거의 영역 그림을 직접 되쓴다."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).with_name('wet-output-buffer.py')))
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
edit(" private readonly qaWetOutput=new URLSearchParams(location.search).get('qaWetOutput')==='1';",""" private readonly qaWetOutput=new URLSearchParams(location.search).get('qaWetOutput')==='1';
 private readonly qaWetPoseHistory=new URLSearchParams(location.search).get('qaWetPoseHistory')==='1';
 private readonly qaWetPrior=new Map<string,HTMLCanvasElement>();
 private readonly qaWetPoseKey=new WeakMap<HTMLCanvasElement,{key:string;faces:readonly PixelFace[]}>();
 private qaWetPriorBytes=0;
 private qaDropWetPrior(key:string){
   const item=this.qaWetPrior.get(key);if(!item)return;
   this.qaWetPrior.delete(key);this.qaWetPriorBytes-=item.width*item.height*4;
   this.release(item);
 }
 private qaRetainWet(canvas:HTMLCanvasElement,key:string){
   const bytes=canvas.width*canvas.height*4,cap=6*1024*1024;
   if(bytes<4||bytes>cap){this.release(canvas);return;}
   this.qaDropWetPrior(key);
   while(this.qaWetPrior.size>=12||this.qaWetPriorBytes+bytes>cap){
     const first=this.qaWetPrior.keys().next().value;
     if(first===undefined)break;this.qaDropWetPrior(first);
   }
   this.qaWetPrior.set(key,canvas);this.qaWetPriorBytes+=bytes;
   const q=(globalThis as any).__qaWetPoseHistoryStats;
   if(q){q.stored++;q.peak=Math.max(q.peak,this.qaWetPriorBytes);}
 }
 private qaWetFaces(list:readonly PixelFace[]){
   const faces=new Float64Array(list.length*12);
   for(let j=0;j<list.length;j++){
     const {points:[a,b,c],world:[A,B,C]}=list[j],i=j*12;
     faces[i]=a.x;faces[i+1]=a.y;faces[i+2]=b.x;faces[i+3]=b.y;faces[i+4]=c.x;faces[i+5]=c.y;
     faces[i+6]=A.u;faces[i+7]=A.v;faces[i+8]=B.u;faces[i+9]=B.v;faces[i+10]=C.u;faces[i+11]=C.v;
   }
   return faces;
 }""")
edit("""    this.qaFlushDryBatch();
    const scratch=document.createElement('canvas');scratch.width=w;scratch.height=h;
    const layer=scratch.getContext('2d');
    if(layer){
     const started=performance.now();
     const list=prepareFull?complete:projected,faces=new Float64Array(list.length*12);
     for(let j=0;j<list.length;j++){
      const {points:[a,b,c],world:[A,B,C]}=list[j];
      faces.set([a.x,a.y,b.x,b.y,c.x,c.y,A.u,A.v,B.u,B.v,C.u,C.v],j*12);
     }""","""    this.qaFlushDryBatch();
    // A cache entry only represents the full, exact projected bounds including
    // its material object, immutable mesh, origin, viewport and every axis.
    const hs=(globalThis as any).__qaWetPoseHistoryStats;
    const wetKey=this.qaWetPoseHistory&&prepareFull?
      JSON.stringify([id,this.identify(image),this.identify(mesh.list),pixel.x,pixel.y,...axes,x0,y0,w,h,ctx.canvas.width,ctx.canvas.height]):undefined;
    if(hs&&wetKey)hs.lookups++;
    const stored=wetKey?this.qaWetPrior.get(wetKey):undefined;
    const oldFaces=stored?this.qaWetPoseKey.get(stored)?.faces:undefined;
    const exact=!!oldFaces&&oldFaces.length===complete.length&&complete.every((face,i)=>{
      const old=oldFaces[i];
      return old.world===face.world&&face.points.every((a,j)=>Object.is(a.x,old.points[j].x)&&Object.is(a.y,old.points[j].y));
    });
    if(hs&&stored&&!exact)hs.geometryRejected++;
    if(stored&&wetKey&&exact){
      const audit=(globalThis as any).__qaWetPoseHistoryProof;
      if(audit&&audit.checked<12){
        const faces=this.qaWetFaces(complete);
        const expected=qaRasterWet({id:0,w,h,originX:x0,originY:y0,textureW:texture.width,textureH:texture.height,faces,texture:texture.data});
        const actual=stored.getContext('2d')?.getImageData(0,0,w,h).data;
        if(!actual)throw Error('saved wet canvas unavailable');
        let changed=0;for(let i=0;i<expected.length;i++)if(expected[i]!==actual[i])changed++;
        audit.checked++;audit.pixels+=w*h;audit.changed+=changed;
        if(changed){this.qaDropWetPrior(wetKey);throw Error('wet projection history changed '+changed+' channels');}
      }
      this.qaWetPrior.delete(wetKey);this.qaWetPrior.set(wetKey,stored);
      ctx.drawImage(stored,x0,y0);
      if(hs){hs.hits++;hs.pixels+=w*h;}
      this.stats.calls++;this.stats.triangles+=projected.length;this.stats.chunkHits++;
      present();return true;
    }
    const scratch=document.createElement('canvas');scratch.width=w;scratch.height=h;
    const layer=scratch.getContext('2d');
    if(layer){
     const started=performance.now();
     const list=prepareFull?complete:projected,faces=this.qaWetFaces(list);""")
edit("""     if(prepareFull){
      const bytes=w*h*4;
      this.forget(id);
      while(this.bytes+bytes>this.byteLimit){const stale=this.cached.keys().next().value;if(!stale)break;this.forget(stale);}
      this.cached.set(id,{canvas:scratch,x:x0,y:y0,pixel,axes,image,mesh:mesh.list});this.bytes+=bytes;""","""     if(prepareFull){
      const bytes=w*h*4;
      const prior=wetKey?this.cached.get(id):undefined;
      const priorCanvas=prior?.canvas;
      const key=priorCanvas instanceof HTMLCanvasElement?this.qaWetPoseKey.get(priorCanvas)?.key:undefined;
      if(key&&key!==wetKey&&priorCanvas instanceof HTMLCanvasElement){
        this.cached.delete(id);this.bytes-=priorCanvas.width*priorCanvas.height*4;
        this.qaRetainWet(priorCanvas,key);
      }else this.forget(id);
      while(this.bytes+bytes>this.byteLimit){const stale=this.cached.keys().next().value;if(!stale)break;this.forget(stale);}
      if(wetKey)this.qaWetPoseKey.set(scratch,{key:wetKey,faces:complete});
      this.cached.set(id,{canvas:scratch,x:x0,y:y0,pixel,axes,image,mesh:mesh.list});this.bytes+=bytes;""")
edit(' clearChunkCache(){',' clearChunkCache(){for(const key of this.qaWetPrior.keys())this.qaDropWetPrior(key);')
p.write_text(s)
