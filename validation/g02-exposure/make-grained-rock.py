#!/usr/bin/env python3
"""Original deterministic layered boulder, rendered as a 2.5D trial sprite."""
from pathlib import Path
import argparse
import math
import numpy as np
from PIL import Image


def unit(v):
    return v / max(np.linalg.norm(v), 1e-12)


def mesh(center, radii, seed, rings, segments):
    r = np.random.default_rng(seed)
    c, scale = np.asarray(center), np.asarray(radii)
    points, tris = [], []
    angle = r.uniform(0, math.tau)
    for j in range(rings + 1):
        theta = np.pi * j / rings
        for i in range(segments):
            phi = math.tau*i/segments + .11*(j % 2) + angle
            d = np.array([math.sin(theta)*math.cos(phi), math.sin(theta)*math.sin(phi), math.cos(theta)])
            shape = 1 + .10*math.sin(3*phi+.7)*math.sin(theta)**2 + r.uniform(-.09,.09)*math.sin(theta)
            p = c + scale*d*shape
            p[2] = max(p[2], .015)
            points.append(p)
            if j:
                n=(i+1)%segments
                a=(j-1)*segments+i
                b=(j-1)*segments+n
                d0=j*segments+i
                e=j*segments+n
                tris.extend([(a,d0,e),(a,e,b)])
    return np.array(points), tris


def generate():
    width,height=520,374
    ss=2
    output=np.zeros((height*ss,width*ss,4),np.uint8)
    depths=np.full(output.shape[:2],-1e10)
    camera_front=np.array([0,-.72,.694])
    screen_up=np.array([0,.694,.72])
    light=unit(np.array([-.55,-.54,.8]))
    specs=[
        ((-.14,.12,.64),(.79,.60,.83),1557,(143,139,117)),
        ((.51,-.40,.19),(.40,.31,.32),518,(134,130,108)),
        ((-.58,-.38,.105),(.29,.24,.21),823,(139,133,110)),
    ]
    pieces=[(*mesh(c,r,s,9,17),np.asarray(c),np.asarray(color)) for c,r,s,color in specs]
    allpos=np.concatenate([p[0] for p in pieces])
    xf=allpos[:,0]
    yf=allpos@screen_up
    sx=221/(xf.max()-xf.min())
    sy=191/(yf.max()-yf.min())
    for vertices,faces,center,base in pieces:
        projected=np.stack([(153+(vertices[:,0]-xf.min())*sx)*ss,
           (166+(yf.max()-vertices@screen_up)*sy)*ss],axis=-1)
        for fi,(a,b,c) in enumerate(faces):
            P,Q,R=vertices[[a,b,c]]
            cross=np.cross(Q-P,R-P)
            if np.linalg.norm(cross)<1e-7:
                continue
            norm=unit(cross)
            if np.dot(norm,(P+Q+R)/3-center)<0:
                norm=-norm
            A,B,C=projected[[a,b,c]]
            left,top=np.floor(np.min([A,B,C],axis=0)).astype(int)
            right,bottom=np.ceil(np.max([A,B,C],axis=0)).astype(int)
            if left>=right or top>=bottom:
                continue
            ys,xs=np.mgrid[top:bottom,left:right]
            dx=xs+.5-A[0];dy=ys+.5-A[1]
            uv=B-A; vv=C-A
            det=uv[0]*vv[1]-uv[1]*vv[0]
            if abs(det)<1e-7:
                continue
            m=(dx*vv[1]-dy*vv[0])/det
            n=(uv[0]*dy-uv[1]*dx)/det
            hit=P+m[...,None]*(Q-P)+n[...,None]*(R-P)
            z=hit@camera_front
            area=depths[top:bottom,left:right]
            keep=(m>=0)&(n>=0)&(m+n<=1)&(z>area)
            if not np.any(keep):
                continue
            x,y,h=hit[keep].T
            # Consistent lighting plus weathered strata, grain, and crevices.
            low=np.sin(10*x+3*y+10*h)*np.cos(10*y-4*h)
            distorted=h+.20*x-.12*y+.045*np.sin(11*x+6*y)+.025*np.sin(34*x-21*y)
            layers=np.sin(29*distorted)
            cracks=np.maximum(0,layers-.69)*(-44)+np.sin(57*distorted)*4
            cells=np.sin(33*x+24*y+14*h)*np.sin(37*y-19*h+4*x)*10
            grit=((np.sin(x*832+y*178+h*519)*85723)%1-.5)*16
            bright=max(0,np.dot(norm,light))
            diffuse=.74+.48*bright
            feet=1-.12*np.exp(-h.clip(min=0)*9)
            shade=(base*diffuse)[None,:]*feet[:,None]+(low*13+cracks+cells+grit+(fi%7-3)*1.15)[:,None]
            moss=(np.maximum(0,low+.16*np.sin(16*h)-.37)*.48*
                (1+.35*np.sin(21*x-19*y)))*max(0,norm[2]-.10)
            shade=shade*(1-moss[:,None])+np.array([114,119,71])*moss[:,None]
            out=output[top:bottom,left:right]
            out[keep,:3]=np.clip(shade,0,255).astype(np.uint8)
            out[keep,3]=255
            area[keep]=z[keep]
    return Image.fromarray(output,'RGBA').resize((width,height),Image.Resampling.LANCZOS)


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("output",type=Path)
    args=p.parse_args()
    image=generate()
    a=image.getchannel("A")
    bounds=a.point(lambda v:255 if v>=185 else 0).getbbox()
    assert bounds and 140<=bounds[0]<bounds[2]<=379 and 160<=bounds[1]<bounds[3]<=360
    image.save(args.output,lossless=True)
    print('shape',image.size,'visible bounds',bounds,'bytes',args.output.stat().st_size)


if __name__=="__main__":
    main()

