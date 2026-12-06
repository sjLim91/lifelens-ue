from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
f="""// QA only. Compare complete plain Core JSON, preserving order, type and negative zero.
function qaSameTerrainValue(a:unknown,b:unknown):boolean {
  if(Object.is(a,b))return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
  if(Array.isArray(a)||Array.isArray(b)){
    if(!Array.isArray(a)||!Array.isArray(b)||a.length!==b.length)return false;
    for(let i=0;i<a.length;i++)if(!qaSameTerrainValue(a[i],b[i]))return false;
    return true;
  }
  if(Object.getPrototypeOf(a)!==Object.prototype||Object.getPrototypeOf(b)!==Object.prototype)return false;
  const ak=Object.keys(a),bk=Object.keys(b);
  if(ak.length!==bk.length)return false;
  const ar=a as Record<string,unknown>,br=b as Record<string,unknown>;
  for(let i=0;i<ak.length;i++){
    const k=ak[i];
    if(k!==bk[i]||!qaSameTerrainValue(ar[k],br[k]))return false;
  }
  return true;
}
const qaGroundValueEnabled=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaGroundValue')==='1';
"""
a='export class FieldTerrainCompositor {'
assert s.count(a)==1
s=s.replace(a,f+a)
a="""    if(!this.previewDirty&&previous?.key===key&&previous.chunks===terrain.chunks){
      ctx.drawImage(previous.canvas,0,0);
      return previous.count;
    }"""
b="""    const qa=(globalThis as any).__qaGroundValue;
    const cleanSamePose=!this.previewDirty&&previous?.key===key;
    if(qa){
      qa.frames++;
      if(this.previewDirty)qa.dirty++;
      else if(!cleanSamePose)qa.pose++;
      else if(previous?.chunks!==terrain.chunks)qa.changedReference++;
      else qa.identity++;
    }
    if(cleanSamePose&&previous){
      let identical=previous.chunks===terrain.chunks;
      if(!identical&&qaGroundValueEnabled){
        const t=qa?performance.now():0;
        identical=qaSameTerrainValue(previous.chunks,terrain.chunks);
        if(qa){qa.compares.push(performance.now()-t);if(identical)qa.reused++;}
        if(identical)previous.chunks=terrain.chunks;
      }
      if(identical){
        ctx.drawImage(previous.canvas,0,0);
        return previous.count;
      }
    }"""
assert s.count(a)==1
p.write_text(s.replace(a,b))
