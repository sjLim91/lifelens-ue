import json,math,statistics
from pathlib import Path
a=json.loads(Path('results/g02-near-projection-results.json').read_text())
b=json.loads(Path('results/fast-g02-near-anchor-local.json').read_text())
near=[r for r in a['entries'] if r['kind']=='near']
pinned=[r for r in near if r['z']<=2.3]
close=[r for r in near if r['z']>2.3]
assert len(pinned)==len(close)==18
def motion(run):
 r=run['rows']
 v=[x['anchorResidualCells'] for x in r if x.get('anchorResidualCells') is not None]
 p=sorted(x['ms'] for x in r)
 return {'scene':run['label'],'mode':run['variant'],'samples':len(r),'anchorSamples':len(v),'anchorMaxCells':round(max(v),4),'greaterThanOneCell':sum(x>1 for x in v),'handlerP95Ms':round(p[math.ceil(.95*len(p))-1],2)}
data={'productCommit':a['productCommit'],'coreCommit':a['coreCommit'],'browser':a['browser'],'pinnedViews':len(pinned),'identicalGroundViews':sum(bool(r['groundEquals']) for r in pinned),'identicalFullCanvasViews':sum(bool(r['canvasEquals']) for r in pinned),'closeViews':len(close),'closeFaces':sum(x['visible'] for x in close),'closeFolds':sum(x['folds'] for x in close),'closeCenterMismatches':sum(x['wrong'] for x in close),'entries':[{k:r[k] for k in ('scene','seed','kind','area','z','ground','image','visible','folds','wrong','points','buffer')} for r in a['entries']],'motion':[motion(t) for t in b['entries']],'errors':a['errors']+b['errors'],'networkErrors':a['failedResponses']+b['failedResponses']}
print(json.dumps(data,ensure_ascii=False,indent=2))
