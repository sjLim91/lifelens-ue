"""License-preserving resident head study using existing LifeLens model bytes.
Not a game asset export. No change to Core, skeleton, weights, UV or textures.
Usage: blender -b --factory-startup --threads 4 --python make-heads.py
"""
import bpy,math,os,json,hashlib
from pathlib import Path
from mathutils import Vector
root=Path(os.environ.get('LL_MORPH_ROOT','/tmp/ll-head-study'))
path=root/'resident-male.glb'
raw=path.read_bytes()
gitblob=hashlib.sha1(b'blob '+str(len(raw)).encode()+b'\0'+raw).hexdigest()
if os.environ.get('LL_MORPH_GIT_BLOB'):assert gitblob==os.environ['LL_MORPH_GIT_BLOB']
def bell(x,c,w):return math.exp(-((x-c)/w)**2)
def ease(x):
 x=min(1,max(0,x));return x*x*(3-2*x)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(path))
body=bpy.data.objects.get('NativeResidentBody')
eyes=bpy.data.objects.get('NativeResidentEyes')
hair=bpy.data.objects.get('NativeResidentHair')
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
assert body and eyes and hair and rig
for ob in (body,eyes,hair):
 assert ob.vertex_groups.get('Head') is not None
original={o.name:[v.co.copy() for v in o.data.vertices] for o in (body,eyes,hair)}
weights={o.name:[[ (g.group,g.weight) for g in v.groups] for v in o.data.vertices] for o in (body,eyes,hair)}
skeleton={bone.name:[*bone.head_local,*bone.tail_local] for bone in rig.data.bones}
def shape(mode):
 counts={}
 for ob in (body,hair):
  n=0;dmax=0.0
  M=ob.matrix_world;inv=M.inverted()
  hg=ob.vertex_groups['Head'].index
  for v,src,wts in zip(ob.data.vertices,original[ob.name],weights[ob.name]):
   p=M@src
   v.co=src
   if mode==0:continue
   w=next((weight for i,weight in wts if i==hg),0)
   if w<.80 or p.z<1.532:continue
   z=p.z; x=p.x
   if ob==body:
    # Localized jaw and mid-cheek variation. Preserve eye sockets,
    # mouth vertices near centreline, neck, skin material, and weights.
    jaw=bell(z,1.572,.024)*ease((abs(x)-.027)/.023)
    cheek=bell(z,1.620,.022)*ease((abs(x)-.040)/.019)
    front=ease((.034-p.y)/.100)
    v.co=inv@Vector((x*(1+w*front*((.16 if mode==1 else -.13)*jaw+(-.08 if mode==1 else .10)*cheek)),p.y,z))
   else:
    # Use the existing hair surface, material and skin weights. Change
    # only crown volume/asymmetry and taper from the shared lower edge.
    f=ease((z-1.641)/.131)
    sx=1+f*(.045 if mode==1 else .14)
    sy=1+f*(.025 if mode==1 else .10)
    h=f*(.019 if mode==1 else .006)
    v.co=inv@Vector((x*sx,p.y*sy,z+h))
   move=(v.co-src).length
   if move>1e-7:n+=1;dmax=max(dmax,move)
  counts[ob.name]={'changed':n,'maxBindShift':dmax}
 assert [v.co for v in eyes.data.vertices]==original[eyes.name]
 assert skeleton=={b.name:[*b.head_local,*b.tail_local] for b in rig.data.bones}
 for ob in (body,eyes,hair):
  assert weights[ob.name]==[[ (g.group,g.weight) for g in v.groups] for v in ob.data.vertices]
  assert len(original[ob.name])==len(ob.data.vertices)
 return counts
S=bpy.context.scene
S.render.engine='CYCLES';S.cycles.device='CPU';S.cycles.samples=28;S.cycles.use_denoising=False
S.render.resolution_x=180;S.render.resolution_y=202;S.render.resolution_percentage=100
S.render.film_transparent=True;S.render.image_settings.color_mode='RGBA'
S.world.use_nodes=True;S.world.node_tree.nodes.get('Background').inputs['Strength'].default_value=.3
S.view_settings.view_transform='AgX'
focus=Vector((0,-.015,1.64))
def lamp(name,offset,power,size,iso):
 d=bpy.data.lights.new(name,'AREA');d.energy=power;d.shape='DISK';d.size=size;d.color=iso
 o=bpy.data.objects.new(name,d);bpy.context.collection.objects.link(o)
 o.location=focus+Vector(offset);o.rotation_euler=(focus-o.location).to_track_quat('-Z','Y').to_euler()
lamp('key',(-.65,-1,.84),44,1.0,(1,.85,.72));lamp('fill',(.61,-.54,.48),22,.86,(.70,.79,1));lamp('rim',(.08,.66,.50),32,.86,(1,.91,.77))
d=bpy.data.cameras.new('camera');d.type='ORTHO';d.ortho_scale=.35
cam=bpy.data.objects.new('camera',d);bpy.context.collection.objects.link(cam);S.camera=cam
report={}
for v in range(3):
 report[v]=shape(v)
 for i in range(8):
  a=i*math.pi/4;cam.location=focus+Vector((.9*math.sin(a),-.9*math.cos(a),.19))
  cam.rotation_euler=(focus-cam.location).to_track_quat('-Z','Y').to_euler()
  S.render.filepath=str(root/('rig-safe-%s-%s.png'%(v,i)))
  if not os.environ.get('LL_MORPH_EYES_ONLY'):bpy.ops.render.render(write_still=True)
# Independent placement probe for the existing iris texture. No eye is
# moved on the rendered morph variants, and source bytes never change.
for i,shift in enumerate([.0,.0014,.0028,.0042]):
 for v,orig in zip(eyes.data.vertices,original[eyes.name]):v.co=orig
 shape(0)
 for v,orig in zip(eyes.data.vertices,original[eyes.name]):
  p=eyes.matrix_world@orig;p.y-=shift
  v.co=eyes.matrix_world.inverted()@p
 cam.location=focus+Vector((0,-.9,.14))
 cam.rotation_euler=(focus-cam.location).to_track_quat('-Z','Y').to_euler()
 S.render.filepath=str(root/('eye-probe-%s.png'%i))
 bpy.ops.render.render(write_still=True)
for v,orig in zip(eyes.data.vertices,original[eyes.name]):v.co=orig
(root/'morph-safe-report.json').write_text(json.dumps({'sourceBlob':gitblob,'sourceSha256':hashlib.sha256(raw).hexdigest(),'counts':report,'bones':len(skeleton),'sourceUntouched':hashlib.sha256(path.read_bytes()).hexdigest()==hashlib.sha256(raw).hexdigest()},indent=2))
