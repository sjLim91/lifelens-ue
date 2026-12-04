from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
a='  items.sort((a,b)=>a.depth-b.depth||a.x-b.x);'
assert s.count(a)==1
p.write_text(s.replace(a,a+'''
  // QA only: use actual planted display roots and the real terrain projection.
  // The fixed illustration light is not a simulation weather or sun claim.
  const enableSlopeShadow=new URLSearchParams(location.search).get('qacanopycast')==='1';
  const stats={candidates:0,shown:0,protectedSkipped:0,vertices:0,maxWarp:0};
  if(enableSlopeShadow&&view.zoom<1.55&&terrainPainter?.hasProjectedMesh){
    const validLand=(gx:number,gy:number)=>{
      const cx=Math.floor(gx+.5),cy=Math.floor(gy+.5);
      for(const dy of [-1,0,1])for(const dx of [-1,0,1]){
        const c=terrainLookup(cx+dx,cy+dy);
        if(!c||c.waterKind!=='None'||c.waterFootprintLinear||Number(c.waterFootprintRadiusCells)>0)return false;
      }
      return true;
    };
    const trees=items.filter(x=>x.name&&['pine','cedar','oak'].includes(x.name)&&qaVolumeAnchors.has(x));
    stats.candidates=trees.length;
    ctx.save();
    for(const tree of trees){
      if(stats.shown>=100)break;
      const spot=qaVolumeAnchors.get(tree)!;
      const w=Math.max(.13,Math.min(.61,tree.w/tile*.60));
      const reach=Math.max(.125,Math.min(.70,tree.h/tile*.58));
      const cx=spot.gx+reach*.57,cy=spot.gy+reach*.37;
      let accepted=true,warp=0;
      const rings=[] as Array<Array<{x:number;y:number}>>;
      for(const size of [1.0,.79,.57]){
        const points=[];
        for(let i=0;i<16;i++){
          const t=i*Math.PI/8,along=Math.cos(t)*reach*size*.70,cross=Math.sin(t)*w*size*.57;
          const gx=cx+along*.835-cross*.55,gy=cy+along*.55+cross*.835;
          if(!validLand(gx,gy)){accepted=false;break;}
          const ix=Math.floor(gx+.5),iy=Math.floor(gy+.5),h=sample(ix,iy,gx-ix+.5,gy-iy+.5);
          if(!Number.isFinite(h)){accepted=false;break;}
          const p=screen(gx,gy,h),flat=screen(gx,gy,spot.h);
          warp=Math.max(warp,Math.abs(p.y-flat.y)/ratio);
          points.push(p);
        }
        if(!accepted)break;rings.push(points);
      }
      if(!accepted){stats.protectedSkipped++;continue;}
      stats.shown++;stats.maxWarp=Math.max(stats.maxWarp,warp);
      for(const [i,points] of rings.entries()){
       stats.vertices+=points.length;
       ctx.fillStyle=['rgba(26,39,32,.035)','rgba(26,39,32,.066)','rgba(26,39,32,.090)'][i];
       ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);
       for(const p of points.slice(1))ctx.lineTo(p.x,p.y);
       ctx.closePath();ctx.fill();
      }
    }
    ctx.restore();
  }
  (globalThis as any).__qaTerrainProjectedShadows=stats;
'''))
