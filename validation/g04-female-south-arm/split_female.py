"""Isolate the right arm in two observed stock south-facing gather frames."""
from pathlib import Path
from hashlib import sha256
from PIL import Image
import argparse
import json

RIGHT_EDGE={
    864:[62,62,62,63,63,63,64,64,64,64,64,64,64,64,64,64,64,64,64,64,64,63,62,62,63,64,64],
    960:[62,62,62,63,63,64,64,64,64,63,64,65,65,65,65,65,65,64,63,62,62,62,62,63,64,64,64],
}
EXTRA={864:{(62,63),(62,81),(63,80),(61,83),(63,85)},960:{(64,71)}}
JOINTS={
    864:[(63.5,59.0),(66.8,69.5),(65.6,79.0),(64.5,84.5)],
    960:[(63.2,59.5),(66.8,68.0),(66.5,77.6),(64.5,83.4)],
}

def split(stock,x0):
    body=stock.copy()
    arm=Image.new('RGBA',stock.size)
    mask=Image.new('L',stock.size)
    for y,edge in enumerate(RIGHT_EDGE[x0],start=60):
        for x in range(edge,74):
            p=stock.getpixel((x,y))
            if p[3]:
                arm.putpixel((x,y),p)
                body.putpixel((x,y),(0,0,0,0))
                mask.putpixel((x,y),255)
    for x,y in EXTRA[x0]:
        assert stock.getpixel((x,y))[3]>0
        arm.putpixel((x,y),stock.getpixel((x,y)))
        body.putpixel((x,y),(0,0,0,0))
        mask.putpixel((x,y),255)
    assert Image.composite(arm,body,mask).tobytes()==stock.tobytes()
    for box in [(0,0,96,60),(0,60,61,87),(0,87,96,112)]:
        assert stock.crop(box).tobytes()==body.crop(box).tobytes()
    assert arm.getbbox() is not None
    return body,arm,mask

if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('source',type=Path)
    ap.add_argument('out',type=Path)
    a=ap.parse_args()
    src=Image.open(a.source).convert('RGBA')
    a.out.mkdir(parents=True,exist_ok=True)
    rows=[]
    for x in RIGHT_EDGE:
        stock=src.crop((x,0,x+96,112))
        body,arm,mask=split(stock,x)
        for name,img in [('stock',stock),('body',body),('arm',arm)]:
            img.save(a.out/f'{x}-{name}.png')
        rows.append(dict(rect=[x,0,96,112],sourceRgba=sha256(stock.tobytes()).hexdigest(),
            recombinedRgba=sha256(Image.composite(arm,body,mask).tobytes()).hexdigest(),
            armPixels=sum(bool(v) for v in mask.tobytes()),joints=JOINTS[x]))
    (a.out/'split.json').write_text(json.dumps(rows,indent=2)+'\n')