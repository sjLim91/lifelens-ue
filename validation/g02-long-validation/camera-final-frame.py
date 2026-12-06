from pathlib import Path
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
edit('  function applyCameraPan(pan:', '''  const qaCameraFinal=new URLSearchParams(location.search).get('qaCameraFinal')==='1';
  let qaLastFieldResize:{cssWidth:number;cssHeight:number;dpr:number;w:number;h:number}|null=null;
  function applyCameraPan(pan:''')
edit('      worldSession.moveObserver(stepX, stepY);\n      measureCameraStage("panRefresh",()=>refresh());','''      worldSession.moveObserver(stepX, stepY);
      const q=(globalThis as any).__qaCameraFinalStats;
      const deferField=qaCameraFinal&&!!fieldRenderer&&!isometricRenderer&&!threeWorldRenderer&&!legacyRenderer;
      if(q){q.crossed++;if(deferField)q.cut++;}
      // Keep the world refresh in this input. Only postpone its duplicate
      // field repaint; applyCameraPan still paints the final pose synchronously.
      measureCameraStage("panRefresh",()=>refresh(false,deferField));''')
edit('  function refresh(requireFreshActivity = false):','  function refresh(requireFreshActivity = false,qaDeferFieldPaint=false):')
edit('    measureCameraStage("qaRefreshDraw",()=>drawWorld());','    if(!qaDeferFieldPaint)measureCameraStage("qaRefreshDraw",()=>drawWorld());')
edit('    canvas.width = Math.max(1, Math.round(rect.width * dpr));\n    canvas.height = Math.max(1, Math.round(rect.height * dpr));','''    const w=Math.max(1,Math.round(rect.width*dpr)),h=Math.max(1,Math.round(rect.height*dpr));
    const q=(globalThis as any).__qaCameraFinalStats;
    if(q)q.resizeCalls++;
    const prior=qaLastFieldResize;
    if(qaCameraFinal&&fieldRenderer&&prior&&prior.cssWidth===rect.width&&prior.cssHeight===rect.height
      &&prior.dpr===dpr&&canvas.width===w&&canvas.height===h&&prior.w===w&&prior.h===h){
      if(q)q.resizeCut++;
      return;
    }
    qaLastFieldResize={cssWidth:rect.width,cssHeight:rect.height,dpr,w,h};
    canvas.width=w;canvas.height=h;''')
p.write_text(s)
