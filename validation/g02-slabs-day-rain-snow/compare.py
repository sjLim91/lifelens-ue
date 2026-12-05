from pathlib import Path
import json,itertools
p=Path('results')
data=[json.loads((p/f'soak-style-{i}.json').read_text()) for i in (0,2)]
assert all(len(d['snapshots'])==4 for d in data)
assert len(set((d['seed'],d['scene'],tuple(d['viewport'])) for d in data))==1
out=[]
for i,j in itertools.combinations(range(2),2):
 for x,y in zip(data[i]['snapshots'],data[j]['snapshots']):
  out.append({'pair':[i,j],'zoom':x['zoom'],'tag':x['tag'],'same':{k:x[k]==y[k] for k in ('tag','core','points','ground','wet','center','minute','screen')},'wetCount':len(x['wet'] or []),'protected':(x.get('probe') or {}).get('open',0)+(x.get('probe') or {}).get('shore',0),'protectedExact':x.get('probe')==y.get('probe'),'texels':y['tone'],'settled':[not x['worker'].get('timeout',False),not y['worker'].get('timeout',False)]})
(p/'depth-compare.json').write_text(json.dumps(out,indent=2))
print(out)
assert len(out)==4 and all(all(row['settled']) for row in out)
assert all(all(v for k,v in row['same'].items() if k not in ('screen','ground')) and row['protectedExact'] for row in out)
if data[0]['scene']=='coast':
 assert any(row['wetCount']>0 and row['protected']>0 for row in out)
else:
 assert all(any(row['pair']==pair and row['texels']>0 and not row['same']['ground'] for row in out) for pair in ([0,1],))

assert all(d['light']>=.5 for d in data)
assert all(d['precipitation']==('Rain' if d['scene']=='coast' else 'Snow') and d['precipitationIntensity']>.1 for d in data)
print({k:data[0][k] for k in ('scene','light','precipitation','precipitationIntensity')})
