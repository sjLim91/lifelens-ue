from pathlib import Path
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
k='    (window as any).__g04ContactProbe={'
assert s.count(k)==1
s=s.replace(k,"""    const liveEvents:Array<readonly [string,boolean,string]>=[];
    for(const type of ['pointerdown','pointermove','pointerup','pointercancel'])
      canvas.addEventListener(type,(r)=>{
        const e=r as PointerEvent;
        if((window as any).__g02RidgeLive)liveEvents.push([e.type,e.isTrusted,e.pointerType]);
      },true);
"""+k)
k='      workerStats:()=>'
assert s.count(k)==1
s=s.replace(k,"""      beginMotion:()=>{
        const w=window as any, t0=performance.now();
        liveEvents.length=0;
        const run:any={since:t0,raf:[],draw:[],long:[],previous:undefined};
        w.__g02RidgeLive=run;
        const raf=(stamp:number)=>{
          if(w.__g02RidgeLive!==run)return;
          if(run.previous!==undefined)run.raf.push(stamp-run.previous);
          run.previous=stamp;run.next=requestAnimationFrame(raf);
        };
        run.next=requestAnimationFrame(raf);
        run.obs=new PerformanceObserver(list=>{for(const row of list.getEntries())if(row.startTime>=t0)run.long.push(row.duration);});
        try{run.obs.observe({type:'longtask',buffered:false});}catch{}
        setSimulationSpeed(1);
      },
      endMotion:()=>{
        const w=window as any,run=w.__g02RidgeLive;
        if(!run)return null;
        const elapsed=performance.now()-run.since;
        w.__g02RidgeLive=undefined;
        cancelAnimationFrame(run.next);run.obs.disconnect();setSimulationSpeed(0);
        return {elapsed,raf:run.raf,draw:run.draw,long:run.long,events:[...liveEvents]};
      },
"""+k)
p.write_text(s)
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text();k="    runtimeDiagnostics.recordRender(performance.now()-started);"
assert s.count(k)==1
s=s.replace(k,"""    const elapsed=performance.now()-started;
    const perf=(globalThis as any).__g02RidgeLive;
    if(perf)perf.draw.push(elapsed);
    runtimeDiagnostics.recordRender(elapsed);""")
p.write_text(s)
