"""QA only: use grounded compact sprite silhouettes at far zoom while preserving the observed forest."""
from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
def change(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
change('frame?:FieldResidentFrame;variation?:number;construction?',
       'frame?:FieldResidentFrame;variation?:number;farScale?:number;construction?')
change('  const floraCacheFlag=terrainPainter?.cacheFlora===true;', '''  const floraCacheFlag=terrainPainter?.cacheFlora===true;
  const sightline=terrainPainter?.hasG02Preview&&view.zoom<1.48&&location.search.includes('qaFarCanopy=1');
  const drySightline=(chunk:typeof chunks[number]|undefined)=>Boolean(chunk&&chunk.waterKind==='None'&&!chunk.waterFootprintLinear&&!(Number(chunk.waterFootprintRadiusCells)>0));''')
change('const addScenery=(name:FieldSpriteName,u:number,v:number,h:number)=>{',
       'const addScenery=(name:FieldSpriteName,u:number,v:number,h:number,soften=false)=>{')
change('        put(name,p,fieldArtworkWidth(name,h),h,undefined,false,undefined,undefined,undefined,variation);','''        const item=put(name,p,fieldArtworkWidth(name,h),h,undefined,false,undefined,undefined,undefined,variation);
        // Keep the actual root, species, each relative size and ordering.
        // Blend from an opaque compact sprite to the existing near sprite with zoom.
        if(item&&soften){
          const k=Math.min(1,Math.max(0,(view.zoom-.88)/.60));
          const blend=k*k*(3-2*k),scale=.66+.34*blend;
          if(scale<.999){item.w*=scale;item.h*=scale;item.farScale=scale;}
        }''')
change('      for(const tree of canopy) {','''      const soften=Boolean(sightline&&forest>.10&&
        [-1,0,1].every(dy=>[-1,0,1].every(dx=>drySightline(terrainLookup(c.x+dx,c.y+dy)))));
      for(const tree of canopy) {''')
change('addScenery(tree.name,tree.u,tree.v,adultHeight*matureHeight*tree.sizeFactor/.48);',
       'addScenery(tree.name,tree.u,tree.v,adultHeight*matureHeight*tree.sizeFactor/.48,soften);')
change('  items.sort((a,b)=>a.depth-b.depth||a.x-b.x);','''  items.sort((a,b)=>a.depth-b.depth||a.x-b.x);
  if(location.search.includes('qaFarCanopyReport=1')){
    const trees=items.filter(i=>i.name==='cedar'||i.name==='oak'||i.name==='pine');
    (globalThis as any).__qaFarCanopy={anchors:trees.map(i=>[i.name,i.x,i.y]),sizes:trees.map(i=>[i.w,i.h]),
      softened:trees.filter(i=>i.farScale!==undefined).map(i=>[i.x,i.y,i.farScale]),
      otherAnchors:items.filter(i=>i.marker).map(i=>[i.marker!.id,i.x,i.y])};
  }''')
p.write_text(s)
