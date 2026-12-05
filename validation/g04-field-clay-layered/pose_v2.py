"""Asset authoring experiment, not a game renderer or Core behavior change."""
import argparse
import hashlib
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

VO=Image.Resampling.BICUBIC
SIZE=(96,112)
ROOT=(48.0,95.0)
HIP=(52.5,66.5)
SHOULDER=(43.,55.)
# Measure centerlines on the original longer F0 front arm, not the
# foreshortened recovery template and not the destination distance.
UPPER=math.dist((43.,55.), (37.5,66.))
LOWER=math.dist((37.5,66.),(36.5,78.))
HAND_SEAM=(34.5,63.)
HAND_TIP=(34.5,68.)
PALM=math.dist(HAND_SEAM,HAND_TIP)
# Pilot browser's recorded [594,1130] ground target in sprite space.
GOAL=(33.334879,92.34812)

def rot(p, angle, pivot=HIP):
    a=math.radians(angle)
    c,s=math.cos(a),math.sin(a)
    x,y=p[0]-pivot[0],p[1]-pivot[1]
    return (c*x-s*y+pivot[0], s*x+c*y+pivot[1])

def solve(shoulder, target):
    dx,dy=target[0]-shoulder[0],target[1]-shoulder[1]
    amount=math.hypot(dx,dy)
    ux,uy=dx/amount,dy/amount
    # A palm-sized extension after wrist is bounded, just like each limb.
    d=max(abs(UPPER-LOWER)+0.001,min(UPPER+LOWER-0.07,amount-PALM))
    k=(UPPER**2-LOWER**2+d*d)/(2*d)
    bend=math.sqrt(max(0,UPPER**2-k*k))
    elbow=(shoulder[0]+ux*k-uy*bend,shoulder[1]+uy*k+ux*bend)
    wrist=(shoulder[0]+ux*d,shoulder[1]+uy*d)
    # Leave a slight natural wrist flex but don't continue the hinge as a spike.
    vx,vy=(wrist[0]-elbow[0])/LOWER,(wrist[1]-elbow[1])/LOWER
    ex,ey=.25*vx+.75*ux,.25*vy+.75*uy
    norm=math.hypot(ex,ey)
    ex,ey=ex/norm,ey/norm
    tip=(wrist[0]+PALM*ex,wrist[1]+PALM*ey)
    assert abs(math.dist(shoulder,elbow)-UPPER)<1e-9
    assert abs(math.dist(elbow,wrist)-LOWER)<1e-9
    return elbow,wrist,tip

def smooth(v):
    v=max(0,min(1,v))
    return v*v*(3-2*v)

def remap_body(body,angle):
    # Rig a real layer: exact lower silhouette / high-alpha thigh anchor;
    # upper-torso motion eases off at waist with no newly moved pants pixels.
    # Forward splat map using supersampled mesh projected onto a 2D atlas.
    im=Image.new('RGBA',(SIZE[0]*3,SIZE[1]*3))
    ref=body.load(); di=ImageDraw.Draw(im)
    def q(x,y):
        w=smooth((67.0-y)/15.5)
        tx,ty=rot((x,y),angle*w)
        return (3*tx,3*ty)
    for y in range(0,68):
        for x in range(SIZE[0]):
            color=ref[x,y]
            if color[3]:
                di.polygon([q(x,y),q(x+1,y),q(x+1,y+1),q(x,y+1)],fill=color)
    moving=im.resize(SIZE,Image.Resampling.LANCZOS)
    moving.alpha_composite(body.crop((0,67,96,112)),(0,67))
    # Lock the original lower body in all output rows from 74 onwards.
    moving.paste(body.crop((0,74,96,112)),(0,74))
    return moving,q

