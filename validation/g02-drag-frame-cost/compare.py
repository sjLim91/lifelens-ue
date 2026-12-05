from pathlib import Path
from bisect import bisect_left,bisect_right
from collections import Counter
import json,math
p=Path('results')
a,b=[json.loads((p/f'soak-integrated-{k}.json').read_text()) for k in ('drag-wide','drag-close')]
assert all(x['elapsed']>=64940 and len(x['fieldStages'])>=500 and not x['errors'] and not x['failedResponses'] for x in (a,b))
def q(v):
 z=sorted(v)
 return [round(z[len(z)//2],2),round(z[math.ceil(len(z)*.95)-1],2)] if z else [None,None]
def route(x):
 r=x['fieldStages']
 pans=[z for z in x['cameraStages'] if z[0]=='panDraw']
 times=[z[0] for z in r]
 def subset(d):
  out=[]
  for _,t,ms in d:
   lo,hi=bisect_left(times,t-1e-7),bisect_right(times,t+ms+1e-7)
   out.extend(r[lo:hi])
  return out
 def stats(seq):
  return {'n':len(seq),'ground':q(z[2] for z in seq),'sceneryPreparation':q(z[3] for z in seq),'actorPreparationAndSort':q(z[4] for z in seq),'spritesAndShadows':q(z[5] for z in seq),'actualFieldCost':q(z[1]-z[0] for z in seq),'chunks':q(z[6] for z in seq),'sceneryItems':q(z[7] for z in seq)}
 slow=sorted(pans,key=lambda z:z[2],reverse=True)[:20]
 allStats=stats(r)
 return {'gesture':x['phases']['touchAndAfter'],'slowPanActual':q(z[2] for z in slow),'panDraw':q(z[2] for z in pans),
   'duringPan':stats(subset(pans)),'duringSlowestPan':stats(subset(slow)),'all':allStats,'endReady':x['workerEnd']['ready']}
fixed={pose:all(a['frozen'][pose][k]==b['frozen'][pose][k] for k in ('core','points','ground','screen','wet')) for pose in ('portrait','landscape')}
out={'fixedExact':fixed,'wide':route(a),'close':route(b),'note':'CPU-observed submitted draw sections; GPU work can defer and is not directly measured'}
(p/'zoom-comparison.json').write_text(json.dumps(out,indent=2));print(out)
assert all(fixed.values())
assert all(not d['workerEnd'].get('timeout',False) for d in (a,b))
assert all(out[k]['duringSlowestPan']['n']>=10 for k in ('wide','close'))
