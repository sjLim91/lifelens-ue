import hashlib,re,subprocess,sys
from pathlib import Path
def parse(file):
 b=Path(file).read_bytes()
 if b[:8]!=bytes.fromhex('0061736d01000000'): raise ValueError('invalid WASM')
 pos=8;s=[]
 while pos<len(b):
  tag=b[pos];pos+=1;n=0
  for shift in range(0,35,7):
   v=b[pos];pos+=1;n|=(v&127)<<shift
   if not v&128:break
  else:raise ValueError('invalid section size')
  if n>0xffffffff or pos+n>len(b):raise ValueError('truncated section')
  if tag:s.append((tag,b[pos:pos+n]))
  pos+=n
 return b,s
a,sa=parse(sys.argv[1]);b,sb=parse(sys.argv[2])
assert hashlib.sha256(a).hexdigest()=='1445c262ad99e04776ae5020e0f55ab86022eee83547298307b851c28ba42e3c'
assert any(k==10 for k,_ in sa)
print('full binary equal',a==b)
for label,s in [('release',sa),('map-build',sb)]:
 print(label,[(k,len(x),hashlib.sha256(x).hexdigest()) for k,x in s])
if sa!=sb:raise SystemExit('NO_ATTRIBUTION: ordered non-custom WASM sections differ')
wanted={25,81,89,96,107,166,264,270,619,792,793,967,1201,1222,1232};names={}
for row in Path(sys.argv[3]).read_text().splitlines():
 m=re.fullmatch(r'(\d+):([ -~]{1,2500})',row)
 if m and int(m[1]) in wanted:
  k=int(m[1])
  if k in names:raise SystemExit('NO_ATTRIBUTION: duplicate index')
  names[k]=m[2]
if not names.get(81) or names[81] in ('81','<unknown>','?'):raise SystemExit('NO_ATTRIBUTION: #81 is not named')
for k,v in sorted(names.items()):
 print(k,subprocess.run(['c++filt',v],check=True,text=True,capture_output=True).stdout.strip())
