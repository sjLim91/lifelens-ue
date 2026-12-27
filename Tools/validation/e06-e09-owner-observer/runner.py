import base64,gzip,hashlib,json,shutil,subprocess,tempfile,threading,time,os
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
def sha(data):return hashlib.sha256(data).hexdigest()
src=Path.cwd();out=src/'observer-owner-results';out.mkdir(exist_ok=True);d=Path(tempfile.mkdtemp());(d/'input').mkdir()
inputs=json.loads((src/'Tools/validation/e06-e09-1629/e06/inputs.json').read_text())
for f,x in inputs.items():
 b=gzip.decompress(base64.b64decode(x['gzip_b64']));assert sha(b)==x['sha'];(d/'input'/f).write_bytes(b)
modes=('baseline','candidate')
for mode in modes:
 arm=d/mode;arm.mkdir();shutil.copytree(src/mode/'runtime',arm/'runtime');shutil.copy(src/'owner-entry.js',arm/'owner-entry.js')
 (arm/'index.html').write_text('<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>LifeLens 실제 WorldSession 검증</title><script type=module src=owner-entry.js></script>')
 (out/(mode+'-hashes.txt')).write_text('\n'.join(sha(p.read_bytes())+' '+p.name for p in (arm/'runtime').glob('lifelens_core.*'))+'\n')
class H(SimpleHTTPRequestHandler):
 def do_POST(self):
  m=self.path.split('/')[-1]
  if not self.path.startswith('/result/') or m not in modes:return self.send_error(404)
  n=int(self.headers.get('Content-Length','0'))
  if not 0<n<100000:return self.send_error(400)
  (out/(m+'.json')).write_bytes(self.rfile.read(n));self.send_response(204);self.end_headers()
os.chdir(d);srv=ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=srv.serve_forever,daemon=True).start();results={}
try:
 for m in modes:
  with (out/(m+'-chrome.log')).open('wb') as log:
   proc=subprocess.Popen(['google-chrome','--headless=new','--no-first-run','--no-default-browser-check','--window-size=390,844','--user-data-dir='+tempfile.mkdtemp(),'http://127.0.0.1:'+str(srv.server_port)+'/'+m+'/index.html'],stdout=log,stderr=log)
   try:
    for i in range(400):
     if (out/(m+'.json')).exists() or proc.poll() is not None:break
     time.sleep(.25)
    rr=json.loads((out/(m+'.json')).read_text());print(json.dumps(rr),flush=True);assert rr['ok'] and len(rr['rows'])==4;results[m]=rr['rows']
   finally:proc.terminate();proc.wait(timeout=20)
 for a,b in zip(results['baseline'],results['candidate']):
  assert a['f']==b['f'] and a['minute']==b['minute'] and a['before']==b['before'] and a['after']==b['after'] and a['agg']==b['agg'] and a.get('replay')==b.get('replay')
  if a['f']=='before-17-1.bin':assert a==b
  else:
   assert a['full'][3:]==b['full'][3:] and a['local']==b['local']
 print('baseline/candidate 8 returned checkpoints + full/owner/stale windows; 2 natural stages byte-identical and 4/4 save comparisons',flush=True)
finally:srv.shutdown()
