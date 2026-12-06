"""검증 전용: 화면 밖의 지형 메시는 재질과 정점 배열을 만들기 전에 제외한다."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).with_name('cropped-transfer.py')))
def edit(file,changes):
 p=Path('repo/web/src/render')/file
 s=p.read_text()
 for a,b in changes:
  assert s.count(a)==1,(file,a,s.count(a))
  s=s.replace(a,b)
 p.write_text(s)
edit('field-g02-preview.ts',[
 (" private qaGpu:QaDryTriangleTarget|null|undefined;",""" private readonly qaCullOffscreen=new URLSearchParams(location.search).get('qaCullOffscreen')==='1';
 private readonly qaMeshExtent=new WeakMap<FieldPreviewFace[],readonly [number,number,number,number,number,number]>();
 qaOutsideViewport(ctx:CanvasRenderingContext2D,c:TerrainChunk,project:Project,lookup:PreviewLookup){
  if(!this.qaCullOffscreen)return false;
  const q=(globalThis as any).__qaMeshBoundStats;
  if(q)q.checked++;
  const m=this.meshFor(c,lookup);
  if(!m?.list.length)return false;
  let extent=this.qaMeshExtent.get(m.list);
  if(!extent){
   let l=Infinity,t=Infinity,z=Infinity,r=-Infinity,b=-Infinity,high=-Infinity;
   for(const f of m.list)for(const v of f){
    if(![v.u,v.v,v.h].every(Number.isFinite))return false;
    l=Math.min(l,v.u);t=Math.min(t,v.v);z=Math.min(z,v.h);
    r=Math.max(r,v.u);b=Math.max(b,v.v);high=Math.max(high,v.h);
   }
   extent=[l,t,z,r,b,high];this.qaMeshExtent.set(m.list,extent);
  }
  const [l,t,z,r,b,high]=extent;
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const u of [l,r])for(const v of [t,b])for(const h of [z,high]){
   const p=project(c.x+u-.5,c.y+v-.5,h);
   if(!Number.isFinite(p.x+p.y))return false;
   left=Math.min(left,p.x);top=Math.min(top,p.y);right=Math.max(right,p.x);bottom=Math.max(bottom,p.y);
  }
  // 애매한 화면 경계는 원래 경로로 처리한다.
  const outside=right<-.5||bottom<-.5||left>ctx.canvas.width+.5||top>ctx.canvas.height+.5;
  if(outside&&q){
    q.culled++;q.avoidedFaces+=m.list.length;
    if(q.witness<20){
     q.witness++;
     for(const f of m.list){
      const p=f.map(v=>project(c.x+v.u-.5,c.y+v.v-.5,v.h));
      if(Math.max(...p.map(v=>v.x))>=.5&&Math.min(...p.map(v=>v.x))<=ctx.canvas.width-.5
       &&Math.max(...p.map(v=>v.y))>=.5&&Math.min(...p.map(v=>v.y))<=ctx.canvas.height-.5)q.bad++;
     }
     if(q.bad)throw Error('mesh may intersect actual viewport');
    }
  }
  return outside;
 }
 private qaGpu:QaDryTriangleTarget|null|undefined;""")
])
edit('field-terrain-compositor.ts',[
 ("    const neighbors=[-1,0,1].flatMap(dy=>[-1,0,1].map(dx=>{","""    if(this.adaptive?.qaOutsideViewport(ctx,chunk,project,lookup))return true;
    const neighbors=[-1,0,1].flatMap(dy=>[-1,0,1].map(dx=>{""")
])
