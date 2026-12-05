from pathlib import Path
import json
p=Path('results')
a,b=[json.loads((p/f'soak-style-{i}.json').read_text()) for i in (0,1)]
assert (a['seed'],a['scene'],a['viewport'])==(b['seed'],b['scene'],b['viewport'])
out=[]
for x,y in zip(a['snapshots'],b['snapshots']):
 out.append({'zoom':x['zoom'],'tag':x['tag'],'same':{k:x[k]==y[k] for k in ('tag','core','points','ground','wet','center','minute','screen')},'wetCount':len(x['wet'] or []),'protected':(x.get('probe') or {}).get('open',0)+(x.get('probe') or {}).get('shore',0),'protectedExact':x.get('probe')==y.get('probe'),'texels':y['tone'],'settled':[not x['worker'].get('timeout',False),not y['worker'].get('timeout',False)]})
(p/'depth-compare.json').write_text(json.dumps(out,indent=2))
print(out)
assert len(out)==3
assert all(all(v for k,v in row['same'].items() if k not in ('screen','ground')) for row in out)
if a['scene'] in ('coast','ridge'): assert sum(row['wetCount'] for row in out)>0
assert all(row['protectedExact'] for row in out),'wet terrain or dry-bank image changed'
if a['scene'] in ('coast','ridge'):assert any(row['protected']>0 for row in out),'bank geometry not probed'
if a['scene']=='ridge': assert any(row['texels']>0 and not row['same']['ground'] for row in out)
