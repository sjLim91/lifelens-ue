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
a="// Quarter-chunk cells sample actual Core lattice vertices."
b="""/** Test-only terrain microstructure, baked into the existing ground texture.
 * World-grid anchors, actual dry cover, and local slope direction agree across chunk edges.
 * No sprite, extra elevation, picking surface, or water texture is added. */
function fieldPaintDryDetails(ctx:CanvasRenderingContext2D,chunk:TerrainChunk,
  lookup:FieldTerrainLookup,elev:GroundElevation,salt:number):void{
  const dry=(v:TerrainChunk|undefined)=>v?.waterKind==='None'&&!(v.waterFootprintRadiusCells??0);
  if(!dry(chunk))return;
  const frequency=8,w=ctx.canvas.width,h=ctx.canvas.height;
  const random=(x:number,y:number,lane:number)=>{
    let n=(Math.imul(x,25917127)^Math.imul(y,3344921057)^Math.imul(lane+salt,3266489917));
    n=Math.imul(n^(n>>>15),2246822519);
    return ((n^(n>>>13))>>>0)/4294967296;
  };
  const minX=chunk.x-.5,minY=chunk.y-.5;
  for(let y=Math.floor(minY*frequency)-1;y<=Math.ceil((minY+1)*frequency);y++)
    for(let x=Math.floor(minX*frequency)-1;x<=Math.ceil((minX+1)*frequency);x++){
      const wx=(x+.18+.64*random(x,y,1))/frequency,wy=(y+.18+.64*random(x,y,2))/frequency;
      const cx=Math.floor(wx+.5),cy=Math.floor(wy+.5),owner=lookup(cx,cy);
      if(!owner||!dry(owner))continue;
      const rock=limit(owner.rockCoverage01??0),grass=limit(owner.grassCoverage01??0);
      const total=rock*.52+grass*.30,pick=random(x,y,3);
      if(pick>=total)continue;
      const u=wx-cx+.5,v=wy-cy+.5;
      const du=elev(cx,cy,limit(u+.07),v)-elev(cx,cy,limit(u-.07),v);
      const dv=elev(cx,cy,u,limit(v+.07))-elev(cx,cy,u,limit(v-.07));
      const phase=random(x,y,4);
      const aim=Math.hypot(du,dv)>.014?Math.atan2(dv,du)+Math.PI*.5+(phase-.5)*.7:phase*Math.PI;
      const r=w*(.015+.021*random(x,y,5));
      ctx.save();
      ctx.translate((wx-minX)*w,(wy-minY)*h);
      ctx.rotate(aim);
      if(pick<rock*.52){
        // Broken stone strata and individual angular chips, not broad tint.
        ctx.fillStyle='rgba(45,49,41,.34)';
        ctx.beginPath();ctx.moveTo(-r*.9,r*.11);ctx.lineTo(-r*.56,-r*.23);
        ctx.lineTo(r*.31,-r*.37);ctx.lineTo(r*.84,-r*.08);ctx.lineTo(r*.51,r*.31);
        ctx.lineTo(-r*.48,r*.43);ctx.closePath();ctx.fill();
        ctx.fillStyle='rgba(188,181,149,.40)';
        ctx.beginPath();ctx.moveTo(-r*.75,r*.01);ctx.lineTo(-r*.50,-r*.24);
        ctx.lineTo(r*.31,-r*.37);ctx.lineTo(r*.63,-r*.14);ctx.lineTo(r*.12,r*.03);
        ctx.closePath();ctx.fill();
        ctx.strokeStyle='rgba(220,213,170,.26)';ctx.lineWidth=Math.max(.7,r*.10);
        ctx.beginPath();ctx.moveTo(-r*.58,-r*.12);ctx.lineTo(-r*.14,-r*.18);
        ctx.lineTo(r*.08,-r*.26);ctx.stroke();
      }else{
        // Low ground texture only. Shape stays far below any plant sprite.
        ctx.strokeStyle='rgba(144,154,94,.38)';ctx.lineWidth=Math.max(.7,r*.12);
        for(let blade=0;blade<3;blade++){
          const vx=(blade-1)*r*.28;
          ctx.beginPath();ctx.moveTo(vx,r*.20);ctx.lineTo(vx+(blade-1)*r*.27,-r*(.34+phase*.49));ctx.stroke();
        }
      }
      ctx.restore();
    }
}
"""+a
assert s.count(a)==1
s=s.replace(a,b,1)
a="    ctx.putImageData(img,0,0);\n    if(revised)return tex;"
b="""    ctx.putImageData(img,0,0);
    if(revised&&this.adaptive&&new URLSearchParams(globalThis.location?.search??'').get('g02material')==='detail-cells')
      fieldPaintDryDetails(ctx,chunk,lookup,elev,salt);
    if(revised)return tex;"""
assert s.count(a)==1
p.write_text(s.replace(a,b,1))
