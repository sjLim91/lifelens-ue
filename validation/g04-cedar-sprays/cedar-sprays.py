"""Deterministic original 2.5D cedar study, projected from branching 3D sprays."""
from PIL import Image, ImageDraw, ImageFilter
import random, math, sys
rng=random.Random(248061)
S=2
W,H=480,592
O=(240,568)
F=265
out=Image.new('RGBA',(W*S,H*S))
draws=[]
def p(x,y,z): return ((O[0]+F*x)*S,(O[1]-F*(z-.20*y))*S)
def line(a,b,color,w): draws.append(((a[1]+b[1])*.5,(a,b,color,w)))
def arc(a,b,t): return tuple((1-t)*x+t*y for x,y in zip(a,b))
def rgb(base,delta):
 return tuple(max(0,min(255,round(n+delta))) for n in base)+(255,)
def pos(angle,r,z): return (r*math.cos(angle),r*math.sin(angle),z)
def unit(a,b):
 d=[n-m for m,n in zip(a,b)]; l=math.sqrt(sum(x*x for x in d))
 return [x/l for x in d]
for tier in range(10):
 h=.245 + tier*.077
 n=6 if tier<5 else (5 if tier<8 else 4)
 phase=tier*2.39996
 for j in range(n):
  angle=phase+j*math.tau/n+rng.uniform(-.17,.17)
  z=h+rng.uniform(-.027,.028)
  length=(.338*(1-h)**.71+.008)*rng.uniform(.75,1.15)
  if tier<2:length*=.8+tier*.11
  # Curving main limb with tapered tip, longer than its subtle branches.
  def main(t):
   a=angle+math.sin(t*2.8+j)*.08
   return pos(a,length*t,z-.035*t+.045*t*t)
  for k in range(13):
   a,b=main(k/13),main((k+1)/13)
   line(a,b,rgb((88,70,49),rng.uniform(-12,10)),max(.5,2.6*(1-k/15)*(1-z*.7)))
  for u in range(2,13):
   t=u/13
   point=main(t)
   for side in [-1,1]:
    bend=angle+side*rng.uniform(.42,1.58)
    reach=length*(.34*(1-t)**.68+.07)*rng.uniform(.75,1.24)
    tip=(point[0]+reach*math.cos(bend),point[1]+reach*math.sin(bend),point[2]+rng.uniform(-.017,.026)-.018*t)
    line(point,tip,rgb((92,82,52),rng.uniform(-12,12)),.72)
    for f in range(1,12):
     at=f/12
     twig=arc(point,tip,at)
     # Needles gather in radial short sprays and leave small air gaps.
     for k in range(8):
      a=bend+math.pi*(.53+k*.12)+rng.uniform(-.31,.31)
      depth=rng.uniform(.2,1)
      span=(.017*(1-at)**.4+.009)*rng.uniform(.47,1.37)
      bottom=(twig[0]+.003*math.cos(a),twig[1]+.003*math.sin(a),twig[2]+rng.uniform(-.008,.008))
      end=(bottom[0]+span*math.cos(a),bottom[1]+span*math.sin(a),bottom[2]+span*(.60+depth*.62))
      side_light=max(0,-.55*math.cos(a)-.82*math.sin(a))
      tip_light=max(0,-.66*math.cos(angle)-.3*math.sin(angle))
      v=-35 + 44*side_light+28*tip_light+9*h+18*t+rng.uniform(-24,20)
      if k%5==0: v+=12
      line(bottom,end,rgb((87,101,57),v),rng.uniform(.53,1.18))
# Slender terminal sprig and bark relief.
for i in range(160):
 a=rng.uniform(0,math.tau); z=rng.uniform(.93,1.002)
 r=(1.01-z)*rng.uniform(.07,.3)
 point=pos(a,r,z); tip=pos(a,r+.008+rng.random()*.012,z+rng.uniform(.005,.022))
 line(point,tip,rgb((103,119,64),rng.uniform(-18,22)),.78)
back=ImageDraw.Draw(out)
def xy(z,x):return p(x,0,z)
# Bark rendered in perspective as many thin bands, with irregular exposed edges.
bark=[(.0,.029),(.035,.023),(.10,.016),(.25,.014),(.44,.012),(.70,.008),(.96,.003)]
verts=[xy(z,-r-.007*math.sin(z*20)) for z,r in bark]+[xy(z,r-.007*math.sin(z*20)) for z,r in bark[::-1]]
back.polygon(verts,fill=(76,61,43,255))
for j in range(85):
 xx=rng.uniform(-.025,.025)
 z=rng.uniform(.012,.35)
 le=rng.uniform(.04,.32)
 xs=xx*max(.4,1-z)
 drift=rng.uniform(-.004,.003)
 back.line([xy(z,xs),xy(z+le*.45,xs*(1-le*.7)+drift),xy(z+le,xs*(1-le*.9))],
           fill=rgb((101,79,51),rng.uniform(-33,31)),width=1 if j%6 else 2)
for a in [-.32,1.2,2.75,3.73,5.67]:
 mid=pos(a,.029,.019); tip=pos(a,.055,.003)
 back.line([p(0,0,.055),p(*mid),p(*tip)],fill=(89,72,47,255),width=max(1,round(1.7*S)))
for _,(a,b,color,w) in sorted(draws,key=lambda x:x[0],reverse=True):
 back.line([p(*a),p(*b)],fill=color,width=max(1,round(w*S)))
out=out.resize((W,H),Image.Resampling.LANCZOS)
crop=(152,290,328,573)
alpha=out.getchannel('A')
print('strong',alpha.point(lambda a:255 if a>=185 else 0).getbbox(),'all',alpha.getbbox(),'strokes',len(draws))
out.save(sys.argv[1] if len(sys.argv)>1 else 'cedar-sprays.webp',lossless=True,method=6)
