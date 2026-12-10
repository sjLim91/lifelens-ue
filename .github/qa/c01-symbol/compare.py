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
# Exact non-custom equality already guarantees identical import signatures,
# calls/tables, and every callee index. Additionally rule out a duplicate raw
# body for the sampled leaf itself.
def uleb(data, at):
 value=0
 for shift in range(0, 35, 7):
  byte=data[at]; at+=1
  if not byte & 128:return (byte<<shift) | value, at
  value|=(byte&127)<<shift
 raise ValueError('invalid ULEB')
def function_imports(data):
 total,at=uleb(data,0); count=0
 for _ in range(total):
  for _ in range(2):
   n,at=uleb(data,at);at+=n
  kind=data[at];at+=1
  if kind==0:
   count+=1;_,at=uleb(data,at)
  elif kind in (1,2):
   if kind==1:
    if data[at] not in (0x70,0x6f):raise ValueError('unsupported reference type')
    at+=1
   flags,at=uleb(data,at)
   if flags not in (0,1,3):raise ValueError('unsupported limits')
   _,at=uleb(data,at)
   if flags&1:_,at=uleb(data,at)
  elif kind==3:
   if data[at] not in (0x7f,0x7e,0x7d,0x7c,0x7b,0x70,0x6f):raise ValueError('unsupported global type')
   at+=2
  else:raise ValueError('unsupported import kind')
 if at!=len(data):raise ValueError('trailing imports')
 return count
def bodies(data):
 total,at=uleb(data,0); out=[]
 for _ in range(total):
  size,at=uleb(data,at)
  if at+size>len(data):raise ValueError('truncated function')
  out.append(data[at:at+size]);at+=size
 if at!=len(data):raise ValueError('trailing function bodies')
 return out
sections=dict(sa); nimp=function_imports(sections[2]); code=bodies(sections[10])
leaf=81-nimp
if not 0<=leaf<len(code) or code.count(code[leaf])!=1:
 raise SystemExit('NO_ATTRIBUTION: #81 raw function body is not unique')
print('FUNCTION_81_UNIQUE_BODY_SHA256',hashlib.sha256(code[leaf]).hexdigest())
print('FUNCTION_IMPORT_COUNT',nimp,'CODE_BODY_COUNT',len(code),'CALLEE_INDEX_TABLE_IDENTICAL')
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
