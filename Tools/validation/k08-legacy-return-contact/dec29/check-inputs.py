import json,subprocess,sys,hashlib
from pathlib import Path
D=Path(__file__).resolve().parent
prior=D.parent.parent/'c04-verify-dec29'/'raw'/'after1716'
p0=json.loads((prior/'comparison.json').read_text())
results=[]
def advance(arm,source,dt,tag):
 out=D/(arm+'-'+tag+'.bin');p=subprocess.run([str(D/arm),str(source),'0','1',str(out),str(dt)],capture_output=True,check=True);return out
for row in p0:
 name,t=row['file'],row['minutes'];src=prior/'inputs'/name; assert hashlib.sha256(src.read_bytes()).hexdigest()==row['input_sha256']
 base=prior/'native-outputs'/(name+'.'+str(t)+'.bin')
 cand=advance('candidate',src,t,'first'); assert base.is_file()
 direct_hash=hashlib.sha256(cand.read_bytes()).hexdigest()
 observed=base.read_bytes()==cand.read_bytes()
 allowed=name=='legacy-far.bin' and t>0
 if not observed and not allowed: raise SystemExit('unexpected diff '+str([name,t]))
 data={'file':name,'minutes':t,'input':row['input_sha256'],'before':hashlib.sha256(base.read_bytes()).hexdigest(),'candidate':direct_hash,'matches_original':observed}
 if name=='legacy-far.bin':
  intermediate=advance('candidate',src,1,'intermediate');
  for delta in (0,1,2,10,59,1439):
   expected=advance('candidate',src,1+delta,'live').read_bytes();split=advance('candidate',intermediate,delta,'resumed').read_bytes()
   assert expected==split,(name,delta)
   data.setdefault('candidate_split',{})[str(delta)]=hashlib.sha256(split).hexdigest()
 results.append(data);(D/'compatibility.json').write_text(json.dumps(results,indent=1))
 print(name,t,'unchanged' if observed else 'expected controlled ownerless return correction',flush=True)
