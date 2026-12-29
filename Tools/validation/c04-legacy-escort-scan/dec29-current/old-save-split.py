from pathlib import Path
import json,hashlib,subprocess
D=Path(__file__).resolve().parent
out=[];H=lambda b:hashlib.sha256(b).hexdigest()
for arm in ('stock','candidate'):
 cmd=D/'after1716'/arm
 def step(p,t,label):
  f=D/('split-'+label+'.bin');subprocess.run([str(cmd),str(p),'0','1',str(f),str(t)],capture_output=True,check=True);return f
 for name in ('legacy-far','legacy-solo','legacy-pair'):
  p=D/'inputs'/(name+'.bin');inter=step(p,1,'inter')
  for delta in (0,1,2,10,59,1439):
   a=step(p,1+delta,'continuous').read_bytes();b=step(inter,delta,'split').read_bytes()
   out.append({'arm':arm,'input':name,'checkpoint_minute_delta':1,'further_minutes':delta,'continuous':H(a),'split':H(b),'continuous_bytes':len(a),'split_bytes':len(b),'same':a==b})
(Path('split-restore.json')).write_text(json.dumps(out,indent=1));print('checks',len(out));print([(r['input'],r['further_minutes'],r['continuous_bytes'],r['split_bytes'])for r in out if r['arm']=='stock' and not r['same']]);assert all((x['continuous'],x['split'])==(y['continuous'],y['split']) for x,y in zip(out[:18],out[18:]))
