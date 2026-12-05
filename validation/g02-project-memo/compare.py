from pathlib import Path
from bisect import bisect_left,bisect_right
import math,json
p=Path('results')
a,b=[json.loads((p/f'soak-integrated-{k}.json').read_text()) for k in ('0','1')]
assert a['projectMemo']=='0' and b['projectMemo']=='1'
assert all(x['inputCase']=='drag-wide' and x['elapsed']>=64940 and not x['errors'] and not x['failedResponses'] for x in (a,b))
def p95(v):
 z=sorted(v);return round(z[math.ceil(len(z)*.95)-1],2) if z else None
def met(d):
 t=d['fieldStages']
 times=[x[0] for x in t]
 active=[]
 for _,start,ms in [r for r in d['cameraStages'] if r[0]=='panDraw']:
  active.extend(t[bisect_left(times,start-1e-7):bisect_right(times,start+ms+1e-7)])
 return {'sameWorld':d['final']['worldSeed'],'drawHz':d['summary']['actualDrawHz'],'frameGap':d['summary']['actualRedrawGapP95'],'touch':d['phases']['touchAndAfter'],'groundDuringPanP95':p95(q[2] for q in active),'samplesDuringPan':len(active),'projection':d['projectStats'],'readyEnd':d['workerEnd']['ready']}
fixed={pose:{k:a['frozen'][pose][k]==b['frozen'][pose][k] for k in ('core','points','ground','screen','wet')} for pose in ('portrait','landscape')}
out={'fixed':fixed,'control':met(a),'candidate':met(b)}
(p/'zoom-comparison.json').write_text(json.dumps(out,indent=2));print(out)
assert all(all(x.values()) for x in fixed.values())
assert b['projectStats']['hits']>0 and b['projectStats']['calls']>0
assert all(not x['workerEnd'].get('timeout') for x in (a,b))
