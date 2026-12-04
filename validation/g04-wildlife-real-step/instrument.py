from pathlib import Path
def edit(name,a,b):
 p=Path('repo/web/src')/name;s=p.read_text();assert s.count(a)==1,(a,s.count(a));p.write_text(s.replace(a,b))
edit('observer-engine.ts','      markerProof:()=> (fieldRenderer as any)?.last?.markers??[],','''      markerProof:()=> (fieldRenderer as any)?.last?.markers??[],
      qaWildlifeAdvance:()=>{worldSession?.runMinutes(1);refresh();},
      qaWildlifeNow:(time:number)=>{
        if(!Number.isFinite(time)||time<0||time>2400||!fieldRenderer)throw Error('invalid wildlife review time');
        (fieldRenderer as any).motionTime=time;drawWorld();
      },''')
edit('render/field-asset-atlas.ts','    const row = clip * frames + Math.min(frames - 1, Math.floor(frame.phase * frames));','''    const row = clip * frames + Math.min(frames - 1, Math.floor(frame.phase * frames));
    if(new URLSearchParams(location.search).has('qaWildlifeReview')){
      const log=((globalThis as any).__qaWildlifeReview??={});
      log[animal.id]={id:animal.id,grid:[animal.gridX,animal.gridY],behavior:animal.behavior,renderedGrid:[frame.gridX,frame.gridY],age:animal.ageDays,
        species:animal.species,sex:animal.sex,key,row,direction:frame.direction,clip:frame.clip,
        src:[sheet.naturalWidth,sheet.naturalHeight,cell],center:[x,y],size,phase:frame.phase,
        pin:animal.species==='FreshwaterFish'?fishAnchor:anchor};
    }''')
