"""QA only: align periodic observer-only interpolation with presentation, without dropping input or Core updates."""
from pathlib import Path
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
def change(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
change("  const canvas = requireCanvas('#worldCanvas');", "  const canvas = requireCanvas('#worldCanvas');\n  let qaLastFieldPaint=-Infinity;")
change("        enterCanvasFailover('현장 관찰 화면을 안전한 2D 화면으로 전환합니다.', error);\n      }", """        enterCanvasFailover('현장 관찰 화면을 안전한 2D 화면으로 전환합니다.', error);
      } finally { qaLastFieldPaint=performance.now(); }""")
change('''  const fieldMotionTimer=window.setInterval(()=>{
    if(fieldRenderer && worldSession && !fastForwardRunning
      && observerStore.getSnapshot().simulationSpeed>0)drawWorld();
  },fieldMotionInterval);''','''  const qaFieldPace=new URLSearchParams(location.search).get('qaFieldMotionPace')==='1';
  let qaMotionFrame:number|undefined;
  const qaMotionStats={ticks:0,requested:0,painted:0,skippedAfterDraw:0,pending:0,late:0};
  (globalThis as any).__qaFieldMotionPaceStats=qaMotionStats;
  const fieldPulseEligible=()=>fieldRenderer&&worldSession&&!fastForwardRunning
    &&observerStore.getSnapshot().simulationSpeed>0;
  const fieldMotionTimer=window.setInterval(()=>{
    if(!fieldPulseEligible())return;
    qaMotionStats.ticks++;
    if(!qaFieldPace){drawWorld();return;}
    if(qaMotionFrame!==undefined){qaMotionStats.pending++;return;}
    const requested=performance.now();
    qaMotionStats.requested++;
    qaMotionFrame=requestAnimationFrame(()=>{
      qaMotionFrame=undefined;
      if(!fieldPulseEligible()||document.hidden||worldViewOccluded)return;
      // An input-driven or new-observation render remains immediate and authoritative.
      // Only the optional interpolation paint for the same display interval is skipped.
      if(performance.now()-qaLastFieldPaint<10){qaMotionStats.skippedAfterDraw++;return;}
      if(performance.now()-requested>50)qaMotionStats.late++;
      qaMotionStats.painted++;drawWorld();
    });
  },fieldMotionInterval);''')
change('    window.clearInterval(fieldMotionTimer);','    window.clearInterval(fieldMotionTimer);\n    if(qaMotionFrame!==undefined)cancelAnimationFrame(qaMotionFrame);')
p.write_text(s)
