"""G04 source-art study, not a replacement atlas. Run with Blender 4.3."""
import os,hashlib
import bpy,math,json
from pathlib import Path
from mathutils import Vector
root=Path(os.environ['LIFELENS_G04_OUTPUT']).resolve()
root.mkdir(parents=True,exist_ok=True)
models=Path(os.environ['LIFELENS_G04_INPUT']).resolve()
L=models/'ual1.glb'
model=models/'male.glb'
assert hashlib.sha256(model.read_bytes()).hexdigest()=='6bc28535ad7b630a88802b444e163687b4c5369b7b8374ce47c4b00fad42a050'
raw=L.read_bytes()
assert hashlib.sha1(f'blob {len(raw)}\0'.encode()+raw).hexdigest()=='4fccf561b9b2ef73f611efe21981ef8739080065'
def scene(label):
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.gltf(filepath=str(model))
 rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
 hair=bpy.data.objects.get('NativeResidentHair')
 assert hair and hair.vertex_groups.get('Head')
 g=hair.vertex_groups['Head'].index
 M=hair.matrix_world;inv=M.inverted()
 changed=0
 def smooth(x):
  x=max(0,min(1,x));return x*x*(3-2*x)
 for v in hair.data.vertices:
  p=M@v.co
  w=next((grp.weight for grp in v.groups if grp.group==g),0)
  # Hairline and scalp stay at their source geometry. Lift only the
  # free crown tips; the direction of the comb is fixed in head space.
  crown=smooth((p.z-1.687)/.097)*w
  if crown<=1e-7 or label=='baseline':continue
  if label=='side-swept':
   sweep=smooth((p.x+.060)/.14)
   front=smooth((.055-p.y)/.14)
   p.x+=.036*crown
   p.z+=(.014+.047*sweep)*crown
   p.y-=.024*crown*front
  v.co=inv@p;changed+=1
 assert (label=='baseline' and changed==0) or changed>350,(label,changed)
 hair.data.update()
 print('HAIR_MUTATION',label,changed,flush=True)
 known=set(bpy.context.scene.objects)
 bpy.ops.import_scene.gltf(filepath=str(L))
 added=set(bpy.context.scene.objects)-known
 source=next(o for o in added if o.type=='ARMATURE')
 corebones=[b.name for b in rig.data.bones];frombones=[b.name for b in source.data.bones]
 assert all(x in frombones for x in ['Head','pelvis','foot_l','foot_r'])
 assert all(x in corebones for x in ['Head','pelvis','foot_l','foot_r'])
 actions={}
 for clip in ['Idle_Loop','Walk_Loop']:
  search=[a for a in bpy.data.actions if clip in a.name and a.name.startswith(clip)]
  assert len(search)==1,(clip,[a.name for a in bpy.data.actions][:40])
  actions[clip]=search[0]
 for a in actions.values(): a.use_fake_user=True
 for o in list(added):bpy.data.objects.remove(o,do_unlink=True)
 S=bpy.context.scene;S.render.engine='CYCLES';S.cycles.device='CPU';S.cycles.samples=9;S.cycles.use_denoising=False
 S.render.resolution_x=96;S.render.resolution_y=112;S.render.resolution_percentage=100;S.render.film_transparent=True
 S.render.image_settings.color_mode='RGBA';S.view_settings.view_transform='AgX'
 focus=Vector((0,0,.90))
 def lamp(name,offset,power,size,color):
  d=bpy.data.lights.new(name,'AREA');d.energy=power;d.shape='DISK';d.size=size;d.color=color
  o=bpy.data.objects.new(name,d);bpy.context.collection.objects.link(o);o.location=focus+Vector(offset)
  o.rotation_euler=(focus-o.location).to_track_quat('-Z','Y').to_euler()
 lamp('key',(-2,-3,4),230,4,(1,.85,.72));lamp('fill',(3,-2,2),105,3,(.70,.79,1))
 S.world=bpy.data.worlds.new('neutral sky');S.world.color=(.35,.35,.35)
 c=bpy.data.cameras.new('cam');c.type='ORTHO';c.ortho_scale=2.21
 cam=bpy.data.objects.new('cam',c);bpy.context.collection.objects.link(cam);S.camera=cam
 D=rig.animation_data_create()
 return S,rig,actions,cam,focus,D
R={}
for label in ('baseline','side-swept'):
 S,rig,actions,c,focus,D=scene(label)
 rows={}
 for clip,action in actions.items():
  D.action=action
  if getattr(action,'slots',None): D.action_slot=action.slots[0]
  a,b=action.frame_range
  f=[]
  for phase in (.14,.55):
   frame=a+(b-a)*phase;S.frame_set(math.floor(frame),subframe=frame%1)
   world={name:[round(x,8) for x in rig.matrix_world@rig.pose.bones[name].head] for name in ('Head','pelvis','foot_l','foot_r','hand_l','hand_r')}
   f.append(world)
   for j,yaw in enumerate((0,45,90,135,180,225,270,315)):
    t=math.radians(yaw);c.location=focus+Vector((math.sin(t)*5,-math.cos(t)*5,1.30))
    c.rotation_euler=(focus-c.location).to_track_quat('-Z','Y').to_euler()
    S.render.filepath=str(root/('male-side-swept-'+label+'-'+clip+'-'+str(round(phase*100))+'-'+str(yaw)+'.png'))
    bpy.ops.render.render(write_still=True)
  rows[clip]={'frameRange':[a,b],'locations':f}
 R[label]=rows
assert R['baseline']==R['side-swept'],R
assert R['baseline']['Walk_Loop']['locations'][0]!=R['baseline']['Walk_Loop']['locations'][1]
(root/'hair-motion-pose-proof.json').write_text(json.dumps(R['baseline'],indent=2))
