from pathlib import Path
import json
from collections import Counter
p=Path('results')
t=json.loads((p/'chrome-timeline.json').read_text())
runtime=json.loads((p/'soak-timeline.json').read_text())
events=t['traceEvents']
assert len(events)>500 and runtime['orientationSwaps']==2
threads={}
proc={}
for e in events:
 if e.get('ph')!='M':continue
 if e['name']=='thread_name':threads[(e['pid'],e['tid'])]=e['args']['name']
 if e['name']=='process_name':proc[e['pid']]=e['args']['name']
keys=Counter()
duration=Counter()
occurs=Counter()
samples=[]
relevance=('draw','gpu','raster','composite','compositor','picture','upload','transfer','paint','functioncall','timerfire','wasm','dispatch','touch','frame')
for e in events:
 if e.get('ph')!='X' or not isinstance(e.get('dur'),(int,float)) or e['dur']<0:continue
 name=e['name']
 if not any(k in name.lower() for k in relevance):continue
 who=(proc.get(e['pid'],'?'),threads.get((e['pid'],e['tid']),'?'),name)
 duration[who]+=e['dur'];occurs[who]+=1
 keys[(who[0],who[1])]+=1
 samples.append((e['dur'],who,e.get('ts'),e.get('cat')))
def row(key):
 return {'process':key[0],'thread':key[1],'event':key[2],'sumInclusiveMs':round(duration[key]/1000,2),'n':occurs[key]}
summary={'event':'G02_CHROMIUM_TIMELINE','scene':runtime['scene'],'events':len(events),'scope':'42s trusted touch and two rotations. Inclusive totals can overlap or nest; Chromium software trace is not an actual phone or GPU benchmark.',
 'distinctThreadGroups':[list(k)+[v] for k,v in keys.most_common(24)],
 'topPerEvent':[row(k) for k,v in duration.most_common(34)],
 'longestTyped':[{'ms':round(d/1000,2),'process':k[0],'thread':k[1],'event':k[2],'ts':t,'category':cat} for d,k,t,cat in sorted(samples,key=lambda x:x[0],reverse=True)[:20]]}
(p/'timeline-summary.json').write_text(json.dumps(summary,indent=2))
print(json.dumps(summary))

from collections import defaultdict
from math import ceil
named=json.loads((p/'named-timeline-spans.json').read_text())
starts=[e for e in events if e.get('name')=='LIFELENS_NATIVE_INPUT_ZERO' and e.get('ts') is not None]
assert starts,'same-browser performance mark is missing'
clock=min(e['ts'] for e in starts)
orig=named['qaClockStart']
spans=named['spans']
by=defaultdict(list)
parts=[]
for name,a,b,*tail in spans:
 if b<a:continue
 by[name].append(b-a)
 parts.append((name,clock+(a-orig)*1000,clock+(b-orig)*1000))
def percentile(seq,p):
 a=sorted(seq)
 return round(a[max(0,ceil(p*len(a))-1)],2)
assert all(by[k] for k in ('CoreAdvance','CoreObservationRefresh','FieldComplete','DryBitmapTransfer','GroundPaint'))
summary={'event':'G02_NAMED_MAIN_STAGE','scene':runtime['scene'],'spans':len(spans),
 'stageMs':{k:{'n':len(v),'max':round(max(v),2),'p50':percentile(v,0.5),'p95':percentile(v,.95)} for k,v in by.items()},
 'longTimers':[],'scope':'Named JS timing on actual input, matched to Chrome trace by user_timing mark. Ranges overlap; not GPU execution time.'}
timers=[e for e in events if e.get('name')=='TimerFire' and e.get('ph')=='X' and e.get('dur',0)>100000 and threads.get((e['pid'],e['tid']))=='CrRendererMain']
for t in sorted(timers,key=lambda e:e['dur'],reverse=True)[:12]:
 overlaps=Counter()
 for name,a,b in parts:
  dt=max(0,min(b,t['ts']+t['dur'])-max(a,t['ts']))
  if dt:overlaps[name]+=dt
 summary['longTimers'].append({'ms':round(t['dur']/1000,2),'overlaps':{k:round(v/1000,2) for k,v in overlaps.most_common()}})
(p/'named-stage-summary.json').write_text(json.dumps(summary,indent=2))
print(json.dumps(summary))
