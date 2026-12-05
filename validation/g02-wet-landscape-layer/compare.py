"""Independent decoded RGBA for the mapped terrain, not an app screenshot hash alone."""
from pathlib import Path
from itertools import combinations
import json,struct,zlib
p=Path('results')
def read(path):
 s=path.read_bytes(); assert s[:8]==b'\x89PNG\r\n\x1a\n'
 off=8; data=[]
 while off<len(s):
  n,k=struct.unpack('>I4s',s[off:off+8]); d=s[off+8:off+n+8];off+=n+12
  if k==b'IHDR':
   w,h,depth,ct,_,__,il=struct.unpack('>IIBBBBB',d)
   assert depth==8 and ct in (2,6) and not il
  if k==b'IDAT':data.append(d)
 raw=zlib.decompress(b''.join(data)); bpp=4 if ct==6 else 3; stride=w*bpp; prev=bytearray(stride); out=bytearray()
 def paeth(a,b,c):
  p=a+b-c;pa,pb,pc=abs(p-a),abs(p-b),abs(p-c)
  return a if pa<=pb and pa<=pc else b if pb<=pc else c
 for y in range(h):
  i=y*(stride+1);t=raw[i];row=bytearray(raw[i+1:i+stride+1])
  for x in range(stride):
   a=row[x-bpp] if x>=bpp else 0;b=prev[x];c=prev[x-bpp] if x>=bpp else 0
   u=0 if t==0 else a if t==1 else b if t==2 else (a+b)//2 if t==3 else paeth(a,b,c)
   row[x]=(row[x]+u)&255
  if bpp==4:out.extend(row)
  else:
   for x in range(0,stride,3):out.extend(row[x:x+3]+b'\xff')
  prev=row
 return w,h,bytes(out)
def diff(a,b):
 w,h,x=a; W,H,y=b;assert (w,h)==(W,H)
 if x==y:return {'pixels':0,'alpha':0,'maxRGBA':[0]*4,'first':[]}
 count=alpha=0; peak=[0]*4; bounds=[w,h,0,0]; ex=[]
 for i in range(0,len(x),4):
  A=x[i:i+4];B=y[i:i+4]
  if A==B:continue
  count+=1; j=i//4;u,v=j%w,j//w
  bounds=[min(bounds[0],u),min(bounds[1],v),max(bounds[2],u),max(bounds[3],v)]
  for k in range(4):peak[k]=max(peak[k],abs(A[k]-B[k]))
  alpha+=A[3]!=B[3]
  if len(ex)<8:ex.append([u,v,list(A),list(B)])
 return {'pixels':count,'alpha':alpha,'maxRGBA':peak,'bounds':bounds,'first':ex}
def end(w):return not w.get('timeout') and not w['busy'] and w['pending']==w['ready']==0
res=[json.loads((p/f'soak-integrated-{i}.json').read_text()) for i in (0,1)]
check={}
for view,tag in [('port','portrait'),('land','landscape')]:
 samples=[(arm,i,v[view]) for arm,r in enumerate(res) for i,v in enumerate(r['points'])]
 # Each runner saves its own mode prefix in the final copied file name.
 layers={(i,j):read(p/'ground'/f'layer-{i}-repeat-{j}-{tag}.png') for i,j,_ in samples}
 pairs=[]
 for (a,i,x),(b,j,y) in combinations(samples,2):
  pairs.append({'pair':[[a,i],[b,j]],'geometry':all(x[k]==y[k] for k in ('core','points','minute','center','zoom','pan')),
   'waterExact':x['wet']==y['wet'],'appExact':x['screen']==y['screen'],'workersEnded':end(x['worker']) and end(y['worker']),
   'layer':diff(layers[a,i],layers[b,j])})
 check[view]=pairs
report={'scope':'Exactly the native benchmark fixed portrait→landscape pose, 3 fresh renderers per mode; raw layer comparison independent of full app hash.','checks':check}
(p/'zoom-comparison.json').write_text(json.dumps(report,indent=2)+'\n')
print({v:[(p['pair'],p['appExact'],p['waterExact'],p['layer']['pixels'],p['layer']['alpha'],p['layer']['maxRGBA']) for p in c] for v,c in check.items()})
assert all(r['workersEnded'] and r['geometry'] and r['waterExact'] and r['appExact'] and r['layer']['pixels']==0 for vals in check.values() for r in vals)
