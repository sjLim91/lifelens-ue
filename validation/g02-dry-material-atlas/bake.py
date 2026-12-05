"""Bake world-oriented stock material grains for real continuous landforms.

The authoring output is a texture atlas with a dry-only alpha layer, not a map
or a stand-in for the Core mesh. No landform height or placement is modified.
"""
import argparse, json
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates
from relief_regions import sampled, retained, direction_field, STEP

SIDE=(285,204,317,261)
TOP=(207,210,265,245)
SIZE_PER_CHUNK=96
SAMPLE_SCALE=SIZE_PER_CHUNK//16

def linear(a):
    return np.maximum(0,np.minimum(1,a))

def soft(a):
    a=linear(a)
    return a*a*(3-2*a)

def original_crop(src,rect):
    im=np.asarray(src.convert('RGBA').crop(rect),dtype=float)/255
    assert np.all(im[:,:,3]>.95),rect
    return im[:,:,:3]

def tiled(src,u,v):
    width,height=src.shape[1],src.shape[0]
    # Mirrored material repeat has the same opposing-edge value by design.
    mx=(u%(2*width));my=(v%(2*height))
    xx=np.minimum(mx,2*width-1-mx);yy=np.minimum(my,2*height-1-my)
    return np.stack([map_coordinates(src[:,:,i],[yy,xx],order=1,mode='nearest') for i in range(3)],axis=2)

def alpha_feather(mask):
    if not np.any(mask): return np.zeros(mask.shape,dtype=float)
    near=distance_transform_edt(mask)-distance_transform_edt(~mask)
    return soft((near+4)/15)

def high(a,coords,interp=1):
    return map_coordinates(a.astype(np.float32),coords,order=interp,mode='nearest')

