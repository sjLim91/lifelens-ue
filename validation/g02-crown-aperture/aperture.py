"""QA only: unmask terrain or allow more horizontal gaps between distant crowns."""
from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
assert s.count('  items.sort((a,b)=>a.depth-b.depth||a.x-b.x);')==1
s=s.replace('  items.sort((a,b)=>a.depth-b.depth||a.x-b.x);','''  items.sort((a,b)=>a.depth-b.depth||a.x-b.x);
  const aperture=typeof location!=='undefined'?new URLSearchParams(location.search).get('qaCrownAperture'):null;''')
a='    const left=item.x-item.w*.5,top=item.y-item.h;'
assert s.count(a)==1
s=s.replace(a,'''    const crown=item.name==='pine'||item.name==='cedar'||item.name==='oak';
    if(crown&&aperture==='2')continue; // Always diagnostic, never an art candidate.
    const reach=clamp01((1.65-view.zoom)/.77)*clamp01((.76-item.y/height)/.46);
    const narrowed=crown&&aperture==='1'&&reach>0;
    const shownWidth=narrowed?item.w*(1-.34*reach):item.w;
    if(narrowed){const q=globalThis as any;q.__qaCrownApertureCount=(q.__qaCrownApertureCount??0)+1;}
    const left=item.x-shownWidth*.5,top=item.y-item.h;''')
a='      drawn=art.draw(ctx,item.name,left,top,item.w,item.h,item.variation);'
assert s.count(a)==1
s=s.replace(a,'      drawn=art.draw(ctx,item.name,left,top,shownWidth,item.h,item.variation);')
p.write_text(s)
