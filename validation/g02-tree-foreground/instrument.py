from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
def edit(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
edit('type DrawItem={depth:number;', 'type DrawItem={terrainClip?:Array<[number,number]>;depth:number;')
edit('  const memoPainter=terrainPainter?.hasG02Preview&&terrainPainter.cacheDecor?terrainPainter:undefined;', '''  const foregroundGround=(globalThis as any).__qaTerrainForeground==='clip';
  const memoPainter=terrainPainter?.hasG02Preview&&terrainPainter.cacheDecor?terrainPainter:undefined;''')
edit('view.centerChunkY,view.panX,view.panZ,adultHeight,memoPainter.decorationRevision(),','view.centerChunkY,view.panX,view.panZ,adultHeight,foregroundGround,memoPainter.decorationRevision(),')
edit('        put(name,p,fieldArtworkWidth(name,h),h,undefined,false,undefined,undefined,undefined,variation);','''        const item=put(name,p,fieldArtworkWidth(name,h),h,undefined,false,undefined,undefined,undefined,variation);
        if(!item||!foregroundGround||!['pine','cedar','oak'].includes(name)||c.waterKind!=='None')return;
        const polygon:Array<[number,number]>=[];
        // The front edge uses only the already visible dry elevation window.
        // Test against near-side surface along the current camera direction;
        // an actually closer hill can cover an oversized, baked tree base.
        for(const span of [-.5,-.33,-.167,0,.167,.33,.5]){
          const dx=span*item.w/tile,wx=gx+dx;
          let floor=item.y;
          for(const d of [.055,.11,.18,.28,.40]){
            const wy=gy+d,X=Math.floor(wx),Y=Math.floor(wy),site=terrainLookup(X,Y);
            if(!site||site.waterKind!=='None'||site.waterFootprintLinear||Number(site.waterFootprintRadiusCells)>0)break;
            const py=screen(wx-.5,wy-.5,sample(X,Y,wx-X,wy-Y)).y;
            if(Number.isFinite(py))floor=Math.min(floor,py);
          }
          polygon.push([item.x+span*item.w,Math.max(item.y-item.h*.13,floor)]);
        }
        if(polygon.some(x=>x[1]<item.y-Math.max(1,item.h*.025)))item.terrainClip=polygon;
''')
edit('  // Weather/light is drawn over the world, not over the UI controls.', '''  const changed=items.filter(x=>x.terrainClip);
  (globalThis as any).__qaTerrainForegroundAudit={treeCount:items.filter(x=>x.name==='pine'||x.name==='cedar'||x.name==='oak').length,
    clipped:changed.length,max:Math.max(0,...changed.map(x=>x.y-Math.min(...x.terrainClip!.map(v=>v[1]))))};
  // Weather/light is drawn over the world, not over the UI controls.''')
edit('    if(!drawn){\n      if(varyPlant){','''    if(!drawn){
      if(item.terrainClip){
        ctx.save();ctx.beginPath();ctx.moveTo(left,top-1);ctx.lineTo(left+item.w,top-1);
        for(const [x,y] of [...item.terrainClip].reverse())ctx.lineTo(x,y);
        ctx.closePath();ctx.clip();
      }
      if(varyPlant){''')
edit('      if(varyPlant)ctx.restore();','      if(varyPlant)ctx.restore();\n      if(item.terrainClip)ctx.restore();')
p.write_text(s)
