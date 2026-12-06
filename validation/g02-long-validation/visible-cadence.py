"""검증 전용: 고정 타이머 대신 실제 화면 갱신 시각으로 지형 보간을 예약한다."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).with_name('cropped-transfer.py')))
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
def e(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
e("  let stopped = false;", """  let stopped = false;
  const qaVisibleCadence=new URLSearchParams(window.location.search).get('qaVisibleCadence')==='1';
  let qaLastFieldPaintAt=Number.NEGATIVE_INFINITY;
  let qaCadenceRaf=0;""")
e("        fieldRenderer.draw({","""        if(qaVisibleCadence)qaLastFieldPaintAt=performance.now();
        fieldRenderer.draw({""")
e("""  const fieldMotionTimer=window.setInterval(()=>{
    if(fieldRenderer && worldSession && !fastForwardRunning
      && observerStore.getSnapshot().simulationSpeed>0)drawWorld();
  },fieldMotionInterval);
  void boot();""","""  const activeFieldMotion=()=>fieldRenderer&&worldSession&&!fastForwardRunning
    &&observerStore.getSnapshot().simulationSpeed>0;
  const useVisibleCadence=qaVisibleCadence&&fieldMotionInterval===30;
  const fieldMotionTimer=useVisibleCadence?0:window.setInterval(()=>{
    if(activeFieldMotion())drawWorld();
  },fieldMotionInterval);
  const tickVisibleCadence=()=>{
    if(stopped)return;
    qaCadenceRaf=window.requestAnimationFrame(tickVisibleCadence);
    if(!activeFieldMotion()||worldViewOccluded||document.hidden)return;
    const q=(globalThis as any).__qaVisibleCadenceStats;
    if(q)q.ticks++;
    const since=performance.now()-qaLastFieldPaintAt;
    if(since>=fieldMotionInterval-1){
      if(q){q.draws++;q.maxGap=Math.max(q.maxGap,Number.isFinite(since)?since:0);}
      drawWorld();
    }else if(q)q.skipped++;
  };
  if(useVisibleCadence)qaCadenceRaf=window.requestAnimationFrame(tickVisibleCadence);
  void boot();""")
e("    window.clearInterval(fieldMotionTimer);","""    window.clearInterval(fieldMotionTimer);
    if(qaCadenceRaf)window.cancelAnimationFrame(qaCadenceRaf);""")
p.write_text(s)
