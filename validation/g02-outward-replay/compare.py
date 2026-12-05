"""Compare identical recorded native zoom callbacks, not latency of live inputs."""
import json, math
from pathlib import Path
root=Path('results')
data=json.loads((root/'soak-integrated-0.json').read_text())
def same(x,y):
 if isinstance(x,(int,float)) and not isinstance(x,bool):
  return isinstance(y,(int,float)) and math.isfinite(x) and math.isfinite(y) and abs(x-y)<=1e-9
 if isinstance(x,list):
  return isinstance(y,list) and len(x)==len(y) and all(same(a,b) for a,b in zip(x,y))
 if isinstance(x,dict):
  return isinstance(y,dict) and x.keys()==y.keys() and all(same(x[k],y[k]) for k in x)
 return x==y
summary=[]
for r in data['results']:
 a,b=r['arms']
 count=len(r['commands'])
 moved=[i for i,(x,y) in enumerate(zip(a['poses'],b['poses'])) if not same(x,y)]
 assert len(a['poses'])==len(b['poses'])==count
 assert not moved,(r['name'],moved)
 assert same(a['before'],b['before']) and same(a['after'],b['after']),(r['name'],'settled comparison')
 assert a['water']==b['water'],(r['name'],'wet pixel mismatch')
 contractions=sum(z['to']<z['from'] and bool(z.get('fast')) for z in b['changes'])
 assert contractions>0 and not b['changes'][-1].get('fast')
 summary.append(dict(route=r['name'],callbacks=count,actualNative=r['native'],outwardOneDraw=contractions,
  totalDraws=[sum(z['draws'] for z in x['profiles']) for x in (a,b)],wetSum=sum(len(z['rows']) for z in a['water'])))
if data['scene']=='coast': assert sum(x['wetSum'] for x in summary)>0
report=dict(scene=data['scene'],landscape=data['landscape'],trusted=data['trusted'],routes=summary,
 proof='native input captured once; replay compares identical callbacks with unchanged world. Not native speed or G02 acceptance.')
(root/'zoom-comparison.json').write_text(json.dumps(report,indent=2)+'\n')
print(report)
