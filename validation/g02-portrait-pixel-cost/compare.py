from pathlib import Path
import json
p=Path('results')
a,b=[json.loads((p/f'soak-integrated-{i}.json').read_text()) for i in (0,1)]
assert a['backing']['dpr']==2 and b['backing']['dpr']==1
assert a['coreCommit']==b['coreCommit'] and a['final']['worldSeed']==b['final']['worldSeed']
assert a['browser']==b['browser'] and a['scene']==b['scene']
assert all(x['elapsed']>=69940 and x['orientationSwaps']==2 for x in (a,b))
assert all(x['offscreenParts']==0 and x['bitmap'] and x['verifiedQueueCaps'] and not x['workerEnd'].get('timeout') for x in (a,b))
fixed={}
for k in ('portrait','landscape'):
 x,y=(z['frozen'][k] for z in (a,b))
 fixed[k]={'core':x['core']==y['core'],'worldPose':all(x[c]==y[c] for c in ('zoom','pan','center','minute')),
           'pickExact':x['points']==y['points'],'wetExact':x['wet']==y['wet'],'wetSamples':[len(v['wet'] or []) for v in (x,y)],
           'groundExact':x['ground']==y['ground'],'screenExact':x['screen']==y['screen'],
           'settled':all(not v['worker'].get('timeout') and v['worker']['ready']==0 and v['worker']['readyBytes']==0 for v in (x,y))}
def chunks(d):
 v=d['coverageSum']; s=d['summary']
 return {'backing':d['backing'],'redrawP95':s['actualRedrawGapP95'],'redrawHz':s['actualDrawHz'],'painted':d['stepCosts']['painted'],
         'plain':d['stepCosts']['stock'],'batches':v['groups'],'pixelsPerBatch':round(v['transferredLogical']/max(1,v['groups'])),
         'backingPixelsPerBatch':round(v['backingTotal']/max(1,v['groups'])),
         'avgBitmapCopyMs':round(sum(z[2]+z[3] for z in d['handoff'])/len(d['handoff']),3)}
r={'scene':a['scene'],'dpr2':chunks(a),'dpr1':chunks(b),'fixed':fixed,
   'knownScope':'Diagnostic only. Browser DPR 2 vs 1 with same camera, code and render policy; no acceptance or lower resolution shipped.'}
(p/'zoom-comparison.json').write_text(json.dumps(r,indent=2))
print(r)
assert all(r[k]['batches']>0 for k in ('dpr1','dpr2'))
assert all(x['core'] and x['worldPose'] and x['settled'] for x in fixed.values())
