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

 pg.wait_for_function("()=>document.querySelector('#timeLabel') && document.querySelector('#livingOverlay')?.textContent.includes('인구') && document.querySelector('canvas')",timeout=90000)
 import io,collections
 from PIL import Image
 result=pg.evaluate("""async()=>{return await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{const c=[...document.querySelectorAll('canvas')].sort((a,b)=>b.width*b.height-a.width*a.height)[0];resolve({image:c.toDataURL('image/png'),width:c.width,height:c.height,time:document.querySelector('#timeLabel').textContent,living:document.querySelector('#livingOverlay').textContent})}))) }""")
 raw=base64.b64decode(result.pop('image').split(',')[1]);im=Image.open(io.BytesIO(raw)).convert('RGB');sample=im.resize((160,160));colors=len(set(sample.getdata()));result.update({'uniqueSampleColors':colors,'sha256':hashlib.sha256(raw).hexdigest(),'errors':errors,'pinnedWeb':'1933bdf261503e818f3728da34453837a4f6dcf2','wasm':hashlib.sha256((runtime/'lifelens_core.wasm').read_bytes()).hexdigest()})
 out=d/f'scene-{variant}-{name}';out.with_suffix('.json').write_text(json.dumps(result,ensure_ascii=False,indent=1));print(result,flush=True)
 if colors>20 and min(im.size)>250:out.with_suffix('.png').write_bytes(raw)
 assert colors>20 and min(im.size)>250 and not errors, 'no verified rendered frame'
 br.close();server.shutdown()
