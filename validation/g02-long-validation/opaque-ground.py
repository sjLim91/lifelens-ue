"""검증 전용: 관찰 지면의 바탕색을 지면 그림에 한 번 합친다."""
from pathlib import Path
def edit(file,changes):
 p=Path('repo/web/src/render')/file
 s=p.read_text()
 for a,b in changes:
  assert s.count(a)==1,(file,a,s.count(a))
  s=s.replace(a,b)
 p.write_text(s)
edit('field-observer-renderer.ts',[
 ("  ctx.clearRect(0,0,width,height);\n  ctx.fillStyle = '#89a885';\n  ctx.fillRect(0,0,width,height);", """  const baseOnGround=!!options.terrain?.available&&options.terrain.chunks.length>0&&terrainPainter?.qaOpaqueGround===true;
  if(!baseOnGround){
    ctx.clearRect(0,0,width,height);
    ctx.fillStyle='#89a885';
    ctx.fillRect(0,0,width,height);
  }""")
])
edit('field-terrain-compositor.ts',[
 ('  private projectedLayer?: {',"""  private readonly qaOpaqueRequested=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaOpaqueGround')==='1';
  get qaOpaqueGround(){return this.useV4Terrain&&this.qaOpaqueRequested;}
  private projectedLayer?: {"""),
 ('    const previous=this.projectedLayer;',"""    const opaque=this.qaOpaqueGround;
    const audit=(globalThis as any).__qaOpaqueGroundStats;
    const present=(canvas:HTMLCanvasElement)=>{
      if(audit){audit.present++;if(opaque)audit.opaquePresent++;}
      ctx.drawImage(canvas,0,0);
    };
    const previous=this.projectedLayer;"""),
 ('      ctx.drawImage(previous.canvas,0,0);','      present(previous.canvas);'),
 ('    canvas.width=view.width;\n    canvas.height=view.height;\n    const layer=canvas.getContext(\'2d\');\n    if(!layer)return draw(ctx);',"""    const grown=canvas.width!==view.width||canvas.height!==view.height;
    if(!opaque||canvas.width!==view.width)canvas.width=view.width;
    if(!opaque||canvas.height!==view.height)canvas.height=view.height;
    const layer=canvas.getContext('2d',opaque?{alpha:false}:undefined);
    if(!layer){
      if(opaque){ctx.clearRect(0,0,view.width,view.height);ctx.fillStyle='#89a885';ctx.fillRect(0,0,view.width,view.height);}
      return draw(ctx);
    }
    if(opaque){
      layer.save();
      layer.fillStyle='#89a885';
      layer.fillRect(0,0,view.width,view.height);
    }
    if(audit){audit.rebuild++;if(grown)audit.sizes++;}
    try{"""),
 ('    ctx.drawImage(canvas,0,0);\n    return count;',"""    present(canvas);
    return count;
    }finally{if(opaque)layer.restore();}""")
])
