from pathlib import Path
import json,math,statistics
def load(p):
 return json.loads(Path(p).read_text())
def summarize(directory):
 w=load(directory+'/fast-g02-zoom-geometry-local.json')
 s=load(directory+'/shadow-g02-zoom-geometry-local.json')
 out=[]
 for label in ['ridge','valley','water']:
  b,c=[next(x for x in w['entries'] if x['label']==label and x['variant']==v) for v in ['baseline','fast']]
  sh=next(x for x in s['entries'] if x['label']==label)
  def stats(t):
   rows=t['rows']; ms=[r['ms'] for r in rows]
   return {'medianMs':round(statistics.median(ms),2),'p95Ms':round(sorted(ms)[math.ceil(.95*len(ms))-1],2),'maxMs':round(max(ms),2),'singleDraw':sum(r['draws']==1 for r in rows)}
  sig=lambda r:(r['before'],r['dx'],r['dz'],r['anchor'])
  out.append({'scene':label,'baseline':stats(b),'candidate':stats(c),'shadowQualified':sum(bool(x.get('prediction')) for x in sh['rows']),'shadowExact':sum(bool(x.get('prediction') and x['geometryError']==0) for x in sh['rows']),'sameAnchorCount':sum(sig(x)==sig(y) for x,y in zip(b['rows'],c['rows'])),'finalPanDelta':[c['final'][k]-b['final'][k] for k in ('panX','panZ')]})
 return out
aa=load('results/fast-g02-zoom-aa-local.json')['entries']
p=load('ung-evidence/g02-geometry-parity-local.json')
r={'localCache':summarize('ung-evidence'),'localCacheWithCurvatureGuard':summarize('results'),'ridgeBaselineRepeat':[{'run':n['variant'],'finalPanZ':n['final']['panZ'],'anchorsMatchingFirst':sum((a['dx'],a['dz'])==(b['dx'],b['dz']) for a,b in zip(aa[0]['rows'],n['rows']))} for n in aa], 'stillParity':[{'scene':j['scene'],'zoom':j['label'],'picks':j['picks'],'scenery':j['scenery'],'ground':j['ground'],'image':j['image']} for j in p['entries'] if j['kind']=='candidate']}
print(json.dumps(r,indent=2,ensure_ascii=False))
