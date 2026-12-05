from pathlib import Path
import json,math
p=Path('results')
a,b=[json.loads((p/f'soak-integrated-{m}.json').read_text()) for m in (0,1)]
assert a['panPresent']=='0' and b['panPresent']=='1'
assert all(d['scene']=='valley' and d['inputCase']=='drag-wide' and d['elapsed']>=74940 and not d['errors'] and not d['failedResponses'] for d in (a,b))
fixed={pose:{k:a['frozen'][pose][k]==b['frozen'][pose][k] for k in ('core','ground','points','wet','screen')} for pose in ('portrait','landscape')}
def met(d):
 events=d['cameraStage']; stats={}
 for k in sorted({x[0] for x in events}):
  v=sorted(x[2] for x in events if x[0]==k)
  stats[k]={'n':len(v),'median':v[len(v)//2],'p95':v[math.ceil(len(v)*.95)-1],'max':v[-1]}
 return {'stages':stats,'input':d['phases']['touchAndAfter'],'drawsHz':d['summary']['actualDrawHz'],'gapP95':d['summary']['actualRedrawGapP95'],'stats':d['crossingStats']}
o={'fixed':fixed,'control':met(a),'candidate':met(b)}
(p/'zoom-comparison.json').write_text(json.dumps(o,indent=2));print(o)
assert all(all(x.values()) for x in fixed.values())
assert a['crossingStats']['cross']>0 and b['crossingStats']['cross']>0 and b['crossingStats']['cross']==b['crossingStats']['skips']
assert all(not d['workerEnd'].get('timeout',False) for d in (a,b))
