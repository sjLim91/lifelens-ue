"""Compare the exact decoded atlas outputs from the two native actor renders."""
import json,struct,zlib
from pathlib import Path
root=Path('results')
def load(path):
 b=path.read_bytes()
 assert b[:8]==b'\x89PNG\r\n\x1a\n'
 i=8;d=[]
 while i+12<=len(b):
  k,tag=struct.unpack_from('>I4s',b,i); a=b[i+8:i+8+k];i+=12+k
  if tag==b'IHDR':
   w,h,depth,color,comp,filt,inter=struct.unpack('>IIBBBBB',a)
   assert (w,h,depth,color,comp,filt,inter)==(192,896,8,6,0,0,0),(w,h,depth,color)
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
meta={n:json.loads((root/(n+'.json')).read_text()) for n in ('original','swept')}
assert meta['original']['id']==meta['swept']['id']
rows0,rows1=[meta[k]['rows'] for k in ('original','swept')]
assert len(rows0)==len(rows1)==16
def stable(spec):return {k:v for k,v in spec.items() if k not in ('hairRect','hairClearance')}
assert all(stable(a)==stable(b) for a,b in zip(rows0,rows1)),'resident ID, clip, pose, bones, or drawing pivot differ'
a,b=[load(root/(s+'-sleep.png')) for s in ('original','swept')]
samples=[]
for x,y in zip(rows0,rows1):
 left,top,right,bottom=[fn(x['hairRect'][i],y['hairRect'][i])+d for i,(fn,d) in enumerate([(min,-2),(min,-2),(max,2),(max,2)])]
 r,c=x['row'],x['col']; silhouette=outside=edge=visible=0
 for v in range(112):
  for u in range(96):
   q=r*112+v;j=(c*96+u)*4
   old,new=a[q][j+3],b[q][j+3]
   boundary=(old>=128)!=(new>=128)
   if not (left<=u+.5<=right and top<=v+.5<=bottom):
    outside+=boundary or (min(old,new)>=128 and max(abs(a[q][j+k]-b[q][j+k]) for k in range(3))>5)
   silhouette+=boundary
   visible+=old>=128
   if u in (0,95) or v in (0,111):edge+=max(old,new)>=128
 samples.append({**{k:x[k] for k in ('seed','minute','yaw','row','col','resting','support')},'silhouette':silhouette,'outsideHead':outside,'clearance':[x['hairClearance'],y['hairClearance']],'edge':edge,'visible':visible})
(root/'compare.json').write_text(json.dumps(samples,indent=2))
summary={'poses':len(samples),'visible':sum(x['silhouette']>=4 for x in samples),
 'restingVisible':sum(x['silhouette']>=4 and x['resting'] for x in samples),
 'minHeadDiff':min(x['silhouette'] for x in samples),'maxHeadDiff':max(x['silhouette'] for x in samples),
 'outsideHead':sum(x['outsideHead'] for x in samples),'edge':sum(x['edge'] for x in samples),
 'minBody':min(x['visible'] for x in samples),
 'terrainGapRange':[[min(r['clearance'][i]['minGround'] for r in samples),max(r['clearance'][i]['minGround'] for r in samples)] for i in (0,1)],
 'mostAdditionalBelowTerrain':max(r['clearance'][1]['groundContact']-r['clearance'][0]['groundContact'] for r in samples)}
print('G04_NATIVE_SLEEP_COMPARE '+json.dumps(summary))
assert summary['poses']==16 and summary['minBody']>100 and summary['outsideHead']==0
assert summary['edge']==0,'body/hair reaches crop edge'
assert summary['mostAdditionalBelowTerrain']<=8,'additional new hair penetrates actual terrain'
assert summary['restingVisible']>=4,'less than half the supported resting views show a distinctive hair silhouette'
