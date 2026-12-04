import hashlib,json,struct
from pathlib import Path
base=Path('wildlife')
sources={
 'deer':('https://poly.pizza/m/T6Cs7tmMHJ','fabf360b22eaccccd056ee99d698a9562d15aa245821f96e4fbad6db3751604e',['Attack_Headbutt','Walk','Idle','Eating','Gallop','Death']),
 'wolf':('https://poly.pizza/m/P1gU3Qkr9r','16ac96339d06f7def9af20d5d9b27622d61e53580dab43970c9edb1bffbe8f84',['Attack','Walk','Idle','Eating','Gallop','Death']),
}
out=[]
for species,(source,sha,required) in sources.items():
 data=(base/(species+'.glb')).read_bytes()
 assert len(data)<2*1024**2 and hashlib.sha256(data).hexdigest()==sha
 magic,ver,total=struct.unpack_from('<4sII',data)
 assert (magic,ver,total)==(b'glTF',2,len(data))
 length,kind=struct.unpack_from('<I4s',data,12)
 assert kind==b'JSON'
 doc=json.loads(data[20:20+length])
 assert len(doc['skins'])==len(doc['meshes'])==1
 assert all(not q.get('uri') or q['uri'].startswith('data:') for q in doc.get('buffers',[])+doc.get('images',[]))
 for mesh in doc['meshes']:
  for part in mesh['primitives']:
   assert {'POSITION','JOINTS_0','WEIGHTS_0'}.issubset(part['attributes'])
 clips={clip['name']:len(clip['channels']) for clip in doc['animations']}
 assert all(clips.get(k,0)>8 for k in required)
 out.append(dict(species=species,source=source,sha256=sha,license='CC0-1.0',bytes=len(data),jointCount=len(doc['skins'][0]['joints']),clips=clips,verified='public GLB data only; not adopted for style, renderer, phases, all species or deployment'))
(base/'audit.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print('G04_WILDLIFE_SOURCE '+json.dumps(out,ensure_ascii=False))
