import json,statistics,math
from pathlib import Path
p=Path('results')
s=json.loads((p/'g02-rock-lazy-results.json').read_text())
g=json.loads((p/'fast-g02-rock-lazy-gesture-local.json').read_text())
v=[i for i in s['entries'] if i.get('kind')=='lazy']
def stats(r):
 d=r['rows'];a=sorted(i['ms'] for i in d);pos=math.ceil(len(a)*.95)-1
 return {'scene':r['label'],'mode':r['variant'],'count':len(d),'firstMs':round(d[0]['ms'],2),'p95Ms':round(a[pos],2),'maxMs':round(max(a),2),'maxAnchorCells':round(max((i.get('anchorResidualCells') or 0 for i in d)),4)}
pix=[]
for i in v:
 b=next(z for z in s['entries'] if z.get('kind')=='grain' and z['scene']==i['scene'] and z['z']==i['z'])
 assert b['ground']==i['ground']
 pix.append({'scene':i['scene'],'zoom':i['z'],'settledWaitAndProbeMs':round(i['settledMs'],2),'sameFinalGround':True,'sameFinalCanvas':b['hash']==i['hash'],'samples':i['samples'],'maximumObservedSliceMs':round(max(i['slices'].get('jobs') or [0]),2),'paintedOrSkippedCache':i['slices'].get('ready')})
d={'productCommit':s['productCommit'],'coreCommit':s['coreCommit'],'browser':s['browser'],'errors':s['errors']+g['errors'],'failedResponses':s['failedResponses']+g['failedResponses'],'pixels':pix,'zoom':[stats(r) for r in g['entries']],'cancellation':[r for r in s['entries'] if r.get('kind')=='zoom-out-cancel']}
print(json.dumps(d,ensure_ascii=False,indent=2))
