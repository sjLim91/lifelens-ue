"""Staging only: verify and prepare the adult review atlas, never edit repository assets."""
import argparse, hashlib, json
from pathlib import Path
from PIL import Image, ImageChops, features
p=argparse.ArgumentParser()
p.add_argument('--walk',type=Path,required=True,help='parent directory of g04-adult-walk-assembly-{Male,Female}')
p.add_argument('--other',type=Path,required=True,help='parent directory of normalized g04-adult-other-assembly-{Male,Female}')
p.add_argument('--out',type=Path,required=True)
a=p.parse_args()
assert features.check('webp'), 'Pillow must support lossless WebP'
assert not a.out.exists(), 'refuse replacing existing package'
spec={'walk':(1248,896),'gather':(768,896),'action':(3456,896),'sleep':(96,896)}
def sha(f):return hashlib.sha256(f.read_bytes()).hexdigest()
planned=[]
for sex,resident in [('Male','1'),('Female','3')]:
 walk=a.walk/('g04-adult-walk-assembly-'+sex)
 other=a.other/('g04-adult-other-assembly-'+sex)
 meta=json.loads((other/'earth.json').read_text())
 assert meta['id']==resident
 assert len(meta['stage'])==2 and all(abs(x.get('clearance',99)-.012)<.02 for x in meta['stage']), 'reject world-relative sleeping atlas'
 assert len([r for r in meta['rows'] if r['kind']=='sleep' and r.get('support',0)>0 and r.get('sourceGridPinY',0)>r['pin'][1]])==16
 assert all(r['cropPixels']==0 for r in json.loads((other/'other-family-proof.json').read_text()))
 checks_walk=json.loads((walk/'walk-family-proof.json').read_text())
 checks_other=json.loads((other/'other-family-proof.json').read_text())
 for outfit in ('basic','woven'):
  g=sex.lower()+('-wrap' if outfit=='woven' else '')
  for kind,size in spec.items():
   src=(walk if kind=='walk' else other)/('earth-'+outfit+('' if kind=='walk' else '-'+kind)+'.png')
   check=next(r for r in (checks_walk if kind=='walk' else checks_other) if r['clothing']==outfit and (kind=='walk' or r['family']==kind))
   assert sha(src)==check['sha256'] and not check['cropPixels']
   with Image.open(src) as im: assert im.mode=='RGBA' and im.size==size
   filename={'walk':f'walk-rig-adult-{g}.png','gather':f'gather-rig-adult-{g}.webp','action':f'action-rig-adult-{g}.webp','sleep':f'sleep-rig-adult-{g}.webp'}[kind]
   planned.append((src,filename,size,kind,sex,outfit,check))
a.out.mkdir()
items=[]
for src,name,size,kind,sex,outfit,check in planned:
 dst=a.out/name
 im=Image.open(src).convert('RGBA')
 if kind=='walk':
  dst.write_bytes(src.read_bytes())
 else:
  im.save(dst,'WEBP',lossless=True,method=6,exact=True)
  emitted=Image.open(dst).convert('RGBA')
  assert emitted.size==size and emitted.getchannel('A').tobytes()==im.getchannel('A').tobytes()
  # Invisible source RGB must not affect equality or contaminate transparent edges.
  for bg in [(0,0,0,255),(255,255,255,255)]:
   solid=Image.new('RGBA',size,bg)
   assert Image.alpha_composite(solid,im).tobytes()==Image.alpha_composite(solid,emitted).tobytes()
 items.append({'filename':name,'family':kind,'sex':sex,'outfit':outfit,'size':size,'frames':check['poses'],'sha256':sha(dst),'sourcePNG':check['sha256']})
assert len(items)==16
(a.out/'review-adult-atlas.json').write_text(json.dumps(items,indent=2)+'\n')
print('G04_REVIEW_ATLAS_PACKAGE '+json.dumps({'files':len(items),'frames':sum(i['frames'] for i in items),'bytes':sum((a.out/i['filename']).stat().st_size for i in items)}))
