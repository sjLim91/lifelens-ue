from pathlib import Path
import statistics,math,json
r=Path('results')
s=json.loads((r/'shadow-g02-zoom-geometry-local.json').read_text())
f=json.loads((r/'fast-g02-zoom-geometry-local.json').read_text())
p=json.loads((r/'g02-geometry-parity-local.json').read_text())
w=json.loads((r/'g02-zoom-wet-save.json').read_text())
pct=lambda a:round(sorted(a)[math.ceil(len(a)*.95)-1],2)
def summary(run):
 a=run['rows']; ms=[x['ms'] for x in a]
 return dict(mode=run['variant'],count=len(a),predicted=sum(bool(x.get('prediction')) for x in a),singleDraw=sum(x['draws']==1 for x in a),handlerMedianMs=round(statistics.median(ms),2),handlerP95Ms=pct(ms),handlerMaxMs=round(max(ms),2))
records=[]
for label in ('ridge','valley','water'):
 shadow=next(a for a in s['entries'] if a['label']==label)
 base,cand=[next(a for a in f['entries'] if a['label']==label and a['variant']==v) for v in ('baseline','fast')]
 assert base['coreHash']==cand['coreHash']
 assert len(base['rows'])==len(cand['rows'])==len(shadow['rows'])==24
 take=[x for x in shadow['rows'] if x.get('prediction')]
 assert take and all(x['geometryError']==0 for x in take)
 q=zip(base['rows'],cand['rows'])
 equal=sum((a['before'],a['dx'],a['dz'],a['anchor'])==(b['before'],b['dx'],b['dz'],b['anchor']) for a,b in q)
 pose=lambda t:[t['final'][k] for k in ('zoom','panX','panZ','centerX','centerY','buffer')]
 states=[e for e in p['entries'] if e['scene']==label and e['kind']=='candidate']
 assert len(states)==3
 records.append(dict(scene=label,seed=base['seed'],shadow=summary(shadow),baseline=summary(base),candidate=summary(cand),identicalTouchCorrections=equal,finalViewMatches=pose(base)==pose(cand),stillViews=[{k:t[k] for k in ('label','ground','image','picks','scenery')} for t in states]))
out=dict(browser=s['browser'],productCommit=s['productCommit'],coreCommit=s['coreCommit'],wetFixture={k:w[k] for k in ('x','y','worldSeed','waterKind','waterFootprintLinear','waterFootprintRadiusCells')},failedNetworkRequests=s['failedResponses']+f['failedResponses']+p['failedResponses'],browserErrors=s['errors']+f['errors']+p['errors'],records=records)
print(json.dumps(out,ensure_ascii=False,indent=2))
