import json, math, statistics
from pathlib import Path
root=Path('results')
parity=json.loads((root/'g02-vertex-parity-local.json').read_text())
motion=json.loads((root/'g02-vertex-motion-local.json').read_text())
def p95(xs):
    return round(sorted(xs)[math.ceil(.95*len(xs))-1],2)
def row(r):
    v=r['live']; elapsed=v['elapsed']
    stages=[q['projectMs'] for q in r['windows'] if q.get('projectMs') is not None]
    return dict(scene=r['label'],variant=r['variant'],seed=r['seed'],seconds=round(elapsed/1000,3),realCanvasDrawPerSecond=round(1000*len(v['draw'])/elapsed,2),appDrawP95Ms=p95(v['draw']),frameIntervalP95Ms=p95(v['raf']),longTasks=len(v['long']),longTaskMaxMs=max(v['long']) if v['long'] else None,trustedTouches=len(v['events']),viewports=sorted({tuple(w['buffer']) for w in r['windows']}),projectSnapshotMedianMs=round(statistics.median(stages),3) if stages else None,endMinute=r['endMinute'])
report=dict(baselineSource=motion['productCommit'],coreCommit=motion['coreCommit'],browser=motion['browser'],parity=[{k:r[k] for k in ('scene','seed','kind','label','ground','image','picks','scenery','maxPx')} for r in parity['entries']],motion=[row(r) for r in motion['entries']],browserErrors=motion['errors'],failedNetworkRequests=motion['failedResponses'])
print(json.dumps(report,ensure_ascii=False,indent=2))
