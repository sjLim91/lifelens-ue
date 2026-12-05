"""Tag complete actual draw time with whether the outline was computed in that draw."""
from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
a='    if(run){run.draw.push(ended-started);run.drawStamps.push(ended);}'
assert s.count(a)==1
s=s.replace(a,'''    if(run){
      run.draw.push(ended-started);run.drawStamps.push(ended);
      const qa=(globalThis as any).__qaDryAlpha;
      const frames=qa?.frames??0, patches=frames-(run.lastAlphaFrames??0);
      run.lastAlphaFrames=frames;
      (run.drawMeta??=[]).push([ended-started,patches,patches>0?(qa?.ms?.at(-1)??0):0,patches>0?(qa?.outlineMs?.at(-1)??0):0]);
    }''')
p.write_text(s)
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
a='drawStamps:run.drawStamps,long:run.long'
assert s.count(a)==1
s=s.replace(a,'drawStamps:run.drawStamps,drawMeta:run.drawMeta??[],long:run.long')
p.write_text(s)
