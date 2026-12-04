from pathlib import Path
import json
import numpy as np
from PIL import Image,ImageDraw
root=Path('results')
out=root/'visual'
out.mkdir(exist_ok=True)
stock=json.loads((root/'soak-stock.json').read_text())
strips=json.loads((root/'soak-strips.json').read_text())
assert stock['label']==strips['label'] and stock['used']==0 and strips['used']>0
assert len(stock['results'])==len(strips['results'])==8
phase=('immediate','settled')
def read(variant,n,p):
 im=Image.open(root/'ground'/f'{variant}-{n}-{p}.png').convert('RGBA')
 return np.array(im,dtype=np.int16)
def stats(a,b):
 assert a.shape==b.shape
 union=(a[:,:,3]>0)|(b[:,:,3]>0); both=(a[:,:,3]>0)&(b[:,:,3]>0)
 assert both.any()
 rgb=np.max(np.abs(a[:,:,:3]-b[:,:,:3]),axis=2)
 alpha=np.abs(a[:,:,3]-b[:,:,3])
 any_diff=np.any(a!=b,axis=2)&union
 r={'pixelCount':int(union.sum()),'bothCovered':int(both.sum()),'changedRGBA':int(any_diff.sum()),
    'alphaChanged':int(((alpha>0)&union).sum()),'maxRGBChannelP95':float(np.percentile(rgb[both],95)),
    'meanMaxRGBChannel':float(rgb[both].mean())}
 for cutoff in (2,8,16,32): r[f'rgbAbove{cutoff}']=int(((rgb>cutoff)&both).sum())
 heat=np.zeros_like(a,dtype=np.uint8)
 heat[:,:,0]=np.minimum(rgb*5,255).astype(np.uint8)
 heat[:,:,1]=np.minimum(alpha*5,255).astype(np.uint8)
 heat[:,:,3]=255
 return r,heat
report=[]
for n,(a,b) in enumerate(zip(stock['results'],strips['results'])):
 for point in ['scene','immediate']:
  for k in ['pan','center','minute','zoom','core','points']:
   assert a[point][k]==b[point][k], (n,point,k)
 p,q=read('stock',n,'immediate'),read('strips',n,'immediate')
 r,s=read('stock',n,'settled'),read('strips',n,'settled')
 results={}
 for key,first,second in [('crossImmediate',p,q),('crossSettled',r,s),('stockChange',p,r),('stripChange',q,s)]:
  results[key],heat=stats(first,second)
  if key=='crossImmediate':Image.fromarray(heat,'RGBA').save(out/f'{n}-immediate-diff.png')
 report.append({'route':n,'center':a['scene']['center'],**results})
 print('G02_PIXEL_ROUTE '+json.dumps(report[-1],separators=(',',':')))
 summary={'scene':stock['label'],'lookups':strips['used'],'regions':report}
(out/'report.json').write_text(json.dumps(summary,indent=2)+'\n')
print("G02_PIXELS_RESULT "+json.dumps({'scene':summary['scene'],'routes':len(report),'immediateWorstAbove16':max(x['crossImmediate']['rgbAbove16'] for x in report),'settledLargestRGBACount':max(x['crossSettled']['changedRGBA'] for x in report)}))
