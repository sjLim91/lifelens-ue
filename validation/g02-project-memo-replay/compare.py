from pathlib import Path
import json,math
p=Path('results')
a,b,c,d=[json.loads((p/f'soak-{n}-{v}.json').read_text()) for n,v in [(1,0),(2,1),(3,1),(4,0)]]
assert all((q['seed'],q['label'],q['viewport'])==(a['seed'],a['label'],a['viewport']) for q in (b,c,d))
def same(a,b):
 if isinstance(a,list):return isinstance(b,list) and len(a)==len(b) and all(same(x,y) for x,y in zip(a,b))
 if isinstance(a,(int,float)) and not isinstance(a,bool):return isinstance(b,(int,float)) and abs(a-b)<1e-8
 return a==b
def check(lhs,rhs):
 assert len(lhs['results'])==len(rhs['results'])>0
 out=[]
 for x,y in zip(lhs['results'],rhs['results']):
  assert x['name']==y['name']
  settled=all(same(x['settled'][k],y['settled'][k]) for k in ('center','pan','zoom','minute','core','points','ground','fullCanvas'))
  arr=[]
  for u,v in zip(x['moves'],y['moves']):
   match=all(same(u[k],v[k]) for k in ('center','pan','zoom','minute','core','points'))
   arr.append([match,u['ground']==v['ground'],u.get('wet')==v.get('wet'),len(u.get('wet') or [])])
  out.append({'name':x['name'],'settled':settled,'sameWet':x['wetSettled']==y['wetSettled'],'computed':[x['trace']['computed'],y['trace']['computed']],'reused':[x['trace']['reused'],y['trace']['reused']],'matched':sum(k[0] for k in arr),'groundMatched':sum(k[0] and k[1] for k in arr),'wetMatched':all(k[2] for k in arr if k[0]),'wetSamples':sum(k[3] for k in arr if k[0]),'moves':len(arr)})
 return out
summary={n:check(x,y) for n,x,y in [('A/A',a,d),('B/B',b,c),('A/B1',a,b),('A/B2',d,c)]}
(p/'zoom-comparison.json').write_text(json.dumps(summary,indent=2));print(summary)
for n,rows in summary.items():
 assert all(v['settled'] and v['sameWet'] and v['matched']>=math.ceil(v['moves']*.5) and v['wetMatched'] for v in rows),n
 if a['label']=='coast':assert sum(v['wetSamples'] for v in rows)>0,n
for x in (b,c):
 assert all(r['trace']['reused']>0 for r in x['results'])
assert all(r['trace']['reused']==0 for x in (a,d) for r in x['results'])
