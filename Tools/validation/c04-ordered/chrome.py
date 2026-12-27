import base64,json,statistics,subprocess,tempfile,threading,shutil
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import urlparse
from pathlib import Path
root=Path.cwd();proof=root/'proof';src=root/'Tools/validation/c04-ordered';records=[];event=threading.Event();inputs={f.stem:base64.b64encode(f.read_bytes()) for f in (root/'inputs').glob('*.bin')};dirs={'A':root/'stock','B':root/'candidate'}
class H(BaseHTTPRequestHandler):
 def do_GET(self):
  k=urlparse(self.path).path.strip('/').split('/')
  if len(k)!=2:return self.send_error(404)
  a,n=k
  if a=='input' and n in inputs:b=inputs[n];m='text/plain'
  elif a in dirs and n=='index.html':b=(src/'index.html').read_bytes();m='text/html'
  elif a in dirs and n in ['lifelens_core.js','lifelens_core.wasm']:b=(dirs[a]/n).read_bytes();m='text/javascript' if n.endswith('.js') else 'application/wasm'
  else:return self.send_error(404)
  self.send_response(200);self.send_header('Content-Type',m);self.send_header('Content-Length',str(len(b)));self.end_headers();self.wfile.write(b)
 def do_POST(self):
  n=int(self.headers.get('Content-Length','0'))
  if self.path!='/result' or not 0<n<150000:return self.send_error(400)
  records.append(json.loads(self.rfile.read(n)));self.send_response(204);self.end_headers();event.set()
 def log_message(self,*a):pass
s=ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=s.serve_forever,daemon=True).start()

for n in range(1,7):
 event.clear()
 with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as pf,(proof/f'chrome-{n}.log').open('wb') as err:
  proc=subprocess.Popen([shutil.which('google-chrome'),'--headless=new','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--window-size=390,844','--user-data-dir='+pf,f'http://127.0.0.1:{s.server_port}/A/index.html?n={n}'],stdout=err,stderr=err)
  try:
   for i in range(240):
    if event.wait(.5) or proc.poll() is not None:break
   assert event.is_set(),n
  finally:
   if proc.poll() is None:proc.terminate();proc.wait(20)

 r=records[-1];(proof/'browser.json').write_text(json.dumps(records));assert 'err' not in r and r['n']==n and len(r['rows'])==4 and len(r['failure'])==32,(n,r.get('err'))
 print('PROFILE',n,[(z['name'],[round(statistics.median(x['ms']for x in z['seq']if x['k']==k),3)for k in 'AB'])for z in r['rows']],flush=True)
s.shutdown();M=statistics.median
for name in ['initial','v9','day100','large']:
 z=[next(q for q in r['rows']if q['name']==name)for r in records];assert len({x['source'] for x in z})==1 and len({tuple(x['canonical']['A']) for x in z})==1
 for stage in ['first','seq']:
  a=[M([q['ms']for q in x[stage]if q['k']=='A'])for x in z];b=[M([q['ms']for q in x[stage]if q['k']=='B'])for x in z];ds=[v-u for u,v in zip(a,b)]
  print('DECODE',name,stage,json.dumps(dict(n=z[0]['size'],version=z[0]['version'],source=z[0]['source'],canonical=z[0]['canonical']['A'],A=a,B=b,rangeDelta=[min(ds),max(ds)],medians=[M(a),M(b),M(ds)])))
