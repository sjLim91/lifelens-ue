"""Attribution only: force WebGL completion on the diagnostic arm and move the wait before the copy."""
from pathlib import Path
p=Path('repo/web/src/render/field-g02-preview.ts')
s=p.read_text()
a='   layer.drawImage(gpu.canvas,0,0,w,h,l,t,w,h);'
assert s.count(a)==1
s=s.replace(a,'''   const q=(globalThis as any).__qaHandoffSplit;
   if(q){
    const t0=performance.now();
    if(this.qaHandoffFinish)gpu.gl.finish();
    const t1=performance.now();
    layer.drawImage(gpu.canvas,0,0,w,h,l,t,w,h);
    q.push([w*h,pieces.length,staged-start,t1-t0,performance.now()-t1]);
   }else layer.drawImage(gpu.canvas,0,0,w,h,l,t,w,h);''',1)
a='private readonly qaCoverage={'
assert s.count(a)==1
s=s.replace(a,'''private readonly qaHandoffFinish=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaHandoffFinish')==='1';
 private readonly qaCoverage={''',1)
p.write_text(s)
