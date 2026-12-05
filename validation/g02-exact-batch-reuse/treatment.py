"""QA only: retain bounded fresh ImageBitmaps when every ordered dry input is identical."""
from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(s.count(a),a)
 s=s.replace(a,b)
edit(' private readonly qaBitmapSurface=', ''' private readonly qaExactBatch=new URLSearchParams(location.search).get('qaExactBatch')==='1';
 private qaExactDims='';
 private qaExactBytes=0;
 private readonly qaExactLimit=16*1024*1024;
 private qaExactRows:{gpu:QaDryTriangleTarget;bounds:string;parts:QaDrawPiece[];bitmap:ImageBitmap;bytes:number}[]=[];
 private qaDropExact(last=false){
  if(last){const row=this.qaExactRows.pop();if(row){row.bitmap.close();this.qaExactBytes-=row.bytes;const c=(globalThis as any).__qaExactBatchCounts;if(c)c.drops++;}}
  else while(this.qaExactRows.length)this.qaDropExact(true);
  const c=(globalThis as any).__qaExactBatchCounts;if(c)c.bytes=this.qaExactBytes;
 }
 private qaSameDryParts(a:QaDrawPiece[],b:QaDrawPiece[]){
  if(a.length!==b.length)return false;
  const counter=(globalThis as any).__qaExactBatchCounts;
  for(let i=0;i<a.length;i++){
   const x=a[i],y=b[i];
   if(x.image!==y.image||x.edgeMask!==y.edgeMask||x.faces.length!==y.faces.length)return false;
   for(let j=0;j<x.faces.length;j++){
    const f=x.faces[j],g=y.faces[j];
    if(counter)counter.compared++;
    for(let k=0;k<3;k++){
     const P=f.points[k],Q=g.points[k],U=f.world[k],V=g.world[k];
     if(!Object.is(P.x,Q.x)||!Object.is(P.y,Q.y)||!Object.is(U.u,V.u)||!Object.is(U.v,V.v))return false;
    }
   }
  }
  return true;
 }
 private readonly qaBitmapSurface=''')
edit('  const ready=gpu?.paint(pieces,l,t,w,h,layer.imageSmoothingEnabled)??false;', '''  const dims=layer.canvas.width+'x'+layer.canvas.height;
  if(this.qaExactDims!==dims||gpu?.gl.isContextLost()){this.qaDropExact();this.qaExactDims=dims;}
  const immutable=(globalThis as any).__qaExactImmutable as WeakSet<HTMLCanvasElement>|undefined;
  const limitedPieces=pieces.reduce((sum,piece)=>sum+piece.faces.length,0)<=5000;
  const safe=this.qaExactBatch&&this.qaBitmapSurface&&!!gpu&&!gpu.gl.isContextLost()&&limitedPieces&&pieces.every(p=>immutable?.has(p.image));
  const key=[l,t,w,h,layer.imageSmoothingEnabled?1:0].join(',');
  const counts=(globalThis as any).__qaExactBatchCounts;
  if(safe&&counts)counts.finds++;
  const index=safe?this.qaExactRows.findIndex(row=>row.gpu===gpu&&row.bounds===key&&
   row.bitmap.width===gpu.canvas.width&&row.bitmap.height===gpu.canvas.height&&this.qaSameDryParts(row.parts,pieces)):-1;
  const reuse=index>=0?this.qaExactRows.splice(index,1)[0]:undefined;
  if(reuse){this.qaExactRows.unshift(reuse);if(counts)counts.hits++;}
  const ready=!!reuse||(gpu?.paint(pieces,l,t,w,h,layer.imageSmoothingEnabled)??false);''')
edit('   if(this.qaBitmapSurface){\n    if(typeof OffscreenCanvas', '''   if(reuse)snapshot=reuse.bitmap;
   else if(this.qaBitmapSurface){
    if(typeof OffscreenCanvas''')
edit('   try{layer.drawImage(snapshot??gpu.canvas,0,0,w,h,l,t,w,h);}\n   finally{snapshot?.close();}', '''   let presented=false;
   try{layer.drawImage(snapshot??gpu.canvas,0,0,w,h,l,t,w,h);presented=true;}
   finally{
    if(snapshot&&!reuse){
     const bytes=snapshot.width*snapshot.height*4;
     if(presented&&safe&&bytes<=this.qaExactLimit){
      while(this.qaExactRows.length>=3||this.qaExactBytes+bytes>this.qaExactLimit)this.qaDropExact(true);
      this.qaExactRows.unshift({gpu,bounds:key,parts:pieces,bitmap:snapshot,bytes});
      this.qaExactBytes+=bytes;
      if(counts){counts.stores++;counts.bytes=this.qaExactBytes;counts.maxBytes=Math.max(counts.maxBytes,this.qaExactBytes);}
     }else snapshot.close();
    }
   }''')
edit(' dispose(){for(const target of this.qaTargets.values())',' dispose(){this.qaDropExact();for(const target of this.qaTargets.values())')
p.write_text(s)
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
edit('      this.textures.set(key,created);image=created;', '''      if(new URLSearchParams(location.search).get('qaExactBatch')==='1'){
       const q=globalThis as any;
       (q.__qaExactImmutable??=new WeakSet<HTMLCanvasElement>()).add(created);
      }
      this.textures.set(key,created);image=created;''')
p.write_text(s)
