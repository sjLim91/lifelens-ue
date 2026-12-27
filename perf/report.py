from pathlib import Path
import json,statistics
d={}
for k in ['stock','candidate']:
 r=json.loads(Path('results/'+k+'.json').read_text()); c=r['captures'][0];p=c['performance'];t=sorted(p['frameRawMs']); check=lambda q:t[int(q*(len(t)-1))]
 assert r['errors']==[] and r['viewport']=={'width':412,'height':915} and c['seed']=='18' and c['center']==[-6,14]
 assert p['durationMs']>=600000 and p['lastMinute']>p['firstMinute'] and len(p['sizes'])>=38 and p['frameCount']==len(t)
 d[k]={'frameMs':{str(q):check(q) for q in (.5,.95,.99)},'realMs':p['durationMs'],'presentations':p['drawCount'],'callbacks':p['frameCount'],'actualMinutes':[p['firstMinute'],p['lastMinute']],'heapSamples':len(p['sizes']),'heapPeakBytes':max([x['jsHeapBytes'] for x in p['sizes'] if x['jsHeapBytes'] is not None] or [None]),'errors':r['errors'],'mobileTargetObserved':check(.95)<=50}
Path('results/summary.json').write_text(json.dumps(d,indent=2)); print(json.dumps(d))
