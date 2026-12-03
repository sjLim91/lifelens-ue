from PIL import Image
from pathlib import Path
import hashlib, json, re
atlas=Path('repo/web/src/render/field-asset-atlas.ts').read_text()
names=('pine','cedar','oak','bush','rock','cliff')
rows=[]
for name in names:
    crop=tuple(map(int,re.search(r'(?m)^\s*'+name+r':\[(\d+),(\d+),(\d+),(\d+)\]',atlas).groups()))
    x,y,w,h=crop
    asset=Path('repo/web/public/field')/(name+'.webp')
    raw=Image.open(asset).convert('RGBA')
    a=raw.crop((x,y,x+w,y+h)).getchannel('A')
    threshold=185
    bounds=a.point(lambda p:255 if p>=threshold else 0).getbbox()
    foot=[(xx,yy,a.getpixel((xx,yy))) for yy in range(round(h*.86),h) for xx in range(w) if a.getpixel((xx,yy))>=threshold]
    pivot=sum((xx+.5)*weight for xx,yy,weight in foot)/sum(weight for xx,yy,weight in foot)/w
    rows.append(dict(name=name,sha256=hashlib.sha256(asset.read_bytes()).hexdigest(),sourceSize=list(raw.size),atlasCrop=list(crop),
        threshold=threshold,pixelsInLowerBand=len(foot),alphaBounds=list(bounds),bottomPaddingPx=h-bounds[3],bottomPaddingFraction=round((h-bounds[3])/h,5),
        contactCentroidX=round(pivot,4)))
Path('results/g04-contact-atlas-audit.json').write_text(json.dumps(rows,indent=2)+'\n')
for r in rows:print(r['name'], r['bottomPaddingPx'], r['contactCentroidX'])
