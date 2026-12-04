"""Read-only G02 geometry experiment. Locate a skyline on the real ground,
not where the streamed terrain window ends. Units are observed chunks."""
import math,sys,json
from pathlib import Path
root=Path(sys.argv[1])
regions=[]
for name in ('ridge','valley'):
 d=json.loads((root/(name+'.json')).read_text())
 terrain={(x['x']-d['x'],x['y']-d['y']):x['elevationSamples'] for x in d['chunks']}
 def h(x,y):
  ox,oy=math.floor(x+.5),math.floor(y+.5)
  a=terrain.get((ox,oy))
  if a is None:return None
  u,v=(x-ox+.5)*16,(y-oy+.5)*16
  c,r=min(15,math.floor(u)),min(15,math.floor(v))
  xx,yy=u-c,v-r
  q=[a[r*17+c],a[r*17+c+1],a[(r+1)*17+c],a[(r+1)*17+c+1]]
  # Same diagonal as the piecewise triangular adaptive terrain.
  return q[0]*(1-xx)+q[1]*(xx-yy)+q[3]*yy if xx>=yy else q[0]*(1-yy)+q[2]*(yy-xx)+q[3]*xx
 def camera(x,y,base,yaw,lift):
  eye=h(x,y)+lift
  rays=[]
  for sweep in range(-25,26,2):
   a=yaw+math.radians(sweep)
   values=[]
   for q in range(2,100):
    distance=q*.085
    tx,ty=x+math.sin(a)*distance,y+math.cos(a)*distance
    v=h(tx,ty)
    if v is None:break
    values.append((math.degrees(math.atan2((v-eye)*1.52,distance)),q,tx,ty))
   if not values: continue
   crest=max(values)
   # A horizon must clear the visible outer rim and remain in the interior,
   # not simply be the highest corner available at the streamed boundary.
   tail=max(v[0] for v in values[-7:])
   rim=values[-1][1]-crest[1]
   a,_,_,_=crest
   if rim>=13 and a-tail>=.7 and a>0.3:rays.append([sweep,a,round(a-tail,3),round(crest[1]*.085,3)])
  if not rays:return None
  levels=[r[1] for r in rays]
  return {'camera':[x,y,eye], 'directionDeg': round(math.degrees(yaw),3), 'lift':lift,'accepted':len(rays),'variation':max(levels)-min(levels),'max':max(levels),'rays':rays}
 poses=[]
 for x in range(-3,4):
  for y in range(-3,4):
   if x*x+y*y<3:continue
   base=math.atan2(-x,-y)
   for offset in (-14,0,14):
    yaw=base+math.radians(offset)
    for lift in (.055,.095,.15):
     row=camera(x,y,base,yaw,lift)
     if row is not None:poses.append(row)
 poses.sort(key=lambda x:(x['accepted'],min(x['variation'],10),x['max']),reverse=True)
 assert poses, name
 regions.append({'name':name,'cloudSizes':len(terrain),'qualifiedViewpoints':len(poses),'choice':poses[0], 'alternate':next((j for j in poses if j['camera'][:2]!=poses[0]['camera'][:2]),None)})
(root/'terrain-horizon-poses.json').write_text(json.dumps(regions,indent=2))
for x in regions:print(json.dumps({'name':x['name'],'tested':360,'qualified':x['qualifiedViewpoints'],'details':{k:x['choice'][k] for k in ('camera','directionDeg','lift','accepted','variation','max')}}))
