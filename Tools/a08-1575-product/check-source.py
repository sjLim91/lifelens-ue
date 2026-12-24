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
assert hash_tree(a)=='c5c026f434d1ca908e018c944cd2513b50b4de82';assert hash_tree(b)=='7762caf563fd75c0042c2fa99ba42224f657cf30'
c=dict(a);expected={'Source/LifeLensCore/src/Simulation.cpp','Source/LifeLensCore/tests/test_dependent_escort_continuation.cpp','Source/LifeLensCore/tests/test_dependent_care_priority.cpp'}
actual={k for k in set(a)|set(b) if k.startswith('Source/LifeLensCore/') and a.get(k)!=b.get(k)}
assert actual==expected
for k in actual:c[k]=b[k]
combined=hash_tree(c);assert combined=='7762caf563fd75c0042c2fa99ba42224f657cf30'
assert len(a)==len(c) and set(k for k in c if c[k]!=a[k])==expected
assert c==b,'fresh candidate must equal exact combined product tree; do not mix historic artifact'
print(json.dumps({'combinedTree':combined,'producerCore':'c440731fe9c298fc586c0bde037259a0b22ec4e5','publicWeb':'b94b28e0864e457d6e0981076d2c3d43b278ab2c','products':sorted(expected)},indent=2))
