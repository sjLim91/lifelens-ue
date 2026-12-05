from pathlib import Path
import json
p=Path('results')
a,b,c=[json.loads((p/f'soak-style-{k}.json').read_text()) for k in (0,1,2)]
assert all((x['seed'],x['scene'],x['viewport'],x['relief'])==(a['seed'],a['scene'],a['viewport'],a['relief']) for x in (b,c))
out=[]
for x,y,z in zip(a['snapshots'],b['snapshots'],c['snapshots']):
 keys=('tag','zoom','core','points','ground','wet','center','minute')
 exact=all(x[k]==y[k]==z[k] for k in keys)
 out.append({'tag':x['tag'],'geometryExact':exact,'slimExact':x['screen']==y['screen'],'bareExact':x['screen']==z['screen'],'count':y['tone'],'settled':all(not v['worker'].get('timeout',False) for v in (x,y,z))})
(p/'depth-compare.json').write_text(json.dumps({'relief':a['relief'],'checks':out},indent=2))
print(out)
assert len(out)==3 and all(v['geometryExact'] for v in out)
assert out[-1]['slimExact'],'near-look regression'
if a['scene']=='valley':assert not out[0]['slimExact'] and not out[0]['bareExact'] and out[0]['count']>0
