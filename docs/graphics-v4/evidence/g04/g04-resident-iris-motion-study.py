"""G04 source-asset motion probe of exact original eye UV and candidate."""
import bpy,math,json
from pathlib import Path
from mathutils import Vector
root=Path('/tmp/ll-ual-analysis')
models=Path('/tmp/ll-female-eye')
L=Path('/tmp/ll-ual-analysis/ual1.glb')
def scene(label):
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.gltf(filepath=str(models/('female.glb' if label=='base' else 'female-iris.glb')))
 rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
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
 S=bpy.context.scene;S.render.engine='CYCLES';S.cycles.device='CPU';S.cycles.samples=14;S.cycles.use_denoising=False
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
for label in ('base','iris'):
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
   for j,yaw in enumerate((0,45,90,180)):
    t=math.radians(yaw);c.location=focus+Vector((math.sin(t)*5,-math.cos(t)*5,1.30))
    c.rotation_euler=(focus-c.location).to_track_quat('-Z','Y').to_euler()
    S.render.filepath=str(root/('motion-'+label+'-'+clip+'-'+str(round(phase*100))+'-'+str(yaw)+'.png'))
    bpy.ops.render.render(write_still=True)
  rows[clip]={'frameRange':[a,b],'locations':f}
 R[label]=rows
assert R['base']==R['iris'],R
assert R['base']['Walk_Loop']['locations'][0]!=R['base']['Walk_Loop']['locations'][1]
(root/'motion-pose-proof.json').write_text(json.dumps(R['base'],indent=2))
