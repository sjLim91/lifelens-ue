"""Compare rest-skin variants without changing animation, materials or skin weights."""
import hashlib,json,struct,sys
from pathlib import Path
src,out=map(Path,sys.argv[1:])
assert src.resolve()!=out.resolve() and not out.exists()
data=src.read_bytes()
assert hashlib.sha256(data).hexdigest()=='6bc28535ad7b630a88802b444e163687b4c5369b7b8374ce47c4b00fad42a050'
magic,version,total=struct.unpack_from('<4sII',data)
assert (magic,version,total)==(b'glTF',2,len(data))
n,ty=struct.unpack_from('<I4s',data,12)
assert ty==b'JSON'
d=json.loads(data[20:20+n])
m,ty=struct.unpack_from('<I4s',data,20+n)
assert ty==b'BIN\0' and 28+n+m==len(data)
raw=data[28+n:]; b=bytearray(raw)
node=next(k for k in d['nodes'] if k.get('name')=='NativeResidentHair')
attrs=d['meshes'][node['mesh']]['primitives'][0]['attributes']
p=d['accessors'][attrs['POSITION']]
view=d['bufferViews'][p['bufferView']]
assert view.get('byteStride',12)==12 and p['componentType']==5126 and p['type']=='VEC3'
start=view.get('byteOffset',0)+p.get('byteOffset',0)
assert p['count']==2061
def smooth(x):
 t=max(0,min(1,x))
 return t*t*(3-2*t)
changed=0
for i in range(p['count']):
 off=start+i*12
 x,h,fwd=struct.unpack_from('<3f',raw,off)
 crown=smooth((h-1.687)/.097)
 if crown<=1e-7: continue
 side=smooth((x+.060)/.14)
 front=smooth((.055+fwd)/.14)
 struct.pack_into('<3f',b,off,x+.036*crown,h+(.014+.047*side)*crown,fwd+.024*crown*front)
 changed+=1
assert changed==960,changed
end=start+12*p['count']
assert raw[:start]==b[:start] and raw[end:]==b[end:]
coords=list(struct.iter_unpack('<3f',b[start:end]))
for key,fn in [('min',min),('max',max)]:
 p[key]=[fn(x[i] for x in coords) for i in range(3)]
header=json.dumps(d,separators=(',',':')).encode()
header+=b' '*((-len(header))%4)
out.write_bytes(struct.pack('<4sII',magic,version,28+len(header)+len(b))+struct.pack('<I4s',len(header),b'JSON')+header+struct.pack('<I4s',len(b),b'BIN\0')+b)
print('SWEEP_SOURCE',json.dumps({'changedPositions':changed,'affectedObject':node['name'],'othersBinaryIdentical':True,'hash':hashlib.sha256(out.read_bytes()).hexdigest()}))
