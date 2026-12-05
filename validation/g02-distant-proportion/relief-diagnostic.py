"""Isolated structural test; not product rendering, no world/camera data writes."""
import json, math, hashlib
from pathlib import Path
import numpy as np
from PIL import Image

data=json.loads(Path('volume-layout.json').read_text())
scene=data['viewports'][0]['scene']
cx,cy=-40,35
land=[c for c in scene['ground'] if abs(c['x']-cx)<=1 and abs(c['y']-cy)<=1]
assert len(land)==9 and all(c['water']=='None' and len(c['heights'])==289 for c in land)
parts={'pine':(112,315,254,258),'cedar':(152,290,176,283),'oak':(104,283,270,266),'rock':(140,160,239,200)}
sprites={}
for name,(x,y,w,h) in parts.items():
    a=Image.open(name+'.webp').convert('RGBA')
    sprites[name]=a.crop((x,y,x+w,y+h))
plants=[p for p in scene['plants'] if abs(p['gx']-cx)<=1.49 and abs(p['gy']-cy)<=1.49]
plants.sort(key=lambda p:p['gy'])
W,H,T=760,560,202.0

def project(gx,gy,z,stretch):
    return (W/2+(gx-cx)*T,H*.52+(gy-cy)*T*.77-(z-.58)*T*stretch)

def run(stretch,canopy_scale):
    depth=np.full((H,W),-999.,dtype=np.float64)
    draw=np.full((H,W),-999.,dtype=np.float64)
    hit=np.zeros((H,W),dtype=np.uint16)
    rgb=np.full((H,W,3),(50,66,61),dtype=np.uint8)
    folds=0
    for c in land:
        height=np.array(c['heights']).reshape(17,17)
        for y in range(16):
            for x in range(16):
                for f in [((x,y),(x+1,y),(x+1,y+1)),((x,y),(x+1,y+1),(x,y+1))]:
                    world=np.array([(c['x']-.5+px/16,c['y']-.5+py/16,height[py,px]) for px,py in f])
                    screen=np.array([project(*v,stretch) for v in world])
                    ax,ay=screen[0]; ux,uy=screen[1]-screen[0]; vx,vy=screen[2]-screen[0]
                    area=ux*vy-uy*vx
                    if abs(area)<1.e-6:continue
                    if area<0:folds+=1
                    l=max(0,math.ceil(min(screen[:,0])-.5));r=min(W,math.floor(max(screen[:,0])-.5)+1)
                    t=max(0,math.ceil(min(screen[:,1])-.5));b=min(H,math.floor(max(screen[:,1])-.5)+1)
                    if l>=r or t>=b:continue
                    sy,sx=np.ogrid[t:b,l:r]; dx,dy=sx+.5-ax,sy+.5-ay
                    i=(dx*vy-dy*vx)/area;j=(ux*dy-uy*dx)/area;k=1-i-j
                    ok=(i>=-1e-8)&(j>=-1e-8)&(k>=-1e-8)
                    gy=k*world[0,1]+i*world[1,1]+j*world[2,1]
                    gx=k*world[0,0]+i*world[1,0]+j*world[2,0]
                    draw[t:b,l:r][ok]=gy[ok]
                    hit[t:b,l:r][ok]+=1
                    val=depth[t:b,l:r]
                    front=ok&(gy>val)
                    val[front]=gy[front]
                    # Diagnostic palette only, identical source and light in both runs.
                    normal=np.cross(world[1]-world[0],world[2]-world[0]);normal/=np.linalg.norm(normal)
                    slope=min(1,max(0,(1-normal[2])*.9+c['rock']*.65))
                    grass=np.array((108,142,91),float);stone=np.array((139,134,109),float)
                    base=(1-slope)*grass+slope*stone
                    light=1+np.dot(normal,[-.33,-.31,0])*.38
                    noise=3*np.sin(gx*25+np.sin(gy*19))+2*np.sin(gy*43-gx*17)
                    color=np.clip(light*base[None,None,:]+noise[:,:,None],0,255).astype(np.uint8)
                    rgb[t:b,l:r][front]=color[front]
    canopy=Image.fromarray(rgb).convert('RGBA')
    ground=canopy.copy()
    pixels=0
    for p in plants:
        sx,sy=project(p['gx'],p['gy'],p['h'],stretch)
        m=1 if p['species']=='rock' else canopy_scale
        width,height=max(1,round(p['width']*T*m/scene['view']['tile'])),max(1,round(p['height']*T*m/scene['view']['tile']))
        x,y=round(sx-width/2),round(sy-height)
        a,b,c,d=max(0,x),max(0,y),min(W,x+width),min(H,y+height)
        if a>=c or b>=d:continue
        native=sprites[p['species']].resize((width,height),Image.Resampling.LANCZOS)
        cropped=np.array(native.crop((a-x,b-y,c-x,d-y)))
        # Samples behind a nearer real terrain point are masked; the tree's root is never moved in world.
        alpha=cropped[:,:,3]
        blocked=(depth[b:d,a:c]>p['gy']+.08)&(alpha>0)
        pixels+=int(blocked.sum())
        alpha[blocked]=0
        canopy.alpha_composite(Image.fromarray(cropped),(a,b))
    prefix='paired-'+str(stretch)+'-'+str(canopy_scale)
    ground.save(prefix+'-ground.png')
    canopy.save(prefix+'.png')
    delta=np.where(np.isfinite(depth)&(depth>-900),depth-draw,0)
    stats={'scale':stretch,'canopyScale':canopy_scale,'triangles':9*512,'folded':folds,'multiplePixels':int((hit>1).sum()),
        'latestDiffGtQuarterCell':int((delta>(.25/32)).sum()),'maxDepthGapGridCells':float(delta.max()*32),
        'actualRootCount':len(plants),'treeAlphaSamplesMasked':pixels,'insideDryPanelPixels':int((hit>0).sum())}
    return stats

results=[run(v,m) for v,m in ((1.30,1.0),(1.30,.60),(1.90,1.0),(1.90,.60))]
report={'dataSource':'47463748865:15907827890', 'worldSeed':scene['seed'],'scene':data['source'],
    'center':[cx,cy],'nineChunks':[[c['x'],c['y']] for c in land],
    'snapshotSHA256':hashlib.sha256(json.dumps([c['heights'] for c in land],separators=(',',':')).encode()).hexdigest(),
    'status':'독립 지형 읽기 진단, 제품 화면 아님. 원본과 동일한 위치, 시험용 바닥색, 3D 수관 아님.',
    'results':results}
Path('paired-proof.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
print(report)
