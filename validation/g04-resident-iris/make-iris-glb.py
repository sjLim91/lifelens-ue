"""Bounded G04 source-model probe: change only the two eye UV islands."""
import argparse, hashlib, json, math, pathlib, struct
SOURCE_SHA256='6bc28535ad7b630a88802b444e163687b4c5369b7b8374ce47c4b00fad42a050'
def smooth(x):
 x=max(0,min(1,x));return x*x*(3-2*x)
def run(source, output):
 if source.resolve()==output.resolve() or output.exists():raise ValueError('never overwrite a source or a prior result')
 orig=source.read_bytes()
 assert hashlib.sha256(orig).hexdigest()==SOURCE_SHA256
 magic,v,total=struct.unpack_from('<4sII',orig)
 assert magic==b'glTF' and v==2 and total==len(orig)
 size,kind=struct.unpack_from('<I4s',orig,12); assert kind==b'JSON'
 doc=json.loads(orig[20:20+size])
 binary=20+size+8
 sz,fmt=struct.unpack_from('<I4s',orig,20+size); assert fmt==b'BIN\0' and len(orig)==binary+sz
 mesh=next(x for x in doc['meshes'] if x.get('name')=='NativeResidentEyes')
 assert len(mesh['primitives'])==1
 attr=mesh['primitives'][0]['attributes']
 def view(name,n):
  a=doc['accessors'][attr[name]];b=doc['bufferViews'][a['bufferView']]
  assert b['buffer']==0 and a['componentType']==5126 and a['type']=='VEC'+str(n)
  assert b.get('byteStride',n*4)==n*4 and not a.get('sparse')
  offset=binary+b.get('byteOffset',0)+a.get('byteOffset',0)
  assert a['count']*n*4<=b['byteLength'] and offset+a['count']*n*4<=len(orig)
  return offset,a['count'],a['bufferView']
 xyz,n,_=view('POSITION',3); uv,n2,idx=view('TEXCOORD_0',2)
 refs=[i for i,a in enumerate(doc['accessors']) if a.get('bufferView')==idx]
 assert refs==[attr['TEXCOORD_0']] and n==n2==1076
 cells=[struct.unpack_from('<3f',orig,xyz+i*12) for i in range(n)]
 centers=[]
 for side in (False,True):
  group=[p for p in cells if (p[0]>=0)==side];assert len(group)>100
  centers.append(tuple((min(p[i] for p in group)+max(p[i] for p in group))/2 for i in range(3)))
 data=bytearray(orig)
 for i,p in enumerate(cells):
  k=0 if p[0]<0 else 1
  cx,cy,cz=centers[k]
  u,v=[(.711,.699),(.289,.282)][k]
  dx=max(-.221,min(.221,(p[0]-cx)*18.5))
  dz=max(-.221,min(.221,(p[1]-cy)*18.5*.94))
  w=smooth((p[2]-cz+.002)/.010)
  pair=(u+dx*w+(.167 if k==0 else -.167)*(1-w),1-(v+dz*w))
  assert all(math.isfinite(x) and 0<=x<=1 for x in pair)
  struct.pack_into('<2f',data,uv+i*8,*pair)
 assert data[:uv]==orig[:uv] and data[uv+8*n:]==orig[uv+8*n:]
 assert data!=orig and len(data)==len(orig)
 output.write_bytes(data)
 print(json.dumps(dict(sourceSha256=SOURCE_SHA256,candidateSha256=hashlib.sha256(data).hexdigest(),vertices=n,byteRange=[uv,uv+8*n],originalBytes=len(orig),identicalOutsideEyeUvs=True)))
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('source',type=pathlib.Path);p.add_argument('output',type=pathlib.Path);x=p.parse_args();run(x.source,x.output)
