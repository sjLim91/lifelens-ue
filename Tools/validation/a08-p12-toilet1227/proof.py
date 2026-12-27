import hashlib, json, os, shutil, base64, gzip, subprocess, threading, time, tempfile
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
root=Path('Tools/validation/a08-p12-toilet1227').resolve()
out=Path('a08-p12-toilet-results').resolve();out.mkdir(exist_ok=True)
work=Path(tempfile.mkdtemp());(work/'input').mkdir()
import zipfile
zbytes=(root/'inputs.zip').read_bytes();assert hashlib.sha256(zbytes).hexdigest()=='e74f3040f394b13df1f14330aee830d365f0c73d6d4780206401eb580a8498b0'
with zipfile.ZipFile(root/'inputs.zip') as z:
 for name in z.namelist():
  assert Path(name).name==name and name.endswith('.bin')
  (work/'input'/name).write_bytes(z.read(name))
assert hashlib.sha256((work/'input'/'natural.bin').read_bytes()).hexdigest()=='136774e38d0469c18a2140db76be282256831788f330318786e6ce17ecc7e04f'
for mode in ['base','candidate']:
 base=Path(mode).resolve();(work/mode).mkdir()
 for fn in ['lifelens_core.js','lifelens_core.wasm']:
  shutil.copyfile(base/fn,work/mode/fn)
  (out/(mode+'-hashes.txt')).open('a').write(hashlib.sha256((base/fn).read_bytes()).hexdigest()+'  '+fn+'\n')
shutil.copyfile(root/'ui.html',work/'index.html')
class H(SimpleHTTPRequestHandler):
 def do_POST(self):
  if self.path!='/result': return self.send_error(404)
  n=int(self.headers.get('Content-Length','0'))
  if not 0<n<2000000:return self.send_error(400)
  (out/'result.json').write_bytes(self.rfile.read(n));self.send_response(204);self.end_headers()
os.chdir(work)
server=ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=server.serve_forever,daemon=True).start()
with (out/'chrome.log').open('wb') as log:
 profile=tempfile.mkdtemp();proc=subprocess.Popen(['google-chrome','--headless=new','--no-first-run','--no-default-browser-check','--window-size=390,844','--user-data-dir='+profile,'http://127.0.0.1:'+str(server.server_port)+'/index.html'],stdout=log,stderr=log)
 try:
  for _ in range(1500):
   if (out/'result.json').exists() or proc.poll() is not None:break
   time.sleep(.25)
  result=json.loads((out/'result.json').read_text());print(result['ok'], result['why'], len(result['rows']), flush=True)
  assert result['ok'] and len(result['rows'])==22
 finally:proc.terminate();proc.wait(timeout=20);server.shutdown()
