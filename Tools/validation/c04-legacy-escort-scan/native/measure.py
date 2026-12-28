import os,sys,subprocess,pathlib,json,hashlib,statistics,time
from pathlib import Path
B=Path(__file__).resolve().parent
aff=sorted(os.sched_getaffinity(0));os.sched_setaffinity(0,{aff[0]})
data={'founder':Path('/tmp/c05-diagonal/initial.bin'),'natural':B/'natural-m805680.bin','control':Path('/tmp/c05-diagonal/initial.bin')}
records=[];start=time.monotonic()
def run(arm,label,n,rep,probe,extra=0):
 p=B/(f'{arm}.out.bin');q=subprocess.run([str(B/('bench.'+arm)),str(data[label]),str(n),str(rep),str(p),str(extra)],capture_output=True,text=True)
 if q.returncode:raise RuntimeError((arm,label,n,rep,q.stderr[:1500],q.stdout[:1500]))
 count,size,micros,sizeAfter,delta=q.stdout.strip().split(','); assert int(delta)==extra
 raw=p.read_bytes();return {'arm':arm,'label':label,'count':int(count),'bytes':int(size),'us':float(micros),'resultBytes':int(sizeAfter),'resultSha':hashlib.sha256(raw).hexdigest(),'extra':extra,'repeat':rep,'pair':probe}
for label,n,rep in [('founder',0,80),('natural',0,10),('control',32,45),('control',128,30),('control',512,8),('control',1536,3),('control',3072,1)]:
 pairs=9;rows=[]
 for i in range(pairs):
  arms=['stock','candidate'] if i%2==0 else ['candidate','stock']
  a,b=[run(arm,label,n,rep,i)for arm in arms];assert a['resultSha']==b['resultSha'] and a['bytes']==b['bytes']
  rows.extend([a,b]);records.extend([a,b])
 by={arm:[r['us'] for r in rows if r['arm']==arm] for arm in ['stock','candidate']}
 print(label,n,'size',rows[0]['bytes'],'median',*[round(statistics.median(v),2)for v in by.values()],'range',*[[round(min(v),2),round(max(v),2)]for v in by.values()],'pairedWin',sum(s>c for s,c in zip(by['stock'],by['candidate'])),flush=True)
 (B/'benchmark.json').write_text(json.dumps({'unit':'CPU-affined elapsed microseconds per in-memory restore; median over independent processes, not WASM/FPS','cpu':aff[0],'elapsed':time.monotonic()-start,'records':records}))
for label,n,extra in [('founder',0,1),('founder',0,60),('founder',0,1440),('natural',0,1),('natural',0,60),('control',128,1)]:
 a,b=[run(arm,label,n,1,'advance',extra)for arm in ['stock','candidate']];assert a['resultSha']==b['resultSha'];records.extend([a,b]);print('advance',label,n,extra,a['resultBytes'],a['resultSha'],flush=True)
(B/'benchmark.json').write_text(json.dumps({'unit':'CPU-affined elapsed microseconds per in-memory restore; median over independent processes, not WASM/FPS','cpu':aff[0],'elapsed':time.monotonic()-start,'records':records}))
