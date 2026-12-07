#!/usr/bin/env python3
"""Read-only LifeLens Field facility art audit. Requires Pillow."""
import argparse
from io import BytesIO
import hashlib
import json
from pathlib import Path
import re
from xml.etree import ElementTree
from PIL import Image

ROLES = {
    "hut": "Shelter", "workbench": "WorkSurface", "store": "PrimitiveStorage",
    "sleeping": "SleepingPlace", "furnace": "Furnace", "fire": "FirePit",
    "farm": "CultivatedPlot", "site": "Shelter/UnderConstruction", "flag": "ActiveSettlement",
}

def ids_from_atlas(atlas):
    return {m[0]: tuple(map(int, m[1:])) for m in re.findall(
        r"^\s*(\w+):\[(\d+),(\d+),(\d+),(\d+)\],\s*$", atlas, re.M
    ) if m[0] in ROLES}

def audit_webp(data, crop):
    with Image.open(BytesIO(data)) as src:
        assert src.format == 'WEBP'
        image = src.convert('RGBA')
    w, h = image.size
    x0, y0, width, height = crop
    x1, y1 = x0 + width, y0 + height
    if not (0 <= x0 < x1 <= w and 0 <= y0 < y1 <= h):
        raise ValueError('crop outside decoded image')
    alpha = image.getchannel('A')
    bbox = alpha.point(lambda a: 255 if a >= 185 else 0).getbbox()
    if bbox is None:
        raise ValueError('no solid pixels')
    total = alpha.histogram()
    inside = alpha.crop((x0, y0, x1, y1)).histogram()
    outside_strong = sum(total[185:]) - sum(inside[185:])
    outside_any = sum(total[1:]) - sum(inside[1:])
    # Lower opaque pixels are only a visual review anchor, not Core position.
    bottom = alpha.crop((bbox[0], max(bbox[1], bbox[3]-6), bbox[2], bbox[3]))
    bottom_xs = [bbox[0]+x for y in range(bottom.height) for x in range(bottom.width)
                 if bottom.getpixel((x,y)) >= 185]
    return dict(size=[w,h],crop=crop,opaqueBox=bbox,anyAlphaBox=alpha.getbbox(),
        strongOutside=outside_strong,nonzeroOutside=outside_any,
        opaqueLowerGap=y1-bbox[3],lowerBandMedianX=round(sorted(bottom_xs)[len(bottom_xs)//2]-x0-width/2,1))

def audit_svg(data):
    root=ElementTree.fromstring(data)
    assert root.tag.rsplit('}',1)[-1] == 'svg'
    links=[]
    for e in root.iter():
        for k,v in e.attrib.items():
            if k.rsplit('}',1)[-1] in ('href','src') and not v.startswith('#'):
                links.append(v)
            links.extend(x for x in re.findall(r'url\(\s*[\'"]?([^\s\'")]+)',v) if not x.startswith('#'))
        if e.text:
            links.extend(x for x in re.findall(r'url\(\s*[\'"]?([^\s\'")]+)',e.text) if not x.startswith('#'))
    return dict(viewBox=root.attrib.get('viewBox'),nonFragmentReferences=links)

def digest(data):
    return dict(sha256=hashlib.sha256(data).hexdigest(),
        gitBlob=hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest(),
        bytes=len(data))

def self_test():
    im=Image.new('RGBA',(8,8)); im.putpixel((1,1),(15,20,25,255)); im.putpixel((2,2),(15,20,25,255))
    out=BytesIO()
    im.save(out,format='WEBP',lossless=True)
    b=out.getvalue()
    assert audit_webp(b,(1,1,3,3))['strongOutside']==0
    assert audit_webp(b,(2,2,3,3))['strongOutside']==1
    try: audit_webp(b,(1,1,8,8))
    except ValueError: pass
    else: raise AssertionError('oversized crop accepted')
    a=audit_svg(b'<svg xmlns="http://www.w3.org/2000/svg"><image href="a.png"/><rect fill="url(#id)"/></svg>')
    assert a['nonFragmentReferences']==['a.png']

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--assets',type=Path,required=True)
    parser.add_argument('--atlas-source',type=Path,required=True)
    parser.add_argument('--source-ref',required=True)
    a=parser.parse_args()
    self_test()
    crops=ids_from_atlas(a.atlas_source.read_text())
    assert set(crops)==set(ROLES), "current atlas does not cover the audited list"
    out={}
    for name,role in ROLES.items():
        webp=(a.assets/(name+'.webp')).read_bytes(); svg=(a.assets/(name+'.svg')).read_bytes()
        out[name]=dict(role=role,variants=None,approvedPivot=None,license='unverified',
            webp={**digest(webp),**audit_webp(webp,crops[name])},
            svg={**digest(svg),**audit_svg(svg)})
    print(json.dumps(dict(source=a.source_ref,assets=out),indent=2))

if __name__=='__main__':
    main()
