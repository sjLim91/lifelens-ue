"""Check only fixed-frame correctness and worker settlement, not frame-rate improvements."""
import json
from pathlib import Path
p=Path('results')
runs=[json.loads((p/f'soak-fixed-{n}.json').read_text()) for n in range(1,5)]
assert [d['wide'] for d in runs]==[False,True,True,False]
report=[]
for poses in zip(*[r['snapshots'] for r in runs]):
 finals=[r['track'][-1] for r in poses]
 baseline=finals[0]
 assert all(x['status']==baseline['status'] and x['core']==baseline['core'] and x['points']==baseline['points'] for x in finals)
 checks=[]
 for d,x in zip(poses,finals):
  track=d['track']
  matches=[r['ageMs'] for i,r in enumerate(track) if all(y['ground']==x['ground'] and y['app']==x['app'] for y in track[i:])]
  final=x['worker']; start=track[0]['worker']
  checks.append({'settledSampleMs':round(matches[0],1),'width':final['qaWide'],'allFinalPixelsExact':x['ground']==baseline['ground'] and x['app']==baseline['app'],
    'finalWaterExact':x['wet']==baseline['wet'],'waterSamples':len(x['wet'] or []),'jobDrained':not final['busy'] and final['pending']==final['ready']==0,
    'newNotificationsFromFirstSample':final['qaNotifies']-start['qaNotifies'],'peakPending':final['qaPeakPending'],
    'queueBytesPeak':final['qaPeakQueueBytes']})
 report.append({'pose':poses[0]['tag'],'checks':checks})
out={'scene':runs[0]['scene'],'poses':report}
(p/'zoom-comparison.json').write_text(json.dumps(out,indent=2))
print(out)
flat=[r for p in report for r in p['checks']]
assert all(r['allFinalPixelsExact'] and r['finalWaterExact'] and r['jobDrained'] for r in flat)
assert any(r['width'] and r['peakPending']>3 for r in flat), 'candidate did not exercise wider batch'
assert all(not r['width'] or r['queueBytesPeak']<=24*1024*1024 for r in flat)
