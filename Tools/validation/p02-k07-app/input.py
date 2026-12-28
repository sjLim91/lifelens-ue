import json,sys,pathlib,base64,hashlib,zlib,gzip
kind=sys.argv[1]
x=json.loads(pathlib.Path('Tools/validation/p02-k07-app/'+kind+'.json').read_text())
b=gzip.decompress(base64.b64decode(x['gzip_b64'])) if 'gzip_b64' in x else zlib.decompress(base64.b64decode(x['base64_zlib']))
assert hashlib.sha256(b).hexdigest()==x['sha'];print(kind,len(b),x['sha'])
pathlib.Path('raw').mkdir(exist_ok=True);pathlib.Path('raw/work-1.bin').write_bytes(b)
