"""Independently identify geometry, transient pixels and queue ownership. Report all before failing."""
import json,math,itertools
from pathlib import Path
root=Path('results'); data=json.loads((root/'soak-integrated-0.json').read_text())
def same(x,y):
 if isinstance(x,(float,int)) and not isinstance(x,bool):
  return isinstance(y,(int,float)) and math.isfinite(x) and math.isfinite(y) and abs(x-y)<=1e-9
 if isinstance(x,list):
  return isinstance(y,list) and len(x)==len(y) and all(same(a,b) for a,b in zip(x,y))
 if isinstance(x,dict):
  return isinstance(y,dict) and x.keys()==y.keys() and all(same(x[k],y[k]) for k in x)
 return x==y
def pixels(a,b):
 if not isinstance(a,list) or not isinstance(b,list): return {'missing':True}
 def key(p):return tuple(p[:5])
 A={key(p):p[5:] for p in a}; B={key(p):p[5:] for p in b}
 changed=[k for k in A.keys()&B.keys() if A[k]!=B[k]]
 return {'sampleCount':[len(A),len(B)],'newOrLost':len(A.keys()^B.keys()),'rgba':len(changed),'maxChannel':max((max(map(lambda z:abs(z[0]-z[1]),zip(A[k],B[k]))) for k in changed),default=0)}
checks=[]; fatal=[]
for route in data['results']:
 arms=route['arms']; name=route['name'];assert len(arms)==4
 p=[]
 for i,a in enumerate(arms):
  w=a['worker'];fast=sum(bool(z.get('fast')) and z['to']<z['from'] for z in a['changes'])
  p.append({'slot':i,'enabled':a['enabled'],'fast':fast,'staleReady':w['ready'],'bytes':w['readyBytes'],'busy':w['busy'],'pending':w['pending'],'timeout':w.get('timeout',False),'keys':w.get('qaReadyKeys',[]),'trace':a['related'][-12:]})
  if w['ready'] or w['pending'] or w['busy'] or w.get('timeout'):fatal.append([name,'undrained',i])
 d=[]
 for i,j in itertools.combinations(range(4),2):
  a,b=arms[i],arms[j]
  wet=[{'step':x['n'],**pixels(x['rows'],y['rows'])} for x,y in zip(a['water'],b['water'])]
  issue=[x for x in wet if x.get('missing') or x['newOrLost'] or x['rgba']]
  eq=same(a['poses'],b['poses']); frozen=same(a['before'],b['before']) and same(a['after'],b['after'])
  if not eq or not frozen or issue:fatal.append([name,i,j,eq,frozen,issue])
  d.append({'pair':[i,j],'sameArm':a['enabled']==b['enabled'],'exactGeometry':eq,'exactFrozen':frozen,'wet':wet})
 checks.append({'route':name,'arms':p,'pairs':d})
assert data['trusted']['count']>=36 and data['trusted']['untrusted']==0
if data['scene']=='coast':assert any(x.get('sampleCount',[0])[0]>0 for r in checks for pair in r['pairs'] for x in pair['wet'])
report={'scene':data['scene'],'landscape':data['landscape'],'priorCapturedCommands':data['replayPrior'],'checks':checks,'exceptions':fatal}
(root/'zoom-comparison.json').write_text(json.dumps(report,indent=2)+'\n')
print({**{k:v for k,v in report.items() if k!='checks'},'routes':[{'route':x['route'],'arms':[[a['enabled'],a['fast'],a['staleReady'],a['bytes']] for a in x['arms']]} for x in checks]})
assert not fatal,'strict replay equivalence not proven'
