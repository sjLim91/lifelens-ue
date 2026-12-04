import bpy,json,pathlib,sys
args=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
file=str(pathlib.Path(args[0]).resolve())
if bpy.app.version >= (5,0,0):
    importer=bpy.ops.wm.fbx_import
else:
    importer=bpy.ops.import_scene.fbx
options={p.identifier for p in importer.get_rna_type().properties}
kwargs={'filepath':file}
if 'use_anim' in options:kwargs['use_anim']=True
if 'ignore_leaf_bones' in options:kwargs['ignore_leaf_bones']=False
assert 'FINISHED' in importer(**kwargs)
assert len(bpy.data.actions)>=43, 'author animation library did not import completely'
arm=[o for o in bpy.context.scene.objects if o.type=='ARMATURE']
assert len(arm)==1
a=arm[0]; bones={b.name for b in a.data.bones}
print('G04_CREATOR_UE_RIG '+json.dumps({'bones':len(bones),'select':['upperarm_l' in bones,'upperarm_r' in bones,'root' in bones],'actions':[x.name for x in bpy.data.actions]}))
animation_data=a.animation_data_create()
animation_data.action=None
for old in list(animation_data.nla_tracks):animation_data.nla_tracks.remove(old)
for x in list(bpy.data.actions):
 name=x.name.split('|')[-1]
 if name.startswith('Armature_'):name=name[len('Armature_'):]
 x.name=name;x.use_fake_user=True
 track=animation_data.nla_tracks.new();track.name=name
 strip=track.strips.new(name,int(x.frame_range[0]),x)
 if hasattr(x,'slots') and hasattr(strip,'action_slot'):
  candidates=[slot for slot in x.slots if slot.target_id_type=='OBJECT']
  if len(candidates)==1:strip.action_slot=candidates[0]
bpy.ops.export_scene.gltf(filepath=str(pathlib.Path(args[1]).resolve()),export_format='GLB',export_animations=True,export_animation_mode='NLA_TRACKS')
