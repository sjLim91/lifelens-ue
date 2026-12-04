from pathlib import Path
def edit(name,pairs):
 p=Path('repo/web/src/render/'+name)
 s=p.read_text()
 for a,b in pairs:
  assert s.count(a)==1,(name,a,s.count(a))
  s=s.replace(a,b)
 p.write_text(s)
edit('field-terrain-compositor.ts',[
 ("import {fieldRadialGroundPigment}","import {FieldGroundDetail} from './field-ground-detail';\nimport {fieldRadialGroundPigment}"),
 ("  private previewDirty=false;","  private previewDirty=false;\n  private readonly groundDetail?:FieldGroundDetail;"),
 ("readonly radialGround=false) {","readonly radialGround=false,detailGround=false) {"),
 ("    if(useV4Terrain&&adaptivePreview)this.adaptive=new FieldG02Ground(previewCacheChunks,previewWorker,previewBitmap,previewQuietMs);","""    if(useV4Terrain&&adaptivePreview){
      this.adaptive=new FieldG02Ground(previewCacheChunks,previewWorker,previewBitmap,previewQuietMs);
      if(detailGround&&typeof Worker==='function'&&typeof OffscreenCanvas==='function')this.groundDetail=new FieldGroundDetail();
    }"""),
 ("    this.projectedZoom=view.zoom;","    this.projectedZoom=view.zoom;\n    this.groundDetail?.observe(ctx.canvas,key,view.zoom);"),
 ("      ctx.drawImage(previous.canvas,0,0);","      this.groundDetail?.paint(previous.canvas,terrain,this.triangles);\n      ctx.drawImage(previous.canvas,0,0);"),
 ("    canvas.width=view.width;","    this.groundDetail?.resetFrame();\n    canvas.width=view.width;"),
 ("    this.projectedLayer={canvas,key,chunks:terrain.chunks,count,view:{...view}};","    this.projectedLayer={canvas,key,chunks:terrain.chunks,count,view:{...view}};\n    this.groundDetail?.paint(canvas,terrain,this.triangles);"),
 ("  invalidateProjectedLayer(){","  invalidateProjectedLayer(){\n    this.groundDetail?.resetFrame();"),
 ("  warm(onReady:()=>void){","  warm(onReady:()=>void){\n    this.groundDetail?.setRedraw(onReady);"),
 ("  clear(){this.invalidateProjectedLayer();","  clear(){this.groundDetail?.dispose();this.invalidateProjectedLayer();")
])
edit('field-observer-renderer.ts',[
 ("import {fieldRadialGroundEnabled}","import {fieldGroundDetailEnabled} from './field-ground-detail';\nimport {fieldRadialGroundEnabled}"),
 ("fieldG02EdgeUnderlay(this.search),fieldRadialGroundEnabled(this.search));","fieldG02EdgeUnderlay(this.search),fieldRadialGroundEnabled(this.search),fieldGroundDetailEnabled(this.search));")
])
