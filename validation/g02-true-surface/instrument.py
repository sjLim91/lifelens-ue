from pathlib import Path
import os
variant=os.environ['QA_CLIFF']
assert variant in ('stock','mesh')
f=Path('repo/web/src/render/field-observer-renderer.ts')
s=f.read_text()
a="""          addScenery(steep?'cliff':'rock',u,v,
            steep?size*3.8:size);"""
assert s.count(a)==1
if variant=='mesh':
    s=s.replace(a,"""          // An upright decorative cliff can hide an actual valley. For the mesh-only
          // review, leave the inspected rock placement to the terrain surface.
          if(!steep)addScenery('rock',u,v,size);""")
a='    this.last=options.terrain?.available'
assert s.count(a)==1
s=s.replace(a,"    (globalThis as any).__qaG02Scenery={...stats.sprites};\n"+a)
f.write_text(s)
