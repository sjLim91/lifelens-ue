from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts');s=p.read_text()
a='  const projection=createFieldProjection(view),{tile}=projection;'
assert s.count(a)==1
s=s.replace(a,a+"""
  const strength=Math.max(0,Math.min(1,Number((globalThis as any).__qaCrownStrength??0)));
  let testedCrowns=0,scaledCrowns=0,minCrown=1;
  const crownStats=(globalThis as any).__qaG02Crowns={tested:0,scaled:0,min:1};
""")
a='view.centerChunkY,view.panX,view.panZ,adultHeight,'
assert s.count(a)==1
s=s.replace(a,'view.centerChunkY,view.panX,view.panZ,adultHeight,strength,')
a='        addScenery(tree.name,tree.u,tree.v,adultHeight*matureHeight*tree.sizeFactor/.48);'
assert s.count(a)==1
s=s.replace(a,"""
        const ideal=adultHeight*matureHeight*tree.sizeFactor/.48;
        let scale=1;
        if(strength>0 && view.zoom<2.3 && !options.residentCloseup && canopy.length>1){
          const spacing=Math.min(...canopy.filter(q=>q!==tree)
            .map(q=>Math.hypot(q.u-tree.u,(q.v-tree.v)*projection.depth)))*tile;
          const footprint=fieldArtworkWidth(tree.name,ideal);
          const crowd=Math.min(1,Math.max(.60,spacing*1.10/footprint));
          const t=Math.min(1,Math.max(0,(view.zoom-1.22)/(2.3-1.22)));
          scale=1-strength*(1-crowd)*(1-t*t*(3-2*t));
          if(scale<.999){scaledCrowns++;minCrown=Math.min(minCrown,scale);}
        }
        testedCrowns++;
        crownStats.tested=testedCrowns;crownStats.scaled=scaledCrowns;crownStats.min=minCrown;
        addScenery(tree.name,tree.u,tree.v,ideal*scale);""")
p.write_text(s)
p=Path('repo/web/src/observer-engine.ts');s=p.read_text()
a='      markerProof:()=> (fieldRenderer as any)?.last?.markers??[],'
assert s.count(a)==1
s=s.replace(a,a+"""
      qaCrownStrength:(value:number)=>{
        if(!Number.isFinite(value)||value<0||value>1)throw Error('QA canopy strength outside range');
        (globalThis as any).__qaCrownStrength=value;drawWorld();
      },
""")
p.write_text(s)
