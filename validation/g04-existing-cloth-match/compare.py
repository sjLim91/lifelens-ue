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
from statistics import median
from math import dist
meta={n:json.loads((root/(n+'.json')).read_text()) for n in ('native','earth')}
assert meta['native']==meta['earth'],'basic fabric shade affected bones or pivots'
native,earth=[load(root/(k+'-basic.png')) for k in ('native','earth')]
w1,w2=[load(root/(k+'-woven.png')) for k in ('native','earth')]
assert w1==w2,'real woven wrap changed'
legacy=load(root/'existing-field-male.png',expected=(1248,896))
assert len(native)==len(earth)==896
alpha=changed=outside=0
for row0,row1 in zip(native,earth):
 for i in range(0,len(row0),4):
  alpha+=row0[i+3]!=row1[i+3]
  rgb=max(abs(row0[i+j]-row1[i+j]) for j in range(3))
  if rgb>5 and min(row0[i+3],row1[i+3])>=128:changed+=1
def rgb(a,cell,col=8):
 points=[]
 for y in range(44,57):
  for x in range(44,53):
   i=(col*96+x)*4;r,g,b,k=a[cell*112+y][i:i+4]
   if k>=245:points.append([r,g,b])
 assert len(points)>35
 return [median(p[i] for p in points) for i in range(3)]
rows=[]
for i in (0,4):
 origin,basic,new=rgb(legacy,i),rgb(native,i),rgb(earth,i)
 rows.append({'row':i,'existing':origin,'native':basic,'earth':new,'nativeDist':dist(origin,basic),'earthDist':dist(origin,new)})
summary={'alphaChanges':alpha,'basicColorDiffPixels':changed,'sameWovenRGBA':True,'clothingAndBoneTransformSame':True,'rows':rows}
(root/'cloth-comparison.json').write_text(json.dumps(summary,indent=2))
print('G04_ATLAS_CLOTH_MATCH '+json.dumps(summary))
assert alpha==0 and changed>10000
assert all(x['earthDist']<x['nativeDist']*.68 for x in rows),'earth cloth is not materially closer to the authored old palette'