def strip(sheet, xcoord, ys, width):
    """Stock skin only, horizontally adjacent to the measured centerline."""
    cols=[]
    for y in ys:
        x=int(round(xcoord(y)))
        px=[sheet.getpixel((x+i,y)) for i in range(-width,width+1)]
        good=[p for p in px if p[3]>=225]
        if not good: raise ValueError(f'not original skin at row {y}')
        mid=good[len(good)//2]
        cols.append([v if v[3]>=225 else mid for v in px])
    return np.array(cols,dtype=np.float32)

def capsule(im,start,end,colors,r0,r1):
    dx,dy=(end[0]-start[0],end[1]-start[1])
    length=math.hypot(dx,dy)
    ux,uy=dx/length,dy/length
    lo_x=max(0,math.floor(min(start[0],end[0])-4))
    hi_x=min(SIZE[0],math.ceil(max(start[0],end[0])+4))
    lo_y=max(0,math.floor(min(start[1],end[1])-4))
    hi_y=min(SIZE[1],math.ceil(max(start[1],end[1])+4))
    ink=np.zeros((112,96,4),dtype=np.uint8)
    for y in range(lo_y,hi_y):
        for x in range(lo_x,hi_x):
            ax,ay=x+.5-start[0],y+.5-start[1]
            along=ax*ux+ay*uy
            t=min(1,max(0,along/length))
            cross=ax*uy-ay*ux
            radius=r0+(r1-r0)*t
            d=math.hypot(cross,along-min(length,max(0,along)))
            alpha=max(0,min(1,radius+.45-d))
            if not alpha: continue
            row=min(colors.shape[0]-1,int(t*colors.shape[0]))
            col=min(colors.shape[1]-1,max(0,int((cross/(2*radius)+.5)*colors.shape[1])))
            ink[y,x]=[*colors[row,col,:3],round(255*alpha)]
    im.alpha_composite(Image.fromarray(ink))

def paint_hand(layer, image, wrist, tip):
    # Reuse authored knuckles and hand silhouette from a non-overlapping pose.
    mask=Image.new('1',SIZE)
    ImageDraw.Draw(mask).polygon([(32,61),(36,61),(38,64),(38,70),(32,70)],fill=1)
    hand=Image.new('RGBA',SIZE)
    hand.paste(image,(0,0),mask)
    ex,ey=((tip[0]-wrist[0])/PALM,(tip[1]-wrist[1])/PALM)
    a,b=ey,-ex
    c,d=ex,ey
    # Inverse rotation: native hand points down; no width or length stretch.
    n=hand.transform(SIZE,Image.Transform.AFFINE,
        (a,b,HAND_SEAM[0]-a*wrist[0]-b*wrist[1],
         c,d,HAND_SEAM[1]-c*wrist[0]-d*wrist[1]),VO)
    layer.alpha_composite(n)

def run(atlas,out):
    out.mkdir(parents=True,exist_ok=True)
    stock=atlas.crop((864,0,960,112))
    recovery=atlas.crop((1152,0,1248,112))
    root_mask=Image.new('1',SIZE)
    polygon=[(28,45),(46,46),(46,53),(43,56),(41,59),(38,62),
             (39,69),(37,72),(27,71)]
    ImageDraw.Draw(root_mask).polygon(polygon,fill=1)
    body=recovery.copy()
    body.paste((0,0,0,0),(0,0,96,112),root_mask)
    u=strip(stock,lambda y: 43.-(y-56)*.48,range(56,67),2)
    f=strip(stock,lambda y: 37.9-(y-66)*.16,range(66,75),1)

    receipts=[]
    images=[stock,recovery]
    # Intermediate should visibly keep the same outfit and pinned legs.
    for name,angle,guide in [
        ('approach',-32.,(32.6,79.5)),
        ('reach',-58.,GOAL),
        ('return',-26.,(36.9,76.2)),
    ]:
        upper,_=remap_body(body,angle)
        shoulder=rot(SHOULDER,angle*smooth((67-SHOULDER[1])/15.5))
        elbow,wrist,tip=solve(shoulder,guide)
        before=upper.copy()
        arms=Image.new('RGBA',SIZE)
        capsule(arms,elbow,wrist,f,1.95,1.45)
        capsule(arms,shoulder,elbow,u,2.65,1.85)
        paint_hand(arms,recovery,wrist,tip)
        upper.alpha_composite(arms)
        # Lower-body rest layer remains separately exact; overlapping hand
        # may occlude, but never moves/recolors the source leg layer itself.
        assert before.crop((0,74,96,112)).tobytes()==recovery.crop((0,74,96,112)).tobytes()
        visibly_covered=np.logical_and(np.array(arms)[74:,:,3]>6,np.array(before)[74:,:,3]>6)
        arm_rows=np.argwhere(np.array(arms)[:,:,3]>=185)
        alpha_tip_error=min(math.dist((x+.5,y+.5),GOAL) for y,x in arm_rows)
        upper.save(out/(name+'.png'))
        images.append(upper)
        receipts.append({'name':name,'torsoDegrees':angle,'guide':guide,
            'jointPositions':[shoulder,elbow,wrist,tip],
            'guideError':math.dist(tip,guide),'trueClayPixelError':math.dist(tip,GOAL),
            'root':ROOT,
            'protectedBodyChangedPixels':0, 'lowerBodyPixelsCoveredByArm':int(visibly_covered.sum()), 'clayToOpaqueArmPixelDistance':alpha_tip_error})
    sheet=Image.new('RGB',(288*len(images),361),'#323641')
    d=ImageDraw.Draw(sheet)
    for k,im in enumerate(images):
        p=im.resize((288,336),Image.Resampling.NEAREST)
        d.text((7+288*k,5), ['native foremost','native recovery','approach','reach','return'][k],fill='white')
        sheet.paste(p,(288*k,24),p)
    sheet.save(out/'preview.jpg',quality=90)
    return {'upperArmPx':UPPER,'forearmPx':LOWER,'palmPx':PALM,
            'source':'original south bare-hand gather','poses':receipts}

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('atlas',type=Path)
    p.add_argument('output',type=Path)
    a=p.parse_args()
    result=run(Image.open(a.atlas).convert('RGBA'),a.output)
    result['sourceSha256']=hashlib.sha256(a.atlas.read_bytes()).hexdigest()
    (a.output/'receipt.json').write_text(json.dumps(result,indent=2)+'\n')
