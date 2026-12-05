"""Sample the stock-art approach/contact/return as a single phase curve."""
from pathlib import Path
import argparse
import json
import math
import sys

from PIL import Image, ImageDraw
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'g04-field-clay-layered'))
from pose import (GOAL, ROOT, SHOULDER, SIZE, remap_body, solve,
                  rot, smooth, strip, capsule)

KEYS=((0.0,-26.,(36.9,76.2)),(.29,-32.,(32.6,79.5)),
      (.48,-58.,GOAL),(.63,-58.,GOAL),(.83,-38.5,(34.5,82.5)),
      (1.,-26.,(36.9,76.2)))

def sample(t):
    for (a,ang0,g0),(b,ang1,g1) in zip(KEYS,KEYS[1:]):
        if t<=b:
            z=smooth((t-a)/(b-a))
            return ang0+(ang1-ang0)*z,tuple(y+(x-y)*z for y,x in zip(g0,g1))
    raise ValueError(t)

def render(atlas,dst):
    dst.mkdir(parents=True,exist_ok=True)
    stock=atlas.crop((864,0,960,112))
    recovery=atlas.crop((1152,0,1248,112))
    mask=Image.new('1',SIZE)
    ImageDraw.Draw(mask).polygon([(28,45),(46,46),(46,53),(43,56),
        (41,59),(38,62),(39,69),(37,72),(27,71)],fill=1)
    body=recovery.copy()
    body.paste((0,0,0,0),(0,0,96,112),mask)
    u=strip(stock,lambda y:43.-(y-56)*.48,range(56,67),2)
    f=strip(stock,lambda y:37.9-(y-66)*.16,range(66,75),1)
    hand=strip(recovery,lambda y:34.5,range(62,67),1)
    frames=[]
    for k in range(33):
        t=k/32
        angle,goal=sample(t)
        pose,_=remap_body(body,angle)
        assert pose.crop((0,74,96,112)).tobytes()==recovery.crop((0,74,96,112)).tobytes()
        shoulder=rot(SHOULDER,angle*smooth((67-SHOULDER[1])/15.5))
        elbow,wrist,tip=solve(shoulder,goal)
        ink=Image.new('RGBA',SIZE)
        capsule(ink,elbow,wrist,f,1.95,1.45)
        capsule(ink,shoulder,elbow,u,2.65,1.85)
        capsule(ink,wrist,tip,hand,1.65,1.8)
        pose.alpha_composite(ink)
        pose.save(dst/f'{k:02d}.png')
        frames.append({'t':t,'angle':angle,'guide':goal,'shoulder':shoulder,
                       'elbow':elbow,'wrist':wrist,'tip':tip,'root':ROOT})
    travel=[math.dist(x['tip'],y['tip']) for x,y in zip(frames,frames[1:])]
    hold=[math.dist(x['tip'],GOAL) for x in frames if .48<=x['t']<=.63]
    assert frames[0]['tip']==frames[-1]['tip']
    return {'jointSamples':frames,'maximumTipHop':max(travel),
            'stableHoldCount':len(hold),'maxHoldTipError':max(hold)}

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('atlas',type=Path)
    p.add_argument('output',type=Path)
    a=p.parse_args()
    out=render(Image.open(a.atlas).convert('RGBA'),a.output)
    (a.output/'curve.json').write_text(json.dumps(out,indent=2)+'\n')
