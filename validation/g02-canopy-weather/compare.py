from pathlib import Path
import json
base=Path('results')
a,b=(json.loads((base/f'soak-sightline-{n}.json').read_text()) for n in (0,1))
assert a['scene']==b['scene'] and a['seed']==b['seed'] and a['viewport']==b['viewport']
assert a['weather']==b['weather'] and a['weather']['label'] in ['Rain','Snow','Night']
out=[]
for x,y in zip(a['snapshots'],b['snapshots'],strict=True):
 assert x['tag']==y['tag']
 assert x['core']==y['core'] and x['points']==y['points'] and x['center']==y['center'] and x['zoom']==y['zoom']
 assert x['ground']==y['ground'],'raw terrain changed'
 assert x['wet']==y['wet'] and x['probe']==y['probe'],'protected wet pixels changed'
 assert x['trees']['anchors']==y['trees']['anchors'] and x['trees']['otherAnchors']==y['trees']['otherAnchors'],'anchor/species moved'
 assert not x['trees']['softened'],'baseline unexpectedly softened'
 n=len(y['trees']['softened'])
 if x['zoom']>=1.48:assert n==0 and x['screen']==y['screen'] and x['trees']['sizes']==y['trees']['sizes'],'nearby image changed'
 else:assert sum(1 for a,b in zip(x['trees']['sizes'],y['trees']['sizes'],strict=True) if a!=b)==n
 out.append({'tag':x['tag'],'screenChanged':x['screen']!=y['screen'],'sameRootCount':len(x['trees']['anchors']),'softened':n,'wetCount':len(y['wet'] or [])})
print(json.dumps({'event':'G02_CANOPY_WEATHER_PROOF','scene':a['scene'],'weather':a['weather'],'view':a['viewport'],'rows':out},ensure_ascii=False))
(base/'depth-compare.json').write_text(json.dumps(out,ensure_ascii=False,indent=2))
if a['scene']!='coast':assert any(r['softened']>0 and r['screenChanged'] for r in out),'no compact canopy change'
