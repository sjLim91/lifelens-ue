from pathlib import Path
import json
p=Path('results')
a,b=[json.loads((p/f'soak-style-{k}.json').read_text()) for k in (0,1)]
assert (a['seed'],a['scene'],a['viewport'])==(b['seed'],b['scene'],b['viewport'])
out=[]
for x,y in zip(a['snapshots'],b['snapshots']):
 out.append({'zoom':x['zoom'],'tag':x['tag'],'same':{k:x[k]==y[k] for k in ('tag','core','points','ground','wet','center','minute','screen')},'draws':y['tone'],'settled':[not x['worker'].get('timeout',False),not y['worker'].get('timeout',False)]})
(p/'depth-compare.json').write_text(json.dumps(out,indent=2))
print(out)
assert len(out)==3
assert all(all(v for k,v in row['same'].items() if k!='screen') for row in out)
assert not out[0]['same']['screen'] and out[0]['draws']>0 and out[2]['same']['screen']
