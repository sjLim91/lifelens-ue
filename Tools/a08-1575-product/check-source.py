import hashlib,json,subprocess,sys
main,candidate=sys.argv[1:3]
def git(r,*args):return subprocess.check_output(['git','-C',r,*args])
def manifest(r):
 d={}
 for line in git(r,'ls-tree','-rz','HEAD').split(b'\0'):
  if line:
   a,b=line.split(b'\t',1);mode,_,sha=a.decode().split();d[b.decode()]={'mode':mode,'sha':sha}
 return d
def hash_tree(rows):
 t={}
 for path,v in rows.items():
  node=t
  for k in path.split('/')[:-1]:node=node.setdefault(k,{})
  node[path.split('/')[-1]]=v
 def h(node):
  values=[(k,v['mode'],v['sha']) if 'mode'in v else (k,'40000',h(v)) for k,v in node.items()]
  b=b''.join(mode.lstrip('0').encode()+b' '+k.encode()+b'\0'+bytes.fromhex(sha) for k,mode,sha in sorted(values,key=lambda x:x[0].encode()+(b'/' if x[1]=='40000' else b'')))
  return hashlib.sha1(('tree '+str(len(b))).encode()+b'\0'+b).hexdigest()
 return h(t)
a,b=manifest(main),manifest(candidate)
assert hash_tree(a)=='386c6cc2f4b7fcc4bb9c226e7f0234c8d136fb90';assert hash_tree(b)=='2f5a7617490eac8a6c8baf48fcda70fdd9767a00'
c=dict(a);expected={'Source/LifeLensCore/src/Simulation.cpp','Source/LifeLensCore/tests/test_dependent_escort_continuation.cpp','Source/LifeLensCore/tests/test_dependent_care_priority.cpp'}
actual={k for k in set(a)|set(b) if k.startswith('Source/LifeLensCore/') and a.get(k)!=b.get(k)}
assert actual==expected
for k in actual:c[k]=b[k]
combined=hash_tree(c);assert combined=='2f5a7617490eac8a6c8baf48fcda70fdd9767a00'
assert len(a)==len(c) and set(k for k in c if c[k]!=a[k])==expected
assert c==b,'fresh candidate must equal exact combined product tree; do not mix historic artifact'
print(json.dumps({'combinedTree':combined,'producerCore':'704eb2284e5733a9ef3f3d1b563a5fee8ca5c2fb','publicWeb':'b178ec7abefb31f5bdd70d1b202b56575fab88e7','products':sorted(expected)},indent=2))
