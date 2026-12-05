from pathlib import Path
import json
p=Path('results')
modes=('pinch','drag-wide','drag-close')
rows={m:json.loads((p/f'soak-integrated-{m}.json').read_text()) for m in modes}
a=rows['pinch']
assert all(d['scene']=='valley' and d['inputCase']==k and d['elapsed']>=74940 and not d['errors'] and not d['failedResponses'] and not d['orientationSwaps'] for k,d in rows.items())
fixed={k:all(a['frozen'][v][f]==d['frozen'][v][f] for v in ('portrait','landscape') for f in ('core','ground','points','wet','screen')) for k,d in rows.items()}
out={'fixedExact':fixed,'routes':{k:{'frames':d['phases'],'actualDrawHz':d['summary']['actualDrawHz'],'actualGapP95':d['summary']['actualRedrawGapP95'],'rasterHandoffs':len(d['handoff']),'stepCosts':d['stepCosts'],'endReady':d['workerEnd']['ready'],'endTimedOut':bool(d['workerEnd'].get('timeout'))} for k,d in rows.items()}}
(p/'zoom-comparison.json').write_text(json.dumps(out,indent=2));print(out)
assert all(fixed.values())
assert all(not d['workerEnd'].get('timeout',False) for d in rows.values())
