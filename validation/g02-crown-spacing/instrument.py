from pathlib import Path
import os
mode=os.environ['QA_CANOPY']
assert mode in ('normal','crown-spacing')
f=Path('repo/web/src/render/field-observer-renderer.ts');s=f.read_text()
a='  const projection=createFieldProjection(view),{tile}=projection;'
assert s.count(a)==1
s=s.replace(a,a+"""
  const canopySpacing=MODEFLAG;
  let testedCrowns=0,scaledCrowns=0,minCrown=1;
  // In the QA frame collect metrics for the same renderer; do not alter terrain data.
  (globalThis as any).__qaG02Crowns={mode:MODE,tested:0,scaled:0,min:1};
""".replace('MODEFLAG','true' if mode=='crown-spacing' else 'false').replace('MODE',repr(mode)))
a='      for(const tree of canopy) {'
assert s.count(a)==1
s=s.replace(a,"""      for(const tree of canopy) {""")
a='        addScenery(tree.name,tree.u,tree.v,adultHeight*matureHeight*tree.sizeFactor/.48);'
assert s.count(a)==1
s=s.replace(a,"""
        const ideal=adultHeight*matureHeight*tree.sizeFactor/.48;
        let scale=1;
        if(canopySpacing && view.zoom<2.3 && !options.residentCloseup && canopy.length>1){
          const spacing=Math.min(...canopy.filter(q=>q!==tree)
            .map(q=>Math.hypot(q.u-tree.u,(q.v-tree.v)*projection.depth)))*tile;
          const footprint=fieldArtworkWidth(tree.name,ideal);
          const crowd=Math.min(1,Math.max(.60,spacing*1.10/footprint));
          const t=Math.min(1,Math.max(0,(view.zoom-1.22)/(2.3-1.22)));
          scale=1-(1-crowd)*(1-t*t*(3-2*t));
          if(scale<.999){scaledCrowns++;minCrown=Math.min(minCrown,scale);}
        }
        testedCrowns++;
        const qa=(globalThis as any).__qaG02Crowns;qa.tested=testedCrowns;qa.scaled=scaledCrowns;qa.min=minCrown;
        addScenery(tree.name,tree.u,tree.v,ideal*scale);""".replace('MODE',repr(mode)))
f.write_text(s)
