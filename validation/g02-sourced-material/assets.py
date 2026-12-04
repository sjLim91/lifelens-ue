from pathlib import Path
import urllib.request,hashlib,json,concurrent.futures
root=Path('repo/web/public/qa-ground-source');root.mkdir(parents=True,exist_ok=True)
ledger=json.loads(Path('validation/validation/g02-sourced-material/source-receipt.json').read_text())
def fetch(a):
 assert a['url'].startswith('https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/')
 for _ in range(3):
  try:
   req=urllib.request.Request(a['url'],headers={'User-Agent':'LifeLens graphics development'})
   with urllib.request.urlopen(req,timeout=35) as f:data=f.read()
   break
  except Exception as e:err=e
 else:raise err
 assert len(data)==a['bytes'] and hashlib.sha256(data).hexdigest()==a['sha256']
 (root/a['file']).write_bytes(data)
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
 list(pool.map(fetch,[m for a in ledger for m in a['maps']]))
