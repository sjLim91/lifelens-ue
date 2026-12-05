"""Draft a south-facing female arm using only stock arm pixels and measured reach."""
from pathlib import Path
import argparse
import json
import math
from PIL import Image, ImageDraw
from split_female import JOINTS, split

def add(a,b,k=1): return (a[0]+k*b[0],a[1]+k*b[1])
def sub(a,b): return (a[0]-b[0],a[1]-b[1])
def dot(a,b): return a[0]*b[0]+a[1]*b[1]
def unit(p):
    d=math.hypot(*p)
    return p[0]/d,p[1]/d
def ortho(p): return (-p[1],p[0])

def smooth(t):
    t=min(1,max(0,t))
    return t*t*(3-2*t)

def bend_torso(body,shoulder,weight):
    # The seat/legs stay exact. Small upper-body weight shift toward the
    # actual point, tapered at the waist. Never stretch the arm lengths.
    shift=(-4.5*weight,2.8*weight)
    def map_point(p):
        x,y=p
        blend=smooth((74-y)/15)*(.64+.36*smooth((x-46)/15))
        return add(p,shift,blend)
    scale=5
    canvas=Image.new('RGBA',(96*scale,112*scale))
    draw=ImageDraw.Draw(canvas)
    for y in range(0,74):
        for x in range(96):
            px=body.getpixel((x,y))
            if px[3]:
                points=[map_point((x,y)),map_point((x+1,y)),map_point((x+1,y+1)),map_point((x,y+1))]
                draw.polygon([(u*scale,v*scale) for u,v in points],fill=px)
    changed=canvas.resize((96,112),Image.Resampling.LANCZOS)
    changed.paste(body.crop((0,74,96,112)),(0,74))
    assert changed.crop((0,74,96,112)).tobytes()==body.crop((0,74,96,112)).tobytes()
    return changed,map_point(shoulder)

def solve(old,goal):
    s,e,w,h=old
    b,c,palm=math.dist(s,e),math.dist(e,w),math.dist(w,h)
    d_goal=math.dist(s,goal)
    if d_goal<1e-6:
        return old
    axis=unit(sub(goal,s))
    reach=max(abs(b-c)+.15,min(b+c-.28,d_goal-palm))
    elbow_axis=(b*b-c*c+reach*reach)/(2*reach)
    elbow_offset=math.sqrt(max(0,b*b-elbow_axis*elbow_axis))
    side=1 if dot(sub(e,s),ortho(axis))>=0 else -1
    elbow=add(add(s,axis,elbow_axis),ortho(axis),elbow_offset*side)
    wrist=add(s,axis,reach)
    tip=add(wrist,axis,palm)
    for before,after in zip((b,c,palm),(math.dist(s,elbow),math.dist(elbow,wrist),math.dist(wrist,tip))):
        assert abs(before-after)<1e-7
    return [s,elbow,wrist,tip]

def rig_frame(old,draft,shoulder,weight):
    out=[shoulder]
    for i in range(3):
        a,b=sub(old[i+1],old[i]),sub(draft[i+1],draft[i])
        angle0,angle1=math.atan2(a[1],a[0]),math.atan2(b[1],b[0])
        angle=angle0+weight*math.remainder(angle1-angle0,2*math.pi)
        out.append(add(out[-1],(math.cos(angle),math.sin(angle)),math.hypot(*a)))
    return out

