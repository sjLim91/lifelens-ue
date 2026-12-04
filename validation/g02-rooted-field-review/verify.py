import hashlib,json,pathlib
dir=pathlib.Path('repo/web/public/rooted-review')
data=json.loads((dir/'rooted-tree-art.json').read_text())['rows']
assert len(data)==24
for row in data:
 f=dir/row['file']
 assert f.parent==dir and f.suffix=='.png' and int(row['green'])>100 and row['rootAlpha']>0
 assert hashlib.sha256(f.read_bytes()).hexdigest()==row['sha256']
