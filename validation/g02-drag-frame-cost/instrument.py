"""Observe an actual field frame without changing render policy."""
from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
def once(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
once('  const {width,height} = view;', '''  const qaField=(globalThis as any).__qaFieldStages as number[][]|undefined;
  const qaT0=qaField?performance.now():0;
  const {width,height} = view;''')
once('  // Narrow connected Core water edges;', '''  const qaT1=qaField?performance.now():0;
  // Narrow connected Core water edges;''')
once('  for(const trace of visibleHumanTraces(terrain)){','''  const qaT2=qaField?performance.now():0;
  const qaDecorationCount=qaField?items.length:0;
  for(const trace of visibleHumanTraces(terrain)){''')
once('  for(const item of items) {','''  const qaT3=qaField?performance.now():0;
  for(const item of items) {''')
once('  // Weather/light is drawn over the world, not over the UI controls.','''  const qaT4=qaField?performance.now():0;
  // Weather/light is drawn over the world, not over the UI controls.''')
once('  return result;\n}\n\nconst realFieldCanopy=', '''  if(qaField&&qaField.length<12000)qaField.push([
    qaT0,performance.now(),qaT1-qaT0,qaT2-qaT1,qaT3-qaT2,qaT4-qaT3,
    result.chunks,qaDecorationCount,view.zoom,
  ]);
  return result;
}

const realFieldCanopy=''')
p.write_text(s)
