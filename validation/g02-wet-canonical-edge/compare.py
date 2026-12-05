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

import itertools
report={'scene':d['scene'],'view':d['view'],'scope':'Fresh renderer per arm, legacy vs canonical wet-edge raster. Dry processing unchanged.',
 'firstVsSettled':[{'enabled':r['enabled'],'syncs':len(r['syncStats']),'syncMs':sum(x[2] for x in r['syncStats']),**scopes(r['first'],r['settled'])} for r in runs],
 'settledPairs':[{'slots':[i,j],**scopes(runs[i]['settled'],runs[j]['settled'])} for i,j in itertools.combinations(range(4),2)]}
(root/'zoom-comparison.json').write_text(json.dumps(report,indent=2)+'\n')
print(report)
assert [r['enabled'] for r in runs]==[False,True,True,False]
assert all(z['samePose'] and z['grid11']['newOrLost']==z['grid23']['newOrLost']==0 for z in report['firstVsSettled']+report['settledPairs'])
assert all(z['sameCanvas'] and z['sameGround'] for z in report['settledPairs'])
assert all(z['syncs']==0 for z in report['firstVsSettled'] if not z['enabled'])
assert all(z['syncs']>0 and z['grid11']['rgbaDifferent']==z['grid23']['rgbaDifferent']==0 for z in report['firstVsSettled'] if z['enabled'])
assert any(z['grid11']['rgbaDifferent'] or z['grid23']['rgbaDifferent'] for z in report['firstVsSettled'] if not z['enabled']), 'baseline difference not reproduced'
