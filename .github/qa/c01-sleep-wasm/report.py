import json,statistics
from pathlib import Path
expected={
    'initial':480,'final':43680,'num':4,
    'origin':'5236f144ec61fbafe1544c7a300807112cb4e1275e954d24ca02ad7775014fa3',
    'end':'c1ef0b5806fb2591ccac920738ed8b208538c380c4ad0f5dade349abf7f08c1b',
    'events':'d42ddc0dbab01e61fb0a0d8d67c68399bd05e183a9d845e9e8f79e3aa39e32cf',
}
arms={k:[json.loads(Path(f'{i}-{k}.json').read_text()) for i in range(1,6)] for k in ('base','candidate')}
for k,rows in arms.items():
 if len({r['runtime'] for r in rows})!=1:raise SystemExit('NO_TIMING: runtime changed between independent arms')
 for r in rows:
  if any(r[f]!=v for f,v in expected.items()):raise SystemExit(f'NO_TIMING: {k} workload/terminal state differs')
  if k=='base' and r['runtime']!='1445c262ad99e04776ae5020e0f55ab86022eee83547298307b851c28ba42e3c':raise SystemExit('NO_TIMING: wrong public binary')
for f in ('checkpoints','observations'):
 if len({r[f] for rows in arms.values() for r in rows})!=1:raise SystemExit(f'NO_TIMING: {f} differ')
if arms['base'][0]['runtime']==arms['candidate'][0]['runtime']:raise SystemExit('NO_TIMING: candidate is the public binary')
print('MATCHED_ALL: 31 canonical checkpoints incl RNG and 30 daily actual runtime/world/event reports')
for f in ('cpu','wall','maxChunk'):
 a,b=([r[f] for r in arms[k]] for k in ('base','candidate'))
 delta=[100*(1-y/x) for x,y in zip(a,b)]
 stat=lambda l:[round(x,3) for x in (min(l),statistics.median(l),max(l))]
 print(f,'base_min_median_max',stat(a),'candidate_min_median_max',stat(b),'paired_gain_pct_min_median_max',stat(delta))