def remap(arm,old,new):
    # Map source texels along their nearest stock limb segment; use each
    # original perpendicular offset to retain cross-section and source color.
    scale=5
    canvas=Image.new('RGBA',(96*scale,112*scale))
    pen=ImageDraw.Draw(canvas)
    def locate(x,y,seg):
        k,r=seg
        stem0=unit(sub(old[k+1],old[k]))
        stem1=unit(sub(new[k+1],new[k]))
        offset=sub((x,y),old[k])
        a,n=dot(offset,stem0),dot(offset,ortho(stem0))
        q=add(add(new[k],stem1,a),ortho(stem1),n)
        # Attenuate rotation at the fixed shoulder to pin the seam.
        weight=min(1,math.dist((x,y),old[0])/3.2)
        fixed=add((x,y),sub(new[0],old[0]))
        return tuple(scale*((1-weight)*v+weight*q[i]) for i,v in enumerate(fixed))
    def choose(p):
        dist=[]
        for i in range(3):
            u=unit(sub(old[i+1],old[i]))
            d=max(0,min(math.dist(old[i],old[i+1]),dot(sub(p,old[i]),u)))
            dist.append(math.dist(p,add(old[i],u,d)))
        k=min(range(3),key=dist.__getitem__)
        return k,dist[k]
    points=[]
    for y in range(112):
        for x in range(96):
            rgba=arm.getpixel((x,y))
            if rgba[3]:
                seg=choose((x+.5,y+.5))
                points.append((seg[1],x,y,rgba,seg))
    for _,x,y,rgba,seg in sorted(points,reverse=True):
        pen.polygon([locate(x,y,seg),locate(x+1,y,seg),locate(x+1,y+1,seg),locate(x,y+1,seg)],fill=rgba)
    return canvas.resize((96,112),Image.Resampling.LANCZOS)


if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('atlas',type=Path)
    ap.add_argument('receipt',type=Path)
    ap.add_argument('out',type=Path)
    a=ap.parse_args()
    src=Image.open(a.atlas).convert('RGBA')
    actual=json.loads(a.receipt.read_text())
    a.out.mkdir(parents=True,exist_ok=True)
    seen=set()
    rows=[]
    for draw in actual['native']:
        for item in draw['calls']:
            m=item.get('contact')
            x0,y0,w,h=item['rect']
            if not m or m['facing']!='S' or not item['asset'].endswith('/walk-rig-adult-female.png') or x0 not in JOINTS or (y0,w,h)!=(0,96,112):
                continue
            if x0 in seen:
                continue
            seen.add(x0)
            goal=tuple(m['source'])
            if not(0<=goal[0]<=96 and 0<=goal[1]<=112):
                rows.append(dict(rect=item['rect'],sourceTarget=goal,status='outside-frame'))
                continue
            old=JOINTS[x0]
            stock=src.crop((x0,0,x0+96,112))
            body,arm,_=split(stock,x0)
            bend,shoulder=bend_torso(body,old[0],1)
            draft=solve([shoulder,*[add(k,sub(shoulder,old[0])) for k in old[1:]]],goal)
            if math.dist(old[0],draft[-1])<1 or math.dist(goal,draft[-1])>3:
                rows.append(dict(rect=item['rect'],sourceTarget=goal,reachableError=math.dist(goal,draft[-1]),status='beyond-native-arm-reach'))
                continue
            for step in range(1,7):
                weight=smooth(step/6)
                bend,anchor=bend_torso(body,old[0],weight)
                joints=rig_frame(old,draft,anchor,weight)
                altered=remap(arm,old,joints)
                # Foreground at the center-facing reach; protect the intact
                # planted leg and foot separately, not a cutout in the skirt.
                for y in range(87,112):
                    for x in range(54,96):
                        if body.getpixel((x,y))[3]:
                            altered.putpixel((x,y),(0,0,0,0))
                result=Image.alpha_composite(bend,altered)
                box=(54,87,96,112)
                assert not any(v>=32 for v in altered.crop(box).getchannel("A").tobytes())
                result.paste(stock.crop(box),box)
                assert result.crop(box).tobytes()==stock.crop(box).tobytes()
                tx,ty=map(math.floor,joints[-1])
                area=[altered.getpixel((x,y))[3] for y in range(max(0,ty-2),min(112,ty+3)) for x in range(max(0,tx-2),min(96,tx+3))]
                if not any(v>=180 for v in area):
                    rows.append(dict(rect=item['rect'],step=step,sourceTarget=goal,hand=joints[-1],status='tip-no-strong-pixel'))
                    continue
                result.save(a.out/f'candidate-{x0}-{step}.png')
                rows.append(dict(rect=item['rect'],step=step,sourceTarget=goal,hand=joints[-1],
                    reachableError=math.dist(goal,joints[-1]),joints=joints,status='draft-not-browser-verified'))
    (a.out/'reach.json').write_text(json.dumps(rows,indent=2)+'\n')
    assert rows,'no eligible measured stock frames'