import json, math, pathlib, sys
def percentile(xs,q=.95):
    return round(sorted(xs)[math.ceil(len(xs)*q)-1],2) if xs else None
def metrics(entry):
    c=entry['capture']
    statuses=[entry['settled'],*entry['observations']]
    stages=[s['stats'] for s in statuses]+[t['stats'] for t in c['ground']]
    worker=[s['worker'] for s in stages if s.get('worker')]
    elapsed=entry['elapsed']/1000
    return dict(seed=entry['seed'],variant=entry['variant'],seconds=round(elapsed,2),
        fixtureHash=entry['coreHash'],minute=[entry['startMinute'],entry['endMinute']],
        viewports=sorted(set(tuple([s['canvas']['width'],s['canvas']['height']]) for s in statuses)),
        buffer=sorted(set(tuple(s['buffer']) for s in statuses)),zoom=sorted(set(round(s['zoom'],3) for s in statuses)),
        inputs=dict(total=len(entry['events']),trusted=sum(e['trusted'] for e in entry['events'])),
        frames=dict(count=len(c['raf'])-1,perSecond=round((len(c['raf'])-1)/elapsed,2),p95=percentile(c['raf'][1:])),
        draws=dict(count=len(c['draw']),perSecond=round(len(c['draw'])/elapsed,2),p95=percentile([d[1] for d in c['draw']])),
        layerP95=dict((k,percentile([a[k] for a in c['layers']])) for k in c['layers'][0]) if c['layers'] else {},
        groundStageP95=percentile([x['ms'] for x in c['ground']]),
        longTasks=dict(count=len(c['long']),p95=percentile([x[1] for x in c['long']])),
        workerSampleMax={k:max(a[k] for a in worker) for k in ['submitted','applied','stale','failed','skipped','pending','ready','maxBytes','readyBytes']} if worker else {},
        workerLast={k:worker[-1][k] for k in ['pending','ready','readyBytes','busy','unavailable']} if worker else {},
        chunkCacheSampleMaxBytes=max(s.get('cachedBytes',0) for s in stages))
for f in sys.argv[1:]:
    r=json.loads(pathlib.Path(f).read_text())
    r=dict(entries=r) if isinstance(r,list) else r
    print(json.dumps(dict((k,r[k]) for k in ['productCommit','coreCommit','browser','errors','failedResponses'] if k in r)|{'metrics':[metrics(e) for e in r['entries']]},indent=2))
