"""Use exact captured Core samples to locate broad continuous landform regions.

This produces art guides, not new terrain, water, or production rendering.
"""
import argparse
import json
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter, label, binary_erosion

STEP=1/16
def sampled(view):
    rows=view['scene']['ground']
    x0=min(v['x'] for v in rows); y0=min(v['y'] for v in rows)
    x1=max(v['x'] for v in rows); y1=max(v['y'] for v in rows)
    h=np.full(((y1-y0+1)*16+1,(x1-x0+1)*16+1),np.nan)
    wet=np.zeros(h.shape,dtype=bool)
    seam=0.
    for v in rows:
        x=(v['x']-x0)*16;y=(v['y']-y0)*16
        r=np.asarray(v['heights'],dtype=float).reshape(17,17)
        old=h[y:y+17,x:x+17]
        seam=max(seam,float(np.nanmax(np.abs(old-r),initial=0)))
        h[y:y+17,x:x+17]=r
        if v['water']!='None':wet[y:y+17,x:x+17]=True
    assert np.isfinite(h).all()
    return h,wet,seam,(x0-.5,y0-.5)

def direction_field(h,sigma):
    z=gaussian_filter(h,sigma=sigma)
    gy,gx=np.gradient(z,STEP)
    gyy,gyx=np.gradient(gy,STEP)
    gxy,gxx=np.gradient(gx,STEP)
    off=(gyx+gxy)*.5
    middle=(gxx+gyy)*.5
    rad=np.hypot((gxx-gyy)*.5,off)
    return np.hypot(gx,gy),middle-rad,middle+rad

def retained(mask,h,sign,strength):
    labels,n=label(mask)
    rows=[]
    for i in range(1,n+1):
        y,x=np.nonzero(labels==i)
        if len(x)<110 or not len(y):continue
        width=float((x.max()-x.min()+1)*STEP)
        length=float((y.max()-y.min()+1)*STEP)
        if max(width,length)<.85 or min(width,length)<.20:continue
        rows.append({'kind':sign,'component':i,'nodes':len(x),
             'boundsIndex':[int(x.min()),int(y.min()),int(x.max()),int(y.max())],
             'centroidIndex':[float(x.mean()),float(y.mean())],
             'heightRange':[float(h[y,x].min()),float(h[y,x].max())],
             'strength':float(np.mean(strength[y,x]))})
    return labels,rows

def run(path,out):
    source=json.loads(path.read_text())
    v=source['viewports'][0];h,wet,seam,origin=sampled(v)
    # This uses chunk water categories (not footprint data); the eroded margin
    # prevents isolated one-cell edges from being treated as reliable art guides.
    dry=binary_erosion(~wet,iterations=8)
    slope,gmin,gmax=direction_field(h,4.5)
    coarse,lo,hi=direction_field(h,11)
    anomaly=gaussian_filter(h,4.5)-gaussian_filter(h,18)
    modes={
      'valley': (dry&(gmax>.052)&(hi>.018)&(anomaly<-.011),gmax),
      'ridge': (dry&(gmin<-.052)&(lo<-.018)&(anomaly>.011),-gmin),
      'slope': (dry&(slope>.108)&(coarse>.061)&(np.abs(anomaly)<.035),slope),
    }
    rows=[];groups={}
    for typ,(mask,strength) in modes.items():
        labels,summary=retained(mask,h,typ,strength)
        groups[typ]=labels
        rows.extend(summary)
    counts={typ:sum(r['kind']==typ for r in rows) for typ in modes}
    center=v['scene']['view']
    i=int(round((center['x']-origin[0])/STEP));j=int(round((center['y']-origin[1])/STEP))
    close={typ:int(sum(1 for r in rows if r['kind']==typ and (
        r['boundsIndex'][0]-8<=i<=r['boundsIndex'][2]+8 and r['boundsIndex'][1]-8<=j<=r['boundsIndex'][3]+8))) for typ in modes}
    proof={'source':source['source'],'seed':v['scene']['seed'],'origin':origin,
            'step':STEP,'nodes':int(h.size),'seamHeightDiff':seam,'dryNodes':int(dry.sum()),
            'landforms':counts,'nearCamera':close,'regions':rows}
    if out:
        out.mkdir(parents=True,exist_ok=True)
        (out/'receipt.json').write_text(json.dumps(proof,indent=2)+'\n')
        np.savez_compressed(out/'art-guide.npz',height=h,dry=dry,**groups)
    print(json.dumps({k:v for k,v in proof.items() if k!='regions'},ensure_ascii=False))

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('source',type=Path);p.add_argument('--out',type=Path)
    a=p.parse_args();run(a.source,a.out)
