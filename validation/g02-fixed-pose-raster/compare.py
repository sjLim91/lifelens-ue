"""Report all fixed-pose diffs, including repeated baselines; do not relax the product gate."""
from pathlib import Path
import json,itertools
p=Path('results')
runs=[json.loads((p/f'soak-fixed-{i}.json').read_text()) for i in range(1,5)]
assert [d['fast'] for d in runs]==[False,True,True,False]
for d in runs:
 assert len(d['snapshots'])==5
summary=[]
for poses in zip(*[d['snapshots'] for d in runs]):
 assert len({x['tag'] for x in poses})==1
 a=[x['track'][-1] for x in poses]
 pair=lambda x,y:{k:a[x][k]==a[y][k] for k in ('core','status','points','wet','ground','app')}
 assert all(pair(0,i)['core'] and pair(0,i)['status'] and pair(0,i)['points'] for i in range(1,4))
 summary.append({'tag':poses[0]['tag'],'sameBaseline':pair(0,3),'sameCandidate':pair(1,2),
 'cross':{f'{i}/{j}':pair(i,j) for i,j in [(0,1),(0,2),(3,1),(3,2)]},
 'settledGroundLast3':[len(set(z['ground'] for z in d['track'][-3:]))==1 for d in poses],
 'workerEnd':[x['worker'] for x in a],'wetPoints':len(a[0]['wet'] or [])})
r={'scene':runs[0]['scene'],'worker':runs[0]['worker'],'summary':summary}
(p/'zoom-comparison.json').write_text(json.dumps(r,indent=2))
print(r)
