"""QA-only. Retire old material only after its exact replacement was painted and cached."""
from pathlib import Path
q=Path('repo/web/src/render/field-g02-worker-queue.ts')
s=q.read_text()
a=' private readonly qaWide='
assert s.count(a)==1
q.write_text(s.replace(a,''' private readonly qaRetireOtherMaterial=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaRetireOtherMaterial')==='1';
 retireOtherMaterialQa(key:string){
  if(!this.qaRetireOtherMaterial||!this.ready.size)return;
  // Worker keys are [chunkId, materialId, meshId, projection..., bounds...].
  // Only the exact same mesh/projection/bounds with a different material is eligible.
  const first=key.indexOf(','), next=key.indexOf(',',first+1);
  if(first<0||next<=first)return;
  const chunk=key.slice(0,first+1),footprint=key.slice(next);
  for(const [old,value] of this.ready){
   if(old===key||!old.startsWith(chunk))continue;
   const split=old.indexOf(',',first+1);
   if(split<0||old.slice(split)!==footprint)continue;
   this.ready.delete(old);this.readyBytes-=value.w*value.h*4;
   value.bitmap?.close();
   this.traceQa("retire-material",[old,key]);
  }
 }
 private readonly qaWide='''))
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
a='this.cached.set(id,{canvas:scratch,x:x0,y:y0,pixel,axes,image,mesh:mesh.list});this.bytes+=actualBytes;'
assert s.count(a)==1
p.write_text(s.replace(a,a+'this.pipe.retireOtherMaterialQa(requestKey);'))
