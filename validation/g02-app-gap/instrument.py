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
