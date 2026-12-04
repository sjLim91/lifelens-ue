import hashlib,json,pathlib,shutil
base=pathlib.Path('repo/web/public/rooted-review')
cedar=pathlib.Path('cedar-review')
def load(dir,count,names):
 d=json.loads((dir/'rooted-tree-art.json').read_text())['rows']
 assert len(d)==count and set(a['name'] for a in d)==names
 for a in d:
  f=dir/a['file']
  assert f.parent==dir and f.suffix=='.png' and a['rootAlpha']>0 and a['green']>100
  assert hashlib.sha256(f.read_bytes()).hexdigest()==a['sha256']
  if dir!=base: shutil.copyfile(f,base/f.name)
 return d
rows=load(base,24,{'oak','pine'})+load(cedar,12,{'cedar'})
assert len({r['file'] for r in rows})==36
(base/'rooted-tree-art.json').write_text(json.dumps({'rows':rows},indent=2))
