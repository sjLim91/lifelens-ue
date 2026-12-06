"""브라우저 검사에만 카메라 처리 기록을 붙인다. 제품 출력 파일에는 들어가지 않는다."""
from pathlib import Path
p=Path("repo/web/src/observer-engine.ts")
s=p.read_text()
def change(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
change("    onChange(next, zoomAnchor) {","""    onChange(next, zoomAnchor) {
      const qaZoomStart=performance.now();
      const sample=zoomAnchor?{path:'기존',draws:0,ms:0,before:[centerX,centerY],zoomBefore:zoom,zoomAfter:next.zoom}:null;
      if(sample)(globalThis as any).__g02ActiveZoom=sample;
      const closeProbe=()=>{
       if(sample){sample.ms=performance.now()-qaZoomStart;(globalThis as any).__g02ZoomSamples.push(sample);}
       (globalThis as any).__g02ActiveZoom=undefined;
      };""")
change("      if(fast&&before&&zoomAnchor){","""      if(sample)Object.assign(sample,{forecast:!!forecast,within:!!fast,followResidents,closeupWasActive,occluded:worldViewOccluded,hidden:document.hidden,hadPoint:!!before});
      if(fast&&before&&zoomAnchor){
        if(sample)sample.path='한 번';""")
change("        if(actual&&Math.max(Math.abs(before.x-actual.x),Math.abs(before.z-actual.z))<=tolerance)return;",
"""        if(actual&&Math.max(Math.abs(before.x-actual.x),Math.abs(before.z-actual.z))<=tolerance){
          closeProbe();return;
        }
        if(sample)sample.path='재확인';""")
change("    },\n    onPan(deltaX, deltaY, anchor) {","      closeProbe();\n    },\n    onPan(deltaX, deltaY, anchor) {")
change("  function drawWorld", "  function drawWorld") # Signature is a contract for the next insertion.
import re
m=re.search(r'  function drawWorld\([^\n]*\)\s*(?::\s*void\s*)?\{',s)
assert m,m
s=s[:m.end()]+"""
    const activeZoom=(globalThis as any).__g02ActiveZoom;
    if(activeZoom)activeZoom.draws++;
"""+s[m.end():]
change("    clearObservationFocus: () => observerStore.clearObservationFocus(),\n  });",
"""    clearObservationFocus: () => observerStore.clearObservationFocus(),
  });
  if(new URLSearchParams(window.location.search).get('g02pinchprobe')==='1'){
    const events:Array<[string,boolean,string]>=[];
    for(const name of ['pointerdown','pointermove','pointerup','pointercancel'])canvas.addEventListener(name,(e)=>{
      const p=e as PointerEvent;events.push([name,p.isTrusted,p.pointerType]);
    },true);
    (globalThis as any).__g02ZoomSamples=[];
    (globalThis as any).__g02PinchProbe={
      status:()=>({world:observerStore.getSnapshot().world,ready:!!worldSession&&!!terrain?.available&&!!fieldRenderer,
        centerX,centerY,zoom,panX:localPanX,panZ:localPanZ,canvas:canvas.getBoundingClientRect().toJSON()}),
      reset:(x:number,y:number)=>{setSimulationSpeed(0);move(x-centerX,y-centerY);},
      read:(x:number,y:number)=>{
        const q=groundPointAtClient(x,y),unit=WORLD_GRID_CONTRACT.worldUnitsPerChunk;
        return q?{x:q.x+centerX*unit,z:q.z+centerY*unit}:null;
      },
      core:()=>JSON.stringify(terrain?.chunks),
      cellScale:WORLD_GRID_CONTRACT.gridCellsPerChunk/WORLD_GRID_CONTRACT.worldUnitsPerChunk,
      events:()=>events,
      samples:()=> (globalThis as any).__g02ZoomSamples,
    };
  }""")
p.write_text(s)
