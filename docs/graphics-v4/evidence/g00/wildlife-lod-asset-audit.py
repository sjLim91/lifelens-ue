import csv,hashlib,io,json,struct,subprocess,sys
from pathlib import Path
from PIL import Image
root=Path(sys.argv[1] if len(sys.argv)>1 else '.').resolve()
out=Path(sys.argv[2] if len(sys.argv)>2 else 'wildlife-lod-asset-audit.json')
git_source=subprocess.check_output(['git','-C',str(root),'rev-parse','HEAD'],text=True).strip()
evidence=root/'docs/graphics-v4/evidence/g00/coverage'
inventory={r['path']:r for r in csv.DictReader((root/'docs/graphics-v4/AUDIT_INVENTORY.csv').open())}
origins={r['path']:r for r in json.loads((evidence/'asset-origin-decisions.json').read_text())}
rest={r['path']:r for r in json.loads((evidence/'glb-rest-bounds.json').read_text())}
by_tier={'rigged':'near','mid':'mid','far':'far'}
pin_src=(root/'web/src/render/native-wildlife-manifest.ts').read_text()
pins=json.loads(pin_src[pin_src.index('{'):pin_src.rindex('}')+1])
tiger_src=(root/'web/src/render/imported-tiger.ts').read_text().split("const SOURCE_HASH = '",1)[1].split("'",1)[0]
paths=[p for p,r in inventory.items() if p.startswith('web/public/vendor/wildlife/') and r['status']=='BINARY_METADATA_PARTIAL']
assert len(paths)==15 and len(set(paths))==15
rows=[]
for p in paths:
 name=Path(p).name
 blob=(root/p).read_bytes()
 assert struct.unpack_from('<4sII',blob)==(b'glTF',2,len(blob)),p
 chunks={};o=12
 while o<len(blob):
  length,tag=struct.unpack_from('<I4s',blob,o)
  assert o+8+length<=len(blob)
  chunks[tag]=blob[o+8:o+8+length]; o+=8+length
 assert o==len(blob)
 j=json.loads(chunks[b'JSON'])
 accessors=j.get('accessors',[])
 digest=hashlib.sha256(blob).hexdigest()
 git_hash=hashlib.sha1(b'blob '+str(len(blob)).encode()+b'\0'+blob).hexdigest()
 stack=list(j['scenes'][j.get('scene',0)]['nodes']);active=set()
 while stack:
  i=stack.pop()
  if i in active: continue
  active.add(i);stack.extend(j['nodes'][i].get('children',()))
 triangles=0;body_tris={};primitives=0;skin_refs=set();mat_refs=set()
 for i in sorted(active):
  node=j['nodes'][i]
  if 'mesh' not in node: continue
  if 'skin' in node:skin_refs.add(node['skin'])
  part=0
  for pr in j['meshes'][node['mesh']]['primitives']:
   assert pr.get('mode',4)==4,(p,pr.get('mode'))
   if 'material' in pr: mat_refs.add(pr['material'])
   ai=pr['indices'] if 'indices' in pr else pr['attributes']['POSITION']
   count=accessors[ai]['count'];assert count%3==0
   part+=count//3;primitives+=1
  triangles+=part
  body_tris[node.get('name',str(i))]=part
 images=[]
 for i,im in enumerate(j.get('images',())):
  assert 'bufferView' in im,(p,im.get('uri'))
  bv=j['bufferViews'][im['bufferView']];start=bv.get('byteOffset',0);end=start+bv['byteLength']
  with Image.open(io.BytesIO(chunks[b'BIN\0'][start:end])) as imx:
   images.append({'index':i,'mimeType':im.get('mimeType'),'width':imx.width,'height':imx.height,'embeddedBytes':len(chunks[b'BIN\0'][start:end]),'payloadSha256':hashlib.sha256(chunks[b'BIN\0'][start:end]).hexdigest()})
 animations=[]
 for a in j.get('animations',()):
  duration=max((accessors[s['input']].get('max',[0])[0] for s in a['samplers']),default=0)
  animations.append({'name':a['name'],'channels':len(a['channels']),'durationSeconds':duration})
 extras=j.get('asset',{}).get('extras',{})
 contract=extras.get('lifelensTiger',extras.get('lifelensWildlife',{}))
 if not contract:
  contract=next((v for k,v in extras.items() if isinstance(v,dict) and 'render_mode' in v),{})
 tier=by_tier[name[:-4].split('-')[-1]]
 assert contract.get('tier')==tier,(p,extras.keys())
 is_tiger=name.startswith('tiger')
 assert contract['source_sha256']==(tiger_src if is_tiger else pins[contract['species']]['sha256']),p
 assert contract.get('license')=='CC-BY-4.0',p
 scene_triangles={}
 for i,sc in enumerate(j['scenes']):
  if i==j.get('scene',0):
   scene_triangles[sc.get('name',str(i))]=triangles
   continue
  todo=list(sc.get('nodes',[])); tri=0
  while todo:
   nd=j['nodes'][todo.pop()]; todo.extend(nd.get('children',[]))
   for pr in j['meshes'][nd['mesh']]['primitives'] if 'mesh' in nd else []:
    assert pr.get('mode',4)==4
    tri+=accessors[pr.get('indices',pr['attributes']['POSITION'])]['count']//3
  scene_triangles[sc.get('name',str(i))]=tri
 if is_tiger:
  assert all(val<={'near':5000,'mid':3500,'far':1100}[tier] for val in scene_triangles.values())
  if tier=='far': assert len(scene_triangles)==3
 else:
  assert triangles<={'near':80000,'mid':10000,'far':4000}[tier]
 recorded=origins[p]
 row={
 'path':p,'tier':tier,'bytes':len(blob),'blobSha':git_hash,'sha256':digest,'baselineBlobMatches':git_hash==inventory[p]['blob_sha'],
 'sourceReceiptMatches':digest==recorded.get('sha256'),'receipt':recorded.get('receipt'),'license':recorded.get('license'),
 'activeSceneTriangles':triangles,'sceneTriangles':scene_triangles,'uniqueImagePayloads':len(set(i['payloadSha256'] for i in images)),'pinnedSourceMatches':True,'primitiveCount':primitives,'meshNodes':body_tris,
 'activeSceneMaterialCount':len(mat_refs),'textureDescriptors':len(j.get('textures',())),
 'imageDescriptors':images,'skinJointCounts':[len(j['skins'][s]['joints']) for s in sorted(skin_refs)],
 'assetClips':animations,'runtimeClipKeys':sorted(contract.get('clips',{})),
 'metadataSceneRestOriginAboveMinY':rest.get(p,{}).get('originAboveMeshMinY'),
 }
 assert row['baselineBlobMatches'] and row['sourceReceiptMatches'],p
 if tier=='far':
  assert not skin_refs and not animations,(p,'far has dynamic asset')
 else:
  keys=set(contract.get('clips',{})); required={'idle','swim'} if name.startswith('freshwater-fish') else {'idle','walk','run','hunt','forage','drink','rest'}
  assert required<=keys and skin_refs,(p,keys)
  assert all(any(i['name']==contract['clips'][k]['name'] and i['channels']>0 and i['durationSeconds']>0 for i in animations) for k in required),p
 rows.append(row)
for r in rows: print(Path(r['path']).name,r['activeSceneTriangles'],r['primitiveCount'],r['textureDescriptors'],len(r['imageDescriptors']),len(r['assetClips']),r['skinJointCounts'])
out.write_text(json.dumps({'sourceCommit':git_source,'baselineCommit':'4b2039780aa39c6bc0580f6519875751bcc74093','measure':'GLB default scene mesh primitive topology and descriptors, not visible frame draw counts or GPU allocation','models':rows},indent=2,ensure_ascii=False)+'\n')
