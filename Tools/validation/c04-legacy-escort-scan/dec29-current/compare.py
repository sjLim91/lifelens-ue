from pathlib import Path
import hashlib,json,subprocess,time,sys
D=Path(__file__).resolve().parent
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
prev=json.loads((D/'merge12-results.json').read_text())
cases=[(r['file'],r['advance'],r) for r in prev]
# Explicitly test a genuine v4 founder input and restored replay across first-day, weather and 7-day boundaries.
cases.extend([('native_2041_v4.bin',m,None) for m in (0,1,1440,10080)])
out=[]
for n,t,r in cases:
  p=D/'inputs'/n; q={'file':n,'bytes':p.stat().st_size,'input_sha256':sha(p),'minutes':t}
  if r: assert q['input_sha256']==r['source'],q
  for arm in ('stock','candidate'):
    tmp=D/(arm+'.out.bin')
    # Bench argument count=0: never generate/retime input population here.
    start=time.monotonic()
    proc=subprocess.run([str(D/arm),str(p),'0','1',str(tmp),str(t)],capture_output=True,text=True)
    q[arm]={'sha256':sha(tmp) if proc.returncode==0 else '', 'elapsed_seconds':round(time.monotonic()-start,4),'exit':proc.returncode,'stdout':proc.stdout.strip(),'stderr':proc.stderr.strip()}
    if arm=='stock' and proc.returncode==0:
      dest=D/'native-outputs';dest.mkdir(exist_ok=True);(dest/f'{n}.{t}.bin').write_bytes(tmp.read_bytes())
  q['matched']=q['stock']['exit']==q['candidate']['exit']==0 and q['stock']['sha256']==q['candidate']['sha256']
  if r:q['prev_reference_equal']=q['stock']['sha256']==r['stock']
  out.append(q)
  (D/'comparison.json').write_text(json.dumps(out,indent=1))
  print(n,t,q['matched'],flush=True)
  if not q['matched']:sys.exit(3)
print(f'{len(out)}/{len(cases)} same bytes; prior product outputs matched in {sum(x.get("prev_reference_equal",False) for x in out)}/{len(prev)}',flush=True)
