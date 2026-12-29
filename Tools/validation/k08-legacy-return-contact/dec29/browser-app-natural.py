import base64,urllib.parse,http.server,threading,json,hashlib,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
d=Path(__file__).resolve().parent;variant,name,seed,minute=sys.argv[1:]
pageRoot=Path('/tmp/k07-feed-dec29/app-pages').resolve();runtime=(d/variant).resolve()
inp=(d/'inputs'/('legacy-far.bin' if name=='controlled' else 'n1-0.bin')).read_bytes()
cfg=json.loads(Path('/workspace/scratch/712ee78ea695/p18verify/chromium158/launch.json').read_text());exe=cfg['executable'];args=json.dumps(cfg['args'])
class H(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args): pass
 def do_GET(self):
  url=urllib.parse.unquote(urllib.parse.urlparse(self.path).path)
  if url=='/prepare':
   self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(b'<!doctype html>');return
  if not url.startswith('/lifelens-ue/'): self.send_error(404);return
  f=url[len('/lifelens-ue/'):] or 'index.html'
  p=(pageRoot/f).resolve()
  if f in ('runtime/lifelens_core.js','runtime/lifelens_core.wasm'):
   p=runtime/p.name
   data=p.read_bytes();self.send_response(200);self.send_header('Content-Type',self.guess_type(str(p)));self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data);return
  if not p.is_relative_to(pageRoot) or not p.is_file(): self.send_error(404);return
  if f in ('runtime/lifelens_core.js','runtime/lifelens_core.wasm'): p=runtime/p.name
  b=p.read_bytes();self.send_response(200);self.send_header('Content-Type',self.guess_type(str(p)));self.send_header('Content-Length',str(len(b)));self.end_headers();self.wfile.write(b)
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=server.serve_forever,daemon=True).start();address='http://127.0.0.1:'+str(server.server_address[1])
with sync_playwright() as p:
 br=p.chromium.launch(executable_path=exe,args=json.loads(args));pg=br.new_page(viewport={'width':390,'height':844});errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
 pg.goto(address+'/prepare')
 pg.evaluate("""async x=>{const db=await new Promise((ok,no)=>{const r=indexedDB.open('LifeLensContinuingWorld',1);r.onupgradeneeded=()=>r.result.createObjectStore('checkpoints',{keyPath:'key'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});await new Promise((ok,no)=>{const tx=db.transaction('checkpoints','readwrite');tx.objectStore('checkpoints').put({key:'active-world',schemaVersion:1,worldSeed:x.seed,minute:x.minute,savedAtWallMs:Date.now(),snapshotBase64:x.data,earthOrigin:null});tx.oncomplete=ok;tx.onerror=()=>no(tx.error)});db.close()}""",{'seed':seed,'minute':int(minute),'data':base64.b64encode(inp).decode()})
 pg.goto(address+'/lifelens-ue/?view=2.5d',wait_until='domcontentloaded');pg.wait_for_function("()=>document.querySelector('.status-copy')?.textContent==='연결됨'&&document.querySelector('#livingOverlay')?.textContent!=='인구 —'",timeout=60000)
 print('pre-reload',pg.evaluate("""()=>({text:document.body.innerText.slice(0,900),url:location.pathname,t:document.querySelector('#timeLabel')?.outerHTML.slice(0,90),l:document.querySelector('#livingOverlay')?.outerHTML.slice(0,90)})"""),flush=True)
 pg.reload(wait_until='domcontentloaded');pg.wait_for_function("()=>document.querySelector('.status-copy')?.textContent==='연결됨'&&document.querySelector('#livingOverlay')?.textContent!=='인구 —'",timeout=60000)
 samples=[]
 for i in range(12):
  dat=pg.evaluate("""()=>({text:document.body.innerText.slice(0,1100),url:location.pathname,time:document.querySelector('#timeLabel')?.innerText??null,living:document.querySelector('#livingOverlay')?.innerText??null,connection:document.querySelector('.status-copy')?.innerText??null,canvas:[...document.querySelectorAll('canvas')].map(c=>[c.width,c.height])})""")
  samples.append(dat);print('post-reload',i,dat,flush=True)
  if dat['connection']=='연결됨' and dat['time'] and dat['living'] and '5' in dat['living']:break
  pg.wait_for_timeout(2000)
 row={'view':'390x844','chrome':br.version,'input_sha256':hashlib.sha256(inp).hexdigest(),'input_minute':minute,'seed':seed,'samples':samples,'page_errors':errors,'wasm_sha256':hashlib.sha256((runtime/'lifelens_core.wasm').read_bytes()).hexdigest(),'pinnedWeb':'1933bdf261503e818f3728da34453837a4f6dcf2'}
 (d/f'app-debug-{variant}-{name}.json').write_text(json.dumps(row,ensure_ascii=False,indent=1));assert not errors and dat['time'] and '5' in dat['living'];br.close();server.shutdown()
