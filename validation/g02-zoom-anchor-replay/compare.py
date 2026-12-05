"""Exact native-command equivalence, not device-speed evidence."""
import json
from pathlib import Path
root=Path('results')
a,b=[json.loads((root/f'soak-load-{p}-{m}.json').read_text())['observations'][0] for p,m in [(1,0),(2,1)]]
tol=1e-9
def equivalent(x,y):
 if isinstance(x,(int,float)) and not isinstance(x,bool):
  return isinstance(y,(int,float)) and abs(x-y)<=tol
 if isinstance(x,list):
  return isinstance(y,list) and len(x)==len(y) and all(equivalent(i,j) for i,j in zip(x,y))
 if isinstance(x,dict):
  return isinstance(y,dict) and x.keys()==y.keys() and all(equivalent(x[k],y[k]) for k in x)
 return x==y
assert len(a['frames'])==len(b['frames'])
assert sum(b['summary'][x] for x in ['fastPath'])>0
assert a['ledger']==b['ledger'],'A/B Core windows must match at start, each crossing, and end'
def prove_unchanged(d):
 ledger=d['ledger']
 seen={}
 validated=0
 for prev,event in zip(ledger,ledger[1:]):
  common=set(prev['chunks']).intersection(event['chunks'])
  assert common,'neighboring windows must overlap'
  validated+=len(common)
 for event in ledger:
  for pos,sha in event['chunks'].items():
   assert pos not in seen or seen[pos]==sha,(event['n'],pos)
   seen[pos]=sha
 start,end=ledger[0]['center'],ledger[-1]['center']
 if start==end:
  assert d['summary']['sameCore'],'unchanged camera center requires identical Core terrain at exit'
 else:
  assert d['summary']['site']=='coast' and start==[-34,31] and end==[-33,31],(start,end)
 return validated
unchanged=min(prove_unchanged(a),prove_unchanged(b))
assert a['final']['core']==b['final']['core']
assert a['final']['status']==b['final']['status']
assert len(a['bank'])==len(b['bank'])
record={
 'scene':a['summary']['site'],
 'commands':len(a['frames']),
 'guarded':b['summary']['fastPath'],
 'totalDraws':[a['summary']['actualDraws'],b['summary']['actualDraws']],
 'cameraOrPickingMismatch':[f['n'] for f,g in zip(a['frames'],b['frames']) if f['command']!=g['command'] or not equivalent(f['state'],g['state'])],
 'finalMapExact':a['final']['shot']['map']==b['final']['shot']['map'],
 'finalCanvasExact':a['final']['shot']['shot']==b['final']['shot']['shot'],
 'coreOverlappingChunkComparisons':unchanged,
 'terrainWindowCenters':[x['center'] for x in a['ledger']],
 'coastSamples':sum(len(z['rows']) for z in a['bank']),
 'waterMismatchAt':[x['n'] for x,y in zip(a['bank'],b['bank']) if x!=y],
 'guardedOnExactlyOneDraw':all(z.get('draws')==1 for z in b['final']['anchors'] if z.get('fast')),
 'fallbackPresent':any(not z.get('fast') for z in b['final']['anchors']),
}
assert record['scene']!='coast' or record['coastSamples']>0
(root/'pinch-replay-comparison.json').write_text(json.dumps(record,indent=2))
print(record)
assert not record['cameraOrPickingMismatch'], record
assert not record['waterMismatchAt'], record
assert record['finalMapExact'] and record['finalCanvasExact'] and record['guardedOnExactlyOneDraw'] and record['fallbackPresent'], record
