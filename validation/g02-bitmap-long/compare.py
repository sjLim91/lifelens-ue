from pathlib import Path
import json, statistics
p=Path('results')
ref,candidate=[json.loads((p/f'soak-integrated-{i}.json').read_text()) for i in (0,1)]
assert ref['fastRequested'] and candidate['fastRequested']
assert not ref['bitmap'] and candidate['bitmap']
assert ref['coreCommit']==candidate['coreCommit'] and ref['browser']==candidate['browser']
assert ref['scene']==candidate['scene'] and ref['startLandscape']==candidate['startLandscape']
assert ref['final']['worldSeed']==candidate['final']['worldSeed']
assert all(d['elapsed']>=604940 and not d['errors'] and not d['failedResponses'] for d in (ref,candidate))
def image_checks(a,b):
 return {'coreExact':a['core']==b['core'],'picksExact':a['points']==b['points'],
         'groundExact':a['ground']==b['ground'],'canvasExact':a['screen']==b['screen'],
         'waterExact':a['wet']==b['wet'],'waterCount':len(a['wet'] or [])}
def perf(d):
 s=d['summary']
 m=[r['heapUsed'] for r in d['rows'][2:]]
 q=max(1,len(m)//3)
 return {'zoomGuarded':d['guarded'],'zoomFallback':d['fallback'],'orientationSwaps':d['orientationSwaps'],
         'redrawGapP95ms':s['actualRedrawGapP95'],'actualDrawsPerSec':s['actualDrawHz'],'fullDrawP95ms':s['drawP95'],
         'browserRafP95ms':s['frameP95'],'pinchInputP95ms':s['inputP95'],'memoryEarlyMedian':int(statistics.median(m[:q])),
         'memoryLateMedian':int(statistics.median(m[-q:])), 'queueWithinCaps':d['verifiedQueueCaps'],
         'workerNotifies':d['workerEnd']['qaNotifies'],'peakWorkerQueueBytes':d['workerEnd']['qaPeakQueueBytes'],
         'peakWorkerPending':d['workerEnd']['qaPeakPending'],'workerEndTimedOut':d['workerEnd'].get('timeout',False),
         'eligibleTimingGoals':s['actualRedrawGapP95']<=50 and s['actualDrawHz']>=30}
fixed={key:image_checks(ref['frozen'][key],candidate['frozen'][key]) for key in ('portrait','landscape')}
r={'scene':ref['scene'],'initialLandscape':ref['startLandscape'],'baseline':perf(ref),'candidate':perf(candidate),
   'sameSceneChecks':fixed,'finalWorldMinutes':[ref['final']['minute'],candidate['final']['minute']],
   'knownScope': '605s screen for bitmap handoff with the same guarded zoom. No G02 acceptance.'}
(p/'zoom-comparison.json').write_text(json.dumps(r,indent=2))
print(r)
assert all(all(x[k] for k in ('coreExact','picksExact','groundExact','waterExact')) for x in fixed.values()),'fixed Core, geometry or wet regression'
if r['scene']=='coast':assert sum(x['waterCount'] for x in fixed.values())>0,'wet fixture did not cover water'
assert candidate['guarded']>0 and candidate['fallback']>0 and candidate['guardedOnExactlyOneDraw'],'long run did not cover both routes'

assert all(d['workerEnd']['qaPeakPending']<=3 and d['workerEnd']['qaPeakQueueBytes']<=24*1024*1024 for d in (ref,candidate))
assert not any(x['worker'].get('timeout',False) for d in (ref,candidate) for x in d['frozen'].values()),'fixed control not settled'
