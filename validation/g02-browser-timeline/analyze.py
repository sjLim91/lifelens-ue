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
