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
import hashlib,os
meta=json.loads((root/'earth.json').read_text())
sex=os.environ['G04_PACK_SEX']
summary=[]
spec={'gather':['harvest','gatherMineral'],'action':['consume','wash','construct','craft','tend','work','talk','care','teach'],'sleep':['sleep']}
for mode in ('basic','woven'):
 for family,names in spec.items():
  p=root/('earth-'+mode+'-'+family+'.png')
  rows=[x for x in meta['rows'] if x['mode']==mode and x['kind']==family]
  columns=1 if family=='sleep' else 4*len(names)
  assert len(rows)==columns*8 and len({(x['row'],x['col']) for x in rows})==columns*8
  raster=load(p,expected=(96*columns,896))
  minPixels=1e9;edge=0;low=111;high=0
  for row in rows:
   r,c=row['row'],row['col']
   assert abs(row['pin'][0]-48)<1e-6 and abs(row['pin'][1]-(95.4 if sex=='Female' else 95))<1e-6
   assert row['family']==names[c//4]
   occupied=0
   for y in range(112):
    line=raster[r*112+y]
    for x in range(96):
     alpha=line[(c*96+x)*4+3]
     if family=='sleep' and alpha>0 and (x in (0,95) or y in (0,111)):edge+=1
     if alpha>=128:
      occupied+=1
      low=min(low,y);high=max(high,y)
      if family!='sleep' and (x in (0,95) or y in (0,111)):edge+=1
   minPixels=min(minPixels,occupied)
  summary.append({'sex':sex,'clothing':mode,'family':family,'poses':len(rows),'limits':[low,high],'cropPixels':edge,'minOpacityPixels':minPixels,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()})
(root/'other-family-proof.json').write_text(json.dumps(summary,indent=2))
print('G04_OTHER_FAMILY_ASSEMBLY '+json.dumps(summary),flush=True)
assert all(r['cropPixels']==0 and r['minOpacityPixels']>100 for r in summary),'missing or cropped actor frame; no game substitution'
