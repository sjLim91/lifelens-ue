"""Morph stock-to-reach via semantic registration, not unaligned overlays."""
from pathlib import Path
import argparse, json
import numpy as np
from scipy.spatial import Delaunay
from scipy.ndimage import map_coordinates, distance_transform_edt
from PIL import Image

# Matched outlines and joints manually read from exact 96x112 stock and
# established v2 reach sprites. Fixed floor and stance are common endpoints.
A=[(45,53),(49,56),(55,56),(60,58),(64,61),(68,68),(64,80),
   (41,58),(40,65),(37,74),(36,81),(38,85),(45,65),(52,69),
   (57,75),(58,89),(58,101),(44,72),(39,81),(37,86),(50,48),(29,65)]
B=[(43,56),(41,54),(48,51),(59,50),(65,58),(67,67),(64,75),
   (40,62),(35,68),(32,75),(33,86),(34,92),(46,65),(52,69),
   (57,75),(58,89),(58,101),(44,72),(39,81),(37,86),(49,47),(26,72)]
C=[(46,51),(50,54),(56,53),(61,57),(65,59),(68,66),(67,74),
   (41,56),(38,61),(35,70),(35,76),(36,79),(45,65),(52,69),
   (57,75),(58,89),(58,101),(44,72),(39,81),(37,86),(50,46),(28,64)]
FIX=[(0,0),(48,0),(95,0),(0,56),(95,56),(0,111),(48,111),(95,111),(75,99),(24,99),(71,84),(49,105)]
A,B,C=[np.asarray(x+FIX,dtype=float) for x in (A,B,C)]
SIZE=(112,96)
Y,X=np.indices(SIZE,dtype=float)
POINTS=np.column_stack([X.ravel()+.5,Y.ravel()+.5])

def premult(im):
    p=np.asarray(im,dtype=float)/255
    p[:,:,:3]*=p[:,:,3,None]
    return p

def registration(left,right,start,end,t):
    if t<=0:return left.copy()
    if t>=1:return right.copy()
    blend=start*(1-t)+end*t
    mesh=Delaunay(blend)
    ch=mesh.find_simplex(POINTS); ok=ch>=0; tri=ch[ok]
    p=POINTS[ok]-mesh.transform[tri,2]
    bary=np.einsum('ijk,ik->ij',mesh.transform[tri,:2],p)
    weight=np.column_stack([bary,1-bary.sum(axis=1)])
    def warp(im,source):
        src=np.einsum('ij,ijk->ik',weight,source[mesh.simplices[tri]])
        coords=[src[:,1]-.5,src[:,0]-.5]
        field=premult(im)
        return np.column_stack([map_coordinates(field[:,:,i],coords,order=1,mode='nearest') for i in range(4)])
    def registered_surface(values):
        image=np.zeros((len(POINTS),4))
        image[ok]=values
        image=image.reshape(*SIZE,4)
        alpha=image[:,:,3]
        mask=alpha>=.50
        inside=distance_transform_edt(mask)
        outside,nearest=distance_transform_edt(~mask,return_indices=True)
        # Signed silhouette has one positive surface and positive foreground.
        signed=inside-outside
        opaque=np.maximum(image[nearest[0],nearest[1],3],1e-5)
        shade=image[nearest[0],nearest[1],:3]/opaque[:,:,None]
        return signed,shade
    left_d,left_c=registered_surface(warp(left,start))
    right_d,right_c=registered_surface(warp(right,end))
    signed=(1-t)*left_d+t*right_d
    central=np.clip(signed*.86+.5,0,1)
    rgba=np.dstack([left_c*(1-t)+right_c*t,central])
    return Image.fromarray((rgba*255).clip(0,255).round().astype('uint8'))

def sample(image,poses,out):
    out.mkdir(parents=True,exist_ok=True)
    pre=image.crop((960,0,1056,112));post=image.crop((1056,0,1152,112))
    peak=Image.open(poses/'p04.png').convert('RGBA')
    data=json.loads((poses/'receipt.json').read_text()); peak_row=data['poses'][4]
    rows=[]
    for k in range(33):
        frame=8+k/4
        if frame<10:
            t=(frame-8)/2;t=t*t*(3-2*t);im=registration(pre,peak,A,B,t)
            tip=np.array(A[11])*(1-t)+np.array(peak_row['jointPositions'][3])*t
        elif frame<=13:
            im=peak.copy();tip=peak_row['jointPositions'][3]
        else:
            t=(frame-13)/3;t=t*t*(3-2*t);im=registration(peak,post,B,C,t)
            tip=np.array(peak_row['jointPositions'][3])*(1-t)+np.array(C[11])*t
        # Region independent of upper-body registration, locked to this
        # exact native pose's foot and ankle pixels.
        native=pre if frame<11.5 else post
        locked=(50,94,69,110)
        im.paste(native.crop(locked),(locked[0],locked[1]))
        assert im.crop(locked).tobytes()==native.crop(locked).tobytes()
        im.save(out/f'p{k:02d}.png')
        row={**peak_row,'name':f'p{k:02d}','frame':frame,'jointPositions':[None,None,None,list(tip)],
             'registration':'single-signed-silhouette-affine','protectedBox':locked,
             'protectedBodyChangedPixels':0}
        rows.append(row)
    assert Image.open(out/'p00.png').tobytes()==pre.tobytes()
    assert Image.open(out/'p32.png').tobytes()==post.tobytes()
    result={**data,'poses':rows,'exactStockEndpointCount':2}
    (out/'receipt.json').write_text(json.dumps(result,indent=2)+'\n')

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('source',type=Path);p.add_argument('poses',type=Path);p.add_argument('output',type=Path)
    a=p.parse_args();sample(Image.open(a.source).convert('RGBA'),a.poses,a.output)
