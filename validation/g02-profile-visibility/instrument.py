from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts');s=p.read_text()
a='  const drawGround=(ctx:CanvasRenderingContext2D)=>{'
assert s.count(a)==1
s=s.replace(a,'''  const qaProfile=(globalThis as any).__qaTerrainCrossSection;
  if(qaProfile){
    const {x,y,u,v}=qaProfile;
    const points=[];
    for(const offset of [-.1875,0,.1875]){
      for(let index=0;index<=12;index++){
        const gx=x+u-.5+offset,gy=y+v-.5+(index-6)*.1875;
        const cx=Math.floor(gx+.5),cy=Math.floor(gy+.5);
        if(!byId.has(cx+':'+cy))continue;
        const a=gx-cx+.5,b=gy-cy+.5;
        const core=coreSample(cx,cy,a,b),painted=sample(cx,cy,a,b);
        const real=screen(gx,gy,painted),flat=screen(gx,gy,.5);
        if(Number.isFinite(core+painted+real.x+real.y)){
          points.push({offset,index,gx,gy,core,painted,x:real.x,y:real.y,flatY:flat.y,
            width,height,onscreen:visible(real.x,real.y,0)});
        }
      }
    }
    (globalThis as any).__qaTerrainProjected=points;
    (globalThis as any).__qaTerrainHidden=0;
  }
'''+a)
a='  for(const item of items) {\n    if(item.wildlife){'
assert s.count(a)==1
s=s.replace(a,'''  for(const item of items) {
    if(qaProfile&&qaProfile.hideTrees&&!item.marker&&
      (item.name==='pine'||item.name==='cedar'||item.name==='oak')){
      (globalThis as any).__qaTerrainHidden++;
      continue;
    }
    if(item.wildlife){''')
p.write_text(s)
