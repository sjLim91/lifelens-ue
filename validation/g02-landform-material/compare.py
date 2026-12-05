from pathlib import Path
import json
p=Path('results')
a,b=[json.loads((p/f'soak-style-{i}.json').read_text()) for i in (0,1)]
assert (a['seed'],a['scene'],a['viewport'])==(b['seed'],b['scene'],b['viewport'])
out=[]
for x,y in zip(a['snapshots'],b['snapshots']):
 out.append({'zoom':x['zoom'],'tag':x['tag'],'same':{k:x[k]==y[k] for k in ('tag','core','points','ground','wet','center','minute','screen')},'wetCount':len(x['wet'] or []),'texels':y['tone'],'settled':[not x['worker'].get('timeout',False),not y['worker'].get('timeout',False)]})
(p/'depth-compare.json').write_text(json.dumps(out,indent=2))
print(out)
assert len(out)==3
assert all(all(v for k,v in row['same'].items() if k not in ('screen','ground')) for row in out)
if a['scene']=='coast': assert sum(row['wetCount'] for row in out)>0
if a['scene'] in ('valley','ridge'): assert any(row['texels']>0 and not row['same']['ground'] for row in out)
