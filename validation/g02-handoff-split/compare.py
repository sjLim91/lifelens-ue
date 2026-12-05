"""Attribution measurements only. Explicit GPU waiting is not a candidate optimization."""
from pathlib import Path
import json,math
p=Path('results')
runs=[json.loads((p/f'soak-split-{n}.json').read_text()) for n in range(1,5)]
assert [r['sync'] for r in runs]==[False,True,True,False]
def q(x,p=.95):
 return round(sorted(x)[math.ceil(len(x)*p)-1],3) if x else None
results=[]
for d in runs:
 assert not d['errors'] and d['handoff'] and d['verifiedQueueCaps']
 parts={}
 for lo,hi in [(0,300000),(300000,750000),(750000,10000000)]:
  rows=[r for r in d['handoff'] if lo<r[0]<=hi]
  if not rows: continue
  parts[str(hi)]={'count':len(rows),'areaMedian':q([r[0] for r in rows],.5),
     'piecesMean':round(sum(r[1] for r in rows)/len(rows),3),
     'submitP95':q([r[2] for r in rows]),'waitP95':q([r[3] for r in rows]),
     'copyP95':q([r[4] for r in rows]),'totalHandoffP95':q([r[3]+r[4] for r in rows])}
 results.append({'sync':d['sync'],'parts':parts,'redraw':d['summary']['actualRedrawGapP95']})
r={'scene':runs[0]['scene'],'results':results,
 'fixedGroundEqual':all(d['frozen']['landscape']['ground']==runs[0]['frozen']['landscape']['ground'] for d in runs)}
(p/'zoom-comparison.json').write_text(json.dumps(r,indent=2))
print(r)
