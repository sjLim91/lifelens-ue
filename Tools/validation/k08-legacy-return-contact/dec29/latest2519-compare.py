import hashlib,json,subprocess
from pathlib import Path
P=Path(__file__).resolve().parent; data=P.parents[1]/'c04-verify-dec29/raw/after1716/inputs'; sig=lambda b:hashlib.sha256(b).hexdigest()
rows=[]
def advance(arm,source,n,slot):
 dest=P/('latest2519-'+slot+'.bin');subprocess.run([str(P/('latest2519-'+arm)),str(source),'0','1',str(dest),str(n)],check=True,stdout=subprocess.DEVNULL);return dest.read_bytes()
for ref in json.loads((P/'compatibility.json').read_text()):
 n=ref['minutes'];name=ref['file'];origin=data/name;before=advance('stock',origin,n,'before');after=advance('candidate',origin,n,'after')
 same=before==after;assert same==(name!='legacy-far.bin' or n==0)
 rows.append({'file':name,'minutes':n,'input':sig(origin.read_bytes()),'stock':sig(before),'candidate':sig(after),'equal':same})
out={'current_base':'25197181bffd4c9773cf2909caa5a1a287c2b9ef','candidate':'d849337ba029882993c76f8b42a9d230e5451164','controls':rows,'decoupled':[]}
stage=P/'latest2519-intermediate.bin';stage.write_bytes(advance('candidate',data/'legacy-far.bin',1,'temp'))
for k in (0,1,2,10,59,1439):
 direct=advance('candidate',data/'legacy-far.bin',1+k,'live');resumed=advance('candidate',stage,k,'r');assert direct==resumed;out['decoupled'].append([k,sig(direct)])
(P/'latest2519-results.json').write_text(json.dumps(out,indent=2)+'\n');print('native newest P18+I01 A/B:',len(rows),'of which',sum(r['equal'] for r in rows),'identical; expected controlled deltas only; reconverged checkpoints',len(out['decoupled']))
