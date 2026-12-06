#!/usr/bin/env python3
"""Read-only resident sprite-sheet audit based on the current atlas contract."""
import argparse
import hashlib
import json
from pathlib import Path
from PIL import Image, ImageDraw

W,H,ROWS=96,112,8
DIRECTIONS=['S','SW','W','NW','N','NE','E','SE']
STRONG=185

def check(path,cols,kind):
    with Image.open(path) as im:
        sheet=im.convert("RGBA")
    record={"sha256":hashlib.sha256(path.read_bytes()).hexdigest(),"kind":kind,"size":list(sheet.size),
            "expected":[cols*W,ROWS*H],"frames":0,"alphaEmpty":[],"strongEdge":[],"bottomDeltaByDirection":{}}
    if sheet.size!=tuple(record["expected"]):
        return record
    for row,dir in enumerate(DIRECTIONS):
        soles=[]
        for col in range(cols):
            alpha=sheet.crop((col*W,row*H,(col+1)*W,(row+1)*H)).getchannel("A")
            strong=alpha.point(lambda x:255 if x>=STRONG else 0).getbbox()
            record["frames"]+=1
            if strong is None:
                record["alphaEmpty"].append({"direction":dir,"frame":col})
                continue
            x0,y0,x1,y1=strong
            if x0==0 or y0==0 or x1==W or y1==H:
                record["strongEdge"].append({"direction":dir,"frame":col,"bounds":list(strong)})
            if kind=="walk" and col<8:
                soles.append(y1)
        if soles:
            record["bottomDeltaByDirection"][dir]=max(soles)-min(soles)
    return record


def overview(assets,path):
    names=["walk-rig-adult-female.png","walk-rig-adult-female-wrap.png",
           "walk-rig-adult-male.png","walk-rig-adult-male-wrap.png"]
    board=Image.new("RGB",(840,530),"#2d382f")
    d=ImageDraw.Draw(board)
    for i,name in enumerate(names):
        im=Image.open(assets/name).convert('RGBA')
        oy=12+i*128
        ax=190
        d.text((10,oy+15),name,fill=(235,235,221))
        for col in range(8):
            it=im.crop((col*W,0,(col+1)*W,H))
            it.thumbnail((72,92))
            ox=ax+col*80
            d.rectangle((ox,oy,ox+74,oy+99),fill="#758366")
            board.paste(it,(ox,oy),it)
            d.line((ox,oy+int(95*it.height/112),ox+74,oy+int(95*it.height/112)),fill="#475145")
    board.save(path,quality=80,optimize=True)


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--assets",type=Path,required=True)
    p.add_argument("--list",type=Path,required=True)
    p.add_argument("--out",type=Path,required=True)
    p.add_argument("--board",type=Path,required=True)
    a=p.parse_args()
    records={}
    for line in a.list.read_text().splitlines():
        name,cols,kind=line.split("\t")
        records[name]=check(a.assets/name,int(cols),kind)
    a.out.write_text(json.dumps(records,indent=2)+"\n")
    overview(a.assets,a.board)
    print("sheets",len(records),"frames",sum(v["frames"] for v in records.values()))
    for name,r in records.items():
        if r["size"]!=r["expected"] or r["alphaEmpty"] or r["strongEdge"] or r["bottomDeltaByDirection"]:
            print(name,"size",r["size"],"empty",len(r["alphaEmpty"]),"touch",len(r["strongEdge"]),
                  "largest walk span",max(r["bottomDeltaByDirection"].values(),default=0))


if __name__=="__main__":
    main()
