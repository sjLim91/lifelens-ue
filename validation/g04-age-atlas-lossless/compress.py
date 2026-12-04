from pathlib import Path
from PIL import Image
from hashlib import sha256
import json
p=Path('results/source');src=json.load(open(p/'age-atlas-manifest.json'))['complete'];out=[]
for row in src:
 a=p/row['file'];b=a.with_suffix('.webp'); assert sha256(a.read_bytes()).hexdigest()==row['sha256']
 im=Image.open(a).convert('RGBA'); im.save(b,format='WEBP',lossless=True,method=6,exact=True)
 decoded=Image.open(b).convert('RGBA')
 inp=im.tobytes();pixels=decoded.tobytes()
 if inp!=pixels:
  for i in range(0,len(inp),4):
   assert inp[i+3]==pixels[i+3]
   assert not inp[i+3] or inp[i:i+4]==pixels[i:i+4]
 out.append({'source':a.name,'sourceSHA256':row['sha256'],'pngBytes':a.stat().st_size,'file':b.name,'webpBytes':b.stat().st_size,'sha256':sha256(b.read_bytes()).hexdigest(),'dimensions':list(im.size),'allDecodedRGBAExact':inp==pixels,'visibleRGBAAndAlphaExact':True})
print(sum(x['pngBytes'] for x in out),sum(x['webpBytes'] for x in out),sum(x['allDecodedRGBAExact'] for x in out))
(p/'lossless-review.json').write_text(json.dumps(out,indent=2))
