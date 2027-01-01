#!/usr/bin/env python3
"""Original first-party dry-ground pigment. No source artwork, textures or generated reference supplied.
Reproduce: python3 paint_field_dry_pigment.py OUTPUT.webp (Pillow 13.0/libwebp 1.6, numpy 2.3).
Visual pigment only; no objects, autonomous plants, resources or new Core data.
"""
import argparse, math, random
import numpy as np
from PIL import Image, ImageDraw

def pigment(output):
    n=640
    rng=random.Random(0x4C494645)
    ng=np.random.Generator(np.random.PCG64(0x5049474D454E54))
    def noise(k):
        a=ng.uniform(-1,1,(k,k))
        axis=np.arange(n,dtype=float)*k/n
        i=axis.astype(int); t=axis-i; t=t*t*(3.-2.*t)
        b=a[:,i]*(1.-t)+a[:,(i+1)%k]*t
        return b[i,:]*(1.-t[:,None])+b[(i+1)%k,:]*t[:,None]
    broad=noise(3)*.56+noise(8)*.27+noise(19)*.17
    dry=np.clip(.49+.75*broad+.23*noise(12),0.,1.)
    values=(noise(11)*6.5+noise(27)*7.5+noise(71)*8+noise(149)*5.8
            +ng.normal(0,5.0,(n,n)))
    base=(np.array([70,81,42])[None,None,:]*(1-dry[:,:,None])
          +np.array([137,105,68])[None,None,:]*dry[:,:,None]+values[:,:,None])
    im=Image.fromarray(np.uint8(np.clip(base,0,255))).resize((n*2,n*2),Image.Resampling.BICUBIC)
    draw=ImageDraw.Draw(im,'RGBA')
    def rgba(shade,delta,alpha):
        return tuple(round(max(0,min(255,float(c)+delta))) for c in shade)+(round(alpha),)
    def wrap(points,col):
        xmin=min(p[0] for p in points);xmax=max(p[0] for p in points)
        ymin=min(p[1] for p in points);ymax=max(p[1] for p in points)
        xs=[0]+([n] if xmin<0 else [])+([-n] if xmax>=n else [])
        ys=[0]+([n] if ymin<0 else [])+([-n] if ymax>=n else [])
        for dx in xs:
            for dy in ys:draw.polygon([(round((x+dx)*2),round((y+dy)*2)) for x,y in points],fill=col)
    # Short interlocking strokes with different lengths and tapers. They indicate dry fiber
    # in the material, not sprigs, blossoms, harvestable vegetation or a repeated tile icon.
    flow=noise(4)*.95+noise(13)*.45
    for _ in range(17500):
        x,y=rng.uniform(0,n),rng.uniform(0,n);ix,iy=int(x)%n,int(y)%n
        theta=flow[iy,ix]+rng.gauss(-.77,.67)
        ux,uy=math.cos(theta),math.sin(theta);vx,vy=-uy,ux
        length=rng.triangular(1.2,11.0,3.1)*(1+.3*(1-dry[iy,ix]));width=rng.uniform(.3,1.65)
        bend=rng.gauss(0,.11)*length
        mid=(x+ux*length*.56+vx*bend,y+uy*length*.56+vy*bend)
        end=(x+ux*length,y+uy*length);local=base[iy,ix];tint=rng.uniform(-28,31)
        col=rgba(local,tint,rng.uniform(86,180))
        wrap([(x,y),(mid[0]+vx*width,mid[1]+vy*width),end,
              (mid[0]-vx*width*.4,mid[1]-vy*width*.4)],col)
        if length>5:
            wrap([(x+ux*length*.3,y+uy*length*.3),
                  (mid[0]-vx*.1,mid[1]-vy*.1),end],rgba(local,tint+13,105))
    # Stipple fine mineral texture into the cooler/drier pockets; no rocks are placed by this mask.
    for _ in range(38000):
        x,y=rng.uniform(0,n),rng.uniform(0,n);v=base[int(y)%n,int(x)%n]
        w=rng.triangular(.25,1.7,.42);h=w*rng.uniform(.35,.84)
        wrap([(x-w,y),(x,y-h),(x+w*.73,y-h*.12),(x+w*.2,y+h*.5)],rgba(v,rng.uniform(-26,32),rng.uniform(90,193)))
    # Deposited patches of short grass and longer bent stems. Root positions, local shading
    # and wind bend are generated here, not sampled from a photograph or previous asset.
    lush=noise(6)*.58+noise(13)*.23+noise(29)*.19
    tuples=[]
    for _ in range(8200):
        x,y=rng.random()*n,rng.random()*n;ix,iy=int(x),int(y)
        abundance=.49+lush[iy,ix]*1.45
        if rng.random()>max(.03,min(.98,abundance)):continue
        length=(2.8+max(0,abundance)*7.2)*rng.uniform(.70,1.43)
        tuples.append((y,x,length,ix,iy))
    for y,x,height,ix,iy in sorted(tuples):
        shadow=rgba(base[iy,ix],-35,120)
        wrap([(x-height*.72,y),(x+height*.3,y-height*.13),(x+height*.9,y+.7),(x+height*.12,y+1.6)],shadow)
        warm=max(0,dry[iy,ix]-.3)*1.25;lit=rng.uniform(-11,13)
        root=(47+warm*16+lit,52+warm*11+lit,23+warm*7+lit)
        sun=(129+warm*31+lit,133+warm*15+lit,63+warm*9+lit)
        for side in range(rng.randint(4,11)):
            xx=x+rng.uniform(-height*.42,height*.42);yy=y+rng.uniform(-.8,.9)
            blade=height*rng.uniform(.48,1.22)
            dx=blade*(rng.uniform(-.82,.91)+.33*math.cos(flow[iy,ix]));dy=-blade*rng.uniform(.64,.97)
            wid=rng.triangular(.37,1.48,.78);t=rng.uniform(.28,.75)
            mid=(xx+dx*.42,yy+dy*.55);tip=(xx+dx,yy+dy)
            wrap([(xx-wid*.35,yy),(mid[0]-wid,mid[1]),tip,(mid[0]+wid*.38,mid[1]),(xx+wid*.5,yy)],rgba(root,6+t*13,212))
            wrap([(xx,yy-.18),(mid[0]+wid*.35,mid[1]),tip,(mid[0]-.25,mid[1])],rgba(sun,t*15,190))
    art=np.asarray(im.resize((n,n),Image.Resampling.LANCZOS)).astype(np.float32)
    lum=art@np.array([.2126,.7152,.0722],dtype=np.float32)
    # Dry brush highlights should survive half-tile sampling at the live camera.
    art=art+(.40*(lum-94.)+4.5)[:,:,None]
    Image.fromarray(np.uint8(np.clip(art,0.,255.))).save(output,'WEBP',quality=92,method=6)

if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('output');pigment(ap.parse_args().output)
