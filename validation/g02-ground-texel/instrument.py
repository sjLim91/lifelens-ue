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
def change(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b,1)
change("  private readonly size=80;", """  private readonly size=80;
  private qaCloseZoom=0;
  private qaTexelFlag=new URLSearchParams(globalThis.location?.search??'').get('g02texel')==='160';""")
change("    this.adaptive?.setFrame(key,terrain.chunks);",
       "    this.qaCloseZoom=view.zoom;\n    this.adaptive?.setFrame(key,terrain.chunks);")
start=s.index("  private create(seed:string,chunk:TerrainChunk,lookup:FieldTerrainLookup,elev:GroundElevation)")
end=s.index("\n  paint(",start)
local=s[start:end].replace("elev:GroundElevation){","elev:GroundElevation,size:number){",1).replace("this.size","size")
s=s[:start]+local+s[end:]
change("    const key=JSON.stringify([seed,chunk.x,chunk.y,...neighbors]);",
"""    const dry=(c:TerrainChunk|undefined)=>!!c&&c.waterKind==='None'
      &&!c.waterFootprintLinear&&!(Number(c.waterFootprintRadiusCells)>0);
    const dense=this.qaTexelFlag&&this.hasG02Preview&&this.qaCloseZoom>=2.3&&dry(chunk)
      &&[[-1,0],[1,0],[0,-1],[0,1]].every(([dx,dy])=>dry(lookup(chunk.x+dx,chunk.y+dy)));
    const res=dense?160:this.size;
    const key=JSON.stringify([seed,chunk.x,chunk.y,...neighbors,res]);""")
change("      const created=this.create(seed,chunk,lookup,elev);","      const created=this.create(seed,chunk,lookup,elev,res);")
change("t.push([chunk.x,chunk.y,performance.now()-started,chunk.waterKind,chunk.rockCoverage01]);",
       "t.push([chunk.x,chunk.y,performance.now()-started,chunk.waterKind,chunk.rockCoverage01,res]);")
p.write_text(s)
