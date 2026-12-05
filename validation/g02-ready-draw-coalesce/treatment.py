"""QA only: coalesce optional terrain-ready paints, not camera input or Core updates."""
from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
def change(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
change("  private readonly preview=fieldG02Flags(this.search);",'''  private readonly preview=fieldG02Flags(this.search);
  private readonly qaReadyDraw=new URLSearchParams(this.search).get('qaReadyDraw')==='1';
  private readonly qaReadyStats={notifies:0,scheduled:0,queuedTogether:0,drawn:0,usedByEarlierDraw:0,hidden:0};
  private qaReadyFrame:number|undefined;''')
change('    this.terrainPainter.previewOnReady(()=>{this.terrainPainter.requestPreviewRefresh();onAssetsReady();});','''    (globalThis as any).__qaReadyDrawStats=this.qaReadyStats;
    this.terrainPainter.previewOnReady(()=>{
      this.terrainPainter.requestPreviewRefresh();
      this.qaReadyStats.notifies++;
      if(!this.qaReadyDraw){onAssetsReady();return;}
      if(this.qaReadyFrame!==undefined){this.qaReadyStats.queuedTogether++;return;}
      this.qaReadyStats.scheduled++;
      this.qaReadyFrame=requestAnimationFrame(()=>{
        this.qaReadyFrame=undefined;
        if(document.hidden){this.qaReadyStats.hidden++;return;}
        this.qaReadyStats.drawn++;onAssetsReady();
      });
    });''')
change('  draw(options:FieldWorldDrawOptions):void {','''  draw(options:FieldWorldDrawOptions):void {
    // A normal paint already sees previewDirty and consumes the worker state.
    // Cancel only the redundant optional paint, never the normal caller.
    if(this.qaReadyFrame!==undefined){
      cancelAnimationFrame(this.qaReadyFrame);this.qaReadyFrame=undefined;
      this.qaReadyStats.usedByEarlierDraw++;
    }''')
change('  dispose(){this.motion.reset();this.resetWildlife();this.terrainPainter.clear();','''  dispose(){
    if(this.qaReadyFrame!==undefined){cancelAnimationFrame(this.qaReadyFrame);this.qaReadyFrame=undefined;}
    this.motion.reset();this.resetWildlife();this.terrainPainter.clear();''')
p.write_text(s)
