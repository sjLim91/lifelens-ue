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
assert hash_tree(a)=='98622686b9418a977e49fed3293bd2606eaa7f01';assert hash_tree(b)=='388f01c05f5dacdac4c0fe0be594d175666b84c1'
expected={'Source/LifeLensCore/src/Simulation.cpp','Source/LifeLensCore/tests/test_dependent_escort_continuation.cpp','Source/LifeLensCore/tests/test_dependent_care_priority.cpp'}
known_web={'web/src/render/resident-interaction-context.ts':'1fbe4895b8d3a9f9c7c6dafffd67e841b1f74862','web/src/render/resident-semantic-motion.ts':'be4f4b4a67b1df39e5639b2b99af0acb748f23df','web/tests/resident-motion/run.mjs':'ea17204f20f376662dac73b2dc93347278b95997'}
actual={k for k in set(a)|set(b) if a.get(k)!=b.get(k)}
assert actual==expected|set(known_web),'unexpected candidate vs actual public source difference'
for k,v in known_web.items():assert a[k]['sha']==v,'do not roll back G06'
c=dict(a)
for k in expected:c[k]=b[k]
assert {k for k in set(a)|set(c) if a.get(k)!=c.get(k)}==expected
assert {k for k in set(b)|set(c) if b.get(k)!=c.get(k)}==set(known_web)
combined=hash_tree(c);assert combined=='fcb0fb2f31191922d1716403aedf27e769f1a389'
print(json.dumps({'combinedTree':combined,'producerTree':'388f01c05f5dacdac4c0fe0be594d175666b84c1','producerCore':'754b790f42283dd12d97f1099e050134b7065e63','publicWeb':'f714db3f350b9e17d06850d9d3530e8ba344ef70','producerWeb':'aaa09310ac89d940e98b39f33d40a4e986bd5dcb','products':sorted(expected),'preservedG06':known_web},indent=2))
