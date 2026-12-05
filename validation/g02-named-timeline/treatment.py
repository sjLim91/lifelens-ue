"""QA timings only: attribute main-thread work without changing Core, ticks, or renders."""
from pathlib import Path
def replace(path,old,new):
 s=path.read_text()
 assert s.count(old)==1,(path,old,s.count(old))
 path.write_text(s.replace(old,new))
root=Path('repo/web/src')
p=root/'runtime/simulation-clock.ts'
replace(p,'      this.onAdvance(minutes);','''      const qa=(globalThis as any).__qaStageSpans;
      const qaStart=qa?performance.now():0;
      this.onAdvance(minutes);
      if(qa&&qa.length<16000)qa.push(['CoreAdvance',qaStart,performance.now(),minutes]);''')
replace(p,'      this.onRefresh();','''      const qa=(globalThis as any).__qaStageSpans;
      const qaStart=qa?performance.now():0;
      this.onRefresh();
      if(qa&&qa.length<16000)qa.push(['CoreObservationRefresh',qaStart,performance.now()]);''')
p=root/'render/field-observer-renderer.ts'
replace(p,'    runtimeDiagnostics.recordRender(performance.now()-started);','''    const finished=performance.now(),qa=(globalThis as any).__qaStageSpans;
    if(qa&&qa.length<16000)qa.push(['FieldComplete',started,finished,view.zoom]);
    runtimeDiagnostics.recordRender(finished-started);''')
p=root/'render/field-g02-preview.ts'
replace(p,'   const t1=performance.now();','''   const t1=performance.now();
   const qa=(globalThis as any).__qaStageSpans;
   if(qa&&qa.length<16000)qa.push(['DryBitmapTransfer',t0,t1,w*h]);''')
p=root/'render/field-terrain-compositor.ts'
replace(p,'    const count=draw(layer);','''    const qa=(globalThis as any).__qaStageSpans,qaStart=qa?performance.now():0;
    const count=draw(layer);
    if(qa&&qa.length<16000)qa.push(['GroundPaint',qaStart,performance.now()]);''')
