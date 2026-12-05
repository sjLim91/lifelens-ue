"""QA only: exact equality guard for the existing same-camera ground layer."""
from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
def change(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
change('export class FieldTerrainCompositor {', '''// Only values delivered by Core JSON are compared. Arrays retain order. Every
// field is checked: climate, materials, water and height cannot bypass this guard.
function sameGroundJson(a:unknown,b:unknown):boolean {
  if(Object.is(a,b))return true;
  if(a===null||b===null||typeof a!=='object'||typeof b!=='object')return false;
  const aa=Array.isArray(a),ba=Array.isArray(b);
  if(aa!==ba)return false;
  if(Array.isArray(a)&&Array.isArray(b)){
    if(a.length!==b.length)return false;
    for(let i=0;i<a.length;i++)if(!sameGroundJson(a[i],b[i]))return false;
    return true;
  }
  const x=a as Record<string,unknown>,y=b as Record<string,unknown>;
  const keys=Object.keys(x);
  if(keys.length!==Object.keys(y).length)return false;
  for(const k of keys)if(!Object.prototype.hasOwnProperty.call(y,k)||!sameGroundJson(x[k],y[k]))return false;
  return true;
}
export class FieldTerrainCompositor {
  private readonly qaGroundEqual=new URLSearchParams(typeof location==='undefined'?'':location.search).get('qaGroundEqual')==='1';
  private qaGroundResult?:{anchor:TerrainWindow['chunks'];seen:TerrainWindow['chunks'];same:boolean};
''')
change('''    this.adaptive?.setFrame(key,terrain.chunks);
    const previous=this.projectedLayer;
    if(!this.previewDirty&&previous?.key===key&&previous.chunks===terrain.chunks){''','''    const previous=this.projectedLayer;
    let chunks=terrain.chunks;
    if(this.qaGroundEqual&&!this.previewDirty&&previous?.key===key&&previous.chunks!==chunks){
      const g=globalThis as any,st=g.__qaGroundEqualStats??={compares:0,equals:0,mismatches:0,reused:0,compareMs:0};
      let prior=this.qaGroundResult;
      if(!prior||prior.anchor!==previous.chunks||prior.seen!==chunks){
        const started=performance.now(),same=sameGroundJson(previous.chunks,chunks);
        st.compareMs+=performance.now()-started;
        st.compares++;if(same)st.equals++;else st.mismatches++;
        prior=this.qaGroundResult={anchor:previous.chunks,seen:chunks,same};
      }
      if(prior.same){st.reused++;chunks=previous.chunks;}
    }
    this.adaptive?.setFrame(key,chunks);
    if(!this.previewDirty&&previous?.key===key&&previous.chunks===chunks){''')
p.write_text(s)
