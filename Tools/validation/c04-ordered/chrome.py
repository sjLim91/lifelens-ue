import base64,json,statistics,subprocess,tempfile,threading,shutil
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import urlparse
from pathlib import Path
root=Path.cwd();proof=root/'proof';src=root/'Tools/validation/c04-ordered';records=[];event=threading.Event();inputs={f.stem:base64.b64encode(f.read_bytes()) for f in (root/'inputs').glob('*.bin')};dirs={'A':root/'release/runtime','B':root/'candidate'}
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
for pair in range(1,6):
 for arm in ('AB' if pair%2 else 'BA'):
  event.clear()
  with tempfile.TemporaryDirectory() as pf,(proof/f'chrome-{pair}-{arm}.log').open('wb') as err:
   proc=subprocess.Popen([shutil.which('google-chrome'),'--headless=new','--no-first-run','--no-default-browser-check','--window-size=390,844','--user-data-dir='+pf,f'http://127.0.0.1:{s.server_port}/{arm}/index.html?arm={arm}&pair={pair}'],stdout=err,stderr=err)
   try:
    for i in range(600):
     if event.wait(.5) or proc.poll() is not None:break
    assert event.is_set(),(arm,pair,proc.poll())
   finally:
    if proc.poll() is None:proc.terminate();proc.wait(30)
  r=records[-1];(proof/'browser.json').write_text(json.dumps(records,indent=2));assert r['err'] is None,r
  print('RESTORE',pair,arm,[(row['name'],round(statistics.median(row['ms']),3)) for row in r['rows']],flush=True)
s.shutdown()
for name in ['initial','day100','r4','r8','r16']:
 result={}; hashes=set()
 for a in 'AB':
  rows=[row for r in records if r['arm']==a for row in r['rows'] if row['name']==name];med=[statistics.median(row['ms']) for row in rows];result[a]=[statistics.median(med),min(med),max(med),med];hashes|={(row['canonical'],row['afterMinute']) for row in rows}
 assert len(hashes)==1;print('SUMMARY',name,json.dumps(result),list(hashes))
for k in records[0]['checks']:
 name=k['name'];allrows=[v for r in records for v in r['checks'] if v['name']==name];assert len(allrows)==10 and all(v==allrows[0] for v in allrows);rr=allrows[0]
 if name in ('base-dupid','eco-dupid','eco-unknown','eco-zero-id'):assert not rr['ok'] and rr['unchanged']
 else:assert rr['ok'],rr
 print('CHECK',json.dumps(rr))
