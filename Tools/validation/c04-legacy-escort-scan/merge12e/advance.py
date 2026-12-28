import json,hashlib,subprocess
from pathlib import Path
D=Path(__file__).resolve().parent;old=D.parent/'inputs';rep=D.parent.parent/'l03-dec28/compatibility-383/rep'
cases=[(f,t) for f in [old/'legacy-solo.bin',old/'legacy-far.bin',old/'legacy-pair.bin',old/'v9-combined-pending.bin',old/'v9-combined-care-settled.bin',rep/'n1-0.bin',rep/'n2-0.bin'] for t in (0,1,60)]
cases+=[(old/'control-1536.bin',0),(old/'control-3072.bin',0),(rep/'n1-0.bin',1440)]
r=[]
for f,t in cases:
 q={'file':f.name,'source':hashlib.sha256(f.read_bytes()).hexdigest(),'advance':t}
 for arm in ['stock','candidate']:
  v=D/(arm+'.bin');proc=subprocess.run([str(D/('bench.'+arm)),str(f),'0','1',str(v),str(t)],text=True,capture_output=True);assert proc.returncode==0,(arm,f,t,proc.stderr)
  q[arm]=hashlib.sha256(v.read_bytes()).hexdigest()
 assert q['stock']==q['candidate'],q;r.append(q)
(D/'results.json').write_text(json.dumps(r,indent=1));print(len(r),'current integration restore+advance byte-identical')
