"""QA only: let the actual composed ground canvas sit directly below the unmodified actor layer."""
from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
edit('  paintProjectedLayer(ctx:CanvasRenderingContext2D,view:FieldView,terrain:TerrainWindow,','''  private readonly qaLayerEnabled=new URLSearchParams(location.search).get('qaGroundLayer')==='1';
  private qaLayer?:HTMLCanvasElement;
  private qaOwner?:HTMLCanvasElement;
  private qaOldColor='';
  private qaLayerActive=false;
  private qaLayerCount(k:string){
    const q=globalThis as any,d=q.__qaLayerDiag??={};
    d[k]=(d[k]??0)+1;
  }
  private qaHideLayer(){
    this.qaLayerActive=false;
    this.qaLayer?.remove();
    if(this.qaOwner){this.qaOwner.style.backgroundColor=this.qaOldColor;this.qaOwner=undefined;}
  }
  qaStartLayer(ctx:CanvasRenderingContext2D,view:FieldView,terrain?:TerrainWindow|null){
    if(!this.qaLayerEnabled)return false;
    const owner=ctx.canvas,p=owner.parentElement;
    if(!p||!this.useV4Terrain||!terrain?.available||!terrain.chunks.length){
      this.qaHideLayer();this.qaLayerCount('unavailable');return false;
    }
    const around=terrain.chunks.filter(c=>Math.abs(c.x-view.centerChunkX)<=2&&Math.abs(c.y-view.centerChunkY)<=2);
    if(around.length!==25||around.some(c=>c.waterKind!=='None'||c.waterFootprintLinear||Number(c.waterFootprintRadiusCells)>0)){
      this.qaHideLayer();this.qaLayerCount('mixedFallback');return false;
    }
    const rect=owner.getBoundingClientRect(),cs=getComputedStyle(owner);
    if(rect.width<=0||rect.height<=0||cs.backgroundImage!=='none'||cs.transform!=='none'||cs.opacity!=='1'){
      this.qaHideLayer();this.qaLayerCount('layoutFallback');return false;
    }
    const u=this.projectedLayer?.canvas??this.qaLayer??document.createElement('canvas');
    if(this.qaLayer&&this.qaLayer!==u)this.qaLayer.remove();
    this.qaLayer=u;
    if(!u.isConnected)p.insertBefore(u,owner);
    u.dataset.qaGroundLayer='1';u.setAttribute('aria-hidden','true');
    Object.assign(u.style,{position:'absolute',pointerEvents:'none',left:owner.offsetLeft+'px',top:owner.offsetTop+'px',
      width:rect.width+'px',height:rect.height+'px',zIndex:cs.zIndex,margin:'0',padding:'0',border:'0',backgroundColor:'#89a885'});
    const ur=u.getBoundingClientRect();
    if([ur.left-rect.left,ur.top-rect.top,ur.width-rect.width,ur.height-rect.height].some(v=>Math.abs(v)>.25)){
      this.qaHideLayer();this.qaLayerCount('layoutFallback');return false;
    }
    if(!this.qaOwner){this.qaOwner=owner;this.qaOldColor=owner.style.backgroundColor;}
    owner.style.backgroundColor='transparent';
    this.qaLayerActive=true;this.qaLayerCount('present');
    return true;
  }
  paintProjectedLayer(ctx:CanvasRenderingContext2D,view:FieldView,terrain:TerrainWindow,''')
edit('      ctx.drawImage(previous.canvas,0,0);','''      if(!this.qaLayerActive||previous.canvas!==this.qaLayer)ctx.drawImage(previous.canvas,0,0);
      else this.qaLayerCount('skippedMainCopy');''')
edit("    const canvas=previous?.canvas??document.createElement('canvas');","    const canvas=(this.qaLayerActive?this.qaLayer:undefined)??previous?.canvas??document.createElement('canvas');")
edit('    if(!layer)return draw(ctx);','''    if(!layer){
      if(this.qaLayerActive){this.qaHideLayer();ctx.fillStyle='#89a885';ctx.fillRect(0,0,view.width,view.height);}
      return draw(ctx);
    }''')
edit('    ctx.drawImage(canvas,0,0);','''    if(!this.qaLayerActive||canvas!==this.qaLayer)ctx.drawImage(canvas,0,0);
    else this.qaLayerCount('skippedMainCopy');''')
edit('  clear(){this.invalidateProjectedLayer();','  clear(){this.qaHideLayer();this.invalidateProjectedLayer();')
p.write_text(s)
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
edit("  ctx.fillStyle = '#89a885';\n  ctx.fillRect(0,0,width,height);","  if(!terrainPainter?.qaStartLayer(ctx,view,options.terrain)){ctx.fillStyle = '#89a885';ctx.fillRect(0,0,width,height);}")
p.write_text(s)
