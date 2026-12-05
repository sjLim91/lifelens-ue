"""QA only: before allocating terrain materials/mesh, reject tiles whose full horizontal extent misses the screen."""
from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
a="  const drawGround=(ctx:CanvasRenderingContext2D)=>{"
assert s.count(a)==1
s=s.replace(a,'''  const qaOffscreen=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaOffscreenSkip')==='1';
'''+a)
a="      count++;\n      const water=chunk.waterKind==='Ocean';"
assert s.count(a)==1
s=s.replace(a,'''      count++;
      // This projection's X coordinate is independent of elevation. Preserve
      // existing draw count and neighbors, protect a 12px edge animation/AA
      // margin, and don't touch the wet-neighborhood path or scenery.
      if(qaOffscreen&&mesh&&terrainPainter?.hasG02Preview&&
         (center.x+tile*.5+12<0||center.x-tile*.5-12>width)){
        let dry=true;
        for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){
          const t=terrainLookup(chunk.x+ox,chunk.y+oy);
          if(!t||t.waterKind!=='None'||t.waterFootprintLinear||Number(t.waterFootprintRadiusCells)>0)dry=false;
        }
        if(dry){
          const q=globalThis as any;q.__qaOffscreenParts=(q.__qaOffscreenParts??0)+1;
          continue;
        }
      }
      const water=chunk.waterKind==='Ocean';''')
p.write_text(s)
