from pathlib import Path
import json
p=Path('results')
a,b=[json.loads((p/f'soak-integrated-{m}.json').read_text()) for m in (0,1)]
assert a['scene']==b['scene']=='valley' and not a['startLandscape'] and not b['startLandscape']
assert a['orientationSwaps']==0 and b['orientationSwaps']==4
assert all(d['elapsed']>=154940 and d['bitmap'] and d['retire']=='1' and not d['errors'] and not d['failedResponses'] for d in (a,b))
keys=['ground','screen','core','points','wet']
fixed={pose:{k:a['frozen'][pose][k]==b['frozen'][pose][k] for k in keys} for pose in ('portrait','landscape')}
out={'sameFixed':fixed,'noRotation':a['phases'],'fourRotations':b['phases'],'redrawP95':[d['summary']['actualRedrawGapP95'] for d in (a,b)],'actualHz':[d['summary']['actualDrawHz'] for d in (a,b)],'endQueues':[d['workerEnd']['ready'] for d in (a,b)]}
(p/'zoom-comparison.json').write_text(json.dumps(out,indent=2))
print(out)
assert all(all(row.values()) for row in fixed.values()),'fixed view regression'
assert not any(d['workerEnd'].get('timeout',False) for d in (a,b)), 'end worker did not drain'
