import json, math
from pathlib import Path
def p95(x):return round(sorted(x)[math.ceil(len(x)*.95)-1],2)
def compute(path):
 r=json.loads(Path(path).read_text())
 for e in r['entries']:
    w=[q['worker'] for q in e['windows'] if q.get('worker')]
    l=e.pop('live');sec=l['elapsed']/1000
    s={
      'elapsedSeconds':round(sec,2), 'appDraws':len(l['draw']), 'appDrawsPerSecond':round(len(l['draw'])/sec,2),
      'frameIntervalP95':p95(l['raf']), 'appDrawP95':p95(l['draw']), 'longTasks':len(l['long']),
      'trustedTouchEvents':sum(1 for a in l['events'] if a[1] and a[2]=='touch'),
      'workerSampleMax':{k:max((d[k] for d in w),default=0) for k in ('applied','stale','pending','ready','maxBytes')},
      'maxLodSkipped':max((x.get('lodSkipped',0) for x in e['windows']),default=0),
      'maxSkippedPx':max((x.get('maxSkippedPx',0) for x in e['windows']),default=0),
    }
    e['summary']=s
 return r
for k in ('ridge','lod'):
 source=Path('results')/f'g02-projected-{k}-live-local.json'
 if source.is_file():
    r=compute(source)
    (Path('g02-live-ridge-delivery')/f'g02-projected-{k}-motion-results.json').write_text(json.dumps(r,separators=(',',':'))+'\n')
    for case in r['entries']: print(case['label'],case['variant'],case['summary'])
