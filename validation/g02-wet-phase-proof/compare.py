"""Compare within the same callback / settled epoch; does not retest speed."""
from pathlib import Path
import json,math
root=Path('results');d=json.loads((root/'soak-integrated-0.json').read_text());runs=d['runs']
keys=['core','zoom','minute','seed','center','pan','picks']
assert len(runs)==4
def pose(a,b):
 return all(a[k]==b[k] for k in keys)
def compare(a,b):
 A={tuple(x[:5]):x[5:] for x in a};B={tuple(x[:5]):x[5:] for x in b}
 equality=[(k,A[k],B[k]) for k in A.keys()&B.keys() if A[k]!=B[k]]
 return {'count':[len(A),len(B)],'newOrLost':len(A.keys()^B.keys()),'rgbaDifferent':len(equality),
  'maxAlphaDiff':max((abs(x[1][3]-x[2][3]) for x in equality),default=0),'examples':equality[:12]}
def scopes(a,b):
 return {'samePose':pose(a,b),'sameCanvas':a['canvas']==b['canvas'],'sameGround':a['ground']==b['ground'],
  'grid11':compare(a['wet'],b['wet']),'grid23':compare(a['wetOffset'],b['wetOffset'])}
report={'scene':d['scene'],'view':d['view'],'scope':'All runs original queue and render policy, actual prior saved native commands, same-task final callback captures first epoch.',
 'firstVsSettled':[scopes(r['first'],r['settled']) for r in runs],
 'repeatFirst':[scopes(runs[0]['first'],r['first']) for r in runs[1:]],
 'repeatSettled':[scopes(runs[0]['settled'],r['settled']) for r in runs[1:]],
 'firstWorkers':[{k:r['first']['worker'][k] for k in ('generation','ready','busy','pending','applied')} for r in runs]}
(root/'zoom-comparison.json').write_text(json.dumps(report,indent=2)+'\n')
print(report)
assert all(z['samePose'] and z['grid11']['newOrLost']==z['grid23']['newOrLost']==0 for group in ('firstVsSettled','repeatFirst','repeatSettled') for z in report[group])
assert all(z['sameCanvas'] and z['sameGround'] for z in report['repeatSettled'])