def create(view,grass,rock,out):
    h,wet,seam,origin=sampled(view)
    # With actual fixture query the source contains the real wet/river footprints.
    # Historical read-only receipts lack these keys; outputs using them are drafts.
    chunks=view['scene']['ground']
    has_footprints=all('waterFootprintLinear'in c and 'waterFootprintRadiusCells'in c for c in chunks)
    known_wet=wet.copy()
    geo=np.zeros_like(h,dtype=float); leaf=np.zeros_like(h,dtype=float)
    for q in chunks:
        i=int(round((q['x']-.5-origin[0])/STEP));j=int(round((q['y']-.5-origin[1])/STEP))
        geo[j:j+17,i:i+17]=float(q['rock'] or 0);leaf[j:j+17,i:i+17]=float(q['forest'] or 0)
        if q.get('waterFootprintLinear') or (q.get('waterFootprintRadiusCells') or 0)>0:
            known_wet[j:j+17,i:i+17]=True
    gi=gaussian_filter(geo,8);le=gaussian_filter(leaf,8)
    g,lo,hi=direction_field(h,4.5)
    cg,clo,chi=direction_field(h,11)
    z=gaussian_filter(h,4.5)
    broad=z-gaussian_filter(h,18)
    dry_distance=distance_transform_edt(~known_wet)
    dry=dry_distance>15
    ridge_ids,ridges=retained(dry&(lo<-.052)&(clo<-.018)&(broad>.011),h,'ridge',-lo)
    side_ids,sides=retained(dry&(g>.108)&(cg>.061)&(np.abs(broad)<.035),h,'slope',g)
    valley_ids,valleys=retained(dry&(hi>.052)&(chi>.018)&(broad<-.011),h,'valley',hi)
    def chosen(ids,groups):
        return np.isin(ids,[r['component'] for r in groups])
    rz=alpha_feather(chosen(ridge_ids,ridges))
    sz=alpha_feather(chosen(side_ids,sides))
    vz=alpha_feather(chosen(valley_ids,valleys))
    # Exposure is strictly paired with actual rock availability. No fake
    # rock stripe on a slope belonging to another material.
    stone=soft((gi-.25)/.50)*np.maximum(.67*rz,.82*sz)
    cover=soft((le-.16)/.55)*(.32+.48*vz)
    guard=soft((dry_distance-17)/12)
    rho=np.clip((cg-.025)*5.4,0,1)
    gy,gx=np.gradient(z,STEP)
    dims=((h.shape[0]-1)*SAMPLE_SCALE+1,(h.shape[1]-1)*SAMPLE_SCALE+1)
    yy,xx=np.indices(dims,dtype=float);yy/=SAMPLE_SCALE;xx/=SAMPLE_SCALE
    coords=[yy,xx]
    u=xx*STEP+origin[0];v=yy*STEP+origin[1]
    offset=high(z-gaussian_filter(z,7),coords)
    orient_x=high(gx,coords);orient_y=high(gy,coords)
    # Grain uses continuous world-oriented coordinates and slope-dependent
    # stretching, not one UV frame per chunk. Underlying height is untouched.
    grain_u=u*140+v*28+offset*670+orient_x*44
    grain_v=v*112-u*19+offset*960+orient_y*53
    top=tiled(original_crop(rock,TOP),grain_u,grain_v)
    side=tiled(original_crop(rock,SIDE),grain_u*.73+17,grain_v*.64-13)
    fullgrass=np.asarray(grass.convert('RGB'),dtype=float)/255
    turf=tiled(fullgrass,u*199+v*23+offset*480,v*171-u*14-offset*395)
    # Contact of mineral bedding and undergrowth is an area transition, not
    # monochrome patches. Both sides use original licensed LifeLens art.
    exposure=high(stone,coords)[:,:,None]
    steep=high(rho,coords)[:,:,None]
    under=high(cover,coords)[:,:,None]
    mineral=top*(1-steep)+side*steep
    moss=turf*.72+np.array([.030,.049,.025])
    plant=turf*(1-under)+moss*under
    composite=plant*(1-exposure)+mineral*exposure
    presence=high(np.maximum(.88*rz,np.maximum(.94*sz,.64*vz)),coords)
    alpha=high(guard,coords)*presence*(.34+.48*np.maximum(high(stone,coords),high(cover,coords)))
    alpha[high(known_wet,coords,0)>0]=0
    assert not np.any(alpha[high(known_wet,coords,0)>0])
    out.mkdir(exist_ok=True,parents=True)
    Image.fromarray(np.rint(linear(np.dstack([composite,alpha]))*255).astype(np.uint8)).save(out/'texture.png')
    affected={}
    for q in chunks:
        x=int(round((q['x']-.5-origin[0])*SIZE_PER_CHUNK))
        y=int(round((q['y']-.5-origin[1])*SIZE_PER_CHUNK))
        samples=int((alpha[y:y+SIZE_PER_CHUNK,x:x+SIZE_PER_CHUNK]>.015).sum())
        if samples: affected[f"{q['x']}:{q['y']}"]=samples
    receipts={'affectedChunks':affected,'origin':origin,'pixelsPerChunk':SIZE_PER_CHUNK,'dimensions':dims[::-1],
              'heightSeamDelta':seam,'stratifiedRegions':{'ridge':len(ridges),'slope':len(sides),'valley':len(valleys)},
              'atlasFootprintAware':has_footprints,'rockRects':[TOP,SIDE],
              'activePixels':int((alpha>.015).sum()),'mineralPixels':int(((exposure[:,:,0]>.27)&(alpha>.015)).sum())}
    (out/'atlas.json').write_text(json.dumps(receipts,indent=2)+'\n')
    print(json.dumps(receipts))

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('source',type=Path);p.add_argument('grass',type=Path);p.add_argument('rock',type=Path);p.add_argument('output',type=Path)
    a=p.parse_args()
    doc=json.loads(a.source.read_text()); view=doc['viewports'][0]
    create(view,Image.open(a.grass),Image.open(a.rock),a.output)
