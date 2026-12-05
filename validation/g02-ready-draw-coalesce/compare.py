from pathlib import Path
import json, statistics
p=Path('results')
ref,candidate=[json.loads((p/f'soak-integrated-{i}.json').read_text()) for i in (0,1)]
assert ref['fastRequested'] and candidate['fastRequested']
assert ref['bitmap'] and candidate['bitmap']
assert ref['retire']=='1' and candidate['retire']=='1'
assert ref['wideBundle']=='0' and candidate['wideBundle']=='1'
assert ref['coreCommit']==candidate['coreCommit'] and ref['browser']==candidate['browser']
assert ref['scene']==candidate['scene'] and ref['startLandscape']==candidate['startLandscape']
assert ref['final']['worldSeed']==candidate['final']['worldSeed']
assert all(d['elapsed']>=69940 and not d['errors'] and not d['failedResponses'] for d in (ref,candidate))
def image_checks(a,b):
 return {'coreExact':a['core']==b['core'],'picksExact':a['points']==b['points'],
         'groundExact':a['ground']==b['ground'],'canvasExact':a['screen']==b['screen'],
         'waterExact':a['wet']==b['wet'],'waterCount':len(a['wet'] or [])}
def material(d):
 rows=d['materials']
 assert rows
 return {'activeCapacity':rows[-1]['capacity'],'framesMeasured':len(rows),
         'peakLogicalBytes':max(x['bytes'] for x in rows),
         'maxActualVisible':max(x['chunks'] for x in rows),
         'materialCreations':sum(x['creates'] for x in rows)}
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
         'retiredMaterials':d['retireCount'],'materials':material(d),'wetSyncs':len(d['wetSync']),'worldLive':d['worldLive'],'worldProof':d['worldProof'],'motionPace':d['motionPace'],'fieldSnapshotStats':d['fieldSnapshotStats'],'arraySurface':d['arraySurface'],'arrayCounts':d['arrayCounts'],'wetSyncMsSum':round(sum(x[2] for x in d['wetSync']),1),'wetPixelsInSyncCalls':sum(x[1] for x in d['wetSync']),'eligibleTimingGoals':s['actualRedrawGapP95']<=50 and s['actualDrawHz']>=30}
fixed={key:image_checks(ref['frozen'][key],candidate['frozen'][key]) for key in ('portrait','landscape','nearPortrait','nearLandscape')}
r={'scene':ref['scene'],'initialLandscape':ref['startLandscape'],'baseline':perf(ref),'candidate':perf(candidate),
   'sameSceneChecks':fixed,'finalWorldMinutes':[ref['final']['minute'],candidate['final']['minute']],
   'fixedWorker':{a['wideBundle']:{k:{'timeout':bool(v['worker'].get('timeout')),'ready':v['worker']['ready'],'bytes':v['worker']['readyBytes']} for k,v in a['frozen'].items()} for a in (ref,candidate)},
   'knownScope': '70s native touch from .88, two rotations, same cap224/wet canonical. Both resident world vertices. Same compact canopy, soft rock, camera update, Core, texture array and exact index on both. Only candidate coalesces independent terrain-ready redraw requests with actual immediate paints; same Core, timer intervals, and immediate input. No 605s or G02 acceptance.'}
(p/'zoom-comparison.json').write_text(json.dumps(r,indent=2))
print(r)
assert all(all(x[k] for k in ('coreExact','picksExact','groundExact','waterExact')) for x in fixed.values()),'fixed Core, geometry or wet regression'
if r['scene']=='coast':assert sum(x['waterCount'] for x in fixed.values())>0,'wet fixture did not cover water'
for k in fixed:
 a,b=ref['frozen'][k]['trees'],candidate['frozen'][k]['trees']
 assert a['anchors']==b['anchors'] and a['otherAnchors']==b['otherAnchors'],'canopy root/species or picking marker moved'
 assert a['softened']==b['softened'] and a['sizes']==b['sizes'],'periodic timing changed tree display'
 assert fixed[k]['canvasExact'],'stationary canvas changed'
 if k.startswith('near'):
  assert fixed[k]['canvasExact'] and not b['softened'] and a['sizes']==b['sizes'],'near canopy changed'
if r['scene']=='valley':
 assert all(candidate['frozen'][k]['trees']['softened'] for k in ('portrait','landscape')),'candidate did not show far effect'
 assert all(ref['frozen'][k]['trees']['softened'] for k in ('portrait','landscape')),'reference missing art candidate'

assert candidate['guarded']>0 and candidate['fallback']>0 and candidate['guardedOnExactlyOneDraw'],'long run did not cover both routes'

assert all(d['workerEnd']['qaPeakPending']<=3 and d['workerEnd']['qaPeakQueueBytes']<=24*1024*1024 for d in (ref,candidate))
assert candidate['motionPace']['scheduled']>0 and candidate['motionPace']['usedByEarlierDraw']+candidate['motionPace']['queuedTogether']>0,'no ready redraw coalesced'
assert ref['motionPace']['notifies']>0 and ref['motionPace']['scheduled']==0
assert not any(x['worker'].get('timeout',False) for x in candidate['frozen'].values()),'fixed candidate not settled'
assert not candidate['workerEnd'].get('timeout',False),'moving candidate did not drain at end'

assert r['baseline']['materials']['activeCapacity']==r['candidate']['materials']['activeCapacity']==224
assert ref['offscreenParts']==candidate['offscreenParts']==0
assert ref['arrayCounts']['groups']>0
assert candidate['arrayCounts']['groups']>0 and candidate['arrayCounts']['calls']<candidate['arrayCounts']['oldExpectedCalls']
assert ref['arraySurface'] and candidate['arraySurface']
assert ref['fieldSnapshotStats']['hits']>ref['fieldSnapshotStats']['built']>0
assert candidate['fieldSnapshotStats']['hits']>candidate['fieldSnapshotStats']['built']>0
assert candidate['arrayCounts']['bytes']<=224*80*80*4 and ref['arrayCounts']['bytes']<=224*80*80*4
assert candidate['worldLive']['peakBytes']<=4*1024*1024
assert len(candidate['worldProof'])>=2 and all(x['ok'] and x['covered']>0 and x['changed']==x['alpha']==0 for x in candidate['worldProof']),'actual blend group changed RGBA'
if r['scene']=='coast':assert r['baseline']['wetSyncs']>0 and r['candidate']['wetSyncs']>0
assert r['candidate']['materials']['peakLogicalBytes']<=224*80*80*4
