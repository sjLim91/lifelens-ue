import os,json,statistics as st,hashlib,subprocess
from pathlib import Path
c=min(os.sched_getaffinity(0));os.sched_setaffinity(0,{c})
def run(a,wide,mode,h):
 p=Path('results')/('browsed-%s-%s-%s.bin'%(a,wide,mode));r=subprocess.run(['./hour-'+a,'seed.bin',str(wide),str(mode),str(h),'0',str(p)],text=True,capture_output=True,check=True)
 col=r.stdout.strip().split();return dict(arm=a,sha=hashlib.sha256(p.read_bytes()).hexdigest(),cpu_ms=float(col[col.index('cpuMs')+1]),wall_ms=float(col[col.index('wallMs')+1]),line=r.stdout.strip())
for wide,mode in [(1,0),(0,0),(1,2),(0,2)]:
 for a in ['base','new']:run(a,wide,mode,288)
 for i in range(8):
  order=['base','new'] if i%2==0 else ['new','base']; rows=[run(a,wide,mode,288) for a in order];assert rows[0]['sha']==rows[1]['sha']
  print(json.dumps(dict(pair=i,pin=c,hours=288,wide=wide,mode=mode,rows=rows)),flush=True)
