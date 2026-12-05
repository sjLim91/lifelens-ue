"""Observational only: shade/zoom policy not changed. Judge old projection before the true zoom draw."""
import json, math
from pathlib import Path
out=Path('results')
d=json.loads((out/'soak-integrated-0.json').read_text())
trace=[p for p in d['zoomTrace'] if p['to']<p['from']]
idx={p['contractionIndex']:p for p in trace}
assert len(idx)==len(trace) and None not in idx
unique_misses=0
metrics=[]
for i,g in enumerate(d['contractionGuards']):
    a=idx.get(i)
    if a is None: unique_misses+=1
    eligible=g['ga'] and g['stable'] and g['within']
    raw=a['maxDelta'] if a else None
    cells=raw*g['scale'] if raw is not None else None
    metrics.append({'eligible':eligible,'actualFound':a is not None,'deltaCells':cells,'firstDrawMs':a['firstDrawMs'] if a else None,'from':g['from'],'to':g['to']})
def summary(vals):
    a=sorted(v for v in vals if isinstance(v,(float,int)) and math.isfinite(v))
    return dict(n=len(a),p50=a[int((len(a)-1)*.50)] if a else None,p95=a[int((len(a)-1)*.95)] if a else None,max=a[-1] if a else None)
valid=[x for x in metrics if x['eligible']]
assert len(metrics)>=20 and len(trace)>=20 and len(metrics)-unique_misses==len(trace),(len(metrics),len(trace),unique_misses)
assert d['orientationSwaps']>=2 and not d['errors'] and not d['failedResponses'] and not d['workerEnd'].get('timeout')
assert all(not s['worker'].get('timeout') and s['worker']['ready']==s['worker']['readyBytes']==0 for s in d['frozen'].values())
result={'scene':d['scene'],'landscape':d['startLandscape'],'note':'Shadow only; no contraction changed or accepted.',
        'contractions':len(metrics),'missingActual':unique_misses,'eligibleExceptDirection':len(valid),'missingGroundWhenEligible':sum(x['deltaCells'] is None for x in valid),
        'eligibleAnchorErrorCells':summary(x['deltaCells'] for x in valid),
        'eligibleFirstDrawMs':summary(x['firstDrawMs'] for x in valid),
        'stepCosts':d['stepCosts'],'perTransition':metrics}
(out/'zoom-comparison.json').write_text(json.dumps(result,indent=2)+'\n')
print({k:v for k,v in result.items() if k!='perTransition'})
