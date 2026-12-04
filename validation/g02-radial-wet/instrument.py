from pathlib import Path
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
a="      workerInfo:()=> (fieldRenderer as any)?.terrainPainter.previewStats?.().worker??null,"
b=a+"""
      seamMesh:()=>{
        const t=(fieldRenderer as any).terrainPainter, c=t.projectedLayer.canvas as HTMLCanvasElement;
        const rgba=c.getContext('2d')!.getImageData(0,0,c.width,c.height).data;
        let bytes='';
        for(let i=0;i<rgba.length;i+=8192)bytes+=String.fromCharCode(...rgba.subarray(i,i+8192));
        return {triangles:t.triangles,contact:(globalThis as any).__g04ContactFrame,width:c.width,height:c.height,b64:btoa(bytes),drawn:[...(t.adaptive?.rendered??[])],view:{...t.projectedLayer.view},depth:.77};
      },
"""
assert s.count(a)==1
p.write_text(s.replace(a,b,1))



p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
def insert(a,b):
  global s
  assert s.count(a)==1, a
  s=s.replace(a,b,1)

a="  for(const item of items) {"
insert(a,"""  const contactMeasure=new URLSearchParams(globalThis.location?.search??'').get('g04probe')==='1';
  const measuredNames=new Set(['pine','cedar','oak','bush','rock','cliff']);
  const contactRows:Array<readonly unknown[]>=[];
  let contactShadowCpu=0,usedRamp=false;
"""+a)
a="      if(!sceneryContact?.draw(ctx,item.name,item.x,item.y,item.w,item.variation)){"
insert(a,"""      const since=contactMeasure&&measuredNames.has(item.name)?performance.now():0;
      const stamped=sceneryContact?.draw(ctx,item.name,item.x,item.y,item.w,item.variation);
      usedRamp ||= Boolean(stamped);
      if(!stamped){""")
a="        0,0,Math.PI*2);ctx.fill();"
# Match the end of the fallback together with the following selection clause.
a="""          0,0,Math.PI*2);ctx.fill();
      }
    }
    if(item.selected) {"""
insert(a,"""          0,0,Math.PI*2);ctx.fill();
      }
      if(since)contactShadowCpu+=performance.now()-since;
    }
    if(item.selected) {""")
a='    result.sprites[item.name]++;\n    if(!drawn){'
insert(a,"""    if(contactMeasure&&measuredNames.has(item.name))
      contactRows.push([item.name,item.x,item.y,item.w,item.h,item.variation??null,drawn,opacity]);
"""+a)
a='  // Weather/light is drawn over the world, not over the UI controls.'
insert(a,"""  if(contactMeasure)(globalThis as any).__g04ContactFrame={
    items:contactRows,shadowMs:contactShadowCpu,option:!!sceneryContact,usedRamp,
  };
"""+a)
p.write_text(s)


p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
a='      const created=this.create(seed,chunk,lookup,elev,radial);'
b="""      const started=performance.now();
      const created=this.create(seed,chunk,lookup,elev,radial);
      const t=(globalThis as any).__g02RockCreation??=[];
      t.push([chunk.x,chunk.y,performance.now()-started,chunk.waterKind,chunk.rockCoverage01,radial?160:80]);"""
assert s.count(a)==1
p.write_text(s.replace(a,b))

p=Path('repo/web/src/observer-engine.ts');s=p.read_text()
a='      markerProof:()=> (fieldRenderer as any)?.last?.markers??[],'
b=a+"""
      wetPaintProof:()=>{
        const p=(fieldRenderer as any)?.terrainPainter,layer=p?.projectedLayer;
        const visibleTerrain=terrain;
        if(!p||!layer||!visibleTerrain?.available)return null;
        const canvas=layer.canvas as HTMLCanvasElement,width=canvas.width,height=canvas.height;
        const data=canvas.getContext('2d')!.getImageData(0,0,width,height).data;
        const map=new Map(visibleTerrain.chunks.map(c=>[c.x+':'+c.y,c]));
        const wet=(c: (typeof visibleTerrain.chunks)[number]|undefined)=>!!c&&(c.waterKind!=='None'||c.waterFootprintLinear||Number(c.waterFootprintRadiusCells)>0);
        const out=[];
        let open=0,shore=0;
        for(let i=1;i<56;i++)for(let j=1;j<42;j++){
          const x=Math.floor(i*width/56),y=Math.floor(j*height/42),q=p.pick(x+.5,y+.5);
          if(!q||data[(y*width+x)*4+3]<254)continue;
          const cx=Math.floor(q.x+.5),cy=Math.floor(q.y+.5),c=map.get(cx+':'+cy);
          if(wet(c)){
            const r=(y*width+x)*4;
            out.push({key:x+':'+y,kind:'wet-tile',rgba:Array.from(data.slice(r,r+4))});open++;
          }else{
            const u=q.x-cx+.5,v=q.y-cy+.5;
            let near=false;
            for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
              if((a||b)&&wet(map.get((cx+a)+':'+(cy+b)))){
                const dist=Math.hypot(u-Math.min(a+1,Math.max(a,u)),v-Math.min(b+1,Math.max(b,v)));
                if(dist<.018)near=true;
              }
            }
            if(near){
              const r=(y*width+x)*4;
              out.push({key:x+':'+y,kind:'dry-bank',rgba:Array.from(data.slice(r,r+4))});shore++;
            }
          }
        }
        return {open,shore,out};
      },
"""
assert s.count(a)==1
p.write_text(s.replace(a,b,1))
