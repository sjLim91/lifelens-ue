"""Use original canvas dimensions and native projected faces, without rebuilding geometry."""
import sys, json
from pathlib import Path
import numpy as np
from PIL import Image
for d in map(Path,sys.argv[1:]):
 out=[]
 for f in sorted((d/'geometry').glob('*.json')):
  snap=json.loads(f.read_text())
  img=Image.open(d/'ground'/(f.stem+'.png')).convert('RGBA')
  w,h=img.size
  assert (w,h)==(snap['width'],snap['height']),(img.size,snap['width'],snap['height'])
  alpha=np.asarray(img)[:,:,3]
  # Bits describe the routes which actually registered native geometry.
  occupied=np.zeros((h,w),np.uint8)
  interior=np.zeros_like(occupied)
  near=np.zeros_like(occupied)
  for cx,cy,x0,y0,x1,y1,x2,y2 in snap['triangles']:
   lo=max(0,int(np.floor(min(x0,x1,x2)-1.0))); hi=min(w,int(np.ceil(max(x0,x1,x2)+1.0)))
   top=max(0,int(np.floor(min(y0,y1,y2)-1.0))); bot=min(h,int(np.ceil(max(y0,y1,y2)+1.0)))
   if lo>=hi or top>=bot: continue
   xx=np.arange(lo,hi)[None,:]+.5; yy=np.arange(top,bot)[:,None]+.5
   sign=np.sign((x1-x0)*(y2-y0)-(y1-y0)*(x2-x0))
   if sign==0: continue
   margins=[sign*((v-u)*(yy-j)-(k-j)*(xx-u))/max(1e-14,np.hypot(v-u,k-j))
         for ((u,j),(v,k)) in zip([(x0,y0),(x1,y1),(x2,y2)],[(x1,y1),(x2,y2),(x0,y0)])]
   margin=np.minimum(np.minimum(margins[0],margins[1]),margins[2])
   rt=snap['routes'].get(f'{cx}:{cy}')
   bit={'pending':1,'shift':2}.get(rt,4)
   occupied[top:bot,lo:hi] |= (margin>=-1e-9).astype(np.uint8)*bit
   interior[top:bot,lo:hi] |= (margin>=1.).astype(np.uint8)*bit
   near[top:bot,lo:hi] |= (margin>=-1.).astype(np.uint8)*bit
  weak=(alpha>0)&(alpha<255)
  count=lambda mask:int(np.count_nonzero(mask))
  row=dict(shot=f.stem,weak=count(weak),zero=count(alpha==0),pending=count(weak&((occupied&1)!=0)),
           pending1pxInside=count(weak&((interior&1)!=0)),pendingOnly=count(weak&(occupied==1)),
           shift=count(weak&((occupied&2)!=0)),other=count(weak&((occupied&4)!=0)),
           outside=count(weak&(occupied==0)),noFaceWithin1px=count(weak&(near==0)),
           nativeFaces=len(snap['triangles']),pendingChunks=list(k for k,v in snap['routes'].items() if v=='pending'))
  out.append(row)
 print(json.dumps({'folder':d.name,'rows':out},separators=(',',':')))
