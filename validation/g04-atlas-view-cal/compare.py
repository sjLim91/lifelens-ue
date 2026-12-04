"""Compare the exact decoded atlas outputs from the two native actor renders."""
import json,struct,zlib
from pathlib import Path
root=Path('results')
def load(path,expected=(864,896)):
 b=path.read_bytes()
 assert b[:8]==b'\x89PNG\r\n\x1a\n'
 i=8;d=[]
 while i+12<=len(b):
  k,tag=struct.unpack_from('>I4s',b,i); a=b[i+8:i+8+k];i+=12+k
  if tag==b'IHDR':
   w,h,depth,color,comp,filt,inter=struct.unpack('>IIBBBBB',a)
   assert (w,h,depth,color,comp,filt,inter)==(*expected,8,6,0,0,0),(w,h,depth,color)
  if tag==b'IDAT':d.append(a)
  if tag==b'IEND':break
 raw=zlib.decompress(b''.join(d)); out=[];p=0; prev=bytearray(w*4)
 assert len(raw)==h*(w*4+1)
 for y in range(h):
  f=raw[p];p+=1; row=bytearray(raw[p:p+w*4]);p+=w*4
  assert f in range(5)
  if f:
   for k,v in enumerate(row):
    a=row[k-4] if k>=4 else 0;b=prev[k];c=prev[k-4] if k>=4 else 0
    if f==1:q=a
    elif f==2:q=b
    elif f==3:q=(a+b)//2
    else:
     x=a+b-c
     d0,d1,d2=abs(x-a),abs(x-b),abs(x-c)
     q=a if d0<=min(d1,d2) else b if d1<=d2 else c
    row[k]=(v+q)&255
  out.append(row);prev=row
 return out
import statistics
old=load(root/'existing-field-male.png',expected=(1248,896))

def overlap(n, r, c, phase):
 i=u=0; edge=bottom=0
 for y in range(42,112):
  a=old[r*112+y];b=n[r*112+y]
  for x in range(96):
   raw=a[(c*96+x)*4+3]>=128
   v=b[(((c+phase)%8)*96+x)*4+3]>=128
   i+=raw and v;u+=raw or v
   if v:bottom=y
   if y==111 or x in (0,95):edge+=v
 return i/u,bottom,edge
def group(n):
 chosen=[]
 for phase in range(8):
  s=[overlap(n,r,c,phase) for r in range(8) for c in range(8)]
  chosen.append({'phaseOffset':phase,'mean':statistics.mean(x[0] for x in s),'min':min(x[0] for x in s),'bottom':[min(x[1] for x in s),max(x[1] for x in s)],'clipped':sum(x[2] for x in s)})
 return {'nominal':chosen[0],'bestPhase':max(chosen,key=lambda x:x['mean'])}
meta=json.loads((root/'earth.json').read_text()); assert meta['stage']['contacts']>=10
angles=[14.574,28,40]
data={'views':{angle:{method:group(load(root/f'earth-{method}-{i}.png',expected=(768,896))) for method in ('direct','live')} for i,angle in enumerate(angles)},'stage':meta['stage']}
data['kneeMaximum']={k:max(max(r['kneeFlexion']) for r in meta['rows'] if r['mode']==k) for k in ('direct','live')}
(root/'gait-comparison.json').write_text(json.dumps(data,indent=2))
print('G04_ALT_PITCH '+json.dumps(data))
assert all(x['nominal']['clipped']==0 for view in data['views'].values() for x in view.values())
