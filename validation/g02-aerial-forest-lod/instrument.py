from pathlib import Path
def replace(p,a,b):
 p=Path(p);s=p.read_text();assert s.count(a)==1,(a,s.count(a));p.write_text(s.replace(a,b))
replace('repo/web/src/render/field-observer-renderer.ts',
 '  const projection=createFieldProjection(view),{tile}=projection;',
 '''  const projection=createFieldProjection(view),{tile}=projection;
  const farState=globalThis as any;
  const t=Math.min(1,Math.max(0,(view.zoom-.88)/(2.3-.88)));
  farState.__qaAerialForestWeight=farState.__qaAerialForest==='aerial'&&!options.residentCloseup
    ? 1-t*t*(3-2*t):0;
  farState.__qaAerialForestAudit={treeCount:0,clipped:0,weight:farState.__qaAerialForestWeight};
''')
replace('repo/web/src/render/field-asset-atlas.ts',
 '      ctx.drawImage(variant??image,sx,sy,sw,sh,x,y,width,height);',
 '''      const tree=name==='pine'||name==='cedar'||name==='oak';
      const state=globalThis as any;
      const audit=state.__qaAerialForestAudit;
      if(tree&&audit)audit.treeCount++;
      const weight=tree?Number(state.__qaAerialForestWeight??0):0;
      if(weight>0){
        // The distant canopy is a lower-profile top layer, not a smaller
        // tree count or width. Keep projected spacing and the root anchor.
        const crownFraction=1-.33*weight;
        const displayFraction=1-.40*weight;
        ctx.drawImage(variant??image,sx,sy,sw,sh*crownFraction,
          x,y+height*(1-displayFraction),width,height*displayFraction);
        if(audit)audit.clipped++;
      }else ctx.drawImage(variant??image,sx,sy,sw,sh,x,y,width,height);''')
