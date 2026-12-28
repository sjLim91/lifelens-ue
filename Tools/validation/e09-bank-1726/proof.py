import hashlib, json, os, shutil, base64, gzip, subprocess, threading, time, tempfile, urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
root=Path('Tools/validation/e09-bank-1726').resolve()
out=Path('e09-bank-1726-chromium-results').resolve();out.mkdir(exist_ok=True)
work=Path(tempfile.mkdtemp());(work/'input').mkdir()
for name,obj in json.loads((root/'inputs.json').read_text()).items():
 b=gzip.decompress(base64.b64decode(obj['gzip_b64']));assert hashlib.sha256(b).hexdigest()==obj['sha']
 (work/'input'/name).write_bytes(b)
for mode in ['baseline','candidate']:
 base=Path(mode).resolve();(work/mode).mkdir()
 for fn in ['lifelens_core.js','lifelens_core.wasm']:
  shutil.copyfile(base/fn,work/mode/fn)
  (out/(mode+'-hashes.txt')).open('a').write(hashlib.sha256((base/fn).read_bytes()).hexdigest()+'  '+fn+'\n')
shutil.copyfile(root/'ui.html',work/'index.html')
class H(SimpleHTTPRequestHandler):
 def do_POST(self):
  if self.path!='/result': return self.send_error(404)
  n=int(self.headers.get('Content-Length','0'))
  if not 0<n<40000:return self.send_error(400)
  (out/'result.json').write_bytes(self.rfile.read(n));self.send_response(204);self.end_headers()
os.chdir(work)
server=ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=server.serve_forever,daemon=True).start()
with (out/'chrome.log').open('wb') as log:
 profile=tempfile.mkdtemp();proc=subprocess.Popen(['google-chrome','--headless=new','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],stdout=log,stderr=log)
 try:
  for _ in range(200):
   if (Path(profile)/'DevToolsActivePort').exists(): break
   time.sleep(.05)
  port=(Path(profile)/'DevToolsActivePort').read_text().splitlines()[0]
  tabs=json.load(urllib.request.urlopen('http://127.0.0.1:'+port+'/json/list',timeout=5))
  endpoint=next(t['webSocketDebuggerUrl'] for t in tabs if t.get('type')=='page')
  controller=subprocess.Popen(['node','-e',"const sock=new WebSocket(process.argv[1]);const dest=process.argv[2];let id=0;const pending=new Map();sock.onmessage=ev=>{const r=JSON.parse(ev.data);if(pending.has(r.id)){const [yes,no]=pending.get(r.id);pending.delete(r.id);r.error?no(Error(r.error.message)):yes(r.result)}};const rpc=(method,params)=>new Promise((yes,no)=>{const seq=++id;pending.set(seq,[yes,no]);sock.send(JSON.stringify({id:seq,method,params}))});sock.onopen=async()=>{try{await rpc('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await rpc('Page.navigate',{url:dest});void 0}catch(e){console.error(e);process.exit(1)}};sock.onerror=e=>{console.error('CDP connection failed');process.exit(1)};",endpoint,'http://127.0.0.1:'+str(server.server_port)+'/index.html'],stdout=log,stderr=log)
  for _ in range(720):
   if (out/'result.json').exists() or proc.poll() is not None or controller.poll() is not None:break
   time.sleep(.25)
  result=json.loads((out/'result.json').read_text());print(result,flush=True)
  assert result['ok'] and len(result['rows'])==20
  assert all(r['width']==390 and r['height']==844 for r in result['rows'])
  assert [r['mode'] for r in result['rows']]==['baseline']*10+['candidate']*10
  assert len({r['file'] for r in result['rows']})==10
  assert [r['after']['gridY'] for r in result['rows'] if r['file']=='seed12-base-839']==[-1,-3]
  assert [r['after']['gridY'] for r in result['rows'] if r['file']=='seed4-base-1559']==[-1126,-1128]
 finally:
  if 'controller' in locals() and controller.poll() is None:controller.terminate();controller.wait(timeout=10)
  proc.terminate();proc.wait(timeout=20);server.shutdown()
