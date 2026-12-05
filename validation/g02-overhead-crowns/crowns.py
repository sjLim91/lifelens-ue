"""Original seeded distant-tree artwork: project foliage clusters from a 3D crown volume."""
from pathlib import Path
from random import Random
from math import sin,cos,pi,hypot,sqrt
from PIL import Image,ImageDraw,ImageFilter
ROOT=Path(__file__).resolve().parent/'art'
(ROOT).mkdir(exist_ok=True)
S=2; W=160*S; H=132*S
colors={'pine':(54,89,60),'cedar':(49,89,73),'oak':(82,106,56)}
for i,(name,base) in enumerate(colors.items()):
 r=Random(80072+i*97);layers=[]
 def proj(x,y,z): return (W/2+x*S,(106+y*.49-z*.76)*S)
 branch=Image.new('RGBA',(W,H)); bd=ImageDraw.Draw(branch)
 x,y=proj(0,0,0); X,Y=proj(1,0,40);bd.line((x,y,X,Y),fill=(68,59,43,255),width=4*S)
 for j in range(17 if name=='oak' else 28):
  p=r.random(); az=r.random()*2*pi
  if name=='pine':
   z=28+p*48; radius=(1-.62*p)*(23+r.random()*9); cluster=10*(1-.4*p)
  elif name=='cedar':
   z=24+p*51; radius=(1-.55*p)*(31+r.random()*13); cluster=9*(1-.34*p)
  else:
   z=34+p*31; radius=(14+r.random()*27)*(1-.3*p);cluster=13
  x0,y0=radius*cos(az),radius*sin(az);xx,yy=proj(x0,y0,z)
  x1,y1=proj(0,0,max(10,z-16));bd.line((x1,y1,xx,yy),fill=(66,60,42,246),width=2*S)
  for k in range(35 if name=='oak' else 32):
   q=r.random()*2*pi;d=cluster*sqrt(r.random()); x,y=x0+d*cos(q),y0+d*sin(q)
   z0=z+r.uniform(-6,10)-d*.22; size=r.uniform(2.1,4.15)*(1 if name=='oak' else .82)
   v=1.08-.19*(d/cluster)+.34*(z0/82)-.14*(x/46)+r.uniform(-.14,.08)
   layers.append((y*.58+z0*.28,x,y,z0,size,v,q))
 for k in range(120):
  q=r.random()*2*pi;d=14*sqrt(r.random());x,y=d*cos(q),d*sin(q)
  z=(74 if name=='pine' else 71)+r.uniform(-9,6)-d*.25;size=r.uniform(2.2,4.7)
  layers.append((y*.58+z*.28,x,y,z,size,1.30+r.uniform(-.18,.12),q))
 im=branch; draw=ImageDraw.Draw(im)
 for _,x,y,z,w,v,q in sorted(layers):
  cx,cy=proj(x,y,z);w*=S
  c=tuple(max(0,min(255,round(f*v)))for f in base)
  pts=[(cx+cos(q+t*2*pi/9)*w*r.uniform(.48,1.2),cy+sin(q+t*2*pi/9)*w*r.uniform(.51,.84))for t in range(9)]
  draw.polygon(pts,fill=(*c,245))
  if r.random()<.58:
   gl=tuple(min(255,t+22)for t in c)
   draw.line([(cx-w*.41,cy-w*.19),(cx+w*.13,cy-w*.53)],fill=(*gl,236),width=S)
 im=im.resize((160,132),Image.Resampling.LANCZOS)
 im.save(ROOT/f'qa-overhead-{name}.png',optimize=True)
