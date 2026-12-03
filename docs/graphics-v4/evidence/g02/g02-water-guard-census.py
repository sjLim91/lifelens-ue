#!/usr/bin/env python3
# Development diagnostic only. Does not render, create water, or change the Core.
import json, math, re, sys
from pathlib import Path
base=Path('repo/web/src/runtime')
patterns=[m for f in base.rglob('*.ts') if (m:=re.search(r'export const CORE_WORLD_CHUNK_SPAN_GRID_CELLS\s*=\s*(\d+)',f.read_text()))]
assert patterns
span=int(patterns[0][1])
def capsule(px,py,c):
    ax=(c['x']+.5)*span; ay=(c['y']+.5)*span; u=px-ax;v=py-ay
    if c.get('waterFootprintLinear') and c.get('hasDownstream'):
        x=(c['downstreamChunkX']-c['x'])*span;y=(c['downstreamChunkY']-c['y'])*span;l=x*x+y*y
        if l>0:
            t=max(0,min(1,(u*x+v*y)/l));u-=t*x;v-=t*y
    return math.hypot(u,v)-float(c.get('waterFootprintRadiusCells') or 0)
r=json.loads(Path('results/g02-land-halo-fixture-local.json').read_text()); outs=[]
for entry in r:
    m={(c['x'],c['y']):c for c in entry['terrain']['chunks']}
    totals={k:0 for k in ('observedTiles','mixedWaterTiles','samplesInMixedTiles','wetCore','guardedOutsideCore','dryBeyondGuard','dryBeyondGuardButInboundFootprint','neighborsAffectedCut')}
    for (x,y),c in m.items():
        near=[m.get((x+i,y+j)) for j in (-1,0,1) for i in (-1,0,1)]
        if not all(near):continue
        totals['observedTiles']+=1
        if c['waterKind'] not in ('Spring','Stream','River') or not (c.get('waterFootprintRadiusCells') or 0)>0:continue
        totals['mixedWaterTiles']+=1
        stems=[q for q in near if (q.get('waterFootprintRadiusCells') or 0)>0]
        affected=0
        for j in range(40):
            for i in range(40):
                xx=(x+(i+.5)/40)*span;yy=(y+(j+.5)/40)*span
                own=capsule(xx,yy,c); all_wet=min(capsule(xx,yy,q) for q in stems)
                totals['samplesInMixedTiles']+=1
                if all_wet<=0:totals['wetCore']+=1
                elif all_wet<=1:totals['guardedOutsideCore']+=1
                else:totals['dryBeyondGuard']+=1
                if own>1 and all_wet<=0:
                    totals['dryBeyondGuardButInboundFootprint']+=1
                    affected+=1
        totals['neighborsAffectedCut']+=bool(affected)
    assert totals['dryBeyondGuard']+totals['guardedOutsideCore']+totals['wetCore']==totals['samplesInMixedTiles']
    outs.append(dict(seed=entry['seed'],span=span,**totals))
Path('results/g02-water-guard-census-local.json').write_text(json.dumps(outs,indent=2)+'\n')
print(json.dumps(outs))
