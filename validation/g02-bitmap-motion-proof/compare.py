import json,math
from pathlib import Path
p=Path('results')
a,b,c,d=[json.loads((p/f'soak-{n}-{v}.json').read_text()) for n,v in [(1,0),(2,1),(3,1),(4,0)]]
assert all(x['seed']==a['seed'] and x['label']==a['label'] and x['viewport']==a['viewport'] for x in (b,c,d))
def same(x,y):
 if isinstance(x,(int,float)) and not isinstance(x,bool):return isinstance(y,(int,float)) and abs(x-y)<=1e-9
 if isinstance(x,list):return isinstance(y,list) and len(x)==len(y) and all(same(i,j) for i,j in zip(x,y))
 return x==y
def pairs(lhs,rhs):
 out=[]
 for x,y in zip(lhs['results'],rhs['results']):
  assert x['name']==y['name']
  for n,(u,v) in enumerate(zip(x['moves'],y['moves'])):
   state=all(same(u[k],v[k]) for k in ('center','pan','zoom','minute','core','points'))
   out.append({'name':x['name'],'step':n,'state':state,'groundExact':u['ground']==v['ground'],'wetExact':u.get('wet')==v.get('wet'),'wetPoints':len(u.get('wet') or [])})
 return out
shadow=[m for d in (b,c) for x in d['results'] for m in x['drySameFrame']]
reports={n:pairs(u,v) for n,u,v in [('stock-stock',a,d),('bitmap-bitmap',b,c),('stock-bitmap-1',a,b),('stock-bitmap-2',d,c)]}
bad=[s for s in shadow if s.get('failed',False)]
r={'site':a['label'],'viewport':a['viewport'],'shadowBatches':len(shadow),'shadowPixels':sum(z['w']*z['h'] for z in shadow),
   'shadowDifferentPixels':sum(z.get('differ',0) for z in shadow),'shadowNewHoles':sum(z.get('newHoles',0) for z in shadow),'shadowControlFailures':len(bad),
   'motionHandoffs':{x['treatment']:[(r['name'],len(r['handoff']),len(r['drySameFrame'])) for r in x['results']] for x in (a,b)},
   'pairs':reports}
(p/'zoom-comparison.json').write_text(json.dumps(r,indent=2))
print(r)
assert not bad and len(shadow)>=4 and not r['shadowDifferentPixels'] and not r['shadowNewHoles'],r
for name,rows in reports.items():
 assert rows and sum(x['state'] for x in rows)>=math.ceil(len(rows)*.5),'too few matched camera poses'
 assert all(x['wetExact'] for x in rows if x['state']), (name,rows)
 if a['label']=='coast':assert sum(x['wetPoints'] for x in rows if x['state'])>0
