import collections,json,re,subprocess
from pathlib import Path
d=json.loads(Path('phase.json').read_text())
p=json.loads(Path('actual.cpuprofile').read_text())
if (d['runtime']!='584ce66e6c01268592ddc7e5936e361141e15228df5120ba7954258b8aa1d046'
 or (d['initial'],d['seed'],d['generationVersion'],d['same'])!=(480,77,4,True)
 or d['origin']!='5236f144ec61fbafe1544c7a300807112cb4e1275e954d24ca02ad7775014fa3'
 or [row['profile'] for row in d['rows']]!=[False,False,True]
 or any(row['digest']!='c1ef0b5806fb2591ccac920738ed8b208538c380c4ad0f5dade349abf7f08c1b'
   or row['events']!='d42ddc0dbab01e61fb0a0d8d67c68399bd05e183a9d845e9e8f79e3aa39e32cf'
   or row['worldMinute']!=43680 or row['actors']!=4 for row in d['rows'])):
 raise SystemExit('NO_DIAGNOSTIC_NAMES: workload differs from public reference')
symbols={}
for row in Path('lifelens_core.js.symbols').read_text().splitlines():
 m=re.fullmatch(r'(\d+):([ -~]{1,2500})',row)
 if m:
  k=int(m[1])
  if k in symbols:raise SystemExit('NO_DIAGNOSTIC_NAMES: duplicate symbol index')
  symbols[k]=m[2]
frames={x['id']:x['callFrame'] for x in p['nodes']}
parents={child:x['id'] for x in p['nodes'] for child in x.get('children',[])}
rx=re.compile(r'wasm-function\[(\d+)\]')
hits=collections.Counter(); chains=collections.Counter(); modules=set()
if len(p['samples'])<2000:raise SystemExit('NO_DIAGNOSTIC_NAMES: insufficient samples')
for node in p['samples']:
 f=frames[node]; m=rx.fullmatch(f['functionName'])
 if not m or not f['url'].startswith('wasm://'):continue
 key=f['url'],f['scriptId']; modules.add(key); k=int(m[1]); hits[k]+=1; chain=[k]
 while node in parents and len(chain)<7:
  node=parents[node]; x=frames[node]; m=rx.fullmatch(x['functionName'])
  if m and (x['url'],x['scriptId'])==key:chain.append(int(m[1]))
 chains[tuple(chain)]+=1
if len(modules)!=1 or not hits:raise SystemExit('NO_DIAGNOSTIC_NAMES: ambiguous WASM module')
def symbol(k):
 v=symbols.get(k)
 return subprocess.run(['c++filt',v],check=True,capture_output=True,text=True).stdout.strip() if v and v not in ('?', '<unknown>', str(k)) else '(unmapped)'
if symbol(hits.most_common(1)[0][0])=='(unmapped)':raise SystemExit('NO_DIAGNOSTIC_NAMES: hottest unresolved')
print('DIAGNOSTIC_BINARY_ONLY; neither public indices nor comparative timing')
print('samples_all',len(p['samples']),'samples_wasm',sum(hits.values()))
for k,c in hits.most_common(10):print('leaf',k,'samples',c,'fraction_of_all',round(c/len(p['samples']),4),symbol(k))
for path,c in chains.most_common(3):print('stack_samples',c,' <- '.join(f'{k}:{symbol(k)}' for k in path))
