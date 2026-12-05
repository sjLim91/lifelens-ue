from collections import Counter
from pathlib import Path
import json
p=Path('results')
raw=json.loads((p/'cpu-profile.json').read_text())
rows=json.loads((p/'soak-profile.json').read_text())
assert len(raw['samples'])>=1000 and len(raw['samples'])==len(raw['timeDeltas'])
nodes={r['id']:r.get('callFrame',{}) for r in raw['nodes']}
parent={child:r['id'] for r in raw['nodes'] for child in r.get('children',[])}
labels={i:f.get('functionName','') or '<anonymous>' for i,f in nodes.items()}
native=Counter()
self_time=Counter()
inclusive=Counter()
native_examples=Counter()
def group(stack):
 low=[name.lower() for name in stack]
 if 'transferToImageBitmap' in stack:return 'transferToImageBitmap'
 if any('qaflushdrybatch' in n or 'dryarraybatch' in n or 'qacoverage' in n for n in low):return 'native dry terrain'
 if any('wet' in n or 'river' in n or 'water' in n or 'shore' in n for n in low):return 'water paint'
 if any('terrain' in n or 'projectedlayer' in n or 'paintmesh' in n or 'drawground' in n or 'pigment' in n for n in low):return 'other terrain'
 if any('flora' in n or 'canopy' in n or 'scenery' in n for n in low):return 'canopy and artwork'
 if any('resident' in n or 'wildlife' in n or 'facility' in n for n in low):return 'residents and facilities'
 if any('drawworld' in n or 'paintfieldworld' in n or 'render' in n for n in low):return 'other rendering'
 return 'other active JS'
skipped=Counter()
for i,delay in zip(raw['samples'],raw['timeDeltas'],strict=True):
 if delay<=0:continue
 leaf=labels.get(i,'<missing>')
 if leaf in ('(idle)','(program)','(root)','(garbage collector)'):
  skipped[leaf]+=delay;continue
 chain=[]
 q=i
 for _ in range(100):
  if q not in nodes:break
  chain.append(labels[q])
  q=parent.get(q,-1)
 category=group(chain)
 native[category]+=delay
 self_time[(leaf,nodes.get(i,{}).get('lineNumber',-1))]+=delay
 for name in set(chain):
  if not name.startswith('('):inclusive[name]+=delay
 if category in ('native dry terrain','other terrain','transferToImageBitmap'):native_examples[tuple(chain[:7])]+=delay
def ms(n):return round(n/1000,1)
result={'event':'G02_CPU_SAMPLE','scene':rows['scene'],'samples':len(raw['samples']),
 'elapsedSeconds':round(rows['elapsed']/1000,2),'drawsPerSecondDiagnostic':rows['summary']['actualDrawHz'],
 'categoryMs':{k:ms(v) for k,v in native.most_common()},'skippedMs':{k:ms(v) for k,v in skipped.items()},
 'hotSelf':[(k[0],k[1],ms(v)) for k,v in self_time.most_common(18)],
 'hotInclusive':[(k,ms(v)) for k,v in inclusive.most_common(25)],
 'terrainStacks':[(list(k),ms(v)) for k,v in native_examples.most_common(12)],
 'scope':'Actual trusted moving browser in one 40s unminified diagnostic. CDP samples are main thread V8 stacks, not GPU duration. No paired FPS claims.'}
(p/'cpu-analysis.json').write_text(json.dumps(result,indent=2))
print(json.dumps(result))
