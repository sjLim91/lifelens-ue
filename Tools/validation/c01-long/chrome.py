import json,time,tempfile,subprocess,threading,shutil
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from os import environ
from shutil import which
dst=Path('proof');runtime=Path('release/runtime')
resources={'/':(Path('Tools/validation/c01-long/chrome.html'),'text/html'),'/lifelens_core.js':(runtime/'lifelens_core.js','text/javascript'),'/lifelens_core.wasm':(runtime/'lifelens_core.wasm','application/wasm')}
for t in (43200,144000):resources['/native-'+str(t)+'.b64']=(dst/('native-'+str(t)+'.b64'),'text/plain')
result=[];event=threading.Event()
class H(BaseHTTPRequestHandler):
 def do_GET(self):
  if self.path not in resources: return self.send_error(404)
  p,m=resources[self.path];b=p.read_bytes();self.send_response(200);self.send_header('Content-Type',m);self.send_header('Content-Length',str(len(b)));self.end_headers();self.wfile.write(b)
 def do_POST(self):
  n=int(self.headers.get('Content-Length','0'))
  if self.path!='/result' or not 0<n<120000:return self.send_error(400)
  result.append(json.loads(self.rfile.read(n)));self.send_response(204);self.end_headers();event.set()
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=server.serve_forever,daemon=True).start()
with tempfile.TemporaryDirectory(prefix='c01-browser-natural-') as profile,(dst/'chrome.err').open('wb') as err:
 proc=subprocess.Popen([which('google-chrome'),'--headless=new','--no-first-run','--no-default-browser-check','--window-size=390,844','--user-data-dir='+profile,'http://127.0.0.1:'+str(server.server_port)+'/'],stdout=err,stderr=err)
 try:
  for i in range(1200):
   if event.wait(0.5) or proc.poll() is not None:break
  assert result,'browser unavailable: '+str(proc.poll())
 finally:
  if proc.poll() is None:proc.terminate();proc.wait(timeout=20)
  server.shutdown()
rep=result[0];(dst/'chrome-result.json').write_text(json.dumps(rep,ensure_ascii=False,indent=2));assert not rep['error'],rep['error']
wr=json.loads(Path('Tools/validation/c01-long/pinned-hashes.json').read_text());assert len(rep['rows'])==20;assert sum(x['sha']==wr.get(x['seed']+'/'+str(x['t'])) for x in rep['rows'])==18
print(json.dumps(rep,ensure_ascii=False),flush=True)
for x in rep['rows']:
 if x['seed']=='874213954' and x['t']>=43200: print('same initial snapshot cross-target',x['t'],x['sameInputNative'])
