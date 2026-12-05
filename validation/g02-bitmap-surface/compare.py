import json,math
from pathlib import Path
p=Path('results')
runs=[json.loads((p/f'soak-bitmap-{n}.json').read_text()) for n in range(1,5)]
assert [r['bitmapRequested'] for r in runs]==[False,True,True,False]
def q(a,p=.95):
 return round(sorted(a)[math.ceil(len(a)*p)-1],3) if a else None
rows=[]
for d in runs:
 a=d['handoff']; assert a and all(not r[5] and r[4]==d['bitmapRequested'] for r in a)
 assert not d['coverageSum']['gpuFallback']
 assert not any(x['worker'].get('timeout') for x in d['frozen'].values())
 compare=lambda pose:{k:d['frozen'][pose][k]==runs[0]['frozen'][pose][k] for k in ('ground','screen','core','wet','points')}
 parts={}
 for lo,hi in [(0,300000),(300000,750000),(750000,10000000)]:
  v=[r for r in a if lo<r[0]<=hi]
  if v: parts[str(hi)]={'count':len(v),'areaMedian':q([r[0] for r in v],.5),'totalHandoffP95':q([r[2]+r[3] for r in v]),
    'snapshotP95':q([r[2] for r in v]),'copyP95':q([r[3] for r in v])}
 rows.append({'bitmap':d['bitmapRequested'],'passes':d['gesturePasses'],'calls':len(a),'timings':d['summary'],
   'parts':parts,'fixed':{s:compare(s) for s in ('portrait','landscape')},
   'restoredGroundExact':d['finalGround']['ground']==runs[0]['finalGround']['ground']})
r={'scene':runs[0]['scene'],'runs':rows}
(p/'zoom-comparison.json').write_text(json.dumps(r,indent=2))
print(r)
assert all(all(check[k] for k in ('core','wet','points','ground','screen')) for row in rows for check in row['fixed'].values()),r
