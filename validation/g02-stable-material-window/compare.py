"""Do not excuse baseline timeout as a pass. Compare candidate repeat and distinguish pending baseline pixels."""
import json,math
from pathlib import Path
r=Path('results');d=json.loads((r/'soak-integrated-0.json').read_text())
def same(x,y):
 if isinstance(x,(int,float)) and not isinstance(x,bool):
  return isinstance(y,(int,float)) and math.isfinite(x) and math.isfinite(y) and abs(x-y)<=1e-9
 if isinstance(x,list):return isinstance(y,list) and len(x)==len(y) and all(same(a,b) for a,b in zip(x,y))
 if isinstance(x,dict):return isinstance(y,dict) and x.keys()==y.keys() and all(same(x[k],y[k]) for k in x)
 return x==y
def drained(w):return not w.get('timeout') and not w['busy'] and w['ready']==w['pending']==0
def measure(m):
 assert m,'missing material measurements'
 tail=[x for x in m if x['viewKey']==m[-1]['viewKey']]
 return {'capacity':m[-1]['capacity'],'peakMaterialBytes':max(x['bytes'] for x in m),
 'lastPoseFrames':len(tail),'lastPoseVisibleMax':max(x['chunks'] for x in tail),
 'lateMaterialCreates':sum(x['creates'] for x in tail[-8:]),'last8Creates':[x['creates'] for x in tail[-8:]]}
out=[]
for t in d['results']:
 a,b,c=t['arms']
 assert [z['enabled'] for z in (a,b,c)]==[False,True,True]
 assert all(len(z['poses'])==len(t['commands']) for z in (a,b,c))
 core=all(same(a['poses'],z['poses']) and a['before']['core']==z['before']['core'] and a['after']['core']==z['after']['core'] for z in (b,c))
 entry={'route':t['name'],'callbacks':len(t['commands']),'coreAndCameraExact':core,
 'beforeAllExact':all(same(a['before'],z['before']) for z in (b,c)),
 'repeatCandidateExact':same(b['after'],c['after']),'baselineFinalExact':same(a['after'],b['after']),
 'frozenWaterCandidateMatchesBaseline':a['after']['wet']==b['after']['wet']==c['after']['wet'],
 'midWaterCandidateMatchesBaseline':[[z['n'],z['rows']] for z in a['water']]==[[z['n'],z['rows']] for z in b['water']]==[[z['n'],z['rows']] for z in c['water']],
 'wetSamplesCandidate':len(b['after']['wet'] or []),'arms':[
 {'enabled':z['enabled'],'bypass':z['bypass'],'drained':drained(z['worker']),'pending':z['worker']['pending'],
  'ready':z['worker']['ready'],'bytes':z['worker']['readyBytes'],'settleSampleMs':z['worker'].get('settleSampleMs'),
  'applied':z['worker']['applied'],'relatedCount':len(z['related']),**measure(z['materials'])} for z in (a,b,c)]}
 out.append(entry)
report={'scene':d['scene'],'landscape':d['landscape'],'scope':'Only test bounded source texture residency; same-frame ready treatment in both. Contraction optimization off.','routes':out}
(r/'zoom-comparison.json').write_text(json.dumps(report,indent=2)+'\n');print(report)
assert d['trusted']['count']>=18 and d['trusted']['untrusted']==0
for t in out:
 assert t['coreAndCameraExact'] and t['repeatCandidateExact']
 assert t['arms'][0]['capacity']==112 and t['arms'][0]['lateMaterialCreates']>0
 assert all(z['capacity']==224 and z['drained'] and z['peakMaterialBytes']<=224*80*80*4 for z in t['arms'][1:]),'candidate did not drain under explicit source residency limit'
 if t['arms'][0]['drained']: assert t['baselineFinalExact']
 if d['scene']=='coast':assert t['wetSamplesCandidate']>0 and t['midWaterCandidateMatchesBaseline']
