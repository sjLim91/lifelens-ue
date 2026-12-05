"""Compare an independently settled, same-material reference with the frame-order change."""
import json, math,itertools
from pathlib import Path
from collections import defaultdict
root=Path('results'); d=json.loads((root/'soak-integrated-0.json').read_text())
def same(x,y):
 if isinstance(x,(int,float)) and not isinstance(x,bool):
  return isinstance(y,(int,float)) and math.isfinite(x) and math.isfinite(y) and abs(x-y)<=1e-9
 if isinstance(x,list):return isinstance(y,list) and len(x)==len(y) and all(same(a,b) for a,b in zip(x,y))
 if isinstance(x,dict):return isinstance(y,dict) and x.keys()==y.keys() and all(same(x[k],y[k]) for k in x)
 return x==y
def drained(w):return not w.get('timeout') and not w['busy'] and w['ready']==w['pending']==0
out=[]
for r in d['results']:
 assert len(r['arms'])==4
 assert sorted(a['enabled'] for a in r['arms'])==[False,False,True,True]
 variants=[]
 for a in r['arms']:
  assert a['materials'] and len(a['poses'])==len(r['commands'])
  m=a['materials']; q=[f for f in m if f['viewKey']==m[-1]['viewKey']]
  z=a['worker'];variants.append({'enabled':a['enabled'],'bypass':a['bypass'],'terminalDrain':drained(z),
   'sampleMs':z.get('settleSampleMs'),'ready':z['ready'],'pending':z['pending'],'capacity':m[-1]['capacity'],
   'peakLogicalBytes':max(t['bytes'] for t in m),'lastPoseVisibleMax':max(t['chunks'] for t in q),
   'last2Creates':[f['creates'] for f in q[-2:]],'wetSync':a['wetSync'],'oneDrawOut':sum(bool(t.get('fast')) and t['to']<t['from'] for t in a['changes']),'actualDrawCalls':sum(t['draws'] for t in a['profiles']),'wetCount':len(a['after']['wet'] or [])})
 pairs=[]
 for i,j in itertools.combinations(range(4),2):
  a,b=r['arms'][i],r['arms'][j]
  pairs.append({'slots':[i,j],'sameArm':a['enabled']==b['enabled'],'picksAndCamera':same(a['poses'],b['poses']),
   'startExact':same(a['before'],b['before']),'terminalExact':same(a['after'],b['after']),
   'movingWetExact':[[x['n'],x['rows']] for x in a['water']]==[[x['n'],x['rows']] for x in b['water']]})
 out.append({'route':r['name'],'trustedCommands':r['native'],'arms':variants,'pairs':pairs})
report={'scene':d['scene'],'view':d['viewName'],'scope':'Same stable source cap and canonical wet-edge rendering in both. Only guarded outward scene draw changes. Fixed native-derived replay, not native speed.', 'routes':out}
(root/'zoom-comparison.json').write_text(json.dumps(report,indent=2)+'\n');print(report)
assert d['trusted']['count']>=18 and d['trusted']['untrusted']==0
for r in out:
 assert all(x['terminalDrain'] and x['capacity']==224 and x['peakLogicalBytes']<=224*80*80*4 for x in r['arms'])
 assert all(x['bypass']==0 and (x['oneDrawOut']>0)==x['enabled'] for x in r['arms'])
 assert all(x['picksAndCamera'] and x['startExact'] and x['terminalExact'] and x['movingWetExact'] for x in r['pairs'])
 if d['scene']=='coast':assert all(x['wetCount']>0 and x['wetSync']>0 for x in r['arms'])
