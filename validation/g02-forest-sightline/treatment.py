"""QA only: reveal observed dry rises at far zoom without moving tree roots or Core."""
from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
def change(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
change('frame?:FieldResidentFrame;variation?:number;construction?',
       'frame?:FieldResidentFrame;variation?:number;riseOpacity?:number;construction?')
change('  const floraCacheFlag=terrainPainter?.cacheFlora===true;', '''  const floraCacheFlag=terrainPainter?.cacheFlora===true;
  const sightline=terrainPainter?.hasG02Preview&&view.zoom<1.48&&location.search.includes('qaForestSightline=1');
  const drySightline=(chunk:typeof chunks[number]|undefined)=>Boolean(chunk&&chunk.waterKind==='None'&&!chunk.waterFootprintLinear&&!(Number(chunk.waterFootprintRadiusCells)>0));''')
change('const addScenery=(name:FieldSpriteName,u:number,v:number,h:number)=>{',
       'const addScenery=(name:FieldSpriteName,u:number,v:number,h:number,soften=false)=>{')
change('        put(name,p,fieldArtworkWidth(name,h),h,undefined,false,undefined,undefined,undefined,variation);','''        const item=put(name,p,fieldArtworkWidth(name,h),h,undefined,false,undefined,undefined,undefined,variation);
        // A far observer can read the actual rising ground behind these decorative crowns.
        // Roots, species, sprite sizes, marker order and Core remain unchanged.
        if(item&&soften&&v>=.12){
          const rearY=c.y+v-.40,cy=Math.floor(rearY),rear=terrainLookup(c.x,cy);
          if(drySightline(rear)){
            const hRear=sample(c.x,cy,u,rearY-cy);
            const rise=Math.max(0,hRear-height01);
            const strength=Math.min(1,Math.max(0,(rise-.025)/.050));
            const atZoom=Math.min(1,Math.max(0,(1.48-view.zoom)/.55));
            if(strength*atZoom>.04)item.riseOpacity=1-.32*strength*atZoom;
          }
        }''')
change('      for(const tree of canopy) {','''      const soften=Boolean(sightline&&forest>.24&&
        [-1,0,1].every(dy=>[-1,0,1].every(dx=>drySightline(terrainLookup(c.x+dx,c.y+dy)))));
      for(const tree of canopy) {''')
change('addScenery(tree.name,tree.u,tree.v,adultHeight*matureHeight*tree.sizeFactor/.48);',
       'addScenery(tree.name,tree.u,tree.v,adultHeight*matureHeight*tree.sizeFactor/.48,soften);')
change('  items.sort((a,b)=>a.depth-b.depth||a.x-b.x);','''  items.sort((a,b)=>a.depth-b.depth||a.x-b.x);
  if(location.search.includes('qaForestSightlineReport=1')){
    const trees=items.filter(i=>i.name==='cedar'||i.name==='oak'||i.name==='pine');
    (globalThis as any).__qaForestSightline={anchors:trees.map(i=>[i.name,i.x,i.y,i.w,i.h]),
      softened:trees.filter(i=>i.riseOpacity!==undefined).map(i=>[i.x,i.y,i.riseOpacity]),
      otherAnchors:items.filter(i=>i.marker).map(i=>[i.marker!.id,i.x,i.y])};
  }''')
change('    const opacity=fieldSpriteVisualOcclusion(item,people);','    const opacity=Math.min(item.riseOpacity??1,fieldSpriteVisualOcclusion(item,people));')
p.write_text(s)
