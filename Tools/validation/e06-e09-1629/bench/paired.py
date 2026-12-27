import os,sys,time,hashlib,itertools,json,subprocess,statistics as stats
from pathlib import Path
variants=("base","new")
cpu=min(os.sched_getaffinity(0));os.sched_setaffinity(0,{cpu})
def run(a,wide,at,timed=True):
 out="results/"+a+"-%d-%d.bin"%(wide,at)
 p=subprocess.run(["./bench-"+a,"seed.bin",str(wide),str(at),out],capture_output=True,text=True,check=True)
 cols=p.stdout.strip().split();assert int(cols[0])==4242001 and int(cols[1])==at+5+2880*5
 return {"variant":a,"cpu_ms":float(cols[7]),"wall_ms":float(cols[8]),"sha":hashlib.sha256(Path(out).read_bytes()).hexdigest(),"line":p.stdout.strip(),"load":os.getloadavg()}
for wide,at in [(1,103680),(1,1440),(0,103680),(0,1440)]:
 warm=[run(a,wide,at) for a in variants];assert warm[0]["sha"]==warm[1]["sha"]
 for i in range(8):
  order=variants if i%2==0 else variants[::-1]
  r=[run(a,wide,at) for a in order];assert r[0]["sha"]==r[1]["sha"]
  print(json.dumps({"pair":i,"pin":cpu,"threads":1,"chunksWide":wide,"minute":at,"rows":r}),flush=True)
