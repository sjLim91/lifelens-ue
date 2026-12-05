from pathlib import Path
import json, struct, zlib
p=Path('results')
a,b=[json.loads((p/f'soak-style-{i}.json').read_text()) for i in (0,1)]
def read(path):
 f=path.read_bytes();i=8;parts=[]
 while i<len(f):
  n=int.from_bytes(f[i:i+4],'big');tag=f[i+4:i+8];d=f[i+8:i+8+n];i+=n+12
  if tag==b'IHDR':w,h,bits,color,_,_,interlace=struct.unpack('>IIBBBBB',d)
  if tag==b'IDAT':parts.append(d)
 assert bits==8 and color in (2,6) and interlace==0
 c=3 if color==2 else 4;s=w*c;raw=zlib.decompress(b''.join(parts));rows=[]
 prev=bytearray(s)
 for y in range(h):
  off=y*(s+1);f=raw[off];row=bytearray(raw[off+1:off+1+s])
  if f:
   for x in range(s):
    a=row[x-c] if x>=c else 0;b=prev[x];d=prev[x-c] if x>=c else 0
    if f==1:v=a
    elif f==2:v=b
    elif f==3:v=(a+b)//2
    elif f==4:
     g=a+b-d;aa=abs(g-a);bb=abs(g-b);dd=abs(g-d);v=a if aa<=min(bb,dd) else b if bb<=dd else d
    else:raise ValueError(f)
    row[x]=(row[x]+v)&255
  rows.append(row);prev=row
 return w,h,c,rows
out=[]
for x,y in zip(a['snapshots'],b['snapshots']):
 tag=x['tag'];d=y['direct'];g=d['groundRect']
 da,db=[read(p/f'ground-{i}'/f'page-{tag}.png') for i in (0,1)]
 assert da[:3]==db[:3]
 w,h,c=da[:3];xx,yy,ww,hh=d['rect'];r=d['dpr']
 l=max(0,round(xx*r));t=max(0,round(yy*r))
 rr=min(w,round((xx+ww)*r));bb=min(h,round((yy+hh)*r))
 changed=0;maxChannel=0;rgbTotal=0
 for j in range(t,bb):
  ar,br=da[3][j],db[3][j]
  if ar==br:continue
  for i in range(l*c,rr*c,c):
   if ar[i:i+c]!=br[i:i+c]:
    changed+=1
    ds=[abs(ar[i+k]-br[i+k]) for k in range(c)]
    maxChannel=max(maxChannel,*ds);rgbTotal+=sum(ds)
 out.append({'tag':tag,'same':{k:x[k]==y[k] for k in ('tag','core','points','ground','wet','center','minute','screen')},
             'protectedExact':x.get('probe')==y.get('probe'),
             'area':(rr-l)*(bb-t),'changed':changed,'maxChannel':maxChannel,'deltaSum':rgbTotal,
             'layoutExact':g is not None and all(abs(a-b)<=.25 for a,b in zip(g,d['rect'])),
             'stats':d['stats'],'pointer':d['pointer']})
(p/'depth-compare.json').write_text(json.dumps(out,indent=2));print(out)
assert len(out)==6
assert all(all(z['same'][k] for k in ('tag','core','points','ground','center','minute')) for z in out)
if a['scene']=='coast':
 assert all(z['same']['wet'] and z['protectedExact'] and z['changed']==0 and not z['layoutExact'] for z in out)
 assert out[-1]['stats'].get('mixedFallback',0)>0
else:
 assert all(z['layoutExact'] and z['area']>0 for z in out), 'layer path not exercised in all dry poses'
 assert out[-1]['stats'].get('skippedMainCopy',0)>0
 assert all(z['changed']==0 for z in out), 'stage screenshot differed'
