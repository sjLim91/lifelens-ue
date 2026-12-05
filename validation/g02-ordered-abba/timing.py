"""Tag complete actual draw time with whether the outline was computed in that draw."""
from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
a='    if(run){run.draw.push(ended-started);run.drawStamps.push(ended);}'
assert s.count(a)==1
s=s.replace(a,'''    if(run){
      run.draw.push(ended-started);run.drawStamps.push(ended);
      const qa=(globalThis as any).__qaCoverageSum;
      const frames=qa?.groups??0, patches=frames-(run.lastAlphaFrames??0);
      run.lastAlphaFrames=frames;
      const total=qa?.totalPatchMs??0,show=qa?.totalPresentMs??0;
      (run.drawMeta??=[]).push([ended-started,patches,total-(run.lastPatchMs??0),show-(run.lastPresentMs??0)]);
      run.lastPatchMs=total;run.lastPresentMs=show;
    }''')
p.write_text(s)
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
a='drawStamps:run.drawStamps,long:run.long'
assert s.count(a)==1
s=s.replace(a,'drawStamps:run.drawStamps,drawMeta:run.drawMeta??[],long:run.long')
p.write_text(s)
