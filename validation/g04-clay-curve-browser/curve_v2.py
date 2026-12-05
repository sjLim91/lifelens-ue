"""Generate the existing hand/leg artwork through the central reach interval."""
from pathlib import Path
import argparse
import hashlib
import json
import math
from PIL import Image, ImageDraw
from pose_v2 import (GOAL, ROOT, SHOULDER, SIZE, remap_body, solve, rot,
                     smooth, strip, capsule, paint_hand)

KEYS=[(8,-32.,(32.6,79.5)),(10,-58.,GOAL),(13,-58.,GOAL),
      (15,-40.,(33.1,83.)),(16,-26.,(36.9,76.2))]

def sample(frame):
    for (t0,a0,g0),(t1,a1,g1) in zip(KEYS,KEYS[1:]):
        if frame<=t1:
            t=smooth((frame-t0)/(t1-t0))
            return a0+(a1-a0)*t,tuple(a+(b-a)*t for a,b in zip(g0,g1))
    raise ValueError(frame)

def run(atlas,out):
    out.mkdir(parents=True,exist_ok=True)
    stock=atlas.crop((864,0,960,112))
    recovery=atlas.crop((1152,0,1248,112))
    m=Image.new('1',SIZE)
    ImageDraw.Draw(m).polygon([(28,45),(46,46),(46,53),(43,56),(41,59),
        (38,62),(39,69),(37,72),(27,71)],fill=1)
    body=recovery.copy();body.paste((0,0,0,0),(0,0,96,112),m)
    u=strip(stock,lambda y:43.-(y-56)*.48,range(56,67),2)
    f=strip(stock,lambda y:37.9-(y-66)*.16,range(66,75),1)
    rows=[]
    for k in range(17):
        frame=8+k/2
        angle,target=sample(frame)
        pose,_=remap_body(body,angle)
        assert pose.crop((0,74,96,112)).tobytes()==recovery.crop((0,74,96,112)).tobytes()
        shoulder=rot(SHOULDER,angle*smooth((67-SHOULDER[1])/15.5))
        elbow,wrist,tip=solve(shoulder,target)
        ink=Image.new('RGBA',SIZE)
        capsule(ink,elbow,wrist,f,1.95,1.45)
        capsule(ink,shoulder,elbow,u,2.65,1.85)
        paint_hand(ink,recovery,wrist,tip)
        pose.alpha_composite(ink)
        name=f'p{k:02d}'
        pose.save(out/(name+'.png'))
        rows.append({'name':name,'frame':frame,'angle':angle,'guide':target,
          'jointPositions':[shoulder,elbow,wrist,tip],'root':ROOT,
          'protectedBodyChangedPixels':0})
    maxHop=max(math.dist(a['jointPositions'][3],b['jointPositions'][3]) for a,b in zip(rows,rows[1:]))
    return {'poses':rows,'maxSourceTipHop':maxHop,
      'peakSourceError':max(math.dist(r['jointPositions'][3],GOAL) for r in rows if 10<=r['frame']<=13)}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('atlas',type=Path);p.add_argument('out',type=Path)
    a=p.parse_args();r=run(Image.open(a.atlas).convert('RGBA'),a.out)
    r['sourceSha256']=hashlib.sha256(a.atlas.read_bytes()).hexdigest()
    (a.out/'receipt.json').write_text(json.dumps(r,indent=2)+'\n')
