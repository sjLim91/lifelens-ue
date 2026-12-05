"""Create inspectable pilot layers from the native S gather recovery frame.
This is an authoring proof, not a runtime asset or a completed gather action.
"""
from pathlib import Path
from PIL import Image, ImageDraw
import argparse, hashlib, json
import numpy as np

p=argparse.ArgumentParser()
p.add_argument('sheet',type=Path)
p.add_argument('output',type=Path)
a=p.parse_args()
a.output.mkdir(parents=True,exist_ok=True)
src=Image.open(a.sheet).convert('RGBA')
rect=(1152,0,1248,112)  # south-facing gather, recovery
cell=src.crop(rect)
stock=np.array(cell)
if src.width < rect[2] or int(stock[:,:,3].sum()) == 0:
    raise ValueError('native sheet crop missing')
# Hand, forearm and upper arm are separate from the knees at this pose.
# A shared seam cuts through opaque shoulder skin, not across the trousers.
polygon=[(28,45),(46,46),(46,53),(43,56),(41,59),(38,62),
         (39,69),(37,72),(27,71)]
mask=Image.new('1',cell.size)
ImageDraw.Draw(mask).polygon(polygon,fill=1)
sel=np.asarray(mask,dtype=bool)
limb=stock.copy(); limb[~sel]=0
body=stock.copy(); body[sel]=0
rebuild=np.where(sel[:,:,None],limb,body)
assert np.array_equal(rebuild,stock)
assert not np.any(limb[72:,:,3])
assert np.count_nonzero(limb[:,:,3] >= 185)>70
# Protection uses actual original crop pixels, not a source-relative target mock.
protected=np.zeros(sel.shape,dtype=bool);protected[65:,:]=True;protected[65:72,:40]=False
assert np.array_equal(body[protected],stock[protected])
images={'stock':cell,'arm':Image.fromarray(limb),'body':Image.fromarray(body),'composite':Image.fromarray(rebuild)}
for name,image in images.items(): image.save(a.output/(name+'.png'))
metadata={'sourceSha256':hashlib.sha256(a.sheet.read_bytes()).hexdigest(),
          'crop':rect,'armPolygon':polygon,
          'armOpaquePixels':int(np.count_nonzero(limb[:,:,3]>=185)),
          'armNonzeroAlpha':int(np.count_nonzero(limb[:,:,3])),
          'reconstructionChangedPixels':int(np.count_nonzero(np.any(stock!=rebuild,axis=2))),
          'protectedBodyChangedPixels':int(np.count_nonzero(np.any(body[protected]!=stock[protected],axis=1))),
          'armBounds':images['arm'].getchannel('A').getbbox(),
          'bodyAnchor':[48,95], 'shoulderSeam':[44,53]}
(a.output/'receipt.json').write_text(json.dumps(metadata,indent=2)+'\n')
preview=Image.new('RGB',(len(images)*288,336),'#323641')
for i,image in enumerate(images.values()):
    scaled=image.resize((288,336),Image.Resampling.NEAREST)
    preview.paste(scaled,(288*i,0),scaled)
preview.save(a.output/'compare.jpg',quality=90)
