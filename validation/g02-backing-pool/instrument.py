from pathlib import Path
def edit(path, pairs):
    p=Path('repo/web/src')/path
    s=p.read_text()
    for a,b in pairs:
        assert s.count(a)==1,(path,a,s.count(a))
        s=s.replace(a,b)
    p.write_text(s)

edit('observer-engine.ts', [
 ("    const snapshot = measureCameraStage(\"qaSessionRefresh\",()=>worldSession!.refresh(requireFreshActivity));",
 """    const qa=(globalThis as any).__qaGapTape;
    const snapshot = measureCameraStage("qaSessionRefresh",()=>worldSession!.refresh(requireFreshActivity));
    if(qa)qa.stage.push(['query',queryStartedAt,performance.now()]);"""),
 ("        worldSession?.runMinutes(minutes);",
 """        const qa=(globalThis as any).__qaGapTape;
        const started=qa?performance.now():0;
        try {worldSession?.runMinutes(minutes);} finally {
          if(qa)qa.stage.push(['core',started,performance.now()]);
        }"""),
 ("      refresh();\n    } catch (error) {\n      runtimeDiagnostics.recordCoreFailure();",
 """      const qa=(globalThis as any).__qaGapTape;
      const started=qa?performance.now():0;
      try {refresh();} finally {
        if(qa)qa.stage.push(['refresh',started,performance.now()]);
      }
    } catch (error) {
      runtimeDiagnostics.recordCoreFailure();""")
])
edit('render/field-observer-renderer.ts', [
 ("  result.chunks=terrainPainter?terrainPainter.paintProjectedLayer(ctx,view,terrain,drawGround):drawGround(ctx);",
 """  const qa=(globalThis as any).__qaGapTape;
  const groundStart=qa?performance.now():0;
  result.chunks=terrainPainter?terrainPainter.paintProjectedLayer(ctx,view,terrain,drawGround):drawGround(ctx);
  if(qa)qa.stage.push(['ground',groundStart,performance.now()]);""")
])

edit('render/field-terrain-compositor.ts', [
 ("    const previous=this.projectedLayer;\n    if(!this.previewDirty&&previous?.key===key&&previous.chunks===terrain.chunks){",
 """    const previous=this.projectedLayer;
    const qa=(globalThis as any).__qaGapTape;
    const cause=this.previewDirty?'groundDirty':previous?.key!==key?'groundPose':previous?.chunks!==terrain.chunks?'groundRevision':'groundReuse';
    const qaStarted=qa?performance.now():0;
    try{
    if(!this.previewDirty&&previous?.key===key&&previous.chunks===terrain.chunks){"""),
 ("    return count;\n  }\n\n  invalidateProjectedLayer(){",
 """    return count;
    } finally {
      if(qa)qa.stage.push([cause,qaStarted,performance.now()]);
    }
  }

  invalidateProjectedLayer(){""")
])
edit('render/field-g02-preview.ts', [
 ("   if(q)q.push([w*h,pieces.length,t1-t0,performance.now()-t1,!!snapshot,failure]);",
 """   const qa=(globalThis as any).__qaGapTape;
   const qaEnded=performance.now();
   if(q)q.push([w*h,pieces.length,t1-t0,qaEnded-t1,!!snapshot,failure,gpu.canvas.width*gpu.canvas.height]);
   if(qa){
     if(snapshot)qa.stage.push(['bitmapTransfer',t0,t1]);
     qa.stage.push(['bitmapBlit',t1,qaEnded]);
   }""")
])
