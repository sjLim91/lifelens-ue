"""Female source variant: sweep the existing ponytail, preserve the scalp and weights."""
import hashlib,json,struct,sys
from pathlib import Path
src,out=map(Path,sys.argv[1:])
assert src.resolve()!=out.resolve() and not out.exists()
data=src.read_bytes()
assert hashlib.sha256(data).hexdigest()=='f1e2ed16f1603c804da63defe4fd6108abc9914fad21483c0c342e8dc9a46973'
magic,v,total=struct.unpack_from('<4sII',data)
assert (magic,v,total)==(b'glTF',2,len(data))
n,ty=struct.unpack_from('<I4s',data,12)
assert ty==b'JSON'
d=json.loads(data[20:20+n]);m,ty=struct.unpack_from('<I4s',data,20+n)
assert ty==b'BIN\0' and 28+n+m==len(data)
raw=data[28+n:];b=bytearray(raw)
node=next(x for x in d['nodes'] if x.get('name')=='NativeResidentHair')
attrs=d['meshes'][node['mesh']]['primitives'][0]['attributes']
joints=d['skins'][node['skin']]['joints']
head=next(i for i,x in enumerate(joints) if d['nodes'][x]['name']=='Head')
def slot(name,component,typ,stride):
 a=d['accessors'][attrs[name]];v=d['bufferViews'][a['bufferView']]
 assert (a['componentType'],a['type'],a['count'])==(component,typ,4049)
 assert v.get('byteStride',stride)==stride
 return a,v.get('byteOffset',0)+a.get('byteOffset',0)
points,begin=slot('POSITION',5126,'VEC3',12)
_,joint=slot('JOINTS_0',5123,'VEC4',8)
_,weight=slot('WEIGHTS_0',5126,'VEC4',16)
def smooth(x):
 t=max(0,min(1,x))
 return t*t*(3-2*t)
mut=0
crownChanged=0
for i in range(points['count']):
 at=begin+i*12
 x,h,z=struct.unpack_from('<3f',raw,at)
 js=struct.unpack_from('<4H',raw,joint+i*8)
 ws=struct.unpack_from('<4f',raw,weight+i*16)
 mask=smooth((-z-.108)/.035)*smooth((1.666-h)/.255)*sum(w for j,w in zip(js,ws) if j==head)
 # Front volume is localized to the outer crown, not the skin/face or
 # attachment at the forehead. The existing swept tie remains at the rear.
 front=smooth((h-1.685)/.089)*smooth((z+.038)/.090)*smooth((x+.054)/.111)*sum(w for j,w in zip(js,ws) if j==head)
 if front>1e-7:crownChanged+=1
 if max(mask,front)<=1e-7:continue
 struct.pack_into('<3f',b,at,x+.102*mask+.048*front,h+.057*mask+.060*front,z-.026*mask+.024*front)
 mut+=1
end=begin+12*points['count']
assert raw[:begin]==b[:begin] and raw[end:]==b[end:]
assert 2076<mut<3800 and crownChanged>100,(mut,crownChanged)
coords=list(struct.iter_unpack('<3f',b[begin:end]))
for key,f in [('min',min),('max',max)]:points[key]=[f(v[i] for v in coords) for i in range(3)]
head=json.dumps(d,separators=(',',':')).encode();head+=b' '*((-len(head))%4)
out.write_bytes(struct.pack('<4sII',magic,2,28+len(head)+len(b))+struct.pack('<I4s',len(head),b'JSON')+head+struct.pack('<I4s',len(b),b'BIN\0')+b)
print('FEMALE_HAIR_SOURCE',json.dumps({'changedPositions':mut,'crownChanged':crownChanged,'affectedObject':node['name'],'othersBinaryIdentical':True,'hash':hashlib.sha256(out.read_bytes()).hexdigest()}))
