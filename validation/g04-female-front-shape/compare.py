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
   assert (w,h,depth,color,comp,filt,inter)==(1536,896,8,6,0,0,0),(w,h,depth,color)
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
assert len(rows0)==len(rows1)==256
def stable(spec):return {k:v for k,v in spec.items() if k!='hairRect'}
assert all(stable(a)==stable(b) for a,b in zip(rows0,rows1)),'resident ID, clip, pose, bones, or drawing pivot differ'
tiles={s:{m:load(root/(s+'-'+m+'.png')) for m in ('basic','woven')} for s in ('original','swept')}
comparisons=[]
for spec,after in zip(rows0,rows1):
 x0,y0,x1,y1=[fn(spec['hairRect'][i],after['hairRect'][i])+pad for i,(fn,pad) in enumerate([(min,-2),(min,-2),(max,2),(max,2)])]
 m,r,c=spec['mode'],spec['row'],spec['col']
 a,b=tiles['original'][m],tiles['swept'][m]
 w=tiles['original']['woven'] if m=='basic' else tiles['original']['basic']
 silhouette=lower=colors=outfit=occupied=0
 for y in range(112):
  k=112*r+y
  for x in range(96):
   j=(c*96+x)*4
   aa,ab=a[k][j+3],b[k][j+3]
   occupied+=aa>=128
   shape=(aa>=128)!=(ab>=128)
   rgb=max(abs(a[k][j+t]-b[k][j+t]) for t in range(3))
   silhouette+=shape
   if not (x0<=x+.5<=x1 and y0<=y+.5<=y1):
    lower+=shape
    colors+=rgb>5 and min(aa,ab)>=128
    outfit+=min(aa,w[k][j+3])>=128 and max(abs(a[k][j+t]-w[k][j+t]) for t in range(3))>12
 comparisons.append({**{k:spec[k] for k in ('mode','row','col','clip','phase','yaw')},'headSilhouette':silhouette-lower,'lowerAlpha':lower,'lowerRGB':colors,'outfitDifference':outfit,'visibleBase':occupied})
(root/'compare.json').write_text(json.dumps(comparisons,indent=2))
summary={'poses':len(comparisons),
 'changed':sum(x['headSilhouette']>=4 for x in comparisons),
 'minHeadDiff':min(x['headSilhouette'] for x in comparisons),
 'maxHeadDiff':max(x['headSilhouette'] for x in comparisons),
 'lowerDiff':sum(x['lowerAlpha']+x['lowerRGB'] for x in comparisons),
 'minChosenOutfitDiff':min(x['outfitDifference'] for x in comparisons),
 'minVisible':min(x['visibleBase'] for x in comparisons),
 'sameOriginalBonesPivot':True}
print('G04_WARDROBE_COMPARE '+json.dumps(summary),flush=True)
assert len(comparisons)==256
assert summary['minVisible']>100,'native actor not rendered'
assert summary['minChosenOutfitDiff']>20,'both clothing states must really appear'
assert summary['lowerDiff']==0,'changes extend into wardrobe or feet'
for clip in sorted({x['clip'] for x in comparisons}):
 group=[x for x in comparisons if x['clip']==clip]
 count=sum(x['headSilhouette']>=4 for x in group)
 print('G04_ACTION_HAIR '+json.dumps({'clip':clip,'visiblePairs':count,'pairs':len(group),'minHeadDiff':min(x['headSilhouette'] for x in group)}),flush=True)
 assert count>=32 and len({x['yaw'] for x in group if x['headSilhouette']>=4})>=5,(clip,count,'variant not readable in enough directions at game resolution')
fronts=[]
for clip in sorted({x['clip'] for x in comparisons}):
 frontal=[x for x in comparisons if x['clip']==clip and x['yaw'] in (0,45,315)]
 direct=[x for x in frontal if x['yaw']==0]
 res={'clip':clip,'frontalVisible':sum(x['headSilhouette']>=4 for x in frontal),'frontalTotal':len(frontal),'directVisible':sum(x['headSilhouette']>=4 for x in direct),'directTotal':len(direct)}
 fronts.append(res)
 print('G04_FRONT_HAIR '+json.dumps(res),flush=True)
assert all(r['frontalVisible']>=14 and r['directVisible']>=4 for r in fronts),'frontal shape remains insufficient'
