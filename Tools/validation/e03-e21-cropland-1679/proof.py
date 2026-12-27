import hashlib, json, os, shutil, base64, lzma, subprocess, threading, time, tempfile
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
root=Path('Tools/validation/e03-e21-cropland-1679').resolve()
out=Path('crop-browser-results').resolve();out.mkdir(exist_ok=True)
work=Path(tempfile.mkdtemp());(work/'input').mkdir()
packet=json.loads((root/'inputs.json').read_text()); raw=lzma.decompress(base64.b64decode(packet['xz_b64']))
for name,obj in packet['files'].items():
 b=raw[obj['offset']:obj['offset']+obj['length']];assert hashlib.sha256(b).hexdigest()==obj['sha']
 (work/'input'/name).write_bytes(b)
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
  if not 0<n<50000:return self.send_error(400)
  (out/'result.json').write_bytes(self.rfile.read(n));self.send_response(204);self.end_headers()
os.chdir(work)
server=ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=server.serve_forever,daemon=True).start()
with (out/'chrome.log').open('wb') as log:
 profile=tempfile.mkdtemp();proc=subprocess.Popen(['google-chrome','--headless=new','--no-first-run','--no-default-browser-check','--window-size=390,844','--user-data-dir='+profile,'http://127.0.0.1:'+str(server.server_port)+'/index.html'],stdout=log,stderr=log)
 try:
  for _ in range(1600):
   if (out/'result.json').exists() or proc.poll() is not None:break
   time.sleep(.25)
  result=json.loads((out/'result.json').read_text());print(result,flush=True)
  assert result['ok'] and len(result['rows'])==72 and len(result['natural'])==12
 finally:proc.terminate();proc.wait(timeout=20);server.shutdown()
