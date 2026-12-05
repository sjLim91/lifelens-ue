"""QA only: determine whether a previously observed pinhole has true projected support."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).resolve().parents[1]/'g02-raster-first/patch.py'))
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
a='type QaDrawPiece='
s=s.replace(a,'''const qaHolePoints=[[1563,588],[1764,605],[1586,15],[1324,41],[100,71],[236,72],
 [155,145],[386,159],[1813,346],[22,100]] as const;
function qaOneTriangle(f:PixelFace,x:number,y:number){
 const [a,b,c]=f.points;
 if(Math.min(a.x,b.x,c.x)>x+2||Math.max(a.x,b.x,c.x)<x-2||
    Math.min(a.y,b.y,c.y)>y+2||Math.max(a.y,b.y,c.y)<y-2)return null;
 const p={x:x+.5,y:y+.5},sgn=Math.sign(f.area);
 const edges=[[a,b],[b,c],[c,a]];
 return Math.min(...edges.map(([u,v])=>sgn*cross(u,v,p)/Math.max(.000001,Math.hypot(v.x-u.x,v.y-u.y))));
}
type QaDrawPiece=''')
a='   layer.drawImage(gpu.canvas,0,0,w,h,l,t,w,h);'
assert s.count(a)==1
s=s.replace(a,'''   const log=(globalThis as any).__qaHoleDuring;
   if(log&&log.enabled){
    const rgba=new Uint8Array(4),g=gpu.gl;
    for(const [x,y] of qaHolePoints){
     if(x<l||x>=r||y<t||y>=b)continue;
     const near=[];
     for(const {faces} of pieces)for(const f of faces){
      const e=qaOneTriangle(f,x,y);
      if(e!==null&&e>-.65)near.push(e);
     }
     if(!near.length)continue;
     g.readPixels(x-l,gpu.canvas.height-(y-t)-1,1,1,g.RGBA,g.UNSIGNED_BYTE,rgba);
     if(log.rows.length<600)log.rows.push({stage:'gpu',x,y,closest:Math.max(...near),
       cover:near.filter(e=>e>=0).length,rgba:Array.from(rgba),bounds:[l,t,r,b],i:pieces.length});
    }
   }
'''+a)
a='  const present=()=>{for(const f of projected)add(f);this.rendered.add(id);};'
assert s.count(a)==1
s=s.replace(a,'''  const test=(stage:string)=>{
   const log=(globalThis as any).__qaHoleDuring;
   if(!log?.enabled||log.rows.length>=600)return;
   for(const [x,y] of qaHolePoints){
    if(x<x0-1||x>=x1+1||y<y0-1||y>=y1+1)continue;
    const near=[];
    for(const f of complete){const e=qaOneTriangle(f,x,y);if(e!==null&&e>-.65)near.push(e);}
    if(near.length)log.rows.push({stage,x,y,chunk:id,closest:Math.max(...near),cover:near.filter(e=>e>=0).length,
       near:near.length,minimum:Math.min(...near),axes});
   }
  };
'''+a)
for tag,a in [('integer','    ctx.drawImage(cached.canvas,cached.x+Math.round(dx),cached.y+Math.round(dy));'),
 ('fractional','       ctx.drawImage(cached.canvas,cached.x+dx,cached.y+dy);'),
 ('canvas','       this.qaFlushDryBatch();this.paintPendingFaces(ctx,image,projected);'),
 ('worker','   ctx.drawImage(scratch,x0,y0);'),
 ('cpu','  layer.putImageData(out,0,0);ctx.drawImage(scratch,x0,y0);')]:
 n=s.count(a);assert n==1,(tag,n)
 s=s.replace(a,"    test('%s');\n"%tag+a)
a='     }\n     this.stats.calls++;this.stats.triangles+=projected.length;'
assert s.count(a)==1
s=s.replace(a,"     }else test('queue');\n     this.stats.calls++;this.stats.triangles+=projected.length;")
p.write_text(s)
