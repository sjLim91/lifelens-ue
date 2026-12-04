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
tag='/** One illumination function on both sides of a shared chunk edge. */'
change(tag,"""/** Isotropic pigment dabs, sampled continuously in absolute map UVs.
 * Rotated independent point fields have no interpolated square cell walls. */
function radialPigment(x:number,y:number,salt:number):number {
  const a=Math.floor(x),b=Math.floor(y);
  let color=0,weight=0;
  for(let j=b-1;j<=b+1;j++)for(let i=a-1;i<=a+1;i++){
    let hash=Math.imul(i^salt,0x9e3779b1)^Math.imul(j,0x85ebca77);
    hash=Math.imul(hash^(hash>>>16),0x7feb352d);
    hash=Math.imul(hash^(hash>>>15),0x846ca68b); hash=(hash^(hash>>>16))>>>0;
    const dx=x-(i+.19+.62*(hash&255)/255);
    const dy=y-(j+.19+.62*((hash>>>8)&255)/255);
    const r=.80+.23*((hash>>>16)&255)/255;
    const v=1-(dx*dx+dy*dy)/(r*r);
    if(v<=0)continue;
    const w=v*v*(1+v);
    color+=w*(((hash>>>24)&255)/255-.5);weight+=w;
  }
  return color/Math.max(.20,weight);
}
"""+tag)
change("  private readonly size=80;", """  private readonly size=80;
  private qaZoom=0;
  private readonly qaRadial=new URLSearchParams(globalThis.location?.search??'').get('g02pigment')==='radial';""")
change("    this.adaptive?.setFrame(key,terrain.chunks);",
    "    this.qaZoom=view.zoom;\n    this.adaptive?.setFrame(key,terrain.chunks);")
change("private create(seed:string,chunk:TerrainChunk,lookup:FieldTerrainLookup,elev:GroundElevation){",
       "private create(seed:string,chunk:TerrainChunk,lookup:FieldTerrainLookup,elev:GroundElevation,radial:boolean){")
change("    const salt=Math.floor(code(seed)*2147483647);", """    const salt=Math.floor(code(seed)*2147483647);
    // Preserve the original wet-side pigment and fade the candidate before
    // any observed neighbouring wet footprint (also at diagonal corners).
    const protectedTiles=radial?offsets.filter(([dx,dy])=>{
      const c=lookup(chunk.x+dx,chunk.y+dy);
      return !c||c.waterKind!=='None'||c.waterFootprintLinear||Number(c.waterFootprintRadiusCells)>0;
    }):[];""")
change("""      const pigment=revised
        ? 23*terrainPigment(gx*2.6,gy*2.6,salt)
          +15*terrainPigment(gx*10,gy*10,salt^117)
          +8*terrainPigment(gx*41,gy*41,salt^901)
        : 0;""", """      const stock=revised
        ? 23*terrainPigment(gx*2.6,gy*2.6,salt)
          +15*terrainPigment(gx*10,gy*10,salt^117)
          +8*terrainPigment(gx*41,gy*41,salt^901)
        : 0;
      let pigment=stock;
      if(radial){
        let exposure=1;
        for(const [dx,dy] of protectedTiles){
          const qx=limit(u-dx)+dx,qy=limit(v-dy)+dy;
          exposure=Math.min(exposure,smooth((Math.hypot(u-qx,v-qy)-.035)/.14));
        }
        if(exposure>0){
          const broad=radialPigment((gx*.868+gy*.496)*5.2,(gy*.868-gx*.496)*5.2,salt);
          const medium=radialPigment((gx*.545-gy*.839)*18,(gy*.545+gx*.839)*18,salt^117);
          pigment=stock*(1-exposure)+(32*broad+19*medium+5*terrainPigment(gx*42,gy*42,salt^901))*exposure;
        }
      }""")
change("    const key=JSON.stringify([seed,chunk.x,chunk.y,...neighbors]);",
       """    const radial=this.qaRadial&&this.hasG02Preview&&this.qaZoom>=2.3
      &&chunk.waterKind==='None'&&!chunk.waterFootprintLinear&&!(Number(chunk.waterFootprintRadiusCells)>0);
    const key=JSON.stringify([seed,chunk.x,chunk.y,...neighbors,radial]);""")
change("      const created=this.create(seed,chunk,lookup,elev);","      const created=this.create(seed,chunk,lookup,elev,radial);")
change("t.push([chunk.x,chunk.y,performance.now()-started,chunk.waterKind,chunk.rockCoverage01]);",
       "t.push([chunk.x,chunk.y,performance.now()-started,chunk.waterKind,chunk.rockCoverage01,radial?160:80]);")
p.write_text(s)
